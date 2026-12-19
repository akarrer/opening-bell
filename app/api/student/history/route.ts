import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { studentHistory } from "@/lib/server/valuation";

export const GET = route(async ({ req }) => studentHistory(await requireStudent(req)));
