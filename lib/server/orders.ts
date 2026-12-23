import { randomUUID } from "node:crypto";
import type { AssetClass, Order, OrderRequest, OrderStatus, Side } from "@/lib/types";
import { wholeSharesOnly } from "@/lib/whole-shares";
import { currentAccounts, fill, freeCash, freeShares, withLockedAccount, type Account, type Filled, type Wanted } from "./accounts";
import { decrypt, encrypt } from "./crypto";
import { iso, marketDay } from "./dates";
import type { Queryable, Row } from "./db";
import { AppError, badInput, notFound } from "./errors";
import type { Asset, LivePrice } from "./market/service";
import { parseSymbol } from "./market/symbols";
import { costCents, formatMoney, formatShares, fromMicros, minBig, ONE_SHARE, proceedsCents, sharesWorth, toMicros, wholeDown, wholeUp } from "./money";
import { runtime } from "./runtime";

const MIN_ORDER_CENTS = 100;
const ZERO = BigInt(0);
const reasonContext = (orderId: string) => `order-reason:${orderId}`;

// ---------- reading ----------

const SELECT = `SELECT o.*, a.name, a.asset_class FROM orders o JOIN assets a ON a.symbol = o.symbol`;

function toOrder(r: Row): Order {
  const num = (v: unknown) => (v === null ? null : Number(v));
  const qty = (v: unknown) => (v === null ? null : fromMicros(BigInt(v as string)));
  return {
    id: r.id as string, symbol: r.symbol as string, name: r.name as string, assetClass: r.asset_class as AssetClass,
    side: r.side as Side, status: r.status as OrderStatus,
    requestedDollarsCents: num(r.requested_cents), requestedQuantity: qty(r.requested_micros),
    quantity: qty(r.filled_micros), price: num(r.price), totalCents: num(r.total_cents), realizedCents: num(r.realized_cents),
    reason: r.reason_enc ? decrypt(r.reason_enc as string, reasonContext(r.id as string)) : null,
    statusNote: r.status_note as string | null, placedAt: iso(new Date(r.placed_at as string).getTime()),
    filledAt: r.filled_at ? iso(new Date(r.filled_at as string).getTime()) : null,
  };
}

/** Newest first. The caller must already have checked that the viewer may see this student. */
export async function ordersFor(studentId: string, opts: { pendingOnly?: boolean; limit?: number } = {}): Promise<Order[]> {
  const { db } = await runtime();
  const rows = await db.query(
    `${SELECT} WHERE o.student_id = $1 ${opts.pendingOnly ? "AND o.status = 'pending'" : ""} ORDER BY o.placed_at DESC, o.id LIMIT $2`,
    [studentId, opts.limit ?? 500]);
  return rows.map(toOrder);
}

async function findOrder(q: Queryable, studentId: string, column: "id" | "client_id", value: string): Promise<Order | null> {
  const [row] = await q.query(`${SELECT} WHERE o.student_id = $1 AND o.${column} = $2`, [studentId, value]);
  return row ? toOrder(row) : null;
}

// ---------- placing ----------

export async function placeOrder(studentId: string, request: OrderRequest): Promise<Order> {
  const { db, market, now } = await runtime();
  const repeat = await findOrder(db, studentId, "client_id", request.clientId);
  if (repeat) return repeat;

  const symbol = parseSymbol(request.symbol);
  const reason = request.reason?.trim() || null;
  await checkClassRules(db, studentId, request.side, null, reason);
  const [live] = await Promise.all([market.live(symbol, request.side), currentAccounts({ studentId }, true)]);

  const order = await withLockedAccount(studentId, async (tx, account) => {
    const earlier = await findOrder(tx, studentId, "client_id", request.clientId);
    if (earlier) return earlier;
    // Checked again under the lock: the teacher may have closed trading a moment ago.
    await checkClassRules(tx, studentId, request.side, live.asset, reason);
    const id = randomUUID();
    const wanted = {
      id, symbol, side: request.side, assetClass: live.asset.assetClass, requestedCents: request.dollarsCents ?? null,
      requestedMicros: request.quantity === undefined ? null : toMicros(request.quantity), sellAll: request.sellAll === true,
    };
    const reserve = checkAffordable(account, wanted, live);
    const at = now();
    const filled = live.canFillNow ? await fill(tx, account, wanted, live.price, at, marketDay(at)) : null;
    if (live.canFillNow && !filled) throw badInput("That order is too small. Try a bigger amount.");
    await insertOrder(tx, {
      ...wanted, studentId, clientId: request.clientId, reason, filled, price: live.price, placedAt: at, fillFrom: fillFrom(live, at),
      filledAt: at, reserve, note: filled ? filled.note ?? (live.gone ? "This one no longer trades, so it sold at its last price." : null) : waitingNote(live.asset),
    });
    return (await findOrder(tx, studentId, "id", id))!;
  });
  if (!order) throw notFound("account");
  return order;
}

export interface NewOrder extends Wanted {
  studentId: string; clientId: string; reason: string | null;
  /** Null when the order has to wait. */
  filled: Filled | null;
  price: number; placedAt: number; fillFrom: number; filledAt: number; reserve: { cents: number; micros: bigint }; note: string | null;
}

export async function insertOrder(tx: Queryable, o: NewOrder): Promise<void> {
  const { filled } = o;
  await tx.query(
    `INSERT INTO orders (id, student_id, client_id, symbol, side, status, requested_cents, requested_micros, sell_all, reserved_cents,
       reserved_micros, filled_micros, price, total_cents, realized_cents, reason_enc, status_note, placed_at, fill_from, filled_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [o.id, o.studentId, o.clientId, o.symbol, o.side, filled ? "filled" : "pending", o.requestedCents,
      o.requestedMicros === null ? null : String(o.requestedMicros), o.sellAll,
      filled ? 0 : o.reserve.cents, filled ? "0" : String(o.reserve.micros),
      filled ? String(filled.micros) : null, filled ? o.price : null, filled?.total ?? null, filled?.realized ?? null,
      o.reason ? encrypt(o.reason, reasonContext(o.id)) : null, o.note, iso(o.placedAt), iso(o.fillFrom), filled ? iso(o.filledAt) : null]);
}

const waitingNote = (asset: Asset) => asset.assetClass === "fund"
  ? "Funds trade once a day. This fills at the next closing price."
  : "The market is closed. This fills at the next opening price.";

/** The earliest session start this order may fill in. See docs/BACKEND.md. */
function fillFrom({ asset, session }: LivePrice, at: number): number {
  if (asset.assetClass === "fund") return at < session.end ? session.start : session.end;
  // Inside opening hours but nothing has traded yet: the first trade of today counts.
  return at >= session.start && at < session.end ? session.start : at;
}

async function checkClassRules(q: Queryable, studentId: string, side: Side, asset: Asset | null, reason: string | null) {
  const [section] = await q.query(
    `SELECT c.trading_open, c.archived, c.allowed_assets, c.require_reason FROM sections c JOIN students s ON s.section_id = c.id WHERE s.id = $1`,
    [studentId]);
  if (!section) throw notFound("class");
  if (!section.trading_open || section.archived) {
    throw new AppError(403, "trading_closed", "Your teacher has paused trading for this class.");
  }
  if (section.require_reason && !reason) throw badInput("Write a short reason for this trade.", "reason");
  if (asset && side === "buy" && !(section.allowed_assets as AssetClass[]).includes(asset.assetClass)) {
    const names: Record<AssetClass, string> = { stock: "single stocks", etf: "ETFs", fund: "mutual funds", crypto: "crypto" };
    throw new AppError(403, "asset_not_allowed", `Your class isn't trading ${names[asset.assetClass]} right now.`, "symbol");
  }
}

/** Checks the account can cover the order at today's price, and says what to set aside if it has to wait. */
function checkAffordable(account: Account, o: Wanted, { price }: LivePrice): { cents: number; micros: bigint } {
  const tooSmall = (field: string) => badInput("Orders must be at least $1.00.", field);
  const whole = wholeSharesOnly(o.assetClass);
  const isPart = whole && o.requestedMicros !== null && wholeDown(o.requestedMicros) !== o.requestedMicros;
  const noParts = () => badInput("You can only trade whole shares. Enter a number like 1, 2 or 3.", "quantity");
  if (o.side === "buy") {
    if (isPart) throw noParts();
    const field = o.requestedCents !== null ? "dollarsCents" : "quantity";
    const cost = o.requestedCents ?? costCents(o.requestedMicros!, price);
    const cash = freeCash(account);
    if (cost < MIN_ORDER_CENTS) throw tooSmall(field);
    if (cost > cash) {
      throw new AppError(409, "not_enough_cash", `That costs ${formatMoney(cost)}. You have ${formatMoney(cash)} to spend.`, field);
    }
    const oneShare = costCents(ONE_SHARE, price);
    if (whole && cost < oneShare) throw badInput(`One share costs ${formatMoney(oneShare)}. Enter at least that much.`, field);
    return { cents: cost, micros: ZERO };
  }

  const free = freeShares(account, o.symbol);
  if (free <= ZERO) {
    const waiting = (account.positions.get(o.symbol)?.micros ?? ZERO) > ZERO;
    throw new AppError(409, "not_enough_shares",
      waiting ? `All your ${o.symbol} shares are already in a waiting sell order.` : `You don't own any ${o.symbol} to sell.`);
  }
  if (o.sellAll) return { cents: 0, micros: free };
  const worth = proceedsCents(free, price);
  if (o.requestedMicros !== null) {
    if (o.requestedMicros > free) {
      throw new AppError(409, "not_enough_shares", `You have ${formatShares(free)} shares of ${o.symbol} to sell.`, "quantity");
    }
    // Part of a share can be left over from a stock split. It can go only when everything goes.
    if (isPart && o.requestedMicros < free) throw noParts();
    if (o.requestedMicros < free && proceedsCents(o.requestedMicros, price) < MIN_ORDER_CENTS) throw tooSmall("quantity");
    return { cents: 0, micros: o.requestedMicros };
  }
  const dollars = o.requestedCents!;
  // One cent of slack, because the screen shows the rounded value.
  if (dollars > worth + 1) {
    throw new AppError(409, "not_enough_shares", `Your ${o.symbol} is worth ${formatMoney(worth)}. You can sell up to that much.`, "dollarsCents");
  }
  if (dollars < MIN_ORDER_CENTS && dollars < worth) throw tooSmall("dollarsCents");
  return { cents: 0, micros: minBig(free, whole ? wholeUp(sharesWorth(dollars, price)) : sharesWorth(dollars, price)) };
}

// ---------- cancelling ----------

export async function cancelOrder(studentId: string, orderId: string): Promise<Order> {
  const { db, market, now } = await runtime();
  const found = await findOrder(db, studentId, "id", orderId);
  if (!found) throw notFound("order");
  // Fill it first if its moment has passed, so nobody can cancel after seeing the price.
  await currentAccounts({ studentId }, true);
  const live = found.status === "pending" ? await market.live(found.symbol).catch(() => null) : null;

  const order = await withLockedAccount(studentId, async (tx, account) => {
    const pending = account.pending.find((o) => o.id === orderId);
    if (!pending) return (await findOrder(tx, studentId, "id", orderId))!;
    const isFund = pending.assetClass === "fund";
    if (isFund && !live) throw new AppError(503, "prices_unavailable", "We can't check the market right now, so we can't cancel this yet. Try again soon.");
    const sessionCounts = live !== null && live.session.start >= pending.fillFrom;
    if (sessionCounts && (isFund ? now() >= live.session.end : live.canFillNow)) {
      throw new AppError(409, "too_late", "It's too late to cancel. This order is being filled now.");
    }
    await tx.query("UPDATE orders SET status = 'cancelled', status_note = NULL, reserved_cents = 0, reserved_micros = 0 WHERE id = $1", [orderId]);
    return (await findOrder(tx, studentId, "id", orderId))!;
  });
  if (!order) throw notFound("order");
  if (order.status !== "cancelled") throw new AppError(409, "not_pending", "This order is already done, so it can't be cancelled.");
  return order;
}
