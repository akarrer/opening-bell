import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { watchedYears } from "@/lib/server/watchlist";

export const GET = route(async ({ req }) => watchedYears(await requireStudent(req)));
