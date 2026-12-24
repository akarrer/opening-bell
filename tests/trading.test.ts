import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { currentAccounts } from "@/lib/server/accounts";
import { cancelOrder, ordersFor, placeOrder } from "@/lib/server/orders";
import { studentPortfolio } from "@/lib/server/valuation";
import { updateSection } from "@/lib/server/sections";
import { bars, close, flat, makeWorld, open, type World } from "./helpers/world";

let w: World;
beforeEach(async () => {
  w = await makeWorld([
    { symbol: "ACME", bars: bars([[100, 102], [110, 111], [120, 121], [130, 131], [140, 141], [150, 151], [160, 161]]) },
    { symbol: "FUND", type: "MUTUALFUND", bars: bars([[50, 50], [51, 51], [52, 52], [53, 53], [54, 54], [55, 55], [56, 56]]) },
    { symbol: "BTC-USD", type: "CRYPTOCURRENCY", timeZone: "UTC", bars: [{ start: Date.parse("2026-01-01T00:00:00Z"), end: Date.parse("2027-01-01T00:00:00Z"), open: 46771.52, close: 46771.52 }] },
    { symbol: "IDX", type: "INDEX", bars: flat(10) },
  ]);
});

/** Cash and holdings must always equal the sum of the ledger. */
async function expectBooksBalance(studentId: string) {
  const [s] = await w.db.query("SELECT starting_cents, cash_cents FROM students WHERE id = $1", [studentId]);
  const [l] = await w.db.query("SELECT coalesce(sum(cash_delta),0) AS cash FROM ledger WHERE student_id = $1", [studentId]);
  expect(Number(s.cash_cents)).toBe(Number(s.starting_cents) + Number(l.cash));
  const fromLedger = await w.db.query("SELECT symbol, sum(micros_delta)::text AS m, sum(cost_delta)::text AS c FROM ledger WHERE student_id = $1 GROUP BY symbol HAVING sum(micros_delta) <> 0 ORDER BY symbol", [studentId]);
  const held = await w.db.query("SELECT symbol, micros::text AS m, cost_cents::text AS c FROM holdings WHERE student_id = $1 ORDER BY symbol", [studentId]);
  expect(held).toEqual(fromLedger);
}

describe("open market", () => {
  it("fills now, and a repeated click returns the same order", async () => {
    const { studentId } = await w.classroom();
    const request = { symbol: "acme", side: "buy" as const, dollarsCents: 100_000, clientId: randomUUID(), reason: " I like it " };
    const results = await Promise.all([placeOrder(studentId, request), placeOrder(studentId, request), placeOrder(studentId, request)]);
    expect(new Set(results.map((o) => o.id)).size).toBe(1);
    expect(results[0]).toMatchObject({ status: "filled", quantity: 10, price: 100, totalCents: 100_000, reason: "I like it", realizedCents: null });
    expect((await studentPortfolio(studentId)).cashCents).toBe(900_000);
    await expectBooksBalance(studentId);
  });

  it("can't be overspent by parallel orders", async () => {
    const { studentId } = await w.classroom();
    const tries = await Promise.allSettled(Array.from({ length: 8 }, () => w.order(studentId, { dollarsCents: 300_000 })));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(3);
    const p = await studentPortfolio(studentId);
    expect(p.cashCents).toBe(100_000);
    const sells = await Promise.allSettled(Array.from({ length: 4 }, () => w.order(studentId, { side: "sell", quantity: 50 })));
    expect(sells.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    await expectBooksBalance(studentId);
  });

  it("sells everything with no dust, and never creates money", async () => {
    const { studentId } = await w.classroom();
    for (const dollarsCents of [12_345, 777, 100]) await w.order(studentId, { symbol: "BTC-USD", dollarsCents });
    const held = (await studentPortfolio(studentId)).holdings[0];
    expect(held.costCents).toBeLessThanOrEqual(13_222);
    const sold = await w.order(studentId, { symbol: "BTC-USD", side: "sell", sellAll: true });
    const p = await studentPortfolio(studentId);
    expect(p.holdings).toEqual([]);
    expect(p.cashCents).toBeLessThanOrEqual(1_000_000);
    expect(p.cashCents).toBeGreaterThan(1_000_000 - 5);
    expect(sold.realizedCents).toBe(sold.totalCents! - held.costCents);
    await expectBooksBalance(studentId);
  });

  it("selling the dollar value shown on screen sells it all", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "BTC-USD", dollarsCents: 50_001 });
    const { valueCents } = (await studentPortfolio(studentId)).holdings[0];
    await w.order(studentId, { symbol: "BTC-USD", side: "sell", dollarsCents: valueCents });
    expect((await studentPortfolio(studentId)).holdings).toEqual([]);
  });

  it("reports gain against average cost", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 10 }); // at 100
    w.setTime(open("2026-02-04") + 60_000);
    await w.order(studentId, { quantity: 10 }); // at 120, so the average is 110
    const sold = await w.order(studentId, { side: "sell", quantity: 5 });
    expect(sold.realizedCents).toBe(5 * 10_00);
    const [h] = (await studentPortfolio(studentId)).holdings;
    expect(h).toMatchObject({ quantity: 15, costCents: 165_000, valueCents: 180_000 });
  });

  it("explains what it won't do", async () => {
    const { studentId } = await w.classroom();
    await expect(w.order(studentId, { dollarsCents: 99 })).rejects.toThrow("at least $1.00");
    await expect(w.order(studentId, { dollarsCents: 1_000_001 })).rejects.toThrow("You have $10,000.00 to spend");
    await expect(w.order(studentId, { side: "sell", quantity: 1 })).rejects.toThrow("don't own any ACME");
    await expect(w.order(studentId, { symbol: "IDX", dollarsCents: 500 })).rejects.toThrow("market index");
    await expect(w.order(studentId, { symbol: "NOPE", dollarsCents: 500 })).rejects.toThrow("couldn't find that symbol");
  });

  it("refuses old, odd or missing prices", async () => {
    const { studentId } = await w.classroom();
    const asset = w.feed.assets.get("ACME")!;
    w.setTime(open("2026-02-02") + 3 * 3_600_000);
    asset.live = { price: 100, at: open("2026-02-02") + 60_000 };
    await expect(w.order(studentId, { dollarsCents: 500 })).rejects.toMatchObject({ code: "price_too_old" });
    w.setTime(w.now() + 60_000);
    asset.live = { price: 0.0001, at: w.now() };
    await expect(w.order(studentId, { dollarsCents: 500 })).rejects.toMatchObject({ code: "odd_price" });
    w.setTime(w.now() + 60_000);
    w.feed.down = true;
    await expect(w.order(studentId, { dollarsCents: 500 })).rejects.toMatchObject({ code: "prices_unavailable" });
    expect(await ordersFor(studentId)).toEqual([]);
  });
});

describe("closed market", () => {
  it("waits, then fills at the next open", async () => {
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-06") + 3_600_000); // Friday evening
    const order = await w.order(studentId, { dollarsCents: 150_000 });
    expect(order).toMatchObject({ status: "pending", price: null });
    w.setTime(Date.parse("2026-02-08T18:00:00Z"));
    let p = await studentPortfolio(studentId);
    expect(p).toMatchObject({ cashCents: 1_000_000, buyingPowerCents: 850_000 });
    expect(p.pendingOrders).toHaveLength(1);
    w.setTime(close("2026-02-09") + 60_000); // only looked at after Monday's close
    p = await studentPortfolio(studentId);
    expect(p.pendingOrders).toEqual([]);
    const [filled] = await ordersFor(studentId);
    expect(filled).toMatchObject({ status: "filled", price: 150, quantity: 10, filledAt: new Date(open("2026-02-09")).toISOString() });
    await expectBooksBalance(studentId);
  });

  it("settles once when many requests arrive together", async () => {
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-02") + 1000);
    await w.order(studentId, { dollarsCents: 110_000 });
    w.setTime(open("2026-02-03") + 60_000);
    await Promise.all(Array.from({ length: 6 }, () => currentAccounts({ studentId })));
    expect((await studentPortfolio(studentId)).cashCents).toBe(890_000);
  });

  it("treats a holiday as closed", async () => {
    const { studentId } = await w.classroom();
    const holiday = { start: open("2026-02-09") - 2 * 86_400_000, end: close("2026-02-09") - 2 * 86_400_000 };
    w.feed.assets.get("ACME")!.idleSession = holiday; // the feed lists hours, but nothing trades
    w.setTime(holiday.start + 3_600_000);
    expect((await w.order(studentId, { quantity: 1 })).status).toBe("pending");
  });

  it("reserves cash and shares, and cancelling gives them back", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 10 });
    w.setTime(close("2026-02-02") + 1000);
    const buy = await w.order(studentId, { dollarsCents: 880_000 });
    await expect(w.order(studentId, { dollarsCents: 30_000 })).rejects.toMatchObject({ code: "not_enough_cash" });
    const sell = await w.order(studentId, { side: "sell", quantity: 6 });
    await expect(w.order(studentId, { side: "sell", quantity: 5 })).rejects.toThrow("You have 4 shares");
    expect((await cancelOrder(studentId, buy.id)).status).toBe("cancelled");
    await cancelOrder(studentId, sell.id);
    expect((await studentPortfolio(studentId)).buyingPowerCents).toBe(900_000);
    await w.order(studentId, { side: "sell", sellAll: true });
    await w.order(studentId, { dollarsCents: 30_000 });
  });

  it("buys what cash covers when the price jumps overnight", async () => {
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-02") + 1000); // closes at 102
    await w.order(studentId, { quantity: 98 }); // $9,996 tonight, $10,780 at the open
    w.setTime(open("2026-02-03") + 60_000);
    const p = await studentPortfolio(studentId);
    const [o] = await ordersFor(studentId);
    expect(o.quantity).toBe(90);
    expect(o.statusNote).toContain("as many shares as your cash could cover");
    expect(p.cashCents).toBeGreaterThanOrEqual(0);
    await expectBooksBalance(studentId);
  });

  it("can't be cancelled once the open has passed", async () => {
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-02") + 1000);
    const o = await w.order(studentId, { quantity: 1 });
    w.setTime(open("2026-02-03") + 60_000);
    await expect(cancelOrder(studentId, o.id)).rejects.toMatchObject({ status: 409 });
    expect((await ordersFor(studentId))[0].status).toBe("filled");
  });
});

describe("mutual funds", () => {
  it("shows yesterday's price, dated yesterday, while the market is open", async () => {
    w.setTime(open("2026-02-03") + 3_600_000);
    const [q] = await w.market.quotes(["FUND"]);
    expect(q).toMatchObject({ price: 50, marketOpen: false });
    expect(Date.parse(q.asOf)).toBe(close("2026-02-02"));
  });
  it("dates the price at that day's own close when the session after it is a short one", async () => {
    w.setTime(open("2026-02-03") + 3_600_000);
    w.feed.assets.get("SPY")!.idleSession = { start: open("2026-02-03"), end: open("2026-02-03") + 3.5 * 3_600_000 };
    const [q] = await w.market.quotes(["FUND"]);
    expect(Date.parse(q.asOf)).toBe(close("2026-02-02"));
  });
  it("gets today's closing price when ordered before the close", async () => {
    const { studentId } = await w.classroom();
    w.setTime(open("2026-02-03") + 3_600_000);
    const o = await w.order(studentId, { symbol: "FUND", dollarsCents: 51_000 });
    expect(o.status).toBe("pending");
    w.setTime(close("2026-02-03") + 60_000);
    await studentPortfolio(studentId);
    expect((await ordersFor(studentId))[0]).toMatchObject({ status: "filled", price: 51, quantity: 10 });
  });
  it("gets the next day's closing price when ordered after the close, and can't be cancelled after that close", async () => {
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-03") + 60_000);
    const o = await w.order(studentId, { symbol: "FUND", dollarsCents: 52_000 });
    await studentPortfolio(studentId);
    expect((await ordersFor(studentId))[0].status).toBe("pending");
    w.setTime(close("2026-02-04") + 60_000);
    await expect(cancelOrder(studentId, o.id)).rejects.toMatchObject({ status: 409 });
    expect((await ordersFor(studentId))[0]).toMatchObject({ status: "filled", price: 52 });
  });
});

describe("class rules", () => {
  it("applies paused trading, allowed assets and reasons, but always lets students sell what they own", async () => {
    const { teacherId, sectionId, studentId } = await w.classroom();
    await w.order(studentId, { quantity: 2 });
    await updateSection(teacherId, sectionId, { allowedAssets: ["etf"], requireReason: true });
    await expect(w.order(studentId, { quantity: 1 })).rejects.toMatchObject({ code: "bad_input", field: "reason" });
    await expect(w.order(studentId, { quantity: 1, reason: "why not" })).rejects.toThrow("single stocks");
    await w.order(studentId, { side: "sell", quantity: 1, reason: "done" });
    await updateSection(teacherId, sectionId, { tradingOpen: false });
    await expect(w.order(studentId, { side: "sell", quantity: 1, reason: "done" })).rejects.toMatchObject({ code: "trading_closed" });
  });
});
