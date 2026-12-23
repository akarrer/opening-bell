import { sectionAnalytics } from "@/lib/server/analytics";
import { rangeParam } from "@/lib/server/date-range";
import { idParam, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route<{ id: string }>(async ({ req, url, params }) => sectionAnalytics(await requireTeacher(req), idParam(params.id, "class"), rangeParam(url)));
