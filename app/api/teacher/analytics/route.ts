import { overallAnalytics } from "@/lib/server/analytics";
import { rangeParam } from "@/lib/server/date-range";
import { route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req, url }) => overallAnalytics(await requireTeacher(req), rangeParam(url)));
