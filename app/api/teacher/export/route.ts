import { exportCsv, exportName } from "@/lib/server/exports";
import { download, refuseCrossSite, route } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";
import { requireTeacher } from "@/lib/server/sessions";

export const GET = route(async ({ req, url }) => {
  refuseCrossSite(req);
  const teacherId = await requireTeacher(req);
  const { label, csv } = await exportCsv(teacherId, null, url.searchParams.get("identified") === "1");
  return download(csv, exportName(label, (await runtime()).now(), "csv"), "text/csv");
});
