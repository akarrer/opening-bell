import { closeOf } from "@/lib/market-hours";
import type { ClassMath, ClassPoint, Holding, HistoryPoint, LeaderboardRow, Portfolio } from "@/lib/types";
import { classPoint, MIN_GROUP } from "@/lib/math-lab";
import { asOf, currentAccounts, freeCash, isTrade, symbolsOf, type Account, type Entry } from "./accounts";
import { addDays, classDay, daysBetween, iso, isWeekend, marketDay } from "./dates";
import { AppError, notFound, pricesDown } from "./errors";
import { pooled, SharedCache } from "./market/cache";
import { indexAtOrBefore, type DailySeries } from "./market/daily";
import type { MarketService, Price } from "./market/service";
import { fromMicros, valueCents } from "./money";
import { ordersFor } from "./orders";
import { runtime } from "./runtime";
import { diversification } from "./stats";

export const BENCHMARK = "SPY";

// ---------- what an account is worth now ----------

export interface Valued { account: Account; totalCents: number; holdings: Holding[]; dayChangeCents: number; stale: boolean; asOf: number | null }

/** Latest prices for everything held, or sold recently enough to count in today's change. */
export async function pricesForAccounts(accounts: Account[], now: number, extra: string[] = []): Promise<Map<string, Price>> {
  const { market } = await runtime();
  const recent = addDays(marketDay(now), -4);
  const symbols = new Set(extra);
  for (const a of accounts) {
    for (const s of a.positions.keys()) symbols.add(s);
    for (const e of a.entries) if (e.day >= recent) symbols.add(e.symbol);
  }
  const prices = await market.pricesFor(symbols);
  await fillSectors(market, prices);
  return prices;
}

/** The day an account's results stopped, or null while its class is still going. */
export const endedOn = (account: Account | undefined, now: number) => (account?.endsOn && account.endsOn < marketDay(now) ? account.endsOn : null);

/** The last day to put on a chart. After 10 PM in Denver New York is already on tomorrow, which only counts once someone has joined or traded on it. */
export function lastDay(accounts: Account[], now: number): string {
  const today = classDay(now), next = marketDay(now);
  return next > today && accounts.some((a) => marketDay(a.createdAt) === next || a.entries.some((e) => e.day === next)) ? next : today;
}

/** The same assets at their closing price on `day`. */
export function closesOn(day: string, latest: Map<string, Price>, series: Map<string, DailySeries>): Map<string, Price> {
  return new Map([...latest].flatMap(([symbol, p]) => {
    const { bars = [], splits = [] } = series.get(symbol) ?? {};
    const i = indexAtOrBefore(bars, day);
    if (i < 0) return [];
    const { t, close } = bars[i];
    const split = splits.find((s) => s.day === bars[i].day);
    const prevClose = i ? (bars[i - 1].close * (split?.denominator ?? 1)) / (split?.numerator ?? 1) : close;
    return [[symbol, { ...p, price: close, prevClose, since: t, asOf: closeOf(t), marketOpen: false, stale: false }] as const];
  }));
}

/**
 * Accounts from one class with the prices to value them at. Once a class has ended, that is what
 * they held on its last day at that day's closing prices, so final results never move.
 */
async function standing(accounts: Account[], now: number, extra: string[] = []): Promise<{ accounts: Account[]; prices: Map<string, Price>; ended: string | null }> {
  const ended = endedOn(accounts[0], now);
  if (!ended) return { accounts, prices: await pricesForAccounts(accounts, now, extra), ended };
  const { market } = await runtime();
  const then = accounts.map((a) => asOf(a, ended));
  const joined = Math.min(...then.map((a) => a.createdAt));
  const [latest, series] = await Promise.all([
    pricesForAccounts(then, Date.parse(`${ended}T20:00:00Z`), extra),
    market.daily(new Set([...symbolsOf(then), ...extra]), addDays(marketDay(joined), -10)),
  ]);
  return { accounts: then, prices: closesOn(ended, latest, series), ended };
}

async function fillSectors(market: MarketService, prices: Map<string, Price>) {
  await pooled([...prices.values()].filter((p) => !p.asset.sectorChecked), 6, async (p) => {
    p.asset = await market.withSector(p.asset);
  });
}

const lastPaid = (entries: Entry[], symbol: string) => entries.findLast((e) => e.symbol === symbol && isTrade(e))?.price ?? 0;

/**
 * Change over the asset's latest trading day: shares held overnight move from yesterday's close,
 * shares bought that day move from what was paid, and shares sold count what they sold for.
 */
function dayChange(account: Account, symbol: string, worthNow: number, price: Price) {
  const today = account.entries.filter((e) => e.symbol === symbol && e.at >= price.since);
  const traded = today.filter(isTrade);
  const overnight = traded.reduce((left, e) => left - e.micros, account.positions.get(symbol)?.micros ?? BigInt(0));
  const before = overnight > BigInt(0) ? valueCents(overnight, price.prevClose) : 0;
  const netSpent = traded.reduce((sum, e) => sum - e.cash, 0);
  const bought = traded.reduce((sum, e) => (e.kind === "buy" ? sum - e.cash : sum), 0);
  const dividends = today.reduce((sum, e) => (e.kind === "dividend" ? sum + e.cash : sum), 0);
  return { cents: worthNow - before - netSpent, base: before + bought, dividends };
}

export function valueAccount(account: Account, prices: Map<string, Price>): Valued {
  let invested = 0, dayChangeCents = 0, stale = false;
  let newest: number | null = null;
  const holdings: Holding[] = [];
  for (const [symbol, position] of account.positions) {
    const p = prices.get(symbol);
    const price = p?.price ?? lastPaid(account.entries, symbol);
    const value = valueCents(position.micros, price);
    const change = p ? dayChange(account, symbol, value, p) : { cents: 0, base: 0, dividends: 0 };
    if (!p || p.stale) stale = true;
    // The last price of a company that is gone says nothing about how new the others are.
    if (p && !p.gone) newest = Math.max(newest ?? 0, p.asOf);
    invested += value;
    dayChangeCents += change.cents + change.dividends;
    holdings.push({
      symbol, name: p?.asset.name ?? symbol, assetClass: p?.asset.assetClass ?? "stock", sector: p?.asset.sector ?? null,
      quantity: fromMicros(position.micros), price, valueCents: value, costCents: position.cost,
      gainCents: value - position.cost, gainPct: position.cost > 0 ? value / position.cost - 1 : 0,
      dayChangeCents: change.cents, dayChangePct: change.base > 0 ? change.cents / change.base : 0, weight: 0,
      ...(p?.gone ? { gone: true } : {}),
    });
  }
  // Positions closed out during the day still moved the total.
  for (const symbol of symbolsOf([account])) {
    const p = prices.get(symbol);
    if (!p || account.positions.has(symbol)) continue;
    const change = dayChange(account, symbol, 0, p);
    dayChangeCents += change.cents + change.dividends;
  }
  const totalCents = account.cashCents + invested;
  for (const h of holdings) h.weight = totalCents > 0 ? h.valueCents / totalCents : 0;
  holdings.sort((a, b) => b.valueCents - a.valueCents);
  return { account, totalCents, holdings, dayChangeCents, stale, asOf: newest };
}

export const gainOf = (v: Valued) => v.totalCents / v.account.startingCents - 1;

async function toPortfolio(v: Valued, now: number, ended: string | null): Promise<Portfolio> {
  const { account, totalCents, holdings, dayChangeCents } = v;
  const before = totalCents - dayChangeCents;
  return {
    totalCents, cashCents: account.cashCents, buyingPowerCents: freeCash(account), investedCents: totalCents - account.cashCents,
    startingCents: account.startingCents, gainCents: totalCents - account.startingCents, gainPct: gainOf(v),
    dayChangeCents, dayChangePct: before > 0 ? dayChangeCents / before : 0,
    dividendsCents: account.entries.reduce((sum, e) => (e.kind === "dividend" ? sum + e.cash : sum), 0),
    holdings, pendingOrders: ended ? [] : await ordersFor(account.id, { pendingOnly: true }), endedOn: ended,
    pricesAsOf: iso(v.asOf ?? (ended ? Date.parse(`${ended}T20:00:00Z`) : now)), pricesStale: v.stale,
  };
}

/** The caller must already have checked that the viewer may see this account. */
export async function portfolioOf(account: Account): Promise<Portfolio> {
  const { now } = await runtime();
  const { accounts, prices, ended } = await standing([account], now());
  return toPortfolio(valueAccount(accounts[0], prices), now(), ended);
}

export async function studentPortfolio(studentId: string): Promise<Portfolio> {
  const [account] = await currentAccounts({ studentId });
  if (!account) throw notFound("account");
  return portfolioOf(account);
}

// ---------- what it was worth on each day ----------

/**
 * Replays the ledger over daily closes. `days` must be in order. Markets with different
 * calendars line up by carrying the last close forward.
 */
export function replay(account: Account, days: string[], series: Map<string, DailySeries>): number[] {
  const entries = [...account.entries].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at));
  const held = new Map<string, bigint>();
  const paid = new Map<string, number>();
  let cash = account.startingCents;
  let next = 0;
  return days.map((day) => {
    for (; next < entries.length && entries[next].day <= day; next++) {
      const e = entries[next];
      cash += e.cash;
      held.set(e.symbol, (held.get(e.symbol) ?? BigInt(0)) + e.micros);
      if (isTrade(e) && e.price !== null) paid.set(e.symbol, e.price);
    }
    let total = cash;
    for (const [symbol, micros] of held) {
      if (micros <= BigInt(0)) continue;
      const bars = series.get(symbol)?.bars ?? [];
      const i = indexAtOrBefore(bars, day);
      total += valueCents(micros, i >= 0 ? bars[i].close : paid.get(symbol) ?? 0);
    }
    return total;
  });
}

/** What $1 in the benchmark grew to since `joined`, with dividends put back in. */
export function benchmarkGrowth(spy: DailySeries, joined: string, today: string, livePrice: number): (day: string) => number {
  const closeOn = (day: string) => {
    if (day >= today) return livePrice;
    const i = indexAtOrBefore(spy.bars, day);
    return i >= 0 ? spy.bars[i].close : spy.bars[0]?.close ?? livePrice;
  };
  const start = closeOn(joined);
  return (day) => spy.dividends.reduce(
    (growth, d) => (d.day > joined && d.day <= day ? growth * (1 + d.amount / closeOn(d.day)) : growth), closeOn(day) / start);
}

/** Days to plot: every US market day since `from`, plus the first day, today, and weekends when asked. */
export function calendar(spy: DailySeries, from: string, today: string, weekends: boolean): string[] {
  const open = new Set(spy.bars.map((b) => b.day));
  return daysBetween(from, today).filter((d) => d === from || d === today || open.has(d) || (weekends && isWeekend(d)));
}

/** The caller must already have checked that the viewer may see this account. */
export async function historyOf(whole: Account, prices?: Map<string, Price>): Promise<HistoryPoint[]> {
  const { market, now } = await runtime();
  const ended = endedOn(whole, now());
  const today = ended ?? lastDay([whole], now());
  const account = ended ? asOf(whole, ended) : whole;
  const joined = marketDay(account.createdAt);
  const symbols = new Set([...symbolsOf([account]), BENCHMARK]);
  const [series, latest] = await Promise.all([
    market.daily(symbols, addDays(joined, -10)),
    prices?.has(BENCHMARK) ? prices : standing([account], now(), [BENCHMARK]).then((s) => s.prices),
  ]);
  const spy = series.get(BENCHMARK);
  const spyNow = latest.get(BENCHMARK)?.price;
  if (!spy || !spyNow) throw pricesDown();
  const hasCrypto = [...symbolsOf([account])].some((s) => series.get(s)?.assetClass === "crypto");
  const days = calendar(spy, joined, today, hasCrypto);
  const values = replay(account, days, series);
  values[values.length - 1] = valueAccount(account, latest).totalCents;
  const growth = benchmarkGrowth(spy, joined, today, spyNow);
  return days.map((date, i) => ({ date, valueCents: values[i], benchmarkCents: Math.round(account.startingCents * growth(date)) }));
}

export async function studentHistory(studentId: string): Promise<HistoryPoint[]> {
  const [account] = await currentAccounts({ studentId });
  if (!account) throw notFound("account");
  return historyOf(account);
}

// ---------- class ranking ----------

const rankings = globalThis as typeof globalThis & { __openingBellRanks?: SharedCache<{ id: string; alias: string; gainPct: number; rank: number }[]> };
const RANK_TTL = 15_000;

/** Ranks by the percent students see (two decimals), so people showing the same gain share a place. */
export function rankByGain<R extends { alias: string; gainPct: number }>(rows: R[]): (R & { rank: number })[] {
  const seen = rows.map((r) => ({ ...r, gainPct: Math.round(r.gainPct * 10_000) / 10_000 + 0 }))
    .sort((a, b) => b.gainPct - a.gainPct || (a.alias < b.alias ? -1 : 1));
  return seen.map((r) => ({ ...r, rank: 1 + seen.filter((o) => o.gainPct > r.gainPct).length }));
}

/** Aliases only: nothing here can reveal a classmate's name or id. */
export async function leaderboard(studentId: string): Promise<LeaderboardRow[]> {
  const { db, now } = await runtime();
  const [section] = await db.query(
    "SELECT c.id, c.show_leaderboard FROM sections c JOIN students s ON s.section_id = c.id WHERE s.id = $1", [studentId]);
  if (!section?.show_leaderboard) throw new AppError(403, "leaderboard_off", "Your teacher has turned off the class ranking.");
  const cache = (rankings.__openingBellRanks ??= new SharedCache(() => Date.now(), 500));
  const sectionId = section.id as string;
  // Someone who just joined should see themselves right away.
  if (cache.peek(sectionId)?.every((r) => r.id !== studentId)) cache.delete(sectionId);
  const rows = await cache.get(sectionId, RANK_TTL, async () => {
    const { accounts, prices } = await standing(await currentAccounts({ classOf: studentId }), now());
    return rankByGain(accounts.map((a) => ({ id: a.id, alias: a.alias, gainPct: gainOf(valueAccount(a, prices)) })));
  });
  return rows.map((r) => ({ rank: r.rank, alias: r.alias, gainPct: r.gainPct, isMe: r.id === studentId }));
}
/** Drops what is remembered about a class after a student or class is moved or deleted. */
export const forgetClass = (sectionId: string) => { rankings.__openingBellRanks?.delete(sectionId); classData.__openingBellMath?.delete(sectionId); };

const classData = globalThis as typeof globalThis & { __openingBellMath?: SharedCache<{ id: string; point: ClassPoint }[]> };
/** The class as a data set for the Math page. Letters match the teacher's board, because both sort by id. The ids stay here. */
export async function classMath(studentId: string): Promise<ClassMath> {
  const { db, now } = await runtime();
  const [section] = await db.query(
    "SELECT c.id, c.share_math FROM sections c JOIN students s ON s.section_id = c.id WHERE s.id = $1", [studentId]);
  if (!section?.share_math) return { state: "off" };
  const cache = (classData.__openingBellMath ??= new SharedCache(() => Date.now(), 500));
  const rows = await cache.get(section.id as string, RANK_TTL, async () => {
    const { accounts, prices } = await standing((await currentAccounts({ classOf: studentId })).filter((a) => a.entries.some(isTrade)), now());
    return accounts.sort((a, b) => (a.id < b.id ? -1 : 1)).map((a) => {
      const { holdings, totalCents } = valueAccount(a, prices);
      return { id: a.id, point: classPoint({
        holdingsCount: holdings.length, tradeCount: a.entries.filter(isTrade).length, diversification: diversification(holdings),
        topHolding: holdings[0] ?? null, cashPct: totalCents > 0 ? a.cashCents / totalCents : 0, owns: holdings.map((h) => h.assetClass),
      }) };
    });
  });
  if (rows.length < MIN_GROUP) return { state: "few" };
  const me = rows.findIndex((r) => r.id === studentId);
  return { state: "ready", points: rows.map((r) => r.point), me: me < 0 ? null : me };
}
