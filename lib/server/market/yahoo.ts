import { z } from "zod";
import {
  UnknownSymbolError, type ChartInterval, type ChartRange, type MarketProvider, type MoverList,
  type RawChart, type RawLatest, type RawListing, type RawMover,
} from "./provider";

/**
 * Yahoo Finance's public web endpoints. They are unofficial: fine for trying the app out, but
 * see docs/BACKEND.md before relying on them. Only ticker symbols and search text are sent.
 */
const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  Accept: "application/json",
};
const TIMEOUT_MS = 5000;

const num = z.number().nullish().transform((v) => v ?? null);
const text = z.string().nullish().transform((v) => v?.trim() || null);
const series = z.array(z.number().nullable()).nullish().transform((v) => v ?? []);

const chartSchema = z.object({ chart: z.object({ result: z.array(z.object({
  meta: z.object({
    symbol: z.string(), currency: text, instrumentType: text, fullExchangeName: text, exchangeTimezoneName: text,
    regularMarketPrice: num, regularMarketTime: num, chartPreviousClose: num, longName: text, shortName: text,
    regularMarketDayHigh: num, regularMarketDayLow: num, fiftyTwoWeekHigh: num, fiftyTwoWeekLow: num, regularMarketVolume: num,
    currentTradingPeriod: z.object({ regular: z.object({ start: z.number(), end: z.number() }) }),
  }),
  timestamp: z.array(z.number()).nullish(),
  indicators: z.object({ quote: z.array(z.object({ open: series, close: series })).nullish() }),
  events: z.object({
    dividends: z.record(z.string(), z.object({ amount: z.number(), date: z.number() })).nullish(),
    splits: z.record(z.string(), z.object({ date: z.number(), numerator: z.number(), denominator: z.number() })).nullish(),
  }).nullish(),
})).nullable() }) });

const sparkSchema = z.record(z.string(), z.object({
  timestamp: z.array(z.number()).nullish(), close: series, chartPreviousClose: num,
}).nullable().catch(null));

const searchSchema = z.object({ quotes: z.array(z.object({
  symbol: z.string(), shortname: text, longname: text, quoteType: text, exchDisp: text, sector: text, industry: text,
}).nullable().catch(null)).default([]) });

const screenerSchema = z.object({ finance: z.object({ result: z.array(z.object({ quotes: z.array(z.object({
  symbol: z.string(), shortName: text, longName: text, quoteType: text, fullExchangeName: text, currency: text,
  exchangeTimezoneName: text, regularMarketPrice: z.number(), regularMarketPreviousClose: z.number(), regularMarketTime: z.number(),
}).nullable().catch(null)) })).min(1) }) });

const SCREENS: Record<MoverList, string> = { gainers: "day_gainers", losers: "day_losers", active: "most_actives" };

async function getJson(path: string): Promise<unknown> {
  let failure: unknown;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
      if (res.status === 404 || res.status === 422) throw new UnknownSymbolError();
      if (!res.ok) throw new Error(`price feed answered ${res.status}`);
      return await res.json();
    } catch (e) {
      if (e instanceof UnknownSymbolError) throw e;
      failure = e;
    }
  }
  throw failure;
}

const byTime = <T extends { t: number }>(rows: T[]) => rows.sort((a, b) => a.t - b.t);

export class YahooProvider implements MarketProvider {
  async chart(symbol: string, range: ChartRange, interval: ChartInterval): Promise<RawChart> {
    const data = chartSchema.parse(await getJson(
      `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&events=div,splits`));
    const result = data.chart.result?.[0];
    if (!result) throw new UnknownSymbolError();
    const { meta, events } = result;
    const quote = result.indicators.quote?.[0];
    const regular = meta.currentTradingPeriod.regular;
    return {
      symbol: meta.symbol, name: meta.longName ?? meta.shortName ?? meta.symbol, type: meta.instrumentType ?? "",
      exchange: meta.fullExchangeName ?? "", currency: meta.currency ?? "", timeZone: meta.exchangeTimezoneName ?? "UTC",
      price: meta.regularMarketPrice, priceTime: (meta.regularMarketTime ?? 0) * 1000, prevClose: meta.chartPreviousClose,
      session: { start: regular.start * 1000, end: regular.end * 1000 },
      dayLow: meta.regularMarketDayLow, dayHigh: meta.regularMarketDayHigh,
      yearLow: meta.fiftyTwoWeekLow, yearHigh: meta.fiftyTwoWeekHigh, volume: meta.regularMarketVolume,
      bars: (result.timestamp ?? []).map((t, i) => ({ t: t * 1000, open: quote?.open[i] ?? null, close: quote?.close[i] ?? null })),
      dividends: byTime(Object.values(events?.dividends ?? {}).map((d) => ({ t: d.date * 1000, amount: d.amount }))),
      splits: byTime(Object.values(events?.splits ?? {}).map((s) => ({ t: s.date * 1000, numerator: s.numerator, denominator: s.denominator }))),
    };
  }

  async latest(symbols: string[]): Promise<Map<string, RawLatest>> {
    const found = new Map<string, RawLatest>();
    const data = sparkSchema.parse(await getJson(
      `/v8/finance/spark?symbols=${symbols.map(encodeURIComponent).join(",")}&range=1d&interval=1d`));
    const noPrintYet: string[] = [];
    for (const symbol of symbols) {
      const row = data[symbol];
      const price = row?.close.findLast((p) => p !== null);
      const start = row?.timestamp?.at(-1);
      if (row && price && start) found.set(symbol, { price, prevClose: row.chartPreviousClose, sessionStart: start * 1000 });
      else if (row) noPrintYet.push(symbol);
    }
    // While the market is open, a mutual fund has no price for today until evening, and spark sends none at all.
    // Its last daily bar holds the price it really trades at.
    await Promise.all(noPrintYet.map(async (symbol) => {
      const last = await this.lastClose(symbol).catch(() => null);
      if (last) found.set(symbol, last);
    }));
    return found;
  }

  private async lastClose(symbol: string): Promise<RawLatest | null> {
    const bars = (await this.chart(symbol, "5d", "1d")).bars.filter((b) => b.close !== null);
    const [prev, last] = bars.slice(-2);
    if (!last) return null;
    return { price: last.close!, prevClose: prev?.close ?? null, sessionStart: last.t };
  }

  async search(query: string): Promise<RawListing[]> {
    const data = searchSchema.parse(await getJson(
      `/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=20&newsCount=0`));
    return data.quotes.flatMap((q) => q ? [{
      symbol: q.symbol, name: q.longname ?? q.shortname ?? q.symbol, type: q.quoteType ?? "",
      exchange: q.exchDisp ?? "", sector: q.sector, industry: q.industry,
    }] : []);
  }

  async movers(list: MoverList): Promise<RawMover[]> {
    const data = screenerSchema.parse(await getJson(
      `/v1/finance/screener/predefined/saved?scrIds=${SCREENS[list]}&count=10`));
    return data.finance.result[0].quotes.flatMap((q) => q ? [{
      symbol: q.symbol, name: q.longName ?? q.shortName ?? q.symbol, type: q.quoteType ?? "", exchange: q.fullExchangeName ?? "",
      sector: null, industry: null, currency: q.currency ?? "", timeZone: q.exchangeTimezoneName ?? "America/New_York",
      price: q.regularMarketPrice, prevClose: q.regularMarketPreviousClose, asOf: q.regularMarketTime * 1000,
    }] : []);
  }
}
