import { idParam, route } from "@/lib/server/http";
import { rotateCode } from "@/lib/server/sections";
import { requireTeacher } from "@/lib/server/sessions";

export const POST = route<{ id: string }>(async ({ req, params }) => rotateCode(await requireTeacher(req), idParam(params.id, "class")));
