import { exportCsv, exportName } from "@/lib/server/exports";
import { download, idParam, refuseCrossSite, route } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route<{ id: string }>(async ({ req, url, params }) => {
  refuseCrossSite(req);
  const teacherId = await requireTeacher(req);
  const { label, csv } = await exportCsv(teacherId, idParam(params.id, "class"), url.searchParams.get("identified") === "1");
  return download(csv, exportName(label, (await runtime()).now(), "csv"), "text/csv");
});
