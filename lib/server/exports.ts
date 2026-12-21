import type { StudentRow } from "@/lib/types";
import { currentAccounts, type Account } from "./accounts";
import { measure } from "./analytics";
import { audit } from "./audit";
import { dayIn, iso, marketDay } from "./dates";
import { CLASS_TZ, clockTime } from "@/lib/format";
import { notFound } from "./errors";
import { fromMicros } from "./money";
import { studentName } from "./names";
import { ordersFor } from "./orders";
import { readPreferences } from "./preferences";
import { runtime } from "./runtime";
import { getSection } from "./sections";
import { historyOf, portfolioOf } from "./valuation";

/** Text that starts like a formula gets a leading apostrophe, so a spreadsheet won't run it. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const safe = /^\s*[=+\-@|%＝＋－＠]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const percent = (fraction: number | null | undefined) => (fraction == null ? null : Number((fraction * 100).toFixed(2)));
type Column = [header: string, value: (r: StudentRow) => string | number | null];
const COLUMNS: Column[] = [
  ["Alias", (r) => r.alias], ["Class", (r) => r.sectionName], ["Total value ($)", (r) => r.totalCents / 100],
  ["Return (%)", (r) => percent(r.gainPct)], ["Cash (%)", (r) => percent(r.cashPct)],
  ["Holdings", (r) => r.holdingsCount], ["Trades", (r) => r.tradeCount], ["Diversification (0-100)", (r) => r.diversification],
  ["Top holding", (r) => r.topHolding?.symbol ?? null], ["Top holding (%)", (r) => percent(r.topHolding?.weight)],
  ["Yearly volatility (%)", (r) => percent(r.volatility)], ["Biggest drop (%)", (r) => percent(r.maxDrawdown)],
  ["Last trade (Mountain Time)", (r) => (r.lastTradeAt ? `${dayIn(CLASS_TZ, Date.parse(r.lastTradeAt))} ${clockTime(r.lastTradeAt)}` : null)], ["Flags", (r) => r.flags.join("; ")],
];

async function toCsv(accounts: Account[], identified: boolean): Promise<string> {
  const { students } = await measure(accounts);
  const columns: Column[] = identified ? [["Name", (r) => r.name], ...COLUMNS] : COLUMNS;
  const lines = [columns.map(([header]) => csvCell(header)), ...students.map(({ row }) => columns.map(([, value]) => csvCell(value(row))))];
  return "\uFEFF" + lines.map((l) => l.join(",")).join("\r\n") + "\r\n"; // the mark tells Excel it is UTF-8
}

/** One section, or every active section when `sectionId` is null. Aliases only unless `identified`. */
export async function exportCsv(teacherId: string, sectionId: string | null, identified: boolean): Promise<{ label: string; csv: string }> {
  const { db } = await runtime();
  const label = sectionId ? (await getSection(teacherId, sectionId)).name : "all classes";
  const accounts = await currentAccounts(sectionId ? { teacherId, sectionId } : { teacherId, allActive: true });
  if (identified) {
    await audit(db, { teacherId, action: "export.identified", detail: `Downloaded ${label} with names (${accounts.length} students)` });
  }
  return { label, csv: await toCsv(accounts, identified) };
}

/** Everything held about one student, for a parent's or student's request to see their record. */
export async function exportStudent(teacherId: string, studentId: string): Promise<object> {
  const { db, now } = await runtime();
  const [account] = await currentAccounts({ teacherId, studentId });
  if (!account) throw notFound("student");
  await audit(db, { teacherId, studentId, action: "student.export", detail: `Downloaded ${account.alias}'s full record` });
  const [[student], watching, sessions, log, { students }, portfolio, orders, dailyValues] = await Promise.all([
    db.query("SELECT preferences FROM students WHERE id = $1", [studentId]),
    db.query("SELECT symbol, added_at FROM watchlist WHERE student_id = $1 ORDER BY added_at", [studentId]),
    db.query("SELECT created_at, expires_at FROM sessions WHERE student_id = $1 ORDER BY created_at", [studentId]),
    db.query("SELECT at, action, detail FROM audit_log WHERE student_id = $1 ORDER BY at, id", [studentId]),
    measure([account]), portfolioOf(account), ordersFor(studentId, { limit: 100_000 }), historyOf(account).catch(() => []),
  ]);
  return {
    exportedAt: iso(now()),
    note: "This is everything Opening Bell keeps about this student. The PIN is stored only as a one-way hash, so it can't be shown. All money is pretend.",
    student: {
      id: account.id, name: studentName(account.id, account.nameEnc), alias: account.alias, class: account.sectionName,
      joinedAt: iso(account.createdAt), preferences: readPreferences(student?.preferences),
    },
    summary: students[0].row, portfolio, orders,
    ledger: account.entries.map((e) => ({
      at: iso(e.at), kind: e.kind, symbol: e.symbol, quantityChange: fromMicros(e.micros), cashChangeCents: e.cash,
      costBasisChangeCents: e.cost, price: e.price,
    })),
    dailyValues, watchlist: watching, sessions, recordActivity: log,
  };
}

export const exportName = (label: string, now: number, extension: string) =>
  `opening-bell-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "class"}-${marketDay(now)}.${extension}`;
