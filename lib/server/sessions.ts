import type { AssetClass, Session } from "@/lib/types";
import { hashToken, randomToken } from "./crypto";
import type { Queryable } from "./db";
import { DAY, HOUR, iso, marketDay } from "./dates";
import { AppError } from "./errors";
import { json } from "./http";
import { studentName } from "./names";
import { readPreferences } from "./preferences";
import { isProduction, runtime } from "./runtime";

const LIFETIME = { student: 12 * HOUR, teacher: 7 * DAY };
/** The __Host- prefix makes browsers insist on HTTPS and on this exact site. */
const cookieName = () => (isProduction() ? "__Host-ob_session" : "ob_session");
const cookie = (value: string, maxAgeMs: number) =>
  `${cookieName()}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${isProduction() ? "; Secure" : ""}`;

function readToken(req: Request): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === cookieName() && value) return value;
  }
  return null;
}

export interface Who { role: "teacher" | "student"; id: string }
const signedOut = () => new AppError(401, "signed_out", "Please sign in.");

async function endSession(req: Request) {
  const token = readToken(req);
  if (!token) return;
  const { db } = await runtime();
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}

/** Starts a session, ending any earlier one in this browser. */
export async function signInResponse(req: Request, who: Who): Promise<Response> {
  const { db, now } = await runtime();
  await endSession(req);
  const token = randomToken();
  const life = LIFETIME[who.role];
  await db.query(`INSERT INTO sessions (token_hash, ${who.role}_id, created_at, expires_at) VALUES ($1,$2,$3,$4)`,
    [hashToken(token), who.id, iso(now()), iso(now() + life)]);
  return json(await describe(who), { headers: { "Set-Cookie": cookie(token, life) } });
}

export async function signOutResponse(req: Request): Promise<Response> {
  await endSession(req);
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookie("", 0), "Cache-Control": "no-store" } });
}

export const endStudentSessions = (q: Queryable, studentId: string) =>
  q.query("DELETE FROM sessions WHERE student_id = $1", [studentId]);

export async function requireUser(req: Request): Promise<Who> {
  const token = readToken(req);
  if (!token) throw signedOut();
  const { db, now } = await runtime();
  const [row] = await db.query<{ teacher_id: string | null; student_id: string | null }>(
    "SELECT teacher_id, student_id FROM sessions WHERE token_hash = $1 AND expires_at > $2", [hashToken(token), iso(now())]);
  if (!row) throw signedOut();
  return row.teacher_id ? { role: "teacher", id: row.teacher_id } : { role: "student", id: row.student_id! };
}
async function requireRole(req: Request, role: Who["role"]): Promise<string> {
  const who = await requireUser(req);
  if (who.role !== role) throw new AppError(403, "wrong_role", `This page is for ${role}s.`);
  return who.id;
}
export const requireTeacher = (req: Request) => requireRole(req, "teacher");
export const requireStudent = (req: Request) => requireRole(req, "student");

export async function describe({ role, id }: Who): Promise<Session> {
  const { db, now } = await runtime();
  if (role === "teacher") {
    const [row] = await db.query("SELECT name, preferences FROM teachers WHERE id = $1", [id]);
    if (!row) throw signedOut();
    return { role, id, name: row.name as string, preferences: readPreferences(row.preferences) };
  }
  const [row] = await db.query(
    `SELECT s.name_enc, s.alias, s.preferences, c.name, c.allowed_assets, c.require_reason, c.show_leaderboard,
       c.trading_open AND NOT c.archived AS trading_open,
       CASE WHEN c.archived THEN c.ends_on END AS ends_on
     FROM students s JOIN sections c ON c.id = s.section_id WHERE s.id = $1`, [id]);
  if (!row) throw signedOut();
  const endsOn = row.ends_on as string | null;
  return {
    role, id, name: studentName(id, row.name_enc as string), alias: row.alias as string, preferences: readPreferences(row.preferences),
    section: {
      name: row.name as string, allowedAssets: row.allowed_assets as AssetClass[], requireReason: row.require_reason as boolean,
      showLeaderboard: row.show_leaderboard as boolean, tradingOpen: row.trading_open as boolean,
      endedOn: endsOn && endsOn < marketDay(now()) ? endsOn : null,
    },
  };
}
