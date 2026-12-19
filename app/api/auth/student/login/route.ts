import { signInStudent } from "@/lib/server/auth";
import { limitByAddress, readBody, route } from "@/lib/server/http";
import { studentLoginInput } from "@/lib/server/inputs";
import { LIMITS } from "@/lib/server/rate-limit";
import { signInResponse } from "@/lib/server/sessions";

export const POST = route(async ({ req }) => {
  await limitByAddress(req, "sign-in", LIMITS.signInByIp);
  const id = await signInStudent(await readBody(req, studentLoginInput));
  return signInResponse(req, { role: "student", id });
});
