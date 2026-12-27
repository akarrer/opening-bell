import { say, type Lang, type Phrase } from "./i18n";
import type { AssetClass, Range } from "./types";

// One way to write numbers in every language, as students see them at school, so columns line up and
// server and browser agree. Only words and dates change with the language.
const LOCALE = "en-US";
/** Every class is in Denver, so every date and time is Mountain Time, whatever the device's own clock is set to. */
export const CLASS_TZ = "America/Denver";
const MINUS = "\u2212";
const DASH = "\u2014";

export const ASSET_LABEL = { stock: "Stock", etf: "ETF", fund: "Mutual fund", crypto: "Crypto" } as const satisfies Record<AssetClass, Phrase>;

const usd = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD" });
const usdWhole = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdCompact = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const usd4 = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const usdTiny = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 12 });
const percent = new Intl.NumberFormat(LOCALE, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent1 = new Intl.NumberFormat(LOCALE, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const percent0 = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 0 });
const shares3 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 3 });
const shares = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 6 });

/** Formats the size, then adds a sign only if something is left after rounding (so never "-$0.00"). */
function signed(n: number, f: (abs: number) => string, plus = false): string {
  if (!Number.isFinite(n)) return DASH;
  const body = f(Math.abs(n));
  if (n === 0 || !/[1-9]/.test(body)) return body;
  return n < 0 ? MINUS + body : plus ? `+${body}` : body;
}

/** 1000000 -> "$10,000.00" */
export const money = (cents: number) => signed(cents / 100, (v) => usd.format(v));
/** Whole dollars under $100,000, then "$1.2M". Keeps $9,980 and $10,020 apart on an axis. */
export const moneyCompact = (cents: number) => signed(cents / 100, (v) => (v < 100_000 ? usdWhole : usdCompact).format(v));
/** USD price. More digits for cheap coins: 0.5432 -> "$0.5432", 0.00001234 -> "$0.00001234". */
export const price = (value: number) =>
  signed(value, (v) => {
    if (v === 0 || v >= 1) return usd.format(v);
    if (v >= 0.01) return usd4.format(v);
    return usdTiny.format(Number(v.toPrecision(4)));
  });
/** Signed: 0.05 -> "+5.00%" */
export const pct = (fraction: number) => signed(fraction, (v) => percent.format(v), true);
/** "went up 5.00%", for sentences, so nobody has to read a minus sign. */
const RANGE_DAYS: Partial<Record<Range, number>> = { "1M": 30, "3M": 91, "1Y": 365, "5Y": 1826 };
/** The first day of prices, when a company is too new to fill the whole range. "Over the past year" would be wrong for it. */
export function newSince(range: Range, points: { t: string }[]): string | null {
  const days = RANGE_DAYS[range];
  if (!days || points.length < 2) return null;
  const covered = (Date.parse(points[points.length - 1].t) - Date.parse(points[0].t)) / 86_400_000;
  return covered < days * 0.85 ? points[0].t : null;
}
export const wentWords = (fraction: number, lang: Lang) =>
  Math.abs(fraction) < 0.00005 ? say(lang, "didn't change")
    : say(lang, fraction > 0 ? "went up {change}" : "went down {change}", { change: percent.format(Math.abs(fraction)) });
/** Unsigned share of a whole: 0.254 -> "25.4%", 0.06 -> "6.0%", so a column lines up. None and all stay "0%" and "100%". */
export const share = (fraction: number) =>
  fraction > 0 && fraction < 0.001 ? "<0.1%" : signed(fraction, (v) => (v === 0 || v >= 0.9995 ? percent0 : percent1).format(v));
/** Every digit there is, for a box someone can edit or a limit they can't go over. */
export const qty = (n: number) => signed(n, (v) => (v > 0 && v < 0.000001 ? "<0.000001" : shares.format(v)));
/** Easier to read: 22.337574 -> "22.338", 0.148716 -> "0.1487". */
export const qtyShort = (n: number) => (Math.abs(n) >= 1 ? signed(n, (v) => shares3.format(v)) : qty(Number(n.toPrecision(4))));

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const dates = (locale: string) => ({
  shortLocal: new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: CLASS_TZ }),
  shortUtc: new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }),
  shortYearLocal: new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: CLASS_TZ }),
  shortYearUtc: new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
  monthYear: new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: CLASS_TZ }),
});
const DATES = { en: dates(LOCALE), es: dates("es-US") };
const time = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone: CLASS_TZ });
const classYear = new Intl.DateTimeFormat(LOCALE, { year: "numeric", timeZone: CLASS_TZ });
const yearOf = (at: Date) => Number(classYear.format(at));
/** "7:30 AM" in every language, in Mountain Time. */
/** The space is one that can't break, so "7:30" and "AM" stay on one line. */
const exchangeDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
/** The market's calendar day, YYYY-MM-DD, as the server counts days. */
export const marketDay = (iso: string) => exchangeDay.format(new Date(iso));

export const clockTime = (at: number | string) => time.format(new Date(at)).replace(/\s/g, "\u00a0");
/** "Jan 2026" */
export const monthYear = (iso: string, lang: Lang) => DATES[lang].monthYear.format(new Date(iso));

/** "Jan 5", with the year when it is not this year. "2026-01-05" is a calendar day and never shifts by time zone. */
export function dateShort(iso: string, lang: Lang = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return DASH;
  const day = DATE_ONLY.test(iso);
  const thisYear = (day ? d.getUTCFullYear() : yearOf(d)) === yearOf(new Date());
  const f = DATES[lang];
  return (thisYear ? (day ? f.shortUtc : f.shortLocal) : day ? f.shortYearUtc : f.shortYearLocal).format(d);
}
/** "Jan 5, 9:30 AM" */
export function dateTime(iso: string, lang: Lang = "en"): string {
  const day = dateShort(iso, lang);
  return DATE_ONLY.test(iso) || day === DASH ? day : `${day}, ${clockTime(iso)}`;
}
/** "just now", "5 minutes ago", "yesterday", then a date after a week. */
export function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return DASH;
  const min = Math.floor((Date.now() - t) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : d < 7 ? `${d} days ago` : dateShort(iso);
}
