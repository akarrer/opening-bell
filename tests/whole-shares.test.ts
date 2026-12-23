import { describe, expect, it } from "vitest";
import { estimateOrder, type AmountMode } from "@/components/student/order-math";
import { ordersFor } from "@/lib/server/orders";
import { studentPortfolio } from "@/lib/server/valuation";
import type { AssetClass, Portfolio, Quote, Side } from "@/lib/types";
import { bars, close, flat, makeWorld, open } from "./helpers/world";

const world = () => makeWorld([
  { symbol: "ACME", bars: bars([[33.37, 33.37], [60, 60]]) },
  { symbol: "THIRDS", bars: flat(20), splits: [{ t: open("2026-02-03"), numerator: 3, denominator: 2 }] },
  { symbol: "FUND", type: "MUTUALFUND", bars: flat(30) },
  { symbol: "BTC-USD", type: "CRYPTOCURRENCY", timeZone: "UTC", bars: [{ start: Date.parse("2026-01-01T00:00:00Z"), end: Date.parse("2027-01-01T00:00:00Z"), open: 46771.52, close: 46771.52 }] },
]);

describe("whole shares", () => {
  it("buys as many whole shares as the dollars cover and keeps the change", async () => {
    const w = await world(), { studentId } = await w.classroom();
    // $100 / $33.37 = 2.99 shares, so 2 shares for $66.74.
    expect(await w.order(studentId, { dollarsCents: 10_000 })).toMatchObject({ status: "filled", quantity: 2, totalCents: 6674 });
    expect((await studentPortfolio(studentId)).cashCents).toBe(1_000_000 - 6674);
  });

  it("counts the shares again at the price the order fills at", async () => {
    const w = await world(), { studentId } = await w.classroom();
    w.setTime(close("2026-02-02") + 1000);
    await w.order(studentId, { dollarsCents: 20_000 }); // 5 shares tonight, but only 3 at the $60 open
    await w.order(studentId, { symbol: "FUND", dollarsCents: 10_000 });
    w.setTime(close("2026-02-03") + 1000);
    await studentPortfolio(studentId);
    const orders = await ordersFor(studentId);
    expect(orders.find((o) => o.symbol === "ACME")).toMatchObject({ status: "filled", quantity: 3, totalCents: 18_000 });
    expect(orders.find((o) => o.symbol === "FUND")).toMatchObject({ status: "filled", quantity: 3, totalCents: 9_000 });
  });

  it("refuses parts of a share, and dollars that don't cover one", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await expect(w.order(studentId, { quantity: 1.5 })).rejects.toThrow("whole shares");
    await expect(w.order(studentId, { symbol: "FUND", quantity: 0.5 })).rejects.toThrow("whole shares");
    await expect(w.order(studentId, { dollarsCents: 3336 })).rejects.toThrow("One share costs $33.37");
    expect((await w.order(studentId, { dollarsCents: 3337 })).quantity).toBe(1);
    await w.order(studentId, { quantity: 3 });
    await expect(w.order(studentId, { side: "sell", quantity: 1.5 })).rejects.toThrow("whole shares");
    // Enough whole shares to bring in $40.
    expect((await w.order(studentId, { side: "sell", dollarsCents: 4000 })).quantity).toBe(2);
  });

  it("still lets crypto be split", async () => {
    const w = await world(), { studentId } = await w.classroom();
    expect((await w.order(studentId, { symbol: "BTC-USD", dollarsCents: 50_000 })).quantity).toBeCloseTo(0.01069, 5);
    expect((await w.order(studentId, { symbol: "BTC-USD", quantity: 0.01 })).quantity).toBe(0.01);
  });

  it("lets a part left over from a stock split go with everything else", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "THIRDS", quantity: 3 });
    w.setTime(open("2026-02-03") + 60_000);
    expect((await studentPortfolio(studentId)).holdings[0].quantity).toBe(4.5);
    await expect(w.order(studentId, { symbol: "THIRDS", side: "sell", quantity: 0.5 })).rejects.toThrow("whole shares");
    await w.order(studentId, { symbol: "THIRDS", side: "sell", quantity: 4 });
    expect((await w.order(studentId, { symbol: "THIRDS", side: "sell", sellAll: true })).quantity).toBe(0.5);
    expect((await studentPortfolio(studentId)).holdings).toEqual([]);
  });
});

describe("what the order form says", () => {
  const form = (text: string, o: { mode?: AmountMode; side?: Side; assetClass?: AssetClass; price?: number; available?: number; cash?: number } = {}) => estimateOrder({
    side: o.side ?? "buy", mode: o.mode ?? "dollars", text, sellAll: false, available: o.available ?? 0,
    quote: { symbol: "X", assetClass: o.assetClass ?? "stock", price: o.price ?? 33.37 } as Quote,
    portfolio: { buyingPowerCents: o.cash ?? 1_000_000, totalCents: 1_000_000, holdings: [], pendingOrders: [] } as unknown as Portfolio,
  });
  it("turns dollars into whole shares and their real cost", () => {
    expect(form("100")).toMatchObject({ shares: 2, cents: 6674, cashAfterCents: 1_000_000 - 6674, problem: null });
    expect(form("33.37")).toMatchObject({ shares: 1, problem: null });
    expect(form("0.30", { price: 0.1 })).toMatchObject({ shares: 3 }); // 0.3 / 0.1 is 2.9999999999999996
    expect(form("33.36")).toMatchObject({ problem: "one" });
    expect(form("20", { cash: 1000 })).toMatchObject({ problem: "cash", askedCents: 2000 });
    expect(form("100", { assetClass: "crypto" })).toMatchObject({ cents: 10_000, problem: null });
  });
  it("takes only whole numbers of shares, except for crypto or a last leftover part", () => {
    expect(form("2", { mode: "shares" })).toMatchObject({ shares: 2, problem: null });
    expect(form("2.0", { mode: "shares" })).toMatchObject({ shares: 2 });
    expect(form("2.5", { mode: "shares" })).toBeNull();
    expect(form("2.5", { mode: "shares", assetClass: "crypto" })).toMatchObject({ shares: 2.5 });
    expect(form("2.5", { mode: "shares", side: "sell", available: 4.5 })).toBeNull();
    expect(form("4.5", { mode: "shares", side: "sell", available: 4.5 })).toMatchObject({ shares: 4.5, problem: null });
  });
});
