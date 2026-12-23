import { randomInt } from "node:crypto";
import { ASSET_CLASSES, type AssetClass, type Section, type SectionInput } from "@/lib/types";
import { audit } from "./audit";
import type { Row } from "./db";
import { iso, marketDay } from "./dates";
import { AppError, badInput, notFound } from "./errors";
import { runtime } from "./runtime";
import { forgetClass } from "./valuation";

/** No vowels (no accidental words) and no look-alikes such as 0/O, 1/I/L, 2/Z, 5/S and 8/B. */
const CODE_LETTERS = "CDFGHJKMNPQRTVWXY34679";
const newCode = () => Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

const COLUMNS: Record<keyof SectionInput, string> = {
  name: "name", period: "period", joinOpen: "join_open", tradingOpen: "trading_open", allowedAssets: "allowed_assets",
  requireReason: "require_reason", showLeaderboard: "show_leaderboard", shareMath: "share_math", archived: "archived", endsOn: "ends_on",
};

const toSection = (r: Row): Section => ({
  id: r.id as string, name: r.name as string, period: r.period as string | null, joinCode: r.join_code as string,
  joinOpen: r.join_open as boolean, tradingOpen: r.trading_open as boolean, allowedAssets: r.allowed_assets as AssetClass[],
  requireReason: r.require_reason as boolean, showLeaderboard: r.show_leaderboard as boolean, shareMath: r.share_math as boolean,
  studentCount: Number(r.student_count), createdAt: iso(new Date(r.created_at as string).getTime()), archived: r.archived as boolean,
  endsOn: r.archived ? (r.ends_on as string | null) : null,
});
const SELECT = `SELECT c.*, (SELECT count(*) FROM students s WHERE s.section_id = c.id) AS student_count
  FROM sections c WHERE c.teacher_id = $1`;

export async function listSections(teacherId: string): Promise<Section[]> {
  const { db } = await runtime();
  return (await db.query(`${SELECT} ORDER BY c.archived, c.created_at, c.id`, [teacherId])).map(toSection);
}

export async function getSection(teacherId: string, id: string): Promise<Section> {
  const { db } = await runtime();
  const [row] = await db.query(`${SELECT} AND c.id = $2`, [teacherId, id]);
  if (!row) throw notFound("class");
  return toSection(row);
}

async function unusedCode(): Promise<string> {
  const { db } = await runtime();
  for (let i = 0; i < 10; i++) {
    const code = newCode();
    if (!(await db.query("SELECT 1 FROM sections WHERE join_code = $1", [code])).length) return code;
  }
  throw new AppError(503, "try_again", "We couldn't make a class code. Try again.");
}

export async function createSection(teacherId: string, input: SectionInput & { name: string }): Promise<Section> {
  const { db, now } = await runtime();
  const s = {
    period: null, joinOpen: true, tradingOpen: true, allowedAssets: ASSET_CLASSES, requireReason: false, showLeaderboard: true, shareMath: false,
    archived: false, ...input,
  };
  const [row] = await db.query<{ id: string }>(
    `INSERT INTO sections (teacher_id, name, period, join_code, join_open, trading_open, allowed_assets, require_reason, show_leaderboard, share_math, archived, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12) RETURNING id`,
    [teacherId, s.name, s.period, await unusedCode(), s.joinOpen, s.tradingOpen, JSON.stringify(s.allowedAssets), s.requireReason,
      s.showLeaderboard, s.shareMath, s.archived, iso(now())]);
  return getSection(teacherId, row.id);
}

export async function updateSection(teacherId: string, id: string, input: SectionInput): Promise<Section> {
  const { db } = await runtime();
  input = await withLastDay(teacherId, id, input);
  const changes = (Object.keys(input) as (keyof SectionInput)[]).filter((k) => input[k] !== undefined);
  if (changes.length) {
    const sets = changes.map((k, i) => `${COLUMNS[k]} = $${i + 3}${k === "allowedAssets" ? "::jsonb" : ""}`).join(", ");
    const values = changes.map((k) => (k === "allowedAssets" ? JSON.stringify(input[k]) : input[k]));
    await db.query(`UPDATE sections SET ${sets} WHERE teacher_id = $1 AND id = $2`, [teacherId, id, ...values]);
  }
  forgetClass(id);
  return getSection(teacherId, id);
}

/** Archiving a class fixes its results on a last day: the one the teacher picked, or today. */
async function withLastDay(teacherId: string, id: string, input: SectionInput): Promise<SectionInput> {
  if (input.archived === undefined && input.endsOn === undefined) return input;
  const { now } = await runtime();
  const before = await getSection(teacherId, id), today = marketDay(now());
  if (!(input.archived ?? before.archived)) return { ...input, endsOn: undefined };
  const endsOn = input.endsOn ?? before.endsOn ?? today;
  if (endsOn > today) throw badInput("Pick a last day that has already happened.", "endsOn");
  if (endsOn < marketDay(Date.parse(before.createdAt))) throw badInput("Pick a last day after the section was made.", "endsOn");
  return { ...input, endsOn };
}

/** The old code stops working at once. Students already in the class stay signed in. */
export async function rotateCode(teacherId: string, id: string): Promise<Section> {
  const { db } = await runtime();
  await db.query("UPDATE sections SET join_code = $3 WHERE teacher_id = $1 AND id = $2", [teacherId, id, await unusedCode()]);
  return getSection(teacherId, id);
}

/** Erases the section and everything its students did. */
export async function deleteSection(teacherId: string, id: string): Promise<void> {
  const { db } = await runtime();
  await db.transaction(async (tx) => {
    const [students] = await tx.query<{ n: string }>(
      "SELECT count(*) AS n FROM students s JOIN sections c ON c.id = s.section_id WHERE c.teacher_id = $1 AND c.id = $2", [teacherId, id]);
    const [row] = await tx.query("DELETE FROM sections WHERE teacher_id = $1 AND id = $2 RETURNING name", [teacherId, id]);
    if (!row) throw notFound("class");
    await audit(tx, { teacherId, action: "section.delete", detail: `Deleted the class ${row.name} and ${students.n} student records` });
  });
  forgetClass(id);
}
