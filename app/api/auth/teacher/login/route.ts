import { signInTeacher } from "@/lib/server/auth";
import { limitByAddress, readBody, route } from "@/lib/server/http";
import { teacherLoginInput } from "@/lib/server/inputs";
import { LIMITS } from "@/lib/server/rate-limit";
import { signInResponse } from "@/lib/server/sessions";

export const POST = route(async ({ req }) => {
  await limitByAddress(req, "sign-in", LIMITS.signInByIp);
  const id = await signInTeacher(await readBody(req, teacherLoginInput));
  return signInResponse(req, { role: "teacher", id });
});
