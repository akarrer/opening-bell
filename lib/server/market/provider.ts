import type { AssetClass } from "@/lib/types";

/**
 * Where prices come from. Everything here is in the listing's own currency and exactly as the
 * feed reports it; MarketService turns it into US dollars. To use a licensed feed, implement
 * this interface and construct MarketService with it in runtime.ts.
 */
export interface MarketProvider {
  chart(symbol: string, range: ChartRange, interval: ChartInterval): Promise<RawChart>;
  /** Latest prices for many symbols. Symbols the feed doesn't know are left out. */
  latest(symbols: string[]): Promise<Map<string, RawLatest>>;
  search(query: string): Promise<RawListing[]>;
  movers(list: MoverList): Promise<RawMover[]>;
}

export type MoverList = "gainers" | "losers" | "active";
export type ChartRange = "1d" | "5d" | "1mo" | "3mo" | "6mo" | "1y" | "2y" | "5y" | "10y";
export type ChartInterval = "5m" | "30m" | "1d" | "1wk";

export interface RawBar { t: number; open: number | null; close: number | null }
export interface RawChart {
  symbol: string;
  name: string;
  /** Feed's own type name, such as EQUITY or FUTURE. */
  type: string;
  exchange: string;
  currency: string;
  timeZone: string;
  price: number | null;
  /** When `price` last traded (ms). */
  priceTime: number;
  /** Close before the first bar. With range "1d" this is the previous day's close. */
  prevClose: number | null;
  /** The current or most recent regular session (ms). */
  session: { start: number; end: number };
  dayLow: number | null; dayHigh: number | null; yearLow: number | null; yearHigh: number | null; volume: number | null;
  /** Prices and dividends are adjusted for later splits, as most feeds do. */
  bars: RawBar[];
  dividends: { t: number; amount: number }[];
  splits: { t: number; numerator: number; denominator: number }[];
}
export interface RawLatest {
  price: number;
  prevClose: number | null;
  /** Start of the session the price belongs to (ms). */
  sessionStart: number;
}
export interface RawListing {
  symbol: string; name: string; type: string; exchange: string; sector: string | null; industry: string | null;
}
export interface RawMover extends RawListing {
  currency: string; timeZone: string; price: number; prevClose: number; asOf: number;
}

/** The feed answered and has no such symbol. Any other error means the feed itself is in trouble. */
export class UnknownSymbolError extends Error {
  constructor() { super("unknown symbol"); this.name = "UnknownSymbolError"; }
}

const CLASSES: Record<string, AssetClass> = { EQUITY: "stock", ETF: "etf", MUTUALFUND: "fund", CRYPTOCURRENCY: "crypto" };
/** The feed calls some foreign ETFs a stock, even with "ETF" in the name. */
export const assetClassOf = (type: string, name = ""): AssetClass | null => (type === "EQUITY" && /\bETF\b/.test(name) ? "etf" : CLASSES[type] ?? null);
