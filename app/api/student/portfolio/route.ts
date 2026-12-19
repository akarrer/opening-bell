import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { studentPortfolio } from "@/lib/server/valuation";

export const GET = route(async ({ req }) => studentPortfolio(await requireStudent(req)));
