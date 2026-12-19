import { overallAnalytics } from "@/lib/server/analytics";
import { route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => overallAnalytics(await requireTeacher(req)));
