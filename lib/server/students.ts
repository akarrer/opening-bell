import type { StudentDetail } from "@/lib/types";
import { currentAccounts } from "./accounts";
import { measure } from "./analytics";
import { audit, auditView, type AuditAction } from "./audit";
import { randomAlias } from "./alias";
import { unlockStudent } from "./auth";
import { hashSecret } from "./crypto";
import type { Queryable } from "./db";
import { AppError, notFound } from "./errors";
import { nameIndex, sealName, studentName } from "./names";
import { ordersFor } from "./orders";
import { runtime } from "./runtime";
import { endStudentSessions } from "./sessions";
import { forgetRanking, historyOf, portfolioOf } from "./valuation";

export async function studentDetail(teacherId: string, studentId: string): Promise<StudentDetail> {
  const [account] = await currentAccounts({ teacherId, studentId });
  if (!account) throw notFound("student");
  await auditView(teacherId, studentId, account.alias);
  const { students, prices } = await measure([account]);
  const [portfolio, history, orders] = await Promise.all([
    portfolioOf(account),
    historyOf(account, prices).catch(() => []), // the record still opens when the price feed is down
    ordersFor(studentId),
  ]);
  return { student: students[0].row, portfolio, history, orders };
}

/** Finds a student only through the teacher who owns the section, and locks the row. */
async function ownStudent(tx: Queryable, teacherId: string, studentId: string) {
  const [row] = await tx.query<{ section_id: string; section_name: string; alias: string; name_enc: string }>(
    `SELECT s.section_id, s.alias, s.name_enc, c.name AS section_name FROM students s JOIN sections c ON c.id = s.section_id
     WHERE c.teacher_id = $1 AND s.id = $2 FOR UPDATE OF s`, [teacherId, studentId]);
  if (!row) throw notFound("student");
  return { sectionId: row.section_id, sectionName: row.section_name, alias: row.alias, name: studentName(studentId, row.name_enc) };
}

export async function updateStudent(
  teacherId: string, studentId: string, change: { name?: string; sectionId?: string; pin?: string },
): Promise<void> {
  const { db } = await runtime();
  const pinHash = change.pin === undefined ? null : await hashSecret(change.pin);
  const touched = await db.transaction(async (tx) => {
    const before = await ownStudent(tx, teacherId, studentId);
    const log = (action: AuditAction, detail: string) => audit(tx, { teacherId, studentId, action, detail });
    const name = change.name ?? before.name;
    const sectionId = change.sectionId ?? before.sectionId;
    let alias = before.alias;

    if (sectionId !== before.sectionId) {
      const [target] = await tx.query("SELECT name FROM sections WHERE teacher_id = $1 AND id = $2", [teacherId, sectionId]);
      if (!target) throw notFound("class");
      const taken = async () => (await tx.query("SELECT 1 FROM students WHERE section_id = $1 AND alias = $2", [sectionId, alias])).length > 0;
      for (let attempt = 0; await taken(); attempt++) alias = randomAlias(attempt);
      await log("student.move", `Moved ${alias} from ${before.sectionName} to ${target.name}`);
    }
    if (name !== before.name || sectionId !== before.sectionId) {
      const index = nameIndex(sectionId, name);
      const [clash] = await tx.query("SELECT 1 FROM students WHERE section_id = $1 AND name_index = $2 AND id <> $3", [sectionId, index, studentId]);
      if (clash) throw new AppError(409, "name_taken", "That class already has a student with this name. Add a last initial first.", "name");
      await tx.query("UPDATE students SET section_id = $2, alias = $3, name_enc = $4, name_index = $5 WHERE id = $1",
        [studentId, sectionId, alias, sealName(studentId, name), index]);
    }
    if (name !== before.name) await log("student.rename", `Changed the name on ${alias}'s record`);
    if (pinHash) {
      await tx.query("UPDATE students SET pin_hash = $2 WHERE id = $1", [studentId, pinHash]);
      await endStudentSessions(tx, studentId);
      await unlockStudent(tx, sectionId, name);
      await log("student.pin_reset", `Reset ${alias}'s PIN`);
    }
    return [before.sectionId, sectionId];
  });
  touched.forEach(forgetRanking);
}

/** Erases the student: sessions, orders, ledger, holdings and watchlist go with the row. */
export async function deleteStudent(teacherId: string, studentId: string): Promise<void> {
  const { db } = await runtime();
  const sectionId = await db.transaction(async (tx) => {
    const student = await ownStudent(tx, teacherId, studentId);
    await tx.query("DELETE FROM students WHERE id = $1", [studentId]);
    await audit(tx, { teacherId, action: "student.delete", detail: `Deleted ${student.alias} from ${student.sectionName}` });
    return student.sectionId;
  });
  forgetRanking(sectionId);
}
