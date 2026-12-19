import { sectionAnalytics } from "@/lib/server/analytics";
import { idParam, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route<{ id: string }>(async ({ req, params }) => sectionAnalytics(await requireTeacher(req), idParam(params.id, "class")));
