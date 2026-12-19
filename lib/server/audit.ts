import type { AuditEntry } from "@/lib/types";
import type { Queryable } from "./db";
import { iso, MINUTE } from "./dates";
import { runtime } from "./runtime";

export type AuditAction =
  | "student.view" | "student.rename" | "student.pin_reset" | "student.move" | "student.delete" | "student.export"
  | "section.delete" | "export.identified";

/** `detail` is kept in plain text, so it must use a student's alias and never their name. */
export async function audit(q: Queryable, e: { teacherId: string; studentId?: string; action: AuditAction; detail: string }) {
  const { now } = await runtime();
  await q.query("INSERT INTO audit_log (teacher_id, student_id, at, action, detail) VALUES ($1,$2,$3,$4,$5)",
    [e.teacherId, e.studentId ?? null, iso(now()), e.action, e.detail]);
}

/** Records opening a student's page, once per ten minutes so refreshes don't bury the rest. */
export async function auditView(teacherId: string, studentId: string, alias: string) {
  const { db, now } = await runtime();
  const [recent] = await db.query(
    "SELECT 1 FROM audit_log WHERE student_id = $1 AND teacher_id = $2 AND action = 'student.view' AND at > $3 LIMIT 1",
    [studentId, teacherId, iso(now() - 10 * MINUTE)]);
  if (!recent) await audit(db, { teacherId, studentId, action: "student.view", detail: `Opened ${alias}'s record` });
}

export async function auditFor(teacherId: string): Promise<AuditEntry[]> {
  const { db } = await runtime();
  const rows = await db.query(
    "SELECT id, at, action, detail FROM audit_log WHERE teacher_id = $1 ORDER BY at DESC, id DESC LIMIT 500", [teacherId]);
  return rows.map((r) => ({
    id: String(r.id), at: iso(new Date(r.at as string).getTime()), action: r.action as string, detail: r.detail as string,
  }));
}
