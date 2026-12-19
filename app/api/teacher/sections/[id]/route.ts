import { idParam, readBody, route } from "@/lib/server/http";
import { sectionUpdateInput } from "@/lib/server/inputs";
import { deleteSection, updateSection } from "@/lib/server/sections";
import { requireTeacher } from "@/lib/server/sessions";

export const PATCH = route<{ id: string }>(async ({ req, params }) =>
  updateSection(await requireTeacher(req), idParam(params.id, "class"), await readBody(req, sectionUpdateInput)));

export const DELETE = route<{ id: string }>(async ({ req, params }) => deleteSection(await requireTeacher(req), idParam(params.id, "class")));
