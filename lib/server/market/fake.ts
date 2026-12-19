import {
  UnknownSymbolError, type ChartInterval, type ChartRange, type MarketProvider, type MoverList,
  type RawBar, type RawChart, type RawLatest, type RawListing, type RawMover,
} from "./provider";

export interface FakeAsset {
  symbol: string; name?: string; type?: string; currency?: string; timeZone?: string; sector?: string | null;
  /** Daily sessions in order, at the prices the feed would report today (split-adjusted). */
  bars: { start: number; end: number; open: number; close: number }[];
  dividends?: RawChart["dividends"];
  splits?: RawChart["splits"];
  /** Overrides the price and when it traded. */
  live?: { price: number; at: number };
  /** Hours with no trading of its own, such as a holiday. */
  idleSession?: { start: number; end: number };
}

/** A made-up market that always answers the same way for the same clock. Used by tests. */
export class FakeMarket implements MarketProvider {
  readonly assets = new Map<string, FakeAsset>();
  /** Every upstream call, for checking that callers share work. */
  readonly calls: string[] = [];
  down = false;
  private readonly now: () => number;

  constructor(now: () => number) { this.now = now; }

  add(asset: FakeAsset): this {
    this.assets.set(asset.symbol, asset);
    return this;
  }

  private async answer(call: string) {
    this.calls.push(call);
    await Promise.resolve();
    if (this.down) throw new Error("feed is down");
  }

  private state(asset: FakeAsset) {
    const now = this.now();
    const seen = asset.bars.filter((b) => b.start <= now);
    const current = seen.at(-1);
    if (!current) throw new UnknownSymbolError();
    const inSession = now < current.end;
    const closesLate = asset.type === "MUTUALFUND";
    // A fund's new price only shows up after its session ends.
    const shown = closesLate && inSession ? seen.slice(0, -1) : seen;
    const last = shown.at(-1) ?? current;
    const live = asset.live && asset.live.at <= now ? asset.live : null;
    return {
      shown, last,
      price: live?.price ?? (inSession && !closesLate ? last.open : last.close),
      priceTime: live?.at ?? (inSession && !closesLate ? now : last.end),
      prevClose: shown.at(-2)?.close ?? last.open,
      session: asset.idleSession && asset.idleSession.start <= now ? asset.idleSession : { start: current.start, end: current.end },
    };
  }

  async chart(symbol: string, range: ChartRange, interval: ChartInterval): Promise<RawChart> {
    await this.answer(`chart:${symbol}:${range}:${interval}`);
    const asset = this.assets.get(symbol);
    if (!asset) throw new UnknownSymbolError();
    const s = this.state(asset);
    const bars: RawBar[] = (range === "1d" ? s.shown.slice(-1) : s.shown).map((b) => ({
      t: b.start, open: b.open, close: b === s.last ? s.price : b.close,
    }));
    const past = <T extends { t: number }>(rows: T[] = []) => rows.filter((r) => r.t <= this.now());
    return {
      symbol, name: asset.name ?? `${symbol} Inc.`, type: asset.type ?? "EQUITY", exchange: "Fake", currency: asset.currency ?? "USD",
      timeZone: asset.timeZone ?? "America/New_York", price: s.price, priceTime: s.priceTime, prevClose: s.prevClose, session: s.session,
      dayLow: null, dayHigh: null, yearLow: null, yearHigh: null, volume: 1000,
      bars, dividends: past(asset.dividends), splits: past(asset.splits),
    };
  }

  async latest(symbols: string[]): Promise<Map<string, RawLatest>> {
    await this.answer(`latest:${symbols.join(",")}`);
    return new Map(symbols.flatMap((symbol) => {
      const asset = this.assets.get(symbol);
      if (!asset) return [];
      const s = this.state(asset);
      return [[symbol, { price: s.price, prevClose: s.prevClose, sessionStart: s.last.start }]];
    }));
  }

  async search(query: string): Promise<RawListing[]> {
    await this.answer(`search:${query}`);
    const q = query.toUpperCase();
    return [...this.assets.values()].filter((a) => a.symbol.includes(q) || a.name?.toUpperCase().includes(q)).map((a) => ({
      symbol: a.symbol, name: a.name ?? `${a.symbol} Inc.`, type: a.type ?? "EQUITY", exchange: "Fake", sector: a.sector ?? null, industry: null,
    }));
  }

  async movers(list: MoverList): Promise<RawMover[]> {
    await this.answer(`movers:${list}`);
    return [...this.assets.values()].filter((a) => !a.symbol.includes("=")).map((a) => {
      const s = this.state(a);
      return {
        symbol: a.symbol, name: a.name ?? a.symbol, type: a.type ?? "EQUITY", exchange: "Fake", sector: null, industry: null,
        currency: a.currency ?? "USD", timeZone: "America/New_York", price: s.price, prevClose: s.prevClose, asOf: s.priceTime,
      };
    });
  }
}
