import type { Bucket, Stats } from "@/lib/types";

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Quantile of sorted values, interpolating between neighbours (the usual spreadsheet method). */
export function quantile(sorted: number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (at - lo);
}

/** Standard deviation is for the whole group (divide by n), since the class is everyone. */
export function summarize(values: number[]): Stats | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = mean(s);
  return {
    mean: m, median: quantile(s, 0.5), q1: quantile(s, 0.25), q3: quantile(s, 0.75), min: s[0], max: s[s.length - 1],
    stdDev: Math.sqrt(mean(s.map((x) => (x - m) ** 2))),
  };
}

const STEPS = [0.001, 0.0025, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50, 100];
const MAX_BUCKETS = 10;

/**
 * Histogram with round edges that fit the data. Zero is always an edge, so gains and losses
 * never share a bar. Far-out values go in an open-ended bar instead of squashing the rest.
 */
export function returnBuckets(values: number[]): Bucket[] {
  const stats = summarize(values);
  if (!stats) return [];
  const spread = 2 * (stats.q3 - stats.q1);
  const lo = spread > 0 ? Math.max(stats.min, stats.q1 - spread) : stats.min;
  const hi = spread > 0 ? Math.min(stats.max, stats.q3 + spread) : stats.max;
  const edges = (step: number) => {
    const from = Math.floor(lo / step + 1e-9);
    return { from, to: Math.max(from + 1, Math.floor(hi / step + 1e-9) + 1) };
  };
  const step = STEPS.find((s) => edges(s).to - edges(s).from <= MAX_BUCKETS) ?? STEPS[STEPS.length - 1];
  const { from, to } = edges(step);
  const at = (i: number) => Number((i * step).toFixed(6));
  const pct = (x: number) => `${Number((x * 100).toFixed(2))}%`;
  const count = (test: (v: number) => boolean) => values.filter(test).length;

  const buckets: Bucket[] = [];
  for (let i = from; i < to; i++) {
    const [a, b] = [at(i), at(i + 1)];
    buckets.push({ label: `${pct(a)} to ${pct(b)}`, from: a, to: b, count: count((v) => v >= a && v < b) });
  }
  const below = count((v) => v < at(from));
  const above = count((v) => v >= at(to));
  if (below) buckets.unshift({ label: `Below ${pct(at(from))}`, from: null, to: at(from), count: below });
  if (above) buckets.push({ label: `${pct(at(to))} or more`, from: at(to), to: null, count: above });
  return buckets;
}

const TRADING_DAYS = 252;
const MIN_RETURNS = 5;

/** Yearly volatility from daily values, as a fraction. Null until there are enough days. */
export function volatility(values: number[]): number | null {
  const changes = values.slice(1).map((v, i) => (values[i] > 0 ? v / values[i] - 1 : 0));
  if (changes.length < MIN_RETURNS) return null;
  const m = mean(changes);
  return Math.sqrt(changes.reduce((sum, c) => sum + (c - m) ** 2, 0) / (changes.length - 1)) * Math.sqrt(TRADING_DAYS);
}

/** Biggest fall from a high point, as a positive fraction (0.2 = fell 20%). */
export function maxDrawdown(values: number[]): number | null {
  if (values.length < 2) return null;
  let peak = values[0], worst = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    if (peak > 0) worst = Math.max(worst, 1 - v / peak);
  }
  return worst;
}

/** 0-100. Each stock or coin counts as its own bet; ETFs and funds count as already spread out. */
export function diversification(holdings: { assetClass: string; valueCents: number }[]): number {
  const invested = holdings.reduce((sum, h) => sum + h.valueCents, 0);
  if (invested <= 0) return 0;
  const hhi = holdings.reduce((sum, h) =>
    (h.assetClass === "etf" || h.assetClass === "fund" ? sum : sum + (h.valueCents / invested) ** 2), 0);
  return Math.round(1000 * (1 - hhi)) / 10;
}
