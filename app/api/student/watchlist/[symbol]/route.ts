import { route } from "@/lib/server/http";
import { parseSymbol } from "@/lib/server/market/symbols";
import { requireStudent } from "@/lib/server/sessions";
import { unwatch, watch } from "@/lib/server/watchlist";

export const PUT = route<{ symbol: string }>(async ({ req, params }) => watch(await requireStudent(req), parseSymbol(params.symbol)));

export const DELETE = route<{ symbol: string }>(async ({ req, params }) => unwatch(await requireStudent(req), parseSymbol(params.symbol)));
