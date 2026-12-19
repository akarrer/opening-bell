import type { Range } from "@/lib/types";
import { badInput } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { parseSymbol } from "@/lib/server/market/symbols";
import { runtime } from "@/lib/server/runtime";
import { requireUser } from "@/lib/server/sessions";

const RANGES: Range[] = ["1D", "1W", "1M", "3M", "1Y", "5Y"];

export const GET = route<{ symbol: string }>(async ({ req, url, params }) => {
  await requireUser(req);
  const range = RANGES.find((r) => r === (url.searchParams.get("range") ?? "1D"));
  if (!range) throw badInput("Pick a time range from the list.", "range");
  return (await runtime()).market.detail(parseSymbol(params.symbol), range);
});
