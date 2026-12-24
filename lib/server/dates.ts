import { CLASS_TZ } from "@/lib/format";

/** Calendar helpers. A "day" is a plain YYYY-MM-DD string, so days compare with < and >. */
export const MARKET_TZ = "America/New_York";
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formatters = new Map<string, Intl.DateTimeFormat>();

export function dayIn(timeZone: string, ms: number): string {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
    try {
      formatter = new Intl.DateTimeFormat("en-CA", { ...options, timeZone });
    } catch {
      formatter = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: "UTC" });
    }
    formatters.set(timeZone, formatter);
  }
  return formatter.format(ms);
}

/** The class calendar runs on US Eastern time, like the main US exchanges. */
export const marketDay = (ms: number) => dayIn(MARKET_TZ, ms);

/** The day it is where the classes are, which late in the evening is a day behind New York. */
export const classDay = (ms: number) => dayIn(CLASS_TZ, ms);

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(dayMs(day) + n * DAY).toISOString().slice(0, 10);

export function isWeekend(day: string): boolean {
  const weekday = new Date(dayMs(day)).getUTCDay();
  return weekday === 0 || weekday === 6;
}

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

export const iso = (ms: number) => new Date(ms).toISOString();
