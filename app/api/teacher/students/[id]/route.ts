import { idParam, readBody, route } from "@/lib/server/http";
import { studentUpdateInput } from "@/lib/server/inputs";
import { requireTeacher } from "@/lib/server/sessions";
import { deleteStudent, studentDetail, updateStudent } from "@/lib/server/students";

export const GET = route<{ id: string }>(async ({ req, params }) => studentDetail(await requireTeacher(req), idParam(params.id, "student")));

export const PATCH = route<{ id: string }>(async ({ req, params }) =>
  updateStudent(await requireTeacher(req), idParam(params.id, "student"), await readBody(req, studentUpdateInput)));

export const DELETE = route<{ id: string }>(async ({ req, params }) => deleteStudent(await requireTeacher(req), idParam(params.id, "student")));
