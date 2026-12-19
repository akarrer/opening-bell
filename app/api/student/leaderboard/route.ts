import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { leaderboard } from "@/lib/server/valuation";

export const GET = route(async ({ req }) => leaderboard(await requireStudent(req)));
