import { exportName, exportStudent } from "@/lib/server/exports";
import { download, idParam, refuseCrossSite, route } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route<{ id: string }>(async ({ req, params }) => {
  refuseCrossSite(req);
  const record = await exportStudent(await requireTeacher(req), idParam(params.id, "student"));
  return download(JSON.stringify(record, null, 2), exportName("student record", (await runtime()).now(), "json"), "application/json");
});
