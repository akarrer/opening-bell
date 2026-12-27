import { beforeEach, describe, expect, it } from "vitest";
import { ordersFor } from "@/lib/server/orders";
import { studentHistory, studentPortfolio } from "@/lib/server/valuation";
import { bars, close, flat, makeWorld, open, type World } from "./helpers/world";

let w: World;
const days = (count: number, price: number) => Array.from({ length: count }, (_, i) => {
  const start = Date.parse("2026-02-01T00:00:00Z") + i * 86_400_000;
  return { start, end: start + 86_400_000, open: price + i, close: price + i + 1 };
});
beforeEach(async () => {
  w = await makeWorld([
    { symbol: "PAYS", bars: flat(20), dividends: [{ t: open("2026-02-04"), amount: 0.5 }, { t: open("2026-02-09"), amount: 0.5 }] },
    // 2-for-1 on the 4th. The feed shows earlier prices halved, so 50 here really traded at 100.
    { symbol: "SPLT", bars: bars([[50, 50], [50, 52], [53, 54], [55, 55], [55, 55], [55, 55], [55, 55]]), splits: [{ t: open("2026-02-04"), numerator: 2, denominator: 1 }] },
    { symbol: "SHEL.L", currency: "GBp", timeZone: "Europe/London", bars: flat(3000) },
    { symbol: "GBPUSD=X", type: "CURRENCY", timeZone: "Europe/London", bars: flat(1.25) },
    { symbol: "BTC-USD", type: "CRYPTOCURRENCY", timeZone: "UTC", bars: days(12, 1000) },
  ]);
});

describe("dividends", () => {
  it("pays for shares held before the ex-date, once", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "PAYS", quantity: 100 });
    w.setTime(open("2026-02-04") + 3_600_000);
    await w.order(studentId, { symbol: "PAYS", quantity: 50 }); // on the ex-date: too late for this one
    await Promise.all([studentPortfolio(studentId), studentPortfolio(studentId)]);
    expect((await studentPortfolio(studentId)).dividendsCents).toBe(50_00);
    w.setTime(close("2026-02-09"));
    const p = await studentPortfolio(studentId);
    expect(p.dividendsCents).toBe(50_00 + 75_00);
    expect(p.gainCents).toBe(125_00);
  });
});

describe("splits", () => {
  it("doubles the shares, keeps the cost, and leaves past values alone", async () => {
    const { studentId } = await w.classroom();
    // Before the split happens the feed still shows the real price.
    const asset = w.feed.assets.get("SPLT")!;
    asset.live = { price: 100, at: w.now() };
    await w.order(studentId, { symbol: "SPLT", quantity: 10 });
    asset.live = undefined;
    w.setTime(open("2026-02-04") + 60_000);
    const p = await studentPortfolio(studentId);
    expect(p.holdings[0]).toMatchObject({ quantity: 20, costCents: 100_000, valueCents: 20 * 53_00 });
    const history = await studentHistory(studentId);
    expect(history.map((h) => h.valueCents)).toEqual([1_000_000, 1_004_000, 1_006_000]); // 100, 104 before; 53 x 20 after
    expect(history.map((h) => h.date)).toEqual(["2026-02-02", "2026-02-03", "2026-02-04"]);
  });
  it("adjusts waiting share orders", async () => {
    const { studentId } = await w.classroom();
    const asset = w.feed.assets.get("SPLT")!;
    w.setTime(close("2026-02-03") + 1000);
    asset.live = { price: 104, at: close("2026-02-03") };
    await w.order(studentId, { symbol: "SPLT", quantity: 3 });
    asset.live = undefined;
    w.setTime(open("2026-02-04") + 60_000);
    await studentPortfolio(studentId);
    expect((await ordersFor(studentId))[0]).toMatchObject({ status: "filled", quantity: 6, price: 53 });
  });
});

describe("foreign listings", () => {
  it("turns pence into dollars", async () => {
    const { studentId } = await w.classroom();
    const o = await w.order(studentId, { symbol: "SHEL.L", quantity: 2 });
    expect(o).toMatchObject({ price: 37.5, totalCents: 7500 }); // 3000p = 30 pounds x 1.25
    const [q] = await w.market.quotes(["SHEL.L"]);
    expect(q).toMatchObject({ price: 37.5, nativeCurrency: "GBp" });
  });
});

describe("the past year", () => {
  const daily = (count: number) => Array.from({ length: count }, (_, i) => {
    const start = open("2026-02-02") - (count - 1 - i) * 86_400_000;
    return { start, end: start + 23_400_000, open: 100 + i, close: 100 + i };
  });
  it("compares the first price with the newest, and says when a company is too new", async () => {
    w.feed.add({ symbol: "OLD", bars: daily(360) });
    w.feed.add({ symbol: "NEW", bars: daily(40) });
    const [old, fresh, ...rest] = await w.market.pastYear(["OLD", "NOPE", "NEW"]);
    expect(rest).toEqual([]);
    expect(old).toMatchObject({ symbol: "OLD", since: null });
    expect(old.points).toHaveLength(53);
    expect(old.changePct).toBeCloseTo(old.points[52] / old.points[0] - 1);
    expect(old.changePct).toBeCloseTo(3.59);
    expect(fresh).toMatchObject({ symbol: "NEW", since: "2025-12-25T14:30:00.000Z" });
    expect(fresh.points).toHaveLength(40);
  });
});

describe("history", () => {
  it("has one point for someone who joined today", async () => {
    const { studentId } = await w.classroom();
    expect(await studentHistory(studentId)).toEqual([{ date: "2026-02-02", valueCents: 1_000_000, benchmarkCents: 1_000_000 }]);
  });
  it("includes weekends for crypto and carries stocks across them", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "BTC-USD", quantity: 1 }); // at 1001, Monday
    w.setTime(Date.parse("2026-02-08T18:00:00Z")); // Sunday
    const history = await studentHistory(studentId);
    expect(history.map((h) => h.date)).toEqual(["2026-02-02", "2026-02-03", "2026-02-04", "2026-02-05", "2026-02-06", "2026-02-07", "2026-02-08"]);
    const saturday = history.find((h) => h.date === "2026-02-07")!;
    expect(saturday.valueCents).toBe(1_000_000 - 100_100 + 100_700); // the 7th closed at 1007
    expect(saturday.benchmarkCents).toBe(1_000_000);
  });
  it("benchmark counts from the join day and puts dividends back in", async () => {
    w.feed.add({ symbol: "SPY", type: "ETF", bars: bars([[400, 400], [400, 410], [410, 420], [420, 440]]), dividends: [{ t: open("2026-02-04"), amount: 4.2 }] });
    const { studentId } = await w.classroom();
    w.setTime(close("2026-02-05") + 1000);
    expect((await studentHistory(studentId)).map((h) => h.benchmarkCents)).toEqual([1_000_000, 1_025_000, 1_060_500, 1_111_000]);
  });
});

describe("today's change", () => {
  it("counts new shares from what was paid and old ones from yesterday's close", async () => {
    w.feed.add({ symbol: "MOVE", bars: bars([[10, 10], [12, 15]]) });
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "MOVE", quantity: 100 });
    w.setTime(open("2026-02-03") + 60_000);
    await w.order(studentId, { symbol: "MOVE", quantity: 100 }); // at 12
    w.setTime(close("2026-02-03") + 60_000); // 15
    const p = await studentPortfolio(studentId);
    expect(p.dayChangeCents).toBe(100 * 5_00 + 100 * 3_00);
    expect(p.dayChangePct).toBeCloseTo(800 / 10_000);
  });
});

describe("feed trouble", () => {
  it("asks again when a search comes back empty, and doesn't hold on to an empty answer", async () => {
    const real = w.feed.search.bind(w.feed);
    let empties = 1;
    w.feed.search = async (q) => (empties-- > 0 ? [] : real(q));
    expect((await w.market.search("PAYS")).map((r) => r.symbol)).toContain("PAYS");
    empties = 2;
    expect(await w.market.search("SPLT")).toEqual([]);
    w.setTime(w.now() + 16_000);
    expect((await w.market.search("SPLT")).map((r) => r.symbol)).toContain("SPLT");
  });

  it("shows the last known price as stale, even after a restart", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "PAYS", quantity: 10 });
    expect((await studentPortfolio(studentId)).pricesStale).toBe(false);
    w.feed.down = true;
    w.setTime(w.now() + 10 * 60_000);
    const p = await studentPortfolio(studentId);
    expect(p).toMatchObject({ pricesStale: true, totalCents: 1_000_000 });
    const { MarketService } = await import("@/lib/server/market/service");
    const restarted = await new MarketService(w.feed, w.db, w.now).pricesFor(["PAYS"]);
    expect(restarted.get("PAYS")).toMatchObject({ price: 20, stale: true });
  });
  it("shares one upstream call between a whole class", async () => {
    const { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "PAYS", quantity: 10 });
    await studentPortfolio(studentId); // looks up the sector, once ever
    w.setTime(w.now() + 60 * 60_000);
    w.feed.calls.length = 0;
    await Promise.all(Array.from({ length: 35 }, () => studentPortfolio(studentId)));
    expect(new Set(w.feed.calls).size).toBe(w.feed.calls.length);
    expect(w.feed.calls.length).toBeLessThanOrEqual(3); // prices, market hours, daily history
  });
});
