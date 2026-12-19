import { route } from "@/lib/server/http";
import { signOutResponse } from "@/lib/server/sessions";

export const POST = route(async ({ req }) => signOutResponse(req));
