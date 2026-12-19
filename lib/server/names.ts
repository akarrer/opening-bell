import { blindIndex, decrypt, encrypt } from "./crypto";

/** Names are sealed to the student's row. Only that student and their own teacher may be sent one. */
const context = (studentId: string) => `student-name:${studentId}`;
export const sealName = (studentId: string, name: string) => encrypt(name, context(studentId));
export const studentName = (studentId: string, sealed: string) => decrypt(sealed, context(studentId));

/** "  José  GARCÍA " and "jose garcia" are the same person. */
export const normalizeName = (name: string) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f.'’]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Lets us find a student by name within one section without being able to read the name. */
export const nameIndex = (sectionId: string, name: string) => blindIndex("student-name", `${sectionId}|${normalizeName(name)}`);
