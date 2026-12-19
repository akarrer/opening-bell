import type { Queryable } from "./db";
import { iso, MINUTE } from "./dates";
import { AppError } from "./errors";
import { runtime } from "./runtime";

export interface Limit { max: number; windowMs: number }
export const LIMITS = {
  /** Wrong PINs or passwords for one account. */
  account: { max: 5, windowMs: 5 * MINUTE },
  /** A whole school can share one address, so this only stops floods. */
  signInByIp: { max: 400, windowMs: 10 * MINUTE },
  codeByIp: { max: 400, windowMs: 10 * MINUTE },
  signupByIp: { max: 30, windowMs: 60 * MINUTE },
  orders: { max: 60, windowMs: MINUTE },
} satisfies Record<string, Limit>;

/**
 * Counts this attempt first and checks after, in one statement, so a burst of parallel guesses
 * can't slip through. Counts live in the database and survive restarts.
 */
export async function countAttempt(key: string, limit: Limit, message?: string): Promise<void> {
  const { db, now } = await runtime();
  const at = now();
  const [row] = await db.query<{ count: number; expires_at: string }>(
    `INSERT INTO rate_limits AS r (key, count, expires_at) VALUES ($1, 1, $2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN r.expires_at <= $3 THEN 1 ELSE r.count + 1 END,
       expires_at = CASE WHEN r.expires_at <= $3 OR r.count + 1 = $4 THEN $2 ELSE r.expires_at END
     RETURNING count, expires_at`,
    [key, iso(at + limit.windowMs), iso(at), limit.max]);
  if (row.count <= limit.max) return;
  const minutes = Math.max(1, Math.ceil((new Date(row.expires_at).getTime() - at) / MINUTE));
  throw new AppError(429, "too_many_tries", message ?? `Too many tries. Wait ${minutes} minute${minutes === 1 ? "" : "s"}, then try again.`);
}

export async function clearAttempts(q: Queryable, key: string) {
  await q.query("DELETE FROM rate_limits WHERE key = $1", [key]);
}

/** Removes old counters and sessions. Called on sign-in, so no scheduled job is needed. */
export async function purgeExpired() {
  const { db, now } = await runtime();
  await db.query("DELETE FROM rate_limits WHERE expires_at <= $1", [iso(now())]);
  await db.query("DELETE FROM sessions WHERE expires_at <= $1", [iso(now())]);
}
