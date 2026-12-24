import { CLASS_TZ, clockTime } from "./format";
import type { Lang } from "./i18n";

// When the U.S. stock market opens and closes, as real moments. Shown in Mountain Time, where the classes are.
// For display only, on the server too. The server decides when an order fills, using the live feed.
const NY = "America/New_York";
const DAY = 86_400_000;
const FULL_DAY = 6.5 * 3_600_000;

const wallClock = (timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
  });
  return (ms: number) => {
    const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
    return { y: p.year, m: p.month, d: p.day, hour: p.hour, minute: p.minute };
  };
};
const inNewYork = wallClock(NY), inClass = wallClock(CLASS_TZ);

/** The moment a New York wall time happens. `d` may run past the end of the month. */
function newYork(y: number, m: number, d: number, hour: number, minute: number): number {
  const wall = Date.UTC(y, m - 1, d, hour, minute);
  const seen = inNewYork(wall);
  return wall + (wall - Date.UTC(seen.y, seen.m - 1, seen.d, seen.hour, seen.minute));
}

const key = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
/** The nth weekday (0 = Sunday) of a month. n = -1 means the last one. */
function nth(y: number, m: number, weekday: number, n: number): number {
  if (n < 0) {
    const last = new Date(utc(y, m + 1, 0));
    return last.getTime() - ((last.getUTCDay() - weekday + 7) % 7) * DAY;
  }
  const first = new Date(utc(y, m, 1));
  return first.getTime() + (((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7) * DAY;
}
function easter(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return utc(y, Math.floor(n / 31), (n % 31) + 1);
}
/** A holiday on Saturday is kept on Friday, and one on Sunday is kept on Monday. */
function observed(ms: number): number {
  const day = new Date(ms).getUTCDay();
  return day === 6 ? ms - DAY : day === 0 ? ms + DAY : ms;
}
function closedDays(y: number): Set<string> {
  const days = [
    nth(y, 1, 1, 3), nth(y, 2, 1, 3), easter(y) - 2 * DAY, nth(y, 5, 1, -1),
    observed(utc(y, 6, 19)), observed(utc(y, 7, 4)), nth(y, 9, 1, 1), nth(y, 11, 4, 4), observed(utc(y, 12, 25)),
  ];
  // The exception: New Year's Day on a Saturday isn't made up on the Friday before.
  if (new Date(utc(y, 1, 1)).getUTCDay() !== 6) days.push(observed(utc(y, 1, 1)));
  return new Set(days.map(key));
}
/** Days that end at 1:00 PM in New York: before July 4, after Thanksgiving, and Christmas Eve. */
function shortDays(y: number): Set<string> {
  return new Set([utc(y, 7, 3), nth(y, 11, 4, 4) + DAY, utc(y, 12, 24)].map(key));
}

export interface Session { opens: number; closes: number }
/** The session on a New York calendar day, or null if the market is closed all day. */
export function sessionOn(y: number, m: number, d: number): Session | null {
  const date = new Date(utc(y, m, d));
  const weekday = date.getUTCDay(), year = date.getUTCFullYear(), id = key(date.getTime());
  if (weekday === 0 || weekday === 6 || closedDays(year).has(id)) return null;
  return { opens: newYork(y, m, d, 9, 30), closes: newYork(y, m, d, shortDays(year).has(id) ? 13 : 16, 0) };
}

/** When the session that began at `start` closed. Some days end early, so it isn't always the same number of hours later. */
export function closeOf(start: number): number {
  const { y, m, d } = inNewYork(start);
  return sessionOn(y, m, d)?.closes ?? start + FULL_DAY;
}

export interface MarketStatus { open: boolean; opens: number; closes: number }
/** The session going on now, or the next one if the market is closed. */
export function marketStatus(now: number): MarketStatus {
  const { y, m, d } = inNewYork(now);
  for (let i = 0; i < 12; i++) {
    const s = sessionOn(y, m, d + i);
    if (s && now < s.closes) return { open: now >= s.opens, ...s };
  }
  throw new Error("No market session in the next 12 days");
}

/** Some days before a holiday end three hours early. */
export const closesEarly = (s: Session): boolean => s.closes - s.opens < FULL_DAY;
/** When this day would close if it were a normal one. */
export const usualClose = (s: Session): number => s.opens + FULL_DAY;

const weekday = { en: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: CLASS_TZ }), es: new Intl.DateTimeFormat("es-US", { weekday: "long", timeZone: CLASS_TZ }) };
/** The calendar day in Mountain Time, as a number that goes up by one each day. */
const classDay = (ms: number) => { const { y, m, d } = inClass(ms); return utc(y, m, d) / DAY; };

/** Whether US stocks have traded yet today, by the Mountain Time calendar. */
export function tradedToday(now: number): boolean {
  const { y, m, d } = inNewYork(now);
  // Late at night in Denver it's already tomorrow in New York, so look at yesterday's session there too.
  return [d, d - 1].some((day) => { const s = sessionOn(y, m, day); return s !== null && s.opens <= now && classDay(s.opens) === classDay(now); });
}

/** Whether two moments fall on the same Mountain Time day. */
export const isToday = (ms: number, now: number): boolean => classDay(ms) === classDay(now);

/** "today", "tomorrow" or "Monday", as the person reading it would say. */
export function dayWord(ms: number, now: number, lang: Lang): string {
  const days = classDay(ms) - classDay(now);
  if (lang === "es") return days === 0 ? "hoy" : days === 1 ? "mañana" : `el ${weekday.es.format(ms)}`;
  return days === 0 ? "today" : days === 1 ? "tomorrow" : weekday.en.format(ms);
}
/** The word before a time. Spanish says "a la 1:00" but "a las 2:00". */
export const atWord = (ms: number, lang: Lang) => (lang === "en" ? "at" : inClass(ms).hour % 12 === 1 ? "a la" : "a las");
/** "at 11:00 AM", "a la 1:00 PM" */
export const atTime = (ms: number, lang: Lang) => `${atWord(ms, lang)} ${clockTime(ms)}`;
/** "Monday at 7:30 AM", "el lunes a las 7:30 AM" */
export const whenWords = (ms: number, now: number, lang: Lang) => `${dayWord(ms, now, lang)} ${atTime(ms, lang)}`;
