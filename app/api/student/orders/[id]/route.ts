import { idParam, route } from "@/lib/server/http";
import { cancelOrder } from "@/lib/server/orders";
import { requireStudent } from "@/lib/server/sessions";

export const DELETE = route<{ id: string }>(async ({ req, params }) => cancelOrder(await requireStudent(req), idParam(params.id, "order")));
