import { route } from "@/lib/server/http";
import { describe, requireUser } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => describe(await requireUser(req)));
