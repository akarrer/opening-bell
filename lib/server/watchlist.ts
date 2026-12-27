import type { PastYear, Quote } from "@/lib/types";
import { iso } from "./dates";
import { AppError } from "./errors";
import { runtime } from "./runtime";

const MAX_WATCHED = 50;

export async function watchlist(studentId: string): Promise<Quote[]> {
  const { market } = await runtime();
  return market.quotes(await watched(studentId));
}

/** Kept apart from the prices, so a slow chart never holds them up. */
export async function watchedYears(studentId: string): Promise<PastYear[]> {
  const { market } = await runtime();
  return market.pastYear(await watched(studentId));
}

async function watched(studentId: string): Promise<string[]> {
  const { db } = await runtime();
  const rows = await db.query<{ symbol: string }>("SELECT symbol FROM watchlist WHERE student_id = $1 ORDER BY added_at, symbol", [studentId]);
  return rows.map((r) => r.symbol);
}

export async function watch(studentId: string, symbol: string): Promise<void> {
  const { db, market, now } = await runtime();
  await market.asset(symbol);
  const [{ count }] = await db.query<{ count: string }>("SELECT count(*) AS count FROM watchlist WHERE student_id = $1", [studentId]);
  if (Number(count) >= MAX_WATCHED) throw new AppError(409, "watchlist_full", "Your watchlist is full. Remove one first.");
  await db.query("INSERT INTO watchlist (student_id, symbol, added_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [studentId, symbol, iso(now())]);
}

export async function unwatch(studentId: string, symbol: string): Promise<void> {
  const { db } = await runtime();
  await db.query("DELETE FROM watchlist WHERE student_id = $1 AND symbol = $2", [studentId, symbol]);
}
