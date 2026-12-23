import { z } from "zod";
import { ASSET_CLASSES, type OrderRequest } from "@/lib/types";

/** Every request body, checked in one place. Messages that end in a period are shown to the user. */
const line = (max: number, empty: string) => z.string(empty).trim().min(1, empty).max(max, `Use ${max} letters or fewer.`)
  .refine((s) => !/[\p{Cc}<>]/u.test(s), "Use plain letters and numbers only.");

export const personName = line(60, "Enter your name.")
  .refine((s) => /\p{L}/u.test(s), "Enter a name with letters.")
  .refine((s) => !/@|\d{4,}/.test(s), "Use just a name. Don't use an email or ID number.");

const pin = z.string("Enter a 6-digit PIN.").regex(/^\d{6}$/, "Your PIN must be 6 numbers.");

/** 000000, 123456, 987654, 121212, 123123 and 112233 are the first ones anyone would guess. */
export function isEasyPin(p: string): boolean {
  const steps = [...p].slice(1).map((d, i) => (Number(d) - Number(p[i]) + 10) % 10);
  const steady = steps.every((s) => s === steps[0]) && [0, 1, 9].includes(steps[0]);
  return steady || p === p.slice(0, 2).repeat(3) || p === p.slice(0, 3).repeat(2) || /^(\d)\1(\d)\2(\d)\3$/.test(p);
}
export const newPin = pin.refine((p) => !isEasyPin(p), "That PIN is too easy to guess. Mix up the numbers.");

const code = z.string("Enter your class code.").max(20, "Check your class code.");
export const normalizeCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const joinInput = z.strictObject({ code, name: personName, pin: newPin });
export const studentLoginInput = z.strictObject({ code, name: z.string("Enter your name.").max(200, "Check your name."), pin });

export const teacherSignupInput = z.strictObject({
  name: line(60, "Enter your name."),
  email: z.string("Enter your email.").trim().toLowerCase().max(200, "Check your email.").pipe(z.email("Enter a full email address.")),
  password: z.string("Enter a password.").min(10, "Use at least 10 characters.").max(200, "Use 200 characters or fewer."),
  inviteCode: z.string().max(200).optional(),
});
export const teacherLoginInput = z.strictObject({
  email: z.string("Enter your email.").trim().toLowerCase().max(200, "Check your email."),
  password: z.string("Enter your password.").max(200, "Check your password."),
});
export const passwordInput = z.strictObject({ password: z.string("Enter your password.").max(200, "Check your password.") });

export const sectionUpdateInput = z.strictObject({
  name: line(60, "Give the class a name."),
  period: z.string().trim().max(20, "Use 20 letters or fewer.").nullable().transform((p) => p || null),
  joinOpen: z.boolean(), tradingOpen: z.boolean(), requireReason: z.boolean(), showLeaderboard: z.boolean(), shareMath: z.boolean(), archived: z.boolean(), endsOn: z.iso.date("Pick the last day."),
  allowedAssets: z.array(z.enum(ASSET_CLASSES)).min(1, "Pick at least one kind of investment.")
    .transform((list) => ASSET_CLASSES.filter((a) => list.includes(a))),
}).partial();
export const sectionCreateInput = sectionUpdateInput.required({ name: true });

export const studentUpdateInput = z.strictObject({ name: personName, sectionId: z.uuid("Pick a class."), pin: newPin }).partial();

export const orderInput: z.ZodType<OrderRequest> = z.strictObject({
  symbol: z.string("Pick something to trade.").max(40, "Check the symbol."),
  side: z.enum(["buy", "sell"]),
  dollarsCents: z.number("Enter an amount.").int("Enter an amount in whole cents.").positive("Enter an amount above zero.")
    .max(1e12, "That amount is too big.").optional(),
  quantity: z.number("Enter how many shares.").min(0.000001, "Enter a number above zero.").max(1e12, "That number is too big.").optional(),
  sellAll: z.boolean().optional(),
  reason: z.string().max(500, "Use 500 letters or fewer.").optional(),
  clientId: z.uuid(),
}).superRefine((o, ctx) => {
  const ways = [o.dollarsCents !== undefined, o.quantity !== undefined, o.sellAll === true].filter(Boolean).length;
  if (ways !== 1) ctx.addIssue({ code: "custom", message: "Enter one amount: dollars or shares.", path: ["dollarsCents"] });
  if (o.sellAll && o.side !== "sell") ctx.addIssue({ code: "custom", message: "Sell all only works when you sell.", path: ["sellAll"] });
});
