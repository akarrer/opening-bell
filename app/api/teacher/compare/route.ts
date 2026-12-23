import { classResults } from "@/lib/server/analytics";
import { route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => classResults(await requireTeacher(req)));
