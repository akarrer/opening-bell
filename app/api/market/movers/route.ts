import { route } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";
import { requireUser } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => {
  await requireUser(req);
  return (await runtime()).market.movers();
});
