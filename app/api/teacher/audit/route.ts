import { auditFor } from "@/lib/server/audit";
import { route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => auditFor(await requireTeacher(req)));
