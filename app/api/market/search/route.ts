import { badInput } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";
import { requireUser } from "@/lib/server/sessions";

export const GET = route(async ({ req, url }) => {
  await requireUser(req);
  const query = (url.searchParams.get("q") ?? "").trim();
  if (!query) return [];
  if (query.length > 60) throw badInput("Try a shorter search.", "q");
  return (await runtime()).market.search(query);
});
