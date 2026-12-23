/** Round tick values that cover [lo, hi]. Flat data gets room on both sides so the line sits mid-chart. */
export function ticks(lo: number, hi: number, target: number, integer = false): number[] {
  if (!(hi > lo)) {
    const pad = Math.abs(lo) * 0.01 || 0.05;
    [lo, hi] = [lo - pad, hi + pad];
  }
  const raw = (hi - lo) / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw * 0.999) ?? 10) * mag;
  if (integer) step = Math.max(1, Math.ceil(step));
  const first = Math.floor(lo / step + 1e-9), last = Math.ceil(hi / step - 1e-9);
  const out: number[] = [];
  // Multiplying (not adding) and trimming keeps 0.1 + 0.2 noise out of labels, and avoids -0.
  for (let i = first; i <= last; i++) out.push(Number((i * step).toPrecision(12)) + 0);
  return out;
}

/** Linear map from data to pixels. */
export const linear = (d0: number, d1: number, r0: number, r1: number) => (v: number) =>
  d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** Estimated pixel width of a 12px axis label. */
export const textWidth = (s: string) => s.length * 6.9;

/** Width of numbers in the axis font, from its real letter widths, so a chart starts at the margin of its card. */
export const numberWidth = (s: string) => [...s].reduce((w, c) => w + (/[.,: ]/.test(c) ? 2.8 : c === "%" ? 9.8 : /[$+\u2212]/.test(c) ? 6.4 : 7.4), 0);

/** "$350.00" and "$360.00" read better as "$350" and "$360". Drops zeros only when every label has them, so decimals still line up.
 *  Money keeps both digits of its cents: "$12.50", never "$12.5". */
export const tidy = (labels: string[]): string[] =>
  labels.every((s) => /\.\d*0(?=%?$)/.test(s)) && !(labels.some((s) => s.includes("$")) && labels.every((s) => /\.\d\d$/.test(s)) && labels.some((s) => !s.endsWith(".00"))) ? tidy(labels.map((s) => s.replace(/\.?0(?=%?$)/, ""))) : labels;

/** Indexes to label on an axis `span` pixels wide: an even stride back from the newest point, so labels never touch. */
export function axisPicks(labels: string[], span: number): number[] {
  const n = labels.length;
  if (n <= 1) return n ? [0] : [];
  // The end labels hang inward by half their width, so leave room for one and a half.
  const pitch = Math.max(...labels.map(textWidth)) * 1.5 + 12;
  const stride = Math.max(1, Math.ceil(pitch / (span / (n - 1))));
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= stride) out.unshift(i);
  return out;
}
export const anchorFor = (i: number, n: number) => (n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle");

export const extent = (values: number[]): [number, number] => {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return lo === Infinity ? [0, 0] : [lo, hi];
};

/**
 * The scale most of the data needs, when a few values are so far out that they would squash all the rest.
 * Those few are drawn at the edge instead. Null when everything fits. `lo` and `hi` are the outer quarters.
 */
export function trimmed([min, max]: [number, number], [lo, hi]: [number, number], values: number[]): [number, number] | null {
  const reach = 3 * (hi - lo);
  if (!(reach > 0)) return null;
  const near = extent(values.filter((v) => v >= lo - reach && v <= hi + reach)), span = near[1] - near[0];
  const from = near[0] - min > span ? near[0] : min, to = max - near[1] > span ? near[1] : max;
  return from === min && to === max ? null : [from, to];
}

export const slot = (i: number) => `var(--chart-${(i % 8) + 1})`;
export const AXIS_TEXT = { fontSize: 12, fill: "var(--ink-2)", className: "font-num" } as const;
/** A column with a rounded top and a square foot. */
export const column = (x: number, y: number, w: number, h: number, r = 4) => {
  const k = Math.max(0, Math.min(r, w / 2, h));
  return `M${x} ${y + h}V${y + k}q0 ${-k} ${k} ${-k}h${w - 2 * k}q${k} 0 ${k} ${k}V${y + h}z`;
};
export const plural = (n: number, unit: string) => `${n} ${n === 1 && /[^s]s$/.test(unit) ? unit.slice(0, -1) : unit}`;
