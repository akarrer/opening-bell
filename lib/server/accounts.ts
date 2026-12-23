import type { AssetClass, Side } from "@/lib/types";
import { wholeSharesOnly } from "@/lib/whole-shares";
import type { Queryable, Row } from "./db";
import { iso, marketDay } from "./dates";
import { indexAtOrBefore, pendingFill, type DailySeries } from "./market/daily";
import {
  costCents, costPortion, dividendCents, maxBig, minBig, proceedsCents, sharesFor, sharesWorth, splitDelta, wholeDown, wholeUp,
} from "./money";
import { pooled } from "./market/cache";
import { runtime } from "./runtime";

/**
 * A student's money. The ledger is the truth; cash and holdings are sums of it. Anything that
 * changes an account runs inside withLockedAccount, so two requests can never spend the same cash.
 */
export interface Entry {
  kind: "buy" | "sell" | "dividend" | "split";
  symbol: string; micros: bigint; cash: number; cost: number; price: number | null; at: number; day: string; key: string;
}
export interface Pending {
  id: string; symbol: string; side: Side; assetClass: AssetClass;
  requestedCents: number | null; requestedMicros: bigint | null; sellAll: boolean;
  reservedCents: number; reservedMicros: bigint; placedAt: number; fillFrom: number;
}
export interface Position { micros: bigint; cost: number }
export interface Account {
  id: string; sectionId: string; sectionName: string; alias: string; nameEnc: string;
  startingCents: number; cashCents: number; createdAt: number;
  /** The last day that counts, once the class is archived. */ endsOn: string | null;
  entries: Entry[]; pending: Pending[]; positions: Map<string, Position>;
}

const ZERO = BigInt(0);
const ms = (v: unknown) => new Date(v as string).getTime();
const big = (v: unknown) => BigInt(v as string);
const bigOrNull = (v: unknown) => (v === null ? null : big(v));
const numOrNull = (v: unknown) => (v === null ? null : Number(v));
export const isTrade = (e: Entry) => e.kind === "buy" || e.kind === "sell";

// ---------- loading ----------

/** Which accounts to load. Teacher scopes always carry the teacher's id into the SQL. */
export type Scope =
  | { studentId: string }
  | { classOf: string }
  | { teacherId: string; studentId: string }
  | { teacherId: string; sectionId: string }
  | { teacherId: string; allActive: true }
  | { teacherId: string; allEver: true };

function scopeSql(scope: Scope): [string, unknown[]] {
  if ("teacherId" in scope) {
    if ("studentId" in scope) return ["c.teacher_id = $1 AND s.id = $2", [scope.teacherId, scope.studentId]];
    if ("sectionId" in scope) return ["c.teacher_id = $1 AND c.id = $2", [scope.teacherId, scope.sectionId]];
    return ["allActive" in scope ? "c.teacher_id = $1 AND NOT c.archived" : "c.teacher_id = $1", [scope.teacherId]];
  }
  if ("classOf" in scope) return ["c.id = (SELECT section_id FROM students WHERE id = $1)", [scope.classOf]];
  return ["s.id = $1", [scope.studentId]];
}

export async function loadAccounts(q: Queryable, scope: Scope): Promise<Account[]> {
  const [where, params] = scopeSql(scope);
  const students = await q.query(
    `SELECT s.id, s.section_id, c.name AS section_name, s.alias, s.name_enc, s.starting_cents, s.cash_cents, s.created_at,
       CASE WHEN c.archived THEN c.ends_on END AS ends_on
     FROM students s JOIN sections c ON c.id = s.section_id WHERE ${where} ORDER BY s.created_at, s.id`, params);
  if (!students.length) return [];
  const ids = [students.map((s) => s.id)];
  const entries = await q.query("SELECT * FROM ledger WHERE student_id = ANY($1::uuid[]) ORDER BY at, id", ids);
  const pending = await q.query(
    `SELECT o.*, a.asset_class FROM orders o JOIN assets a ON a.symbol = o.symbol
     WHERE o.student_id = ANY($1::uuid[]) AND o.status = 'pending' ORDER BY o.placed_at, o.id`, ids);

  const accounts = new Map(students.map((s) => [s.id as string, {
    id: s.id as string, sectionId: s.section_id as string, sectionName: s.section_name as string, alias: s.alias as string,
    nameEnc: s.name_enc as string, startingCents: Number(s.starting_cents), cashCents: Number(s.cash_cents),
    createdAt: ms(s.created_at), endsOn: s.ends_on as string | null, entries: [], pending: [], positions: new Map(),
  } as Account]));
  for (const row of entries) {
    const account = accounts.get(row.student_id as string)!;
    const entry = toEntry(row);
    account.entries.push(entry);
    addToPosition(account, entry);
  }
  for (const row of pending) accounts.get(row.student_id as string)!.pending.push(toPending(row));
  return [...accounts.values()];
}

const toEntry = (r: Row): Entry => ({
  kind: r.kind as Entry["kind"], symbol: r.symbol as string, micros: big(r.micros_delta), cash: Number(r.cash_delta),
  cost: Number(r.cost_delta), price: numOrNull(r.price), at: ms(r.at), day: r.day as string, key: r.event_key as string,
});
const toPending = (r: Row): Pending => ({
  id: r.id as string, symbol: r.symbol as string, side: r.side as Side, assetClass: r.asset_class as AssetClass,
  requestedCents: numOrNull(r.requested_cents), requestedMicros: bigOrNull(r.requested_micros), sellAll: r.sell_all as boolean,
  reservedCents: Number(r.reserved_cents), reservedMicros: big(r.reserved_micros), placedAt: ms(r.placed_at), fillFrom: ms(r.fill_from),
});

function addToPosition(account: Account, e: Entry) {
  const p = account.positions.get(e.symbol) ?? { micros: ZERO, cost: 0 };
  const next = { micros: p.micros + e.micros, cost: p.cost + e.cost };
  if (next.micros === ZERO) account.positions.delete(e.symbol); else account.positions.set(e.symbol, next);
}

/** The account as it stood at the end of `day`: later trades undone, and nothing waiting. */
export function asOf(account: Account, day: string): Account {
  const past: Account = { ...account, cashCents: account.startingCents, entries: account.entries.filter((e) => e.day <= day), pending: [], positions: new Map() };
  for (const e of past.entries) {
    past.cashCents += e.cash;
    addToPosition(past, e);
  }
  return past;
}

/** Cash not set aside for waiting buys. `except` leaves out one order's own reservation. */
export const freeCash = (a: Account, except?: string) =>
  a.cashCents - a.pending.reduce((sum, o) => (o.id === except ? sum : sum + o.reservedCents), 0);
/** Shares not set aside for waiting sells. */
export const freeShares = (a: Account, symbol: string, except?: string) =>
  a.pending.reduce((left, o) => (o.id === except || o.symbol !== symbol ? left : left - o.reservedMicros),
    a.positions.get(symbol)?.micros ?? ZERO);

// ---------- changing ----------

/** Locks one student's row until `fn` finishes, and gives it the account as it stands under the lock. */
export async function withLockedAccount<T>(studentId: string, fn: (tx: Queryable, account: Account) => Promise<T>): Promise<T | null> {
  const { db } = await runtime();
  return db.transaction(async (tx) => {
    const locked = await tx.query("SELECT id FROM students WHERE id = $1 FOR UPDATE", [studentId]);
    if (!locked.length) return null;
    const [account] = await loadAccounts(tx, { studentId });
    return fn(tx, account);
  });
}

/** Adds one ledger row and brings cash and holdings up to date with it. */
export async function post(tx: Queryable, account: Account, entry: Entry): Promise<void> {
  await tx.query(
    `INSERT INTO ledger (student_id, kind, symbol, micros_delta, cash_delta, cost_delta, price, at, day, event_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [account.id, entry.kind, entry.symbol, String(entry.micros), entry.cash, entry.cost, entry.price, iso(entry.at), entry.day, entry.key]);
  account.entries.push(entry);
  addToPosition(account, entry);
  if (entry.cash !== 0) {
    account.cashCents += entry.cash;
    await tx.query("UPDATE students SET cash_cents = cash_cents + $2 WHERE id = $1", [account.id, entry.cash]);
  }
  if (entry.micros === ZERO && entry.cost === 0) return;
  const position = account.positions.get(entry.symbol);
  if (position) {
    await tx.query(
      `INSERT INTO holdings (student_id, symbol, micros, cost_cents) VALUES ($1,$2,$3,$4)
       ON CONFLICT (student_id, symbol) DO UPDATE SET micros = excluded.micros, cost_cents = excluded.cost_cents`,
      [account.id, entry.symbol, String(position.micros), position.cost]);
  } else {
    await tx.query("DELETE FROM holdings WHERE student_id = $1 AND symbol = $2", [account.id, entry.symbol]);
  }
}

export type Wanted = Pick<Pending, "id" | "symbol" | "side" | "assetClass" | "requestedCents" | "requestedMicros" | "sellAll">;

export interface Filled { micros: bigint; total: number; realized: number | null; note: string | null }

/**
 * Fills an order at `price` as far as the account allows, records it, and returns what happened.
 * Buys of stocks and funds are rounded down to whole shares, and the change stays in cash.
 * Returns null when there is nothing it can buy or sell.
 */
export async function fill(tx: Queryable, account: Account, order: Wanted, price: number, at: number, day: string): Promise<Filled | null> {
  const held = account.positions.get(order.symbol) ?? { micros: ZERO, cost: 0 };
  let micros: bigint;
  let note: string | null = null;
  const whole = wholeSharesOnly(order.assetClass);
  if (order.side === "buy") {
    const cash = Math.max(0, freeCash(account, order.id));
    if (order.requestedCents !== null) {
      micros = sharesFor(Math.min(order.requestedCents, cash), price);
      if (order.requestedCents > cash) note = "You had less cash than planned, so we bought what your cash could cover.";
    } else {
      micros = order.requestedMicros!;
      if (costCents(micros, price) > cash) {
        micros = sharesFor(cash, price);
        note = "The price went up, so we bought as many shares as your cash could cover.";
      }
    }
    if (whole) micros = wholeDown(micros);
  } else {
    const free = maxBig(ZERO, freeShares(account, order.symbol, order.id));
    const wanted = order.sellAll ? free : order.requestedMicros ?? minBig(free, whole ? wholeUp(sharesWorth(order.requestedCents!, price)) : sharesWorth(order.requestedCents!, price));
    micros = minBig(wanted, free);
    if (wanted > free) note = "You had fewer shares than planned, so we sold what you had.";
    if (micros > ZERO && proceedsCents(free - micros, price) === 0) micros = free; // don't leave dust behind
  }
  if (micros <= ZERO) return null;

  const buying = order.side === "buy";
  const total = buying ? costCents(micros, price) : proceedsCents(micros, price);
  const cost = buying ? total : -costPortion(held.cost, micros, held.micros);
  const realized = buying ? null : total + cost;
  await post(tx, account, {
    kind: order.side, symbol: order.symbol, micros: buying ? micros : -micros, cash: buying ? -total : total, cost, price, at, day,
    key: `order:${order.id}`,
  });
  return { micros, total, realized, note };
}

async function finishPending(tx: Queryable, account: Account, order: Pending, price: number, at: number, day: string) {
  const result = await fill(tx, account, order, price, at, day);
  account.pending = account.pending.filter((o) => o.id !== order.id);
  if (result) {
    await tx.query(
      `UPDATE orders SET status = 'filled', filled_micros = $2, price = $3, total_cents = $4, realized_cents = $5, status_note = $6,
       filled_at = $7, reserved_cents = 0, reserved_micros = 0 WHERE id = $1`,
      [order.id, String(result.micros), price, result.total, result.realized, result.note, iso(at)]);
  } else {
    await tx.query("UPDATE orders SET status = 'rejected', status_note = $2, reserved_cents = 0, reserved_micros = 0 WHERE id = $1",
      [order.id, order.side === "buy" ? "You didn't have enough cash when the market opened." : "You had no shares left to sell."]);
  }
}

// ---------- catching up: splits, dividends and waiting orders ----------

type Due =
  | { type: "split"; at: number; entry: Entry; ratio: [number, number]; whole: boolean }
  | { type: "dividend"; at: number; entry: Entry }
  | { type: "fill"; at: number; order: Pending; price: number; day: string };
const RANK = { split: 0, dividend: 1, fill: 2 };

/** The first price in the new share size: the opening on the day of the split, or the last close worked out for it. */
function priceAfterSplit({ bars }: DailySeries, split: DailySeries["splits"][number]): number | null {
  const i = indexAtOrBefore(bars, split.day);
  if (i < 0) return null;
  return bars[i].day === split.day ? bars[i].open : (bars[i].close * split.denominator) / split.numerator;
}

/** The earliest thing that has happened in the market but not yet in this account. */
export function nextDue(account: Account, series: Map<string, DailySeries>, now: number): Due | null {
  let next: Due | null = null;
  const offer = (due: Due) => {
    if (due.at <= now && (!next || due.at < next.at || (due.at === next.at && RANK[due.type] < RANK[next.type]))) next = due;
  };
  const recorded = new Set(account.entries.map((e) => e.key));
  const heldBefore = (symbol: string, t: number) =>
    account.entries.reduce((sum, e) => (e.symbol === symbol && e.at < t ? sum + e.micros : sum), ZERO);

  for (const symbol of symbolsOf([account])) {
    const prices = series.get(symbol);
    if (!prices) continue;
    for (const s of prices.splits) {
      const key = `split:${symbol}:${s.day}`;
      const held = heldBefore(symbol, s.t);
      const waiting = account.pending.some((o) => o.symbol === symbol && o.placedAt < s.t);
      if (recorded.has(key) || (held <= ZERO && !waiting)) continue;
      const current = account.positions.get(symbol)?.micros ?? ZERO;
      const micros = maxBig(splitDelta(held, s.numerator, s.denominator), -current);
      const whole = wholeSharesOnly(prices.assetClass);
      // Only whole shares are kept. Part of a share left by the split is paid out in cash, as a real broker would.
      const part = whole ? current + micros - wholeDown(current + micros) : ZERO;
      const price = part > ZERO ? priceAfterSplit(prices, s) : null;
      const cash = price ? proceedsCents(part, price) : 0;
      const cost = price ? -costPortion(account.positions.get(symbol)?.cost ?? 0, part, current + micros) : 0;
      offer({ type: "split", at: s.t, whole, ratio: [s.numerator, s.denominator], entry: { kind: "split", symbol, micros: price ? micros - part : micros, cash, cost, price, at: s.t, day: s.day, key } });
    }
    for (const d of prices.dividends) {
      const key = `dividend:${symbol}:${d.day}`;
      const held = heldBefore(symbol, d.t);
      const cash = recorded.has(key) || held <= ZERO ? 0 : dividendCents(held, d.amount);
      if (cash > 0) offer({ type: "dividend", at: d.t, entry: { kind: "dividend", symbol, micros: ZERO, cash, cost: 0, price: d.amount, at: d.t, day: d.day, key } });
    }
  }
  for (const order of account.pending) {
    const prices = series.get(order.symbol);
    const due = prices && pendingFill(prices, order.fillFrom, now);
    if (due) offer({ type: "fill", order, ...due });
  }
  return next;
}

async function apply(tx: Queryable, account: Account, due: Due) {
  if (due.type === "fill") return finishPending(tx, account, due.order, due.price, due.at, due.day);
  await post(tx, account, due.entry);
  if (due.type !== "split") return;
  const [numerator, denominator] = due.ratio;
  for (const o of account.pending) {
    if (o.symbol !== due.entry.symbol || o.placedAt >= due.at) continue;
    const resize = (n: bigint) => { const next = n + splitDelta(n, numerator, denominator); return due.whole ? wholeDown(next) : next; };
    if (o.requestedMicros !== null) o.requestedMicros = resize(o.requestedMicros);
    o.reservedMicros = resize(o.reservedMicros);
    await tx.query("UPDATE orders SET requested_micros = $2, reserved_micros = $3 WHERE id = $1",
      [o.id, o.requestedMicros === null ? null : String(o.requestedMicros), String(o.reservedMicros)]);
  }
}

/** Applies everything due by `now`, in the order it happened. The account must be locked. */
export async function catchUp(tx: Queryable, account: Account, series: Map<string, DailySeries>, now: number) {
  for (let due = nextDue(account, series, now); due; due = nextDue(account, series, now)) await apply(tx, account, due);
}

/** Every symbol these accounts have ever traded or are waiting to trade. */
export function symbolsOf(accounts: Account[]): Set<string> {
  const symbols = new Set<string>();
  for (const a of accounts) {
    for (const e of a.entries) symbols.add(e.symbol);
    for (const o of a.pending) symbols.add(o.symbol);
  }
  return symbols;
}

/**
 * Brings accounts up to date with the market. Safe to run any number of times and at the same
 * time: each event has a unique key, and changes are worked out again under the account's lock.
 * If price history can't be loaded, it does nothing and the next visit tries again.
 */
export async function settle(accounts: Account[], fresh = false): Promise<Account[]> {
  const busy = accounts.filter((a) => a.entries.length || a.pending.length);
  if (!busy.length) return accounts;
  const { market, now } = await runtime();
  const start = Math.min(...busy.map((a) => Math.min(a.entries[0]?.at ?? Infinity, ...a.pending.map((o) => o.fillFrom))));
  const series = await market.daily(symbolsOf(busy), marketDay(start), fresh);
  const updated = new Map<string, Account>();
  await pooled(busy.filter((a) => nextDue(a, series, now())), 4, async ({ id }) => {
    const result = await withLockedAccount(id, async (tx, account) => {
      await catchUp(tx, account, series, now());
      return account;
    });
    if (result) updated.set(id, result);
  });
  return accounts.map((a) => updated.get(a.id) ?? a);
}

/** Loads and brings up to date in one go. */
export async function currentAccounts(scope: Scope, fresh = false): Promise<Account[]> {
  const { db } = await runtime();
  return settle(await loadAccounts(db, scope), fresh);
}
