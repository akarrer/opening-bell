import { currentAccounts } from "@/lib/server/accounts";
import { readBody, route } from "@/lib/server/http";
import { orderInput } from "@/lib/server/inputs";
import { ordersFor, placeOrder } from "@/lib/server/orders";
import { countAttempt, LIMITS } from "@/lib/server/rate-limit";
import { requireStudent } from "@/lib/server/sessions";

export const GET = route(async ({ req }) => {
  const studentId = await requireStudent(req);
  await currentAccounts({ studentId }); // fills waiting orders that are due
  return ordersFor(studentId);
});

export const POST = route(async ({ req }) => {
  const studentId = await requireStudent(req);
  const order = await readBody(req, orderInput);
  await countAttempt(`orders:${studentId}`, LIMITS.orders, "That's a lot of orders at once. Wait a minute, then try again.");
  return placeOrder(studentId, order);
});
