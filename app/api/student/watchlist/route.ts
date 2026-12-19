import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { watchlist } from "@/lib/server/watchlist";

export const GET = route(async ({ req }) => watchlist(await requireStudent(req)));
