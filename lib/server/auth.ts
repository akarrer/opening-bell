import { randomUUID } from "node:crypto";
import { STARTING_CASH_CENTS } from "@/lib/types";
import { randomAlias } from "./alias";
import { blindIndex, hashSecret, safeEqual, verifySecret } from "./crypto";
import type { Queryable } from "./db";
import { iso } from "./dates";
import { AppError } from "./errors";
import { normalizeCode } from "./inputs";
import { nameIndex, sealName } from "./names";
import { clearAttempts, countAttempt, LIMITS, purgeExpired } from "./rate-limit";
import { isProduction, runtime } from "./runtime";

const MAX_STUDENTS = 200;

// ---------- teachers ----------

export async function signUpTeacher(input: { name: string; email: string; password: string; inviteCode?: string }): Promise<string> {
  const expected = process.env.TEACHER_INVITE_CODE;
  if (!expected && isProduction()) {
    throw new AppError(403, "signup_closed", "New teacher accounts are turned off. Ask the person who runs this site.");
  }
  if (expected && !safeEqual(input.inviteCode?.trim() ?? "", expected)) {
    throw new AppError(403, "bad_invite", "That invite code isn't right. Ask the person who runs this site.", "inviteCode");
  }
  const { db, now } = await runtime();
  const [row] = await db.query<{ id: string }>(
    "INSERT INTO teachers (name, email, password_hash, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id",
    [input.name, input.email, await hashSecret(input.password), iso(now())]);
  if (!row) throw new AppError(409, "email_taken", "There is already an account with that email. Try signing in.", "email");
  return row.id;
}

export async function signInTeacher(input: { email: string; password: string }): Promise<string> {
  const { db } = await runtime();
  await purgeExpired();
  const key = `teacher:${blindIndex("login", input.email)}`;
  await countAttempt(key, LIMITS.account);
  const [row] = await db.query<{ id: string; password_hash: string }>("SELECT id, password_hash FROM teachers WHERE email = $1", [input.email]);
  if (!(await verifySecret(input.password, row?.password_hash ?? null))) {
    throw new AppError(401, "bad_login", "That email or password isn't right. Try again.");
  }
  await clearAttempts(db, key);
  return row.id;
}

/** Erases the teacher, every section, and every student record in them. */
export async function deleteTeacher(teacherId: string, password: string): Promise<void> {
  const { db } = await runtime();
  const key = `teacher-delete:${teacherId}`;
  await countAttempt(key, LIMITS.account);
  const [row] = await db.query<{ password_hash: string }>("SELECT password_hash FROM teachers WHERE id = $1", [teacherId]);
  if (!(await verifySecret(password, row?.password_hash ?? null))) {
    throw new AppError(403, "bad_password", "That password isn't right. Nothing was deleted.", "password");
  }
  await db.query("DELETE FROM teachers WHERE id = $1", [teacherId]);
  await clearAttempts(db, key);
}

// ---------- students ----------

async function sectionByCode(code: string) {
  const { db } = await runtime();
  const [row] = await db.query<{ id: string; name: string; join_open: boolean }>(
    "SELECT id, name, join_open AND NOT archived AS join_open FROM sections WHERE join_code = $1", [normalizeCode(code)]);
  return row;
}
const unknownCode = () => new AppError(404, "unknown_code", "We couldn't find that class code. Check it with your teacher.", "code");

export async function checkCode(code: string) {
  const section = await sectionByCode(code);
  if (!section) throw unknownCode();
  return { sectionName: section.name, joinOpen: section.join_open };
}

export async function joinSection(input: { code: string; name: string; pin: string }): Promise<string> {
  const section = await sectionByCode(input.code);
  if (!section) throw unknownCode();
  if (!section.join_open) {
    throw new AppError(403, "join_closed", "This class isn't taking new students right now. Ask your teacher to open it.", "code");
  }
  const pinHash = await hashSecret(input.pin);
  const { db, now } = await runtime();
  const [{ count }] = await db.query<{ count: string }>("SELECT count(*) AS count FROM students WHERE section_id = $1", [section.id]);
  if (Number(count) >= MAX_STUDENTS) throw new AppError(409, "class_full", "This class is full. Tell your teacher.");
  return insertStudent(db, { sectionId: section.id, name: input.name, pinHash, createdAt: now() });
}

export const nameTaken = () => new AppError(409, "name_taken",
  "Someone with that name is already in this class. If that's you, sign in instead. If not, add your last initial.", "name");

export async function insertStudent(q: Queryable, s: { sectionId: string; name: string; pinHash: string; createdAt: number }): Promise<string> {
  const index = nameIndex(s.sectionId, s.name);
  for (let attempt = 0; attempt < 25; attempt++) {
    const id = randomUUID();
    const [row] = await q.query(
      `INSERT INTO students (id, section_id, name_enc, name_index, alias, pin_hash, starting_cents, cash_cents, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
      [id, s.sectionId, sealName(id, s.name), index, randomAlias(attempt), s.pinHash, STARTING_CASH_CENTS, iso(s.createdAt)]);
    if (row) return id;
    const [same] = await q.query("SELECT 1 FROM students WHERE section_id = $1 AND name_index = $2", [s.sectionId, index]);
    if (same) throw nameTaken(); // otherwise the alias clashed, so pick another
  }
  throw new AppError(503, "try_again", "We couldn't set up your account. Try again.");
}

const studentKey = (sectionId: string, name: string) => `student:${nameIndex(sectionId, name)}`;
export const unlockStudent = (q: Queryable, sectionId: string, name: string) => clearAttempts(q, studentKey(sectionId, name));

/** Fails the same way, and takes as long, whether the code, the name or the PIN was wrong. */
export async function signInStudent(input: { code: string; name: string; pin: string }): Promise<string> {
  const { db } = await runtime();
  await purgeExpired();
  const section = await sectionByCode(input.code);
  const key = studentKey(section?.id ?? `code:${normalizeCode(input.code)}`, input.name);
  await countAttempt(key, LIMITS.account);
  const [row] = section ? await db.query<{ id: string; pin_hash: string }>(
    "SELECT id, pin_hash FROM students WHERE section_id = $1 AND name_index = $2", [section.id, nameIndex(section.id, input.name)]) : [];
  if (!(await verifySecret(input.pin, row?.pin_hash ?? null))) {
    throw new AppError(401, "bad_login", "That class code, name or PIN doesn't match. Check all three, or ask your teacher for help.");
  }
  await clearAttempts(db, key);
  return row!.id;
}
