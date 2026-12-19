import { checkCode } from "@/lib/server/auth";
import { limitByAddress, route } from "@/lib/server/http";
import { LIMITS } from "@/lib/server/rate-limit";

export const GET = route<{ code: string }>(async ({ req, params }) => {
  await limitByAddress(req, "code", LIMITS.codeByIp);
  return checkCode(params.code);
});
