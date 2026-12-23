import { familiar, isFamiliar } from "./familiar";
import type { AssetClass, AssetDetail, Movers, Quote, Range, SearchResult } from "@/lib/types";
import type { Db } from "../db";
import { DAY, dayIn, iso, marketDay, MARKET_TZ, MINUTE } from "../dates";
import { AppError, pricesDown } from "../errors";
import { isPlausiblePrice } from "../money";
import { pooled, SharedCache } from "./cache";
import { indexAtOrBefore, splitCurrency, toDailySeries, type DailySeries } from "./daily";
import {
  assetClassOf, UnknownSymbolError, type ChartInterval, type ChartRange, type MarketProvider, type MoverList,
  type RawChart, type RawListing, type RawMover,
} from "./provider";
import { hideForeignCopies, isSymbol, unknownSymbol, untradable } from "./symbols";

export interface Asset {
  symbol: string; name: string; assetClass: AssetClass; exchange: string; currency: string; timeZone: string;
  sector: string | null; industry: string | null; sectorChecked: boolean;
}
/** A price in US dollars. */
export interface Price {
  asset: Asset; price: number; prevClose: number; asOf: number; marketOpen: boolean; stale: boolean;
  /** When the trading day this price belongs to began (ms). */
  since: number;
}
/** A price fetched just now for one order. */
export interface LivePrice { asset: Asset; price: number; canFillNow: boolean; session: { start: number; end: number } }

const QUOTE_TTL = 30_000;
const FILL_TTL = 10_000;
const DAILY_TTL = 10 * MINUTE;
/** During an outage, wait this long between tries so pages stay quick. */
const RETRY_AFTER_FAILURE = 30_000;
/** The feed sometimes answers a good search with nothing. One bad answer must not hide an investment from a whole class. */
const EMPTY_SEARCH_TTL = 15_000;
const STALE_AFTER = 90_000;
const BATCH = 20;
/** Oldest trade we'll fill at while a market is open. Some exchanges report 15-20 minutes late. */
const MAX_PRINT_AGE = { stock: 60 * MINUTE, etf: 60 * MINUTE, fund: 0, crypto: 30 * MINUTE };

interface Latest { price: number; prevClose: number; sessionStart: number; at: number }
type AssetRecord = Asset & { last: Latest | null };

const RANGE_PLAN: Record<Range, { range: ChartRange; interval: ChartInterval; ttl: number }> = {
  "1D": { range: "1d", interval: "5m", ttl: MINUTE },
  "1W": { range: "5d", interval: "30m", ttl: 5 * MINUTE },
  "1M": { range: "1mo", interval: "1d", ttl: 10 * MINUTE },
  "3M": { range: "3mo", interval: "1d", ttl: 10 * MINUTE },
  "1Y": { range: "1y", interval: "1d", ttl: 10 * MINUTE },
  "5Y": { range: "5y", interval: "1wk", ttl: 60 * MINUTE },
};
/** History range to ask for, by how many days back it safely reaches. */
const HISTORY_RANGES: [ChartRange, number][] = [["6mo", 170], ["1y", 355], ["2y", 720], ["5y", 1815], ["10y", Infinity]];

const fxSymbol = (code: string) => `${code}USD=X`;

export class MarketService {
  private readonly provider: MarketProvider;
  private readonly db: Db;
  private readonly now: () => number;
  private readonly charts: SharedCache<RawChart>;
  private readonly assets: SharedCache<AssetRecord>;
  private readonly searches: SharedCache<RawListing[]>;
  private readonly moverLists: SharedCache<RawMover[]>;
  private readonly prices = new Map<string, Latest>();
  private readonly failedAt = new Map<string, number>();
  private readonly loading = new Map<string, Promise<void>>();

  constructor(provider: MarketProvider, db: Db, now: () => number) {
    this.provider = provider;
    this.db = db;
    this.now = now;
    this.charts = new SharedCache(now, 1500);
    this.assets = new SharedCache(now, 5000);
    this.searches = new SharedCache(now, 1000);
    this.moverLists = new SharedCache(now);
  }

  // ---------- what a symbol is ----------

  /** Looks a symbol up. Throws a message for the user when it is unknown or can't be traded. */
  asset(symbol: string): Promise<Asset> { return this.record(symbol); }

  private record(symbol: string): Promise<AssetRecord> {
    return this.assets.get(symbol, DAY, async () => {
      const [row] = await this.db.query("SELECT * FROM assets WHERE symbol = $1", [symbol]);
      if (row) return fromRow(row);
      const chart = await this.chart(symbol, "1d", "1d", QUOTE_TTL);
      const assetClass = assetClassOf(chart.type);
      if (!assetClass) throw untradable(chart.type);
      if (!isPlausiblePrice(chart.price) || !chart.currency) throw unknownSymbol();
      const asset: Asset = {
        symbol, name: chart.name, assetClass, exchange: chart.exchange, currency: chart.currency,
        timeZone: chart.timeZone, sector: null, industry: null, sectorChecked: assetClass !== "stock",
      };
      await this.db.query(
        `INSERT INTO assets (symbol, name, asset_class, exchange, currency, time_zone, sector_checked)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (symbol) DO NOTHING`,
        [symbol, asset.name, assetClass, asset.exchange, asset.currency, asset.timeZone, asset.sectorChecked]);
      return { ...asset, last: null };
    });
  }

  /** Records for many symbols at once. Ones that can't be looked up are left out. */
  private async records(symbols: Iterable<string>): Promise<AssetRecord[]> {
    const unique = [...new Set(symbols)];
    const missing = unique.filter((s) => !this.assets.peek(s));
    if (missing.length) {
      for (const row of await this.db.query("SELECT * FROM assets WHERE symbol = ANY($1::text[])", [missing])) {
        this.assets.set(row.symbol as string, fromRow(row));
      }
    }
    const found: AssetRecord[] = [];
    await pooled(unique, 8, async (s) => {
      const record = await this.record(s).catch(() => null);
      if (record) found.push(record);
    });
    return found;
  }

  /** Fills in a stock's sector the first time someone needs it. Never fails the caller. */
  async withSector(asset: Asset): Promise<Asset> {
    if (asset.sectorChecked) return asset;
    try {
      const match = (await this.searchRaw(asset.symbol)).find((r) => r.symbol === asset.symbol);
      const full = { ...asset, sector: match?.sector ?? null, industry: match?.industry ?? null, sectorChecked: true };
      await this.db.query("UPDATE assets SET sector = $2, industry = $3, sector_checked = true WHERE symbol = $1",
        [asset.symbol, full.sector, full.industry]);
      this.assets.set(asset.symbol, { ...full, last: this.assets.peek(asset.symbol)?.last ?? null });
      return full;
    } catch {
      return asset;
    }
  }

  // ---------- latest prices ----------

  /** Latest prices by symbol. When the feed is down, the last known price comes back marked stale. */
  async pricesFor(symbols: Iterable<string>): Promise<Map<string, Price>> {
    const records = await this.records(symbols);
    const wanted = new Set(records.map((r) => r.symbol));
    for (const r of records) {
      const { code } = splitCurrency(r.currency);
      if (code !== "USD") wanted.add(fxSymbol(code));
    }
    await this.refresh([...wanted]);

    const prices = new Map<string, Price>();
    await Promise.all(records.map(async (asset) => {
      const latest = this.prices.get(asset.symbol) ?? asset.last;
      const rate = this.latestRate(asset.currency);
      if (!latest || rate === null || !isPlausiblePrice(latest.price * rate)) return;
      const crypto = asset.assetClass === "crypto";
      const session = crypto ? null : await this.session(asset.timeZone, asset.symbol);
      const marketOpen = crypto || (asset.assetClass !== "fund" && this.isOpen(session));
      // A price from an earlier session (a fund during the day) closed one session-length after that session began.
      const closedAt = !session ? latest.at
        : latest.sessionStart >= session.start ? session.end
        : latest.sessionStart > 0 ? latest.sessionStart + (session.end - session.start) : latest.at;
      prices.set(asset.symbol, {
        asset, marketOpen, price: latest.price * rate, prevClose: latest.prevClose * rate,
        asOf: marketOpen ? latest.at : Math.min(latest.at, closedAt),
        stale: this.now() - latest.at > STALE_AFTER,
        since: latest.sessionStart,
      });
    }));
    return prices;
  }

  /** US dollars for one unit of the listing's currency, at the latest rate. */
  private latestRate(currency: string): number | null {
    const { code, unit } = splitCurrency(currency);
    if (code === "USD") return unit;
    const fx = this.prices.get(fxSymbol(code));
    return fx ? fx.price * unit : null;
  }

  /** Refreshes out-of-date prices in batches. Callers that overlap wait for the same request. */
  private async refresh(symbols: string[]): Promise<void> {
    const now = this.now();
    const due = symbols.filter((s) => {
      const at = this.prices.get(s)?.at;
      const failed = this.failedAt.get(s);
      return (at === undefined || now - at >= QUOTE_TTL) && (failed === undefined || now - failed >= RETRY_AFTER_FAILURE);
    });
    const unclaimed = due.filter((s) => !this.loading.has(s));
    for (let i = 0; i < unclaimed.length; i += BATCH) {
      const batch = unclaimed.slice(i, i + BATCH);
      const work = this.loadBatch(batch).finally(() => batch.forEach((s) => this.loading.delete(s)));
      batch.forEach((s) => this.loading.set(s, work));
    }
    await Promise.all(new Set(due.map((s) => this.loading.get(s))));
  }

  private async loadBatch(batch: string[]): Promise<void> {
    const found = await this.provider.latest(batch).catch(() => null);
    const now = this.now();
    const save: [string, Latest][] = [];
    for (const symbol of batch) {
      const raw = found?.get(symbol);
      if (!raw || !isPlausiblePrice(raw.price)) { this.failedAt.set(symbol, now); continue; }
      const prevClose = isPlausiblePrice(raw.prevClose) ? raw.prevClose : raw.price;
      const latest = { price: raw.price, prevClose, sessionStart: raw.sessionStart, at: now };
      this.failedAt.delete(symbol);
      this.prices.set(symbol, latest);
      const record = this.assets.peek(symbol);
      if (record && (!record.last || now - record.last.at > 10 * MINUTE)) {
        record.last = latest;
        save.push([symbol, latest]);
      }
    }
    if (!save.length) return;
    // A copy for restarts during an outage. Missing one save is harmless.
    await this.db.query(
      `UPDATE assets a SET last_price = v.price, last_prev_close = v.prev, last_price_at = $4
       FROM unnest($1::text[], $2::float8[], $3::float8[]) AS v(symbol, price, prev) WHERE a.symbol = v.symbol`,
      [save.map(([s]) => s), save.map(([, l]) => l.price), save.map(([, l]) => l.prevClose), iso(now)]).catch(() => undefined);
  }

  /** Today's or the latest session for an exchange. `traded` is false on a holiday. */
  private async session(timeZone: string, symbol: string): Promise<{ start: number; end: number; traded: boolean } | null> {
    const guide = timeZone === MARKET_TZ ? "SPY" : symbol;
    const chart = await this.chart(guide, "1d", "1d", MINUTE).catch(() => this.charts.peek(chartKey(guide, "1d", "1d")));
    return chart ? { ...chart.session, traded: chart.priceTime >= chart.session.start } : null;
  }
  private isOpen(session: { start: number; end: number; traded: boolean } | null): boolean {
    const now = this.now();
    return session !== null && session.traded && now >= session.start && now < session.end;
  }

  /** A just-fetched price for an order. Throws rather than ever returning an old or odd one. */
  async live(symbol: string): Promise<LivePrice> {
    const asset = await this.asset(symbol);
    const chart = await this.chart(symbol, "1d", "1d", FILL_TTL);
    const { code } = splitCurrency(chart.currency);
    if (code !== "USD") {
      await this.refresh([fxSymbol(code)]);
      const fx = this.prices.get(fxSymbol(code));
      if (!fx || this.now() - fx.at > 10 * MINUTE) throw pricesDown();
    }
    const price = (chart.price ?? 0) * (this.latestRate(chart.currency) ?? 0);
    const jump = chart.prevClose ? (chart.price ?? 0) / chart.prevClose : 1;
    if (!isPlausiblePrice(price) || jump > 20 || jump < 0.05) {
      throw new AppError(503, "odd_price", "The price for this one looks wrong right now, so we didn't place the order. Try again later.");
    }
    const now = this.now();
    const { session } = chart;
    const inSession = now >= session.start && now < session.end && chart.priceTime >= session.start;
    const canFillNow = asset.assetClass === "crypto" || (asset.assetClass !== "fund" && inSession);
    if (canFillNow && now - chart.priceTime > MAX_PRINT_AGE[asset.assetClass]) {
      throw new AppError(409, "price_too_old", "We don't have a fresh price for this one, so we didn't place the order. Try again later or pick another.");
    }
    return { asset, price, canFillNow, session };
  }

  // ---------- history ----------

  /** A raw chart with friendly errors. Callers that overlap share one fetch. */
  private async chart(symbol: string, range: ChartRange, interval: ChartInterval, ttl: number): Promise<RawChart> {
    const key = chartKey(symbol, range, interval);
    const failed = this.failedAt.get(key);
    if (failed !== undefined && this.now() - failed < RETRY_AFTER_FAILURE) throw pricesDown();
    try {
      return await this.charts.get(key, ttl, () => this.provider.chart(symbol, range, interval));
    } catch (e) {
      if (e instanceof UnknownSymbolError) throw unknownSymbol();
      this.failedAt.set(key, this.now());
      throw pricesDown();
    }
  }

  /**
   * Daily prices from `from` to now, by symbol. If the feed is down, older data is used when we
   * have it; otherwise the symbol is left out. `fresh` asks for data under a minute old.
   */
  async daily(symbols: Iterable<string>, from: string, fresh = false): Promise<Map<string, DailySeries>> {
    const age = (Date.parse(marketDay(this.now())) - Date.parse(from)) / DAY;
    const range = HISTORY_RANGES.find(([, days]) => age <= days)![0];
    const load = (symbol: string) => this.chart(symbol, range, "1d", fresh ? MINUTE : DAILY_TTL)
      .catch(() => this.charts.peek(chartKey(symbol, range, "1d")));

    const records = await this.records(symbols);
    const codes = new Set(records.map((r) => splitCurrency(r.currency).code).filter((c) => c !== "USD"));
    const rates = new Map<string, (day: string) => number>();
    await pooled([...codes], 4, async (code) => {
      const fx = await load(fxSymbol(code));
      const points = (fx?.bars ?? []).flatMap((b) =>
        isPlausiblePrice(b.close) ? [{ day: dayIn(fx!.timeZone, b.t), value: b.close }] : []);
      if (points.length) rates.set(code, (day) => points[Math.max(0, indexAtOrBefore(points, day))].value);
    });

    const result = new Map<string, DailySeries>();
    await pooled(records, 8, async (asset) => {
      const raw = await load(asset.symbol);
      if (!raw) return;
      const { code, unit } = splitCurrency(raw.currency);
      const rate = rates.get(code);
      if (code !== "USD" && !rate) return;
      result.set(asset.symbol, toDailySeries(raw, asset.assetClass, (day) => (rate ? rate(day) : 1) * unit));
    });
    return result;
  }

  // ---------- market screens ----------

  private async searchRaw(query: string): Promise<RawListing[]> {
    const text = query.trim();
    const failed = this.failedAt.get("search");
    if (failed !== undefined && this.now() - failed < RETRY_AFTER_FAILURE) throw pricesDown();
    try {
      const key = text.toLowerCase();
      return await this.searches.get(key, this.searches.peek(key)?.length === 0 ? EMPTY_SEARCH_TTL : 10 * MINUTE, async () => {
        const rows = await this.provider.search(text);
        return rows.length ? rows : this.provider.search(text);
      });
    } catch {
      this.failedAt.set("search", this.now());
      throw pricesDown();
    }
  }

  async search(query: string): Promise<SearchResult[]> {
    const [known, rows] = await Promise.all([
      Promise.all(familiar(query).map(async ({ symbol, note }) => {
        const a = await this.asset(symbol).catch(() => null);
        return a ? { symbol, name: a.name, assetClass: a.assetClass, exchange: a.exchange, sector: a.sector, ...(note ? { note } : {}) } : null;
      })).then((list) => list.filter((r) => r !== null)),
      this.searchRaw(query).catch((e: unknown) => e as Error),
    ]);
    if (rows instanceof Error) {
      if (known.length) return known;
      throw rows;
    }
    const listed: SearchResult[] = hideForeignCopies(rows, query, known).flatMap((r) => {
      const assetClass = assetClassOf(r.type);
      if (!assetClass || !isSymbol(r.symbol) || known.some((k) => k.symbol === r.symbol)) return [];
      const lookalike = assetClass === "crypto" && !isFamiliar(r.symbol);
      return [{ symbol: r.symbol, name: r.name, assetClass, exchange: r.exchange, sector: r.sector, ...(lookalike ? { note: "A coin, not a company" } : {}) }];
    });
    // Anyone can name a coin after a brand, so little-known coins go last.
    return [...known, ...listed.filter((r) => !r.note), ...listed.filter((r) => r.note)];
  }

  /** Quotes in the order asked for. Unknown symbols are left out. */
  async quotes(symbols: string[]): Promise<Quote[]> {
    const prices = await this.pricesFor(symbols);
    return symbols.flatMap((s) => prices.has(s) ? [toQuote(prices.get(s)!)] : []);
  }

  async detail(symbol: string, range: Range): Promise<AssetDetail> {
    const asset = await this.withSector(await this.asset(symbol));
    const isFund = asset.assetClass === "fund"; // funds have one price a day
    const plan = isFund && (range === "1D" || range === "1W")
      ? { range: "5d" as const, interval: "1d" as const, ttl: 10 * MINUTE } : RANGE_PLAN[range];
    const [prices, chart] = await Promise.all([
      this.pricesFor([symbol]), this.chart(symbol, plan.range, plan.interval, plan.ttl),
    ]);
    const price = prices.get(symbol);
    const rate = this.latestRate(asset.currency);
    if (!price || rate === null) throw pricesDown();
    const usd = (n: number | null) => (n === null ? null : n * rate);
    const points = chart.bars.flatMap((b) => isPlausiblePrice(b.close) ? [{ t: iso(b.t), price: b.close * rate }] : []);
    return {
      quote: toQuote({ ...price, asset }), range, points: isFund && range === "1D" ? points.slice(-2) : points,
      dayLow: usd(chart.dayLow), dayHigh: usd(chart.dayHigh), yearLow: usd(chart.yearLow), yearHigh: usd(chart.yearHigh),
      volume: chart.volume, sector: asset.sector, industry: asset.industry,
    };
  }

  async movers(): Promise<Movers> {
    const marketOpen = this.isOpen(await this.session(MARKET_TZ, "SPY"));
    const load = async (list: MoverList): Promise<Quote[]> => {
      const rows = await this.moverLists.get(list, 5 * MINUTE, () => this.provider.movers(list))
        .catch(() => this.moverLists.peek(list) ?? []);
      return rows.flatMap((r) => {
        const assetClass = assetClassOf(r.type);
        if (!assetClass || r.currency !== "USD" || !isSymbol(r.symbol) || !isPlausiblePrice(r.price) || !isPlausiblePrice(r.prevClose)) return [];
        return [{
          symbol: r.symbol, name: r.name, assetClass, exchange: r.exchange, price: r.price, changeUsd: r.price - r.prevClose,
          changePct: r.price / r.prevClose - 1, asOf: iso(r.asOf), marketOpen, nativeCurrency: r.currency,
        }];
      }).slice(0, 8);
    };
    const [gainers, losers, active] = await Promise.all([load("gainers"), load("losers"), load("active")]);
    return { gainers, losers, active };
  }
}

const chartKey = (symbol: string, range: ChartRange, interval: ChartInterval) => `${symbol}|${range}|${interval}`;

function fromRow(r: Record<string, unknown>): AssetRecord {
  const at = r.last_price_at ? new Date(r.last_price_at as string).getTime() : 0;
  return {
    symbol: r.symbol as string, name: r.name as string, assetClass: r.asset_class as AssetClass, exchange: r.exchange as string,
    currency: r.currency as string, timeZone: r.time_zone as string, sector: r.sector as string | null,
    industry: r.industry as string | null, sectorChecked: r.sector_checked as boolean,
    last: r.last_price ? { price: Number(r.last_price), prevClose: Number(r.last_prev_close ?? r.last_price), sessionStart: at, at } : null,
  };
}

function toQuote(p: Price): Quote {
  return {
    symbol: p.asset.symbol, name: p.asset.name, assetClass: p.asset.assetClass, exchange: p.asset.exchange,
    price: p.price, changeUsd: p.price - p.prevClose, changePct: p.price / p.prevClose - 1,
    asOf: iso(p.asOf), marketOpen: p.marketOpen, nativeCurrency: p.asset.currency,
  };
}
