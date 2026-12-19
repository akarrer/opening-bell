import { deleteTeacher } from "@/lib/server/auth";
import { readBody, route } from "@/lib/server/http";
import { passwordInput } from "@/lib/server/inputs";
import { requireTeacher, signOutResponse } from "@/lib/server/sessions";

export const POST = route(async ({ req }) => {
  const teacherId = await requireTeacher(req);
  await deleteTeacher(teacherId, (await readBody(req, passwordInput)).password);
  return signOutResponse(req);
});
