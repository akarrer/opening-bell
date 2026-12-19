import { readBody, route } from "@/lib/server/http";
import { sectionCreateInput } from "@/lib/server/inputs";
import { createSection, listSections } from "@/lib/server/sections";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => listSections(await requireTeacher(req)));

export const POST = route(async ({ req }) => createSection(await requireTeacher(req), await readBody(req, sectionCreateInput)));
