import type { Analytics, ClassResult, DateRange, FlagId, StudentRow } from "@/lib/types";
import { quantile } from "@/lib/quantile";
import { asOf, currentAccounts, isTrade, symbolsOf, type Account, type Entry } from "./accounts";
import { studentName } from "./names";
import { addDays, DAY, daysBetween, iso, marketDay } from "./dates";
import { notFound } from "./errors";
import type { DailySeries } from "./market/daily";
import type { Price } from "./market/service";
import { runtime } from "./runtime";
import { diversification, maxDrawdown, mean, returnBuckets, summarize, volatility } from "./stats";
import { BENCHMARK, benchmarkGrowth, calendar, closesOn, endedOn, gainOf, lastDay, pricesForAccounts, replay, valueAccount, type Valued } from "./valuation";

const FLAGS: FlagId[] = ["big_loss", "not_started", "inactive", "concentrated", "high_turnover", "mostly_cash"];

/** One student with everything the reports need. `values` lines up with the shared calendar. */
export interface Measured {
  row: StudentRow; valued: Valued; hasTraded: boolean;
  /** Trades made on the days covered. */ trades: Entry[];
  firstDay: number; values: number[];
  /** What the account was worth just before the first day covered. */ baseCents: number;
  /** What $1 in the S&P 500 grew to since that same moment. */ growth: ((day: string) => number) | null;
}
export interface Measurement { students: Measured[]; days: string[]; range: Analytics["range"]; prices: Map<string, Price> }

/** Loads prices and history once per symbol, then works every student out from memory. */
export async function measure(everyone: Account[], wanted?: DateRange): Promise<Measurement> {
  const { market, now } = await runtime();
  // The accounts share one class, or are all in classes still going. A class that has ended stops the clock on its last day.
  const ended = endedOn(everyone[0], now());
  const today = ended ?? lastDay(everyone, now());
  const to = wanted && wanted.to < today ? wanted.to : today;
  const past = ended !== null || to < today;
  // Looking back: only students who had joined by then, with what they held then.
  const accounts = past ? everyone.filter((a) => marketDay(a.createdAt) <= to).map((a) => asOf(a, to)) : everyone;
  const at = past ? Date.parse(`${addDays(to, 1)}T05:00:00Z`) : now();
  const first = everyone.reduce((d, a) => { const j = marketDay(a.createdAt); return j < d ? j : d; }, today);
  const earliest = accounts.reduce((d, a) => { const j = marketDay(a.createdAt); return j < d ? j : d; }, today);
  const start = !wanted || wanted.from < earliest ? earliest : wanted.from;
  const from = start < to ? start : to;
  const [latest, series] = await Promise.all([
    pricesForAccounts(accounts, now(), [BENCHMARK]),
    market.daily(new Set([...symbolsOf(accounts), BENCHMARK]), addDays(earliest, -10)),
  ]);
  const spy = series.get(BENCHMARK);
  const prices = past ? closesOn(to, latest, series) : latest;
  const days = spy ? calendar(spy, from, to, false) : [to];
  const range = { from, to, custom: wanted !== undefined, first, today, ended: ended !== null };
  const students = accounts.map((a) => measureOne(a, prices, series, days, range, at));
  return { students, days, range, prices };
}

function measureOne(account: Account, prices: Map<string, Price>, series: Map<string, DailySeries>, days: string[], range: Analytics["range"], now: number): Measured {
  const valued = valueAccount(account, prices);
  const trades = account.entries.filter(isTrade);
  const hasTraded = trades.length > 0;
  const joined = marketDay(account.createdAt);
  const inRange = trades.filter((e) => e.day >= range.from);
  const firstDay = Math.max(0, days.findIndex((d) => d >= joined));
  // Returns count from the close before the first day, or from the starting money for anyone who joined later.
  const before = addDays(range.from, -1);
  const baseCents = joined <= before ? replay(account, [before], series)[0] : account.startingCents;
  const gainPct = baseCents > 0 ? valued.totalCents / baseCents - 1 : 0;
  const values = hasTraded ? replay(account, days.slice(firstDay), series) : [];
  if (values.length) values[values.length - 1] = valued.totalCents;

  const { totalCents, holdings } = valued;
  const top = holdings[0];
  const cashPct = totalCents > 0 ? account.cashCents / totalCents : 0;
  const lastTrade = trades.reduce((latest, e) => Math.max(latest, e.at), 0);
  const flags: FlagId[] = [];
  if (gainOf(valued) < -0.15) flags.push("big_loss");
  if (!hasTraded && !account.pending.length) flags.push("not_started");
  // Buying and holding is a plan, so a quiet student only stands out while most of the money still sits in cash.
  if (hasTraded && !account.pending.length && now - lastTrade > 14 * DAY && cashPct > 0.5) flags.push("inactive");
  if (holdings.some((h) => (h.assetClass === "stock" || h.assetClass === "crypto") && h.weight > 0.5)) flags.push("concentrated");
  // "Quiet lately" and "Trades a lot" would contradict each other, so the quiet one wins.
  const recent = trades.filter((e) => now - e.at <= 30 * DAY).length, weeks = Math.max(1, (now - account.createdAt) / (7 * DAY));
  if (!flags.includes("inactive") && (recent > 10 || (trades.length > 10 && trades.length / weeks >= 3))) flags.push("high_turnover");
  // Someone who sells and buys all day is often in cash at closing time, and "Quiet lately" already covers cash. One reason is enough.
  if (hasTraded && cashPct > 0.8 && !flags.includes("high_turnover") && !flags.includes("inactive")) flags.push("mostly_cash");

  const spy = series.get(BENCHMARK);
  const spyNow = prices.get(BENCHMARK)?.price;
  const growth = spy && spyNow ? benchmarkGrowth(spy, joined <= before ? before : joined, range.to, spyNow) : null;
  return {
    valued, hasTraded, trades: inRange, firstDay, values, baseCents, growth,
    row: {
      id: account.id, name: studentName(account.id, account.nameEnc), alias: account.alias,
      sectionId: account.sectionId, sectionName: account.sectionName,
      totalCents, gainPct, cashPct, holdingsCount: holdings.length, tradeCount: inRange.length,
      diversification: diversification(holdings), topHolding: top ? { symbol: top.symbol, weight: top.weight } : null,
      volatility: volatility(values), maxDrawdown: maxDrawdown(values),
      lastTradeAt: lastTrade ? iso(lastTrade) : null, flags,
      owns: [...new Set(holdings.map((h) => h.assetClass))],
      beatBenchmark: hasTraded && growth ? gainPct > growth(range.to) - 1 : null,
    },
  };
}

/**
 * Class results cover students who have traded; someone who never started has a 0% return that
 * would only blur the picture. Counts, totals, allocation and flags cover everyone.
 */
export function summarizeClass(scope: Analytics["scope"], m: Measurement, sections: { id: string; name: string }[], now: number): Analytics {
  const everyone = m.students;
  const traders = everyone.filter((s) => s.hasTraded);
  const returns = traders.map((s) => s.row.gainPct);
  const benchmarks = traders.flatMap((s) => (s.growth ? [s.growth(m.range.to) - 1] : []));
  const total = sum(everyone, (s) => s.row.totalCents);
  const trades = everyone.flatMap((s) => s.trades);
  const weekAgo = (m.range.ended ? Date.parse(`${addDays(m.range.to, 1)}T05:00:00Z`) : now) - 7 * DAY;

  return {
    scope,
    range: m.range,
    studentCount: everyone.length,
    tradedCount: traders.length,
    waitingCount: everyone.filter((s) => s.valued.account.pending.length > 0).length,
    activeThisWeek: everyone.filter((s) => s.valued.account.entries.some((e) => isTrade(e) && e.at >= weekAgo)).length,
    tradeCount: trades.length,
    totalValueCents: total,
    returns: summarize(returns),
    benchmarkReturn: benchmarks.length ? mean(benchmarks) : null,
    beatBenchmarkCount: traders.filter((s) => s.row.beatBenchmark).length,
    returnBuckets: returnBuckets(returns),
    medianHistory: medianHistory(traders, m.days),
    ...breakdown(everyone, m.prices, total),
    tradesByDay: tradesByDay(trades, m.range),
    diversificationVsReturn: traders.filter((s) => s.row.holdingsCount > 0).map(({ row }) => ({
      studentId: row.id, alias: row.alias, sectionId: row.sectionId, diversification: row.diversification, gainPct: row.gainPct,
    })),
    flags: FLAGS.map((id) => ({ id, count: everyone.filter((s) => s.row.flags.includes(id)).length })),
    sections: scope.kind === "section" ? [] : sections.map(({ id, name }) => {
      const inside = everyone.filter((s) => s.row.sectionId === id);
      const active = inside.filter((s) => s.hasTraded);
      const invested = inside.filter((s) => s.row.holdingsCount > 0);
      return {
        id, name, studentCount: inside.length, participation: inside.length ? active.length / inside.length : 0,
        returns: summarize(active.map((s) => s.row.gainPct)),
        avgTrades: inside.length ? sum(inside, (s) => s.row.tradeCount) / inside.length : 0,
        avgDiversification: invested.length ? sum(invested, (s) => s.row.diversification) / invested.length : 0,
        history: medianHistory(active, m.days).map(({ date, median }) => ({ date, median })),
      };
    }),
    students: everyone.map((s) => s.row),
  };
}

const sum = <T,>(items: T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0);

/** Returns as fractions. Each day covers the traders who had joined by then. */
function medianHistory(traders: Measured[], days: string[]): Analytics["medianHistory"] {
  return days.flatMap((date, i) => {
    const here = traders.filter((s) => i >= s.firstDay);
    if (!here.length) return [];
    const r = here.map((s) => s.values[i - s.firstDay] / s.baseCents - 1).sort((a, b) => a - b);
    const growth = here.flatMap((s) => (s.growth ? [s.growth(date) - 1] : []));
    return [{ date, median: quantile(r, 0.5), q1: quantile(r, 0.25), q3: quantile(r, 0.75), benchmark: growth.length ? mean(growth) : 0 }];
  });
}

function breakdown(students: Measured[], prices: Map<string, Price>, total: number): Pick<Analytics, "allocation" | "sectors" | "topHoldings"> {
  const classes = new Map<Analytics["allocation"][number]["key"], number>([["stock", 0], ["etf", 0], ["fund", 0], ["crypto", 0], ["cash", 0]]);
  const sectors = new Map<string, number>();
  const symbols = new Map<string, Analytics["topHoldings"][number]>();
  const add = <K,>(map: Map<K, number>, key: K, cents: number) => map.set(key, (map.get(key) ?? 0) + cents);
  for (const { valued } of students) {
    add(classes, "cash", valued.account.cashCents);
    for (const h of valued.holdings) {
      add(classes, h.assetClass, h.valueCents);
      add(sectors, h.assetClass === "stock" ? h.sector ?? "Other" : h.assetClass === "crypto" ? "Crypto" : "ETFs and funds", h.valueCents);
      const row = symbols.get(h.symbol) ?? { symbol: h.symbol, name: prices.get(h.symbol)?.asset.name ?? h.name, assetClass: h.assetClass, holders: 0, valueCents: 0 };
      symbols.set(h.symbol, { ...row, holders: row.holders + 1, valueCents: row.valueCents + h.valueCents });
    }
  }
  const invested = [...sectors.values()].reduce((a, b) => a + b, 0);
  const weight = (cents: number, of: number) => (of > 0 ? cents / of : 0);
  return {
    allocation: [...classes].map(([key, valueCents]) => ({ key, valueCents, weight: weight(valueCents, total) })),
    sectors: [...sectors].map(([sector, valueCents]) => ({ sector, valueCents, weight: weight(valueCents, invested) }))
      .sort((a, b) => b.valueCents - a.valueCents),
    topHoldings: [...symbols.values()].sort((a, b) => b.holders - a.holders || b.valueCents - a.valueCents).slice(0, 15),
  };
}

/** One row per weekday (and any weekend day with trades), from the first day covered (or the first trade ever) to the last. */
function tradesByDay(trades: { day: string; kind: string }[], range: Analytics["range"]): Analytics["tradesByDay"] {
  if (!trades.length) return [];
  const counts = new Map<string, { buys: number; sells: number }>();
  for (const t of trades) {
    const row = counts.get(t.day) ?? { buys: 0, sells: 0 };
    if (t.kind === "buy") row.buys++; else row.sells++;
    counts.set(t.day, row);
  }
  const first = [...counts.keys()].reduce((a, b) => (a < b ? a : b));
  return daysBetween(range.custom ? range.from : first, range.to)
    .filter((d) => counts.has(d) || ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()))
    .map((date) => ({ date, ...(counts.get(date) ?? { buys: 0, sells: 0 }) }));
}

export async function sectionAnalytics(teacherId: string, sectionId: string, range?: DateRange): Promise<Analytics> {
  const { db, now } = await runtime();
  const [section] = await db.query<{ id: string; name: string }>("SELECT id, name FROM sections WHERE id = $1 AND teacher_id = $2", [sectionId, teacherId]);
  if (!section) throw notFound("class");
  const m = await measure(await currentAccounts({ teacherId, sectionId }), range);
  return summarizeClass({ kind: "section", id: section.id, name: section.name }, m, [section], now());
}

export async function overallAnalytics(teacherId: string, range?: DateRange): Promise<Analytics> {
  const { db, now } = await runtime();
  const sections = await db.query<{ id: string; name: string }>(
    "SELECT id, name FROM sections WHERE teacher_id = $1 AND NOT archived ORDER BY created_at, id", [teacherId]);
  const m = await measure(await currentAccounts({ teacherId, allActive: true }), range);
  return summarizeClass({ kind: "all", id: null, name: "All classes" }, m, sections, now());
}

/** Every class the teacher has had, archived ones too, each over its own days. */
export async function classResults(teacherId: string): Promise<ClassResult[]> {
  const { db } = await runtime();
  const sections = await db.query<{ id: string; name: string }>("SELECT id, name FROM sections WHERE teacher_id = $1 ORDER BY created_at, id", [teacherId]);
  const accounts = Map.groupBy(await currentAccounts({ teacherId, allEver: true }), (a) => a.sectionId);
  const results: ClassResult[] = [];
  for (const { id, name } of sections) {
    const inside = accounts.get(id);
    if (!inside) continue;
    const { students, range } = await measure(inside);
    const traders = students.filter((s) => s.hasTraded);
    const benchmarks = traders.flatMap((s) => (s.growth ? [s.growth(range.to) - 1] : []));
    results.push({
      id, name, from: range.first, to: range.to, ended: range.ended, studentCount: students.length, tradedCount: traders.length,
      returns: summarize(traders.map((s) => s.row.gainPct)), benchmarkReturn: benchmarks.length ? mean(benchmarks) : null,
      beatBenchmarkCount: traders.filter((s) => s.row.beatBenchmark).length,
      avgTrades: students.length ? sum(students, (s) => s.row.tradeCount) / students.length : 0,
    });
  }
  return results;
}
