/** The math behind the Math tab: lines through points, two-way tables, and functions of a day. No React, no app data. */
export interface Point { x: number; y: number }
export interface Line { slope: number; intercept: number }

export const at = (line: Line, x: number) => line.slope * x + line.intercept;

/** The line through two points, or null when it would be straight up and down. */
export function through(a: Point, b: Point): Line | null {
  if (a.x === b.x) return null;
  const slope = (b.y - a.y) / (b.x - a.x);
  return { slope, intercept: a.y - slope * a.x };
}

/** The least-squares line, plus r, which says how closely the points follow it. Null when every x is the same. */
export function bestLine(points: Point[]): (Line & { r: number }) | null {
  if (points.length < 2) return null;
  const mx = mean(points.map((p) => p.x)), my = mean(points.map((p) => p.y));
  let xx = 0, xy = 0, yy = 0;
  for (const { x, y } of points) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2; }
  if (xx === 0) return null;
  const slope = xy / xx;
  return { slope, intercept: my - slope * mx, r: yy === 0 ? 0 : xy / Math.sqrt(xx * yy) };
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** How far the points are above or below the line, on average. */
export const averageMiss = (points: Point[], line: Line) =>
  (points.length ? mean(points.map((p) => Math.abs(p.y - at(line, p.x)))) : 0);

export type Trend = "positive" | "negative" | "none";
/** A rule of thumb for class discussion, not a test. Below 0.3 the points don't follow a line in any way you'd see. */
export const trendOf = (r: number): Trend => (Math.abs(r) < 0.3 ? "none" : r > 0 ? "positive" : "negative");

/** Counts for two yes/no questions. Rows are the first question. */
export interface TwoWay { yesYes: number; yesNo: number; noYes: number; noNo: number }
export function twoWay<T>(items: T[], row: (t: T) => boolean, column: (t: T) => boolean): TwoWay {
  const t: TwoWay = { yesYes: 0, yesNo: 0, noYes: 0, noNo: 0 };
  for (const i of items) t[row(i) ? (column(i) ? "yesYes" : "yesNo") : column(i) ? "noYes" : "noNo"]++;
  return t;
}

/** Splits [0, n-1] into equal runs and gives the straight line across each. The last value of one piece starts the next. */
export function pieces(values: number[], count: number): { from: number; to: number; slope: number }[] {
  const last = values.length - 1, k = Math.min(count, last);
  if (last < 1) return [];
  const knots = Array.from({ length: k + 1 }, (_, i) => Math.round((i * last) / k));
  return knots.slice(1).map((to, i) => ({ from: knots[i], to, slope: (values[to] - values[knots[i]]) / (to - knots[i]) }));
}

/** How many steps went up, went down or stayed level. */
export function steps(values: number[]): { up: number; down: number; level: number } {
  const s = { up: 0, down: 0, level: 0 };
  for (let i = 1; i < values.length; i++) s[values[i] > values[i - 1] ? "up" : values[i] < values[i - 1] ? "down" : "level"]++;
  return s;
}

const MINUS = "\u2212";
/** Short enough for the board: three figures, no trailing zeros. */
export function tidy(n: number): string {
  if (n === 0 || !Number.isFinite(n)) return "0";
  const a = Math.abs(n), text = a >= 100 ? Math.round(a).toLocaleString("en-US") : String(Number(a.toPrecision(3)));
  return a < 0.0005 ? "0" : (n < 0 ? MINUS : "") + text;
}
export function equation({ slope, intercept }: Line): string {
  const m = tidy(slope), b = tidy(Math.abs(intercept));
  const mx = m === "0" ? "" : m === "1" ? "x" : m === `${MINUS}1` ? `${MINUS}x` : `${m}x`;
  if (b === "0") return `y = ${mx || "0"}`;
  if (!mx) return `y = ${intercept < 0 ? MINUS : ""}${b}`;
  return `y = ${mx} ${intercept < 0 ? MINUS : "+"} ${b}`;
}
/** A, B, ... Z, AA, AB. Points on the board carry letters, never names or nicknames. */
export const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
