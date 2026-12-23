import { describe, expect, it } from "vitest";
import { classResults, overallAnalytics, sectionAnalytics } from "@/lib/server/analytics";
import { exportCsv } from "@/lib/server/exports";
import { MarketService } from "@/lib/server/market/service";
import { UnknownSymbolError } from "@/lib/server/market/provider";
import { cancelOrder, ordersFor } from "@/lib/server/orders";
import { runtime, setRuntime } from "@/lib/server/runtime";
import { updateSection } from "@/lib/server/sections";
import { describe as describeUser } from "@/lib/server/sessions";
import { studentDetail } from "@/lib/server/students";
import { leaderboard, studentHistory, studentPortfolio } from "@/lib/server/valuation";
import { bars, close, flat, makeWorld, open, type World } from "./helpers/world";

const DAY = 86_400_000;
const RISING: [number, number][] = [[100, 100], [110, 110], [120, 120], [130, 130], [140, 140], [150, 150], [160, 160]];

/** The feed stops knowing a symbol, the way Yahoo does after a company is bought. */
function forget(w: World, symbol: string) {
  const { chart, latest } = w.feed;
  w.feed.chart = async (s, r, i) => { if (s === symbol) throw new UnknownSymbolError(); return chart.call(w.feed, s, r, i); };
  w.feed.latest = async (list) => latest.call(w.feed, list.filter((s) => s !== symbol));
}
/** Restarts the app, so nothing is remembered but the database. */
async function restart(w: World) {
  const { db } = await runtime();
  const market = new MarketService(w.feed, db, w.now);
  setRuntime({ db, market, now: w.now });
  return market;
}

describe("a company that is bought or closed", () => {
  const world = () => makeWorld([{ symbol: "ACME", bars: bars(RISING) }, { symbol: "KEEP", bars: flat(50) }]);

  it("can be sold at its last price, after a few days without one", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 50 });
    await w.order(studentId, { symbol: "KEEP", quantity: 10 });
    w.setTime(open("2026-02-03") + 60_000);
    await studentPortfolio(studentId); // 110
    forget(w, "ACME");
    w.setTime(open("2026-02-04") + 60_000);
    await expect(w.order(studentId, { side: "sell", sellAll: true })).rejects.toMatchObject({ code: "no_price" });
    expect((await studentPortfolio(studentId)).pricesStale).toBe(true);

    w.setTime(open("2026-02-09") + 60_000);
    const market = await restart(w);
    const p = await studentPortfolio(studentId);
    expect(p).toMatchObject({ pricesStale: false, totalCents: 1_050_000 });
    expect(p.holdings.find((h) => h.symbol === "ACME")).toMatchObject({ gone: true, price: 110, dayChangeCents: 0 });
    expect((await market.detail("ACME", "1M")).quote).toMatchObject({ gone: true, price: 110 });
    expect((await market.detail("ACME", "1M")).points.map((x) => x.price)).toEqual([100, 110]);
    await expect(w.order(studentId, { quantity: 1 })).rejects.toMatchObject({ code: "no_longer_trades" });
    expect(await w.order(studentId, { side: "sell", sellAll: true })).toMatchObject({ status: "filled", quantity: 50, price: 110, statusNote: expect.stringContaining("last price") });
    expect((await studentPortfolio(studentId)).holdings.map((h) => h.symbol)).toEqual(["KEEP"]);
  });

  it("keeps its old prices in the student's chart after the app restarts", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 50 });
    w.setTime(close("2026-02-04") + 1000);
    const before = await studentHistory(studentId);
    expect(before.map((h) => h.valueCents)).toEqual([1_000_000, 1_050_000, 1_100_000]);
    forget(w, "ACME");
    await restart(w);
    w.setTime(open("2026-02-10") + 60_000);
    expect((await studentHistory(studentId)).slice(0, 3).map((h) => h.valueCents)).toEqual(before.map((h) => h.valueCents));
  });

  it("doesn't leave a sale waiting forever when the feed keeps repeating the last trade", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { symbol: "KEEP", quantity: 10 });
    await studentPortfolio(studentId);
    const real = w.feed.chart.bind(w.feed), last = w.now(), { latest } = w.feed;
    w.feed.chart = async (s, r, i) => { const c = await real(s, r, i); return s === "KEEP" ? { ...c, price: 48, priceTime: last, bars: [] } : c; };
    w.feed.latest = async (list) => latest.call(w.feed, list.filter((s) => s !== "KEEP"));
    w.setTime(w.now() + 20 * DAY);
    expect(await w.order(studentId, { symbol: "KEEP", side: "sell", sellAll: true })).toMatchObject({ status: "filled", price: 50 });
  });

  it("never treats an outage as the end of a company", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 50 });
    await studentPortfolio(studentId);
    w.feed.down = true;
    w.setTime(w.now() + 7 * DAY);
    const p = await studentPortfolio(studentId);
    expect(p.pricesStale).toBe(true);
    expect(p.holdings[0].gone).toBeUndefined();
    await expect(w.order(studentId, { side: "sell", sellAll: true })).rejects.toMatchObject({ status: 503 });
  });

  it("lets a waiting order be cancelled", async () => {
    const w = await world(), { studentId } = await w.classroom();
    await w.order(studentId, { quantity: 1 });
    await studentPortfolio(studentId);
    w.setTime(close("2026-02-02") + 1000);
    const waiting = await w.order(studentId, { quantity: 2 });
    forget(w, "ACME");
    w.setTime(open("2026-02-09") + 60_000);
    expect(await cancelOrder(studentId, waiting.id)).toMatchObject({ status: "cancelled" });
  });
});

describe("a class that has ended", () => {
  async function ended() {
    const w = await makeWorld([{ symbol: "ACME", bars: bars(RISING) }, { symbol: "SPY", type: "ETF", bars: bars(RISING.map(([a]) => [a * 5, a * 5])) }]);
    const c = await w.classroom();
    await w.order(c.studentId, { quantity: 50 });
    w.setTime(close("2026-02-04") + 1000); // 120
    await updateSection(c.teacherId, c.sectionId, { archived: true });
    return { w, ...c };
  }
  const everything = async (t: string, s: string, id: string) => {
    const [a, d, p, h, csv, ranks] = [await sectionAnalytics(t, s), await studentDetail(t, id), await studentPortfolio(id), await studentHistory(id), await exportCsv(t, s, false), await leaderboard(id)];
    return { a, detail: { ...d, orders: null }, p, h, csv: csv.csv, ranks };
  };

  it("keeps every number as it was on the last day, on every page", async () => {
    const { w, teacherId, sectionId, studentId } = await ended();
    w.setTime(open("2026-02-05") + 60_000);
    const first = await everything(teacherId, sectionId, studentId);
    w.setTime(close("2026-02-10") + 1000); // 160 now
    expect(await everything(teacherId, sectionId, studentId)).toEqual(first);
    expect(first.a).toMatchObject({ totalValueCents: 1_100_000, range: { from: "2026-02-02", to: "2026-02-04", ended: true, custom: false } });
    expect(first.a.returns!.median).toBeCloseTo(0.1);
    expect(first.a.benchmarkReturn).toBeCloseTo(0.2);
    expect(first.p).toMatchObject({ totalCents: 1_100_000, endedOn: "2026-02-04", dayChangeCents: 50_000 });
    expect(first.h.map((x) => x.date)).toEqual(["2026-02-02", "2026-02-03", "2026-02-04"]);
    expect(first.detail.student.totalCents).toBe(1_100_000);
  });

  it("can have its last day changed, or be brought back up to date", async () => {
    const { w, teacherId, sectionId, studentId } = await ended();
    w.setTime(close("2026-02-10") + 1000);
    expect(await updateSection(teacherId, sectionId, { endsOn: "2026-02-03" })).toMatchObject({ archived: true, endsOn: "2026-02-03" });
    expect((await sectionAnalytics(teacherId, sectionId)).totalValueCents).toBe(1_050_000);
    await expect(updateSection(teacherId, sectionId, { endsOn: "2026-03-01" })).rejects.toMatchObject({ field: "endsOn" });
    await expect(updateSection(teacherId, sectionId, { endsOn: "2026-01-01" })).rejects.toMatchObject({ field: "endsOn" });
    expect(await updateSection(teacherId, sectionId, { archived: false })).toMatchObject({ archived: false, endsOn: null });
    expect((await studentPortfolio(studentId)).totalCents).toBe(1_300_000);
  });

  it("sits beside later classes, each over its own days", async () => {
    const { w, teacherId } = await ended();
    w.setTime(open("2026-02-06") + 60_000);
    const next = await w.section(teacherId, { name: "Next year" });
    await w.order(await w.student(next), { quantity: 70 }); // at 140
    w.setTime(close("2026-02-10") + 1000);
    const [a, b] = await classResults(teacherId);
    expect(a).toMatchObject({ from: "2026-02-02", to: "2026-02-04", ended: true, studentCount: 1, tradedCount: 1, beatBenchmarkCount: 0, avgTrades: 1 });
    expect(b).toMatchObject({ name: "Next year", from: "2026-02-06", to: "2026-02-10", ended: false });
    expect([a.returns!.median, b.returns!.median, a.benchmarkReturn!, b.benchmarkReturn!].map((n) => Number(n.toFixed(4)))).toEqual([0.1, 0.14, 0.2, 0.1429]);
    expect((await overallAnalytics(teacherId)).studentCount).toBe(1); // totals still cover only the classes going on now
    expect(await classResults(await w.teacher())).toEqual([]);
  });
});

describe("what a student in a finished class is told", () => {
  it("says it is over only once the last day has passed", async () => {
    const w = await makeWorld([{ symbol: "ACME", bars: bars(RISING) }]), { teacherId, sectionId, studentId } = await w.classroom();
    const section = async () => { const s = await describeUser({ role: "student", id: studentId }); return s.role === "student" ? s.section : null; };
    expect(await section()).toMatchObject({ tradingOpen: true, endedOn: null });
    await updateSection(teacherId, sectionId, { archived: true });
    expect(await section()).toMatchObject({ tradingOpen: false, endedOn: null });
    w.setTime(open("2026-02-03"));
    expect(await section()).toMatchObject({ tradingOpen: false, endedOn: "2026-02-02" });
  });
});

describe("part shares after a split", () => {
  const split = (numerator: number, denominator: number, price: number) =>
    makeWorld([{ symbol: "ACME", bars: flat(price), splits: [{ t: open("2026-02-03"), numerator, denominator }] }]);

  it("are paid out in cash, with the total and the cost adding up", async () => {
    const w = await split(3, 2, 20), { studentId } = await w.classroom();
    w.feed.assets.get("ACME")!.live = { price: 30, at: w.now() };
    await w.order(studentId, { quantity: 5 }); // $150
    w.feed.assets.get("ACME")!.live = undefined;
    w.setTime(open("2026-02-03") + 60_000);
    const [p] = await Promise.all([studentPortfolio(studentId), studentPortfolio(studentId)]);
    expect(p.holdings[0]).toMatchObject({ quantity: 7, costCents: 14_000 }); // half of a share cost $10
    expect(p.cashCents).toBe(1_000_000 - 15_000 + 1_000);
    expect(p.totalCents).toBe(1_000_000);
    expect((await studentHistory(studentId)).at(-1)!.valueCents).toBe(1_000_000);
    expect(await ordersFor(studentId)).toHaveLength(1); // it isn't a trade
  });

  it("pays for all of it when a reverse split leaves less than one share", async () => {
    const w = await split(1, 8, 80), { studentId } = await w.classroom();
    w.feed.assets.get("ACME")!.live = { price: 10, at: w.now() };
    await w.order(studentId, { quantity: 3 });
    w.feed.assets.get("ACME")!.live = undefined;
    w.setTime(open("2026-02-03") + 60_000);
    expect(await studentPortfolio(studentId)).toMatchObject({ holdings: [], cashCents: 1_000_000 });
  });
});
