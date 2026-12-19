import { readBody, route } from "@/lib/server/http";
import { preferencesInput, savePreferences } from "@/lib/server/preferences";
import { requireUser } from "@/lib/server/sessions";

export const PUT = route(async ({ req }) => savePreferences(await requireUser(req), await readBody(req, preferencesInput)));
