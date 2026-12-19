import { badInput } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { parseSymbol } from "@/lib/server/market/symbols";
import { runtime } from "@/lib/server/runtime";
import { requireUser } from "@/lib/server/sessions";

export const GET = route(async ({ req, url }) => {
  await requireUser(req);
  const symbols = [...new Set((url.searchParams.get("symbols") ?? "").split(",").filter(Boolean).map(parseSymbol))];
  if (symbols.length > 60) throw badInput("Ask for 60 symbols or fewer.", "symbols");
  return (await runtime()).market.quotes(symbols);
});
