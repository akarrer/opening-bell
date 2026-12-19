import { signUpTeacher } from "@/lib/server/auth";
import { limitByAddress, readBody, route } from "@/lib/server/http";
import { teacherSignupInput } from "@/lib/server/inputs";
import { LIMITS } from "@/lib/server/rate-limit";
import { signInResponse } from "@/lib/server/sessions";

export const POST = route(async ({ req }) => {
  await limitByAddress(req, "signup", LIMITS.signupByIp);
  const id = await signUpTeacher(await readBody(req, teacherSignupInput));
  return signInResponse(req, { role: "teacher", id });
});
