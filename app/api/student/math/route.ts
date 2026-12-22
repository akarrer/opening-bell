import { route } from "@/lib/server/http";
import { requireStudent } from "@/lib/server/sessions";
import { classMath } from "@/lib/server/valuation";

export const GET = route(async ({ req }) => classMath(await requireStudent(req)));
