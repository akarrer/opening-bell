import type { AssetClass } from "@/lib/types";
import { dayIn, HOUR } from "../dates";
import { isPlausiblePrice } from "../money";
import type { RawChart } from "./provider";

export interface DailyBar { day: string; /** Session start (ms). */ t: number; open: number; close: number }
/**
 * Daily prices in US dollars as they really traded on the day. (Feeds rewrite old prices after
 * a split. Undoing that lets us multiply by the shares a student really held back then.)
 */
export interface DailySeries {
  symbol: string;
  assetClass: AssetClass;
  bars: DailyBar[];
  dividends: { day: string; t: number; amount: number }[];
  splits: { day: string; t: number; numerator: number; denominator: number }[];
  /** When the latest price was published (ms). */
  priceTime: number;
}

/** Funds are priced at the close. Regular US sessions last 6.5 hours. */
export const FUND_SESSION = 6.5 * HOUR;

/** Some exchanges quote in hundredths, such as pence (GBp). */
export function splitCurrency(currency: string): { code: string; unit: number } {
  switch (currency) {
    case "GBp": case "GBX": return { code: "GBP", unit: 0.01 };
    case "ZAc": return { code: "ZAR", unit: 0.01 };
    case "ILA": return { code: "ILS", unit: 0.01 };
    default: return { code: currency.toUpperCase(), unit: 1 };
  }
}

export function toDailySeries(raw: RawChart, assetClass: AssetClass, usdPerUnitOn: (day: string) => number): DailySeries {
  const dayOf = (t: number) => dayIn(raw.timeZone, t);
  const splits = raw.splits
    .filter((s) => s.numerator > 0 && s.denominator > 0)
    .map((s) => ({ ...s, day: dayOf(s.t) }));
  /** Undoes the feed's adjustment for splits that came after `day`. */
  const undo = (day: string) => splits.reduce((f, s) => (s.day > day ? (f * s.numerator) / s.denominator : f), 1);

  const byDay = new Map<string, DailyBar>();
  for (const bar of raw.bars) {
    const open = isPlausiblePrice(bar.open) ? bar.open : bar.close;
    const close = isPlausiblePrice(bar.close) ? bar.close : bar.open;
    if (!isPlausiblePrice(open) || !isPlausiblePrice(close)) continue;
    // Feeds often stamp today's unfinished bar with "now" rather than the session start.
    const isCurrent = bar.t >= raw.session.start && bar.t <= raw.session.end;
    if (isCurrent && raw.priceTime < raw.session.start) continue; // nothing has traded yet today
    const t = isCurrent ? raw.session.start : bar.t;
    const day = dayOf(t);
    const scale = undo(day) * usdPerUnitOn(day);
    const earlier = byDay.get(day);
    byDay.set(day, { day, t: earlier?.t ?? t, open: earlier?.open ?? open * scale, close: close * scale });
  }
  return {
    symbol: raw.symbol, assetClass, splits, priceTime: raw.priceTime,
    bars: [...byDay.values()]
      .filter((b) => isPlausiblePrice(b.open) && isPlausiblePrice(b.close))
      .sort((a, b) => a.t - b.t),
    dividends: raw.dividends.flatMap((d) => {
      const day = dayOf(d.t);
      const amount = d.amount * undo(day) * usdPerUnitOn(day);
      return isPlausiblePrice(amount) ? [{ day, t: d.t, amount }] : [];
    }),
  };
}

/** Index of the last point on or before `day`, or -1. Points must be in day order. */
export function indexAtOrBefore(points: { day: string }[], day: string): number {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].day <= day) lo = mid + 1; else hi = mid;
  }
  return lo - 1;
}

/**
 * Where a waiting order fills: the first session that starts at or after `fillFrom`.
 * Stocks fill at that session's open, funds at its closing price once it is published.
 */
export function pendingFill(series: DailySeries, fillFrom: number, now: number): { price: number; at: number; day: string } | null {
  const i = series.bars.findIndex((b) => b.t >= fillFrom);
  if (i < 0) return null;
  const bar = series.bars[i];
  if (series.assetClass !== "fund") return bar.t <= now ? { price: bar.open, at: bar.t, day: bar.day } : null;
  const closed = bar.t + FUND_SESSION;
  const published = i < series.bars.length - 1 || series.priceTime >= bar.t;
  return closed <= now && published ? { price: bar.close, at: closed, day: bar.day } : null;
}
