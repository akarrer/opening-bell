import { beforeAll, describe, expect, it } from "vitest";
import type { Analytics } from "@/lib/types";
import { overallAnalytics, sectionAnalytics } from "@/lib/server/analytics";
import { updateSection } from "@/lib/server/sections";
import { studentDetail } from "@/lib/server/students";
import { bars, close, flat, makeWorld, open, type World } from "./helpers/world";

/**
 * Four students join Monday. UP goes 100 -> 120, DOWN goes 100 -> 80, SPY goes 500 -> 550.
 *   Ana  $10,000 in UP    -> $12,000, +20%
 *   Ben  $10,000 in DOWN  ->  $8,000, -20%
 *   Cam   $1,000 in SPY   -> $10,100, +1%
 *   Dee  never trades
 */
let w: World, teacherId: string, one: string, two: string, ana: string, a: Analytics, all: Analytics;
beforeAll(async () => {
  w = await makeWorld([
    { symbol: "UP", sector: "Technology", bars: bars([[100, 100], [110, 110], [120, 120]]) },
    { symbol: "DOWN", sector: "Energy", bars: bars([[100, 100], [90, 90], [80, 80]]) },
    { symbol: "SPY", type: "ETF", bars: bars([[500, 500], [525, 525], [550, 550]]) },
  ]);
  teacherId = await w.teacher();
  one = await w.section(teacherId);
  w.setTime(w.now() + 1000);
  two = await w.section(teacherId, { name: "Period 2" });
  ana = await w.student(one, "Ana");
  await w.order(ana, { symbol: "UP", dollarsCents: 1_000_000 });
  await w.order(await w.student(one, "Ben"), { symbol: "DOWN", dollarsCents: 1_000_000 });
  await w.order(await w.student(two, "Cam"), { symbol: "SPY", dollarsCents: 100_000 });
  await w.student(two, "Dee");
  w.setTime(close("2026-02-04") + 1000);
  [a, all] = await Promise.all([sectionAnalytics(teacherId, one), overallAnalytics(teacherId)]);
});

describe("analytics against hand-computed values", () => {
  it("summarizes one class", () => {
    expect(a).toMatchObject({ studentCount: 2, tradedCount: 2, tradeCount: 2, activeThisWeek: 2, totalValueCents: 2_000_000, beatBenchmarkCount: 1, sections: [] });
    expect(a.returns!.mean).toBeCloseTo(0);
    expect(a.returns!.stdDev).toBeCloseTo(0.2);
    expect(a.benchmarkReturn).toBeCloseTo(0.1);
  });
  it("tracks the middle student day by day", () => {
    expect(a.medianHistory.map((h) => h.date)).toEqual(["2026-02-02", "2026-02-03", "2026-02-04"]);
    const last = a.medianHistory.at(-1)!;
    expect(last.median).toBeCloseTo(0);
    expect(last.q1).toBeCloseTo(-0.1);
    expect(last.q3).toBeCloseTo(0.1);
    expect(last.benchmark).toBeCloseTo(0.1);
  });
  it("combines classes, leaving never-started students out of returns only", () => {
    expect(all).toMatchObject({ studentCount: 4, tradedCount: 3, totalValueCents: 1_200_000 + 800_000 + 1_010_000 + 1_000_000 });
    expect(all.returns!.median).toBeCloseTo(0.01);
    expect(all.returns!.mean).toBeCloseTo(0.01 / 3);
    expect(all.returnBuckets.reduce((n, b) => n + b.count, 0)).toBe(3);
    expect(all.sections.map((s) => [s.name, s.studentCount, s.participation, s.avgTrades])).toEqual([["Period 1", 2, 1, 1], ["Period 2", 2, 0.5, 0.5]]);
    expect(all.sections[1].avgDiversification).toBe(100);
  });
  it("breaks down where the money is", () => {
    const by = Object.fromEntries(all.allocation.map((x) => [x.key, x.valueCents]));
    expect(by).toEqual({ stock: 2_000_000, etf: 110_000, fund: 0, crypto: 0, cash: 900_000 + 1_000_000 });
    expect(all.allocation.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1);
    expect(all.sectors.map((s) => s.sector)).toEqual(["Technology", "Energy", "ETFs and funds"]);
    expect(all.topHoldings[0]).toMatchObject({ symbol: "UP", holders: 1, valueCents: 1_200_000 });
    expect(all.tradesByDay).toEqual([{ date: "2026-02-02", buys: 3, sells: 0 }, { date: "2026-02-03", buys: 0, sells: 0 }, { date: "2026-02-04", buys: 0, sells: 0 }]);
  });
  it("raises the right flags", () => {
    const flags = Object.fromEntries(all.flags.map((f) => [f.id, f.count]));
    expect(flags).toEqual({ big_loss: 1, not_started: 1, inactive: 0, concentrated: 2, high_turnover: 0, mostly_cash: 1 });
    const ben = a.students.find((s) => s.name === "Ben")!;
    expect(ben.maxDrawdown).toBeCloseTo(0.2);
    expect(ben.diversification).toBe(0);
  });
  it("gives one student's page the same numbers", async () => {
    const d = await studentDetail(teacherId, ana);
    expect(d.student).toMatchObject({ name: "Ana", totalCents: 1_200_000 });
    expect(d.portfolio.totalCents).toBe(d.history.at(-1)!.valueCents);
    expect(d.history.map((h) => h.valueCents)).toEqual([1_000_000, 1_100_000, 1_200_000]);
    expect(d.orders).toHaveLength(1);
  });
  it("leaves archived classes out, and copes with empty ones", async () => {
    await updateSection(teacherId, two, { archived: true });
    expect((await overallAnalytics(teacherId)).studentCount).toBe(2);
    const empty = await sectionAnalytics(teacherId, await w.section(teacherId, { name: "Empty" }));
    expect(empty).toMatchObject({ studentCount: 0, returns: null, benchmarkReturn: null, returnBuckets: [], medianHistory: [], students: [] });
  });
});

describe("activity flags and size", () => {
  it("flags heavy trading and long silence", async () => {
    const t = await w.teacher();
    const section = await w.section(t);
    w.setTime(open("2026-02-04") + 60_000);
    const busy = await w.student(section, "Busy");
    for (let i = 0; i < 21; i++) await w.order(busy, { symbol: "SPY", dollarsCents: 1000 });
    expect((await sectionAnalytics(t, section)).students[0].flags).toContain("high_turnover");
    w.setTime(close("2026-02-04") + 15 * 86_400_000);
    expect((await sectionAnalytics(t, section)).students[0].flags).toEqual(["inactive"]);
  });

  it("leaves a student alone who bought and is holding on, and keeps every trade in the chart", async () => {
    const t = await w.teacher();
    const section = await w.section(t);
    const holder = await w.student(section, "Holder");
    w.setTime(open("2026-02-04") + 60_000);
    await w.order(holder, { symbol: "SPY", dollarsCents: 900_000 });
    w.setTime(close("2026-02-04") + 120 * 86_400_000);
    const a = await sectionAnalytics(t, section);
    expect(a.students[0].flags).toEqual([]);
    expect(a.tradesByDay.reduce((n, d) => n + d.buys + d.sells, 0)).toBe(a.tradeCount);
  });

  it("handles 150 students quickly, loading each symbol once", async () => {
    const symbols = Array.from({ length: 40 }, (_, i) => `S${i}`);
    const big = await makeWorld(symbols.map((symbol) => ({ symbol, bars: flat(50) })));
    const t = await big.teacher();
    const section = await big.section(t);
    const students: string[] = [];
    for (let i = 0; i < 150; i++) students.push(await big.student(section, `Kid ${String.fromCharCode(65 + (i % 26))} ${"x".repeat(1 + Math.floor(i / 26))}`));
    for (const [i, s] of students.entries()) for (let k = 0; k < 3; k++) await big.order(s, { symbol: symbols[(i + k * 7) % 40], dollarsCents: 50_000 });
    big.setTime(close("2026-02-10") + 1000);
    big.feed.calls.length = 0;
    const start = performance.now();
    const result = await sectionAnalytics(t, section);
    const took = performance.now() - start;
    expect(result.tradeCount).toBe(450);
    expect(new Set(big.feed.calls).size).toBe(big.feed.calls.length);
    expect(took).toBeLessThan(3000);
    console.info(`analytics for 150 students, 450 trades: ${Math.round(took)} ms`);
  });
});

it("counts students whose first order is waiting for the market to open", async () => {
  const w = await makeWorld([{ symbol: "UP", bars: bars([[100, 100], [110, 110]]) }, { symbol: "SPY", type: "ETF", bars: bars([[500, 500], [525, 525]]) }]);
  w.setTime(close("2026-02-02") + 60_000);
  const teacher = await w.teacher(), section = await w.section(teacher);
  await w.order(await w.student(section, "Eve"), { symbol: "UP", dollarsCents: 100_000 });
  await w.student(section, "Fay");
  expect(await sectionAnalytics(teacher, section)).toMatchObject({ studentCount: 2, tradedCount: 0, waitingCount: 1, flags: expect.arrayContaining([{ id: "not_started", count: 1 }]) });
});
