import { json } from "@/lib/server/http";
import { runtime } from "@/lib/server/runtime";

/** For the host's health check. Says only whether the app and its database answer. */
export async function GET() {
  try {
    const { db } = await runtime();
    await db.query("SELECT 1");
    return json({ ok: true });
  } catch {
    return json({ ok: false }, { status: 503 });
  }
}
