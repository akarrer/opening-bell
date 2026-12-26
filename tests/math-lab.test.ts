import { describe, expect, it } from "vitest";
import { dailyChanges, averageMiss, at, bestLine, equation, letter, pieces, steps, through, tidy, trendOf, twoWay } from "@/lib/math-lab";

const M = "\u2212";
describe("lines through points", () => {
  it("finds the least-squares line, checked by hand", () => {
    // x mean 3, y mean 4. Sum of (dx)(dy) = 6, sum of dx squared = 10, sum of dy squared = 6.
    const line = bestLine([{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 5 }])!;
    expect(line.slope).toBeCloseTo(0.6);
    expect(line.intercept).toBeCloseTo(2.2);
    expect(line.r).toBeCloseTo(6 / Math.sqrt(60));
  });
  it("can't draw one when every x is the same, or with one point", () => {
    expect(bestLine([{ x: 2, y: 1 }, { x: 2, y: 9 }])).toBeNull();
    expect(bestLine([{ x: 2, y: 1 }])).toBeNull();
    expect(through({ x: 1, y: 1 }, { x: 1, y: 5 })).toBeNull();
  });
  it("measures the average miss and reads predictions", () => {
    const line = through({ x: 0, y: 1 }, { x: 4, y: 9 })!;
    expect(line).toEqual({ slope: 2, intercept: 1 });
    expect(at(line, 10)).toBe(21);
    expect(averageMiss([{ x: 0, y: 2 }, { x: 1, y: 0 }], line)).toBe(2);
  });
  it("names the trend, and calls a flat or scattered one none", () => {
    expect([0.9, -0.5, 0.1].map(trendOf)).toEqual(["positive", "negative", "none"]);
    expect(trendOf(bestLine([{ x: 1, y: 5 }, { x: 2, y: 5 }])!.r)).toBe("none");
  });
});

describe("two-way tables", () => {
  it("puts everyone in exactly one box", () => {
    const t = twoWay([1, 2, 3, 4, 5, 6, 7], (n) => n > 3, (n) => n % 2 === 0);
    expect(t).toEqual({ yesYes: 2, yesNo: 2, noYes: 1, noNo: 2 });
  });
});

describe("functions of a day", () => {
  it("splits into straight pieces that meet", () => {
    expect(pieces([10, 12, 14, 13, 12], 2)).toEqual([{ from: 0, to: 2, slope: 2 }, { from: 2, to: 4, slope: -1 }]);
    expect(pieces([1, 5], 4)).toEqual([{ from: 0, to: 1, slope: 4 }]);
    expect(pieces([1], 2)).toEqual([]);
  });
  it("counts steps up, down and level", () => expect(steps([1, 2, 2, 1, 3])).toEqual({ up: 2, down: 1, level: 1 }));
});

describe("writing it down", () => {
  it.each([
    [{ slope: 2, intercept: 3 }, "y = 2x + 3"], [{ slope: -0.512, intercept: -4 }, `y = ${M}0.512x ${M} 4`], [{ slope: 1, intercept: 0 }, "y = x"],
    [{ slope: 0, intercept: -7 }, `y = 0x ${M} 7`], [{ slope: 0, intercept: 0 }, "y = 0"], [{ slope: -1, intercept: 2 }, `y = ${M}x + 2`],
    [{ slope: 13.25, intercept: 7500 }, "y = 13.3x + 7,500"], [{ slope: -0.0001, intercept: 2 }, "y = 0x + 2"],
  ])("%o is %s", (line, text) => expect(equation(line)).toBe(text));
  it("letters go past Z", () => expect([0, 25, 26, 27, 52].map(letter)).toEqual(["A", "Z", "AA", "AB", "BA"]));
  it("never writes a minus zero", () => expect(tidy(-0.00001)).toBe("0"));
});

describe("daily changes of two prices", () => {
  const p = (day: string, price: number) => ({ t: `${day}T14:30:00.000Z`, price });
  it("pairs days both traded and skips the rest", () => {
    // Bitcoin trades on the weekend and the stock doesn't, so Monday is compared with Friday for both.
    const stock = [p("2026-02-05", 100), p("2026-02-06", 110), p("2026-02-09", 99)];
    const coin = [{ t: "2026-02-05T00:00:00.000Z", price: 50 }, { t: "2026-02-06T00:00:00.000Z", price: 40 }, { t: "2026-02-07T00:00:00.000Z", price: 500 }, { t: "2026-02-09T00:00:00.000Z", price: 60 }];
    const d = dailyChanges(stock, coin);
    expect(d.map((x) => x.day.slice(0, 10))).toEqual(["2026-02-06", "2026-02-09"]);
    expect(d[0].x).toBeCloseTo(10); expect(d[0].y).toBeCloseTo(-20);
    expect(d[1].x).toBeCloseTo(-10); expect(d[1].y).toBeCloseTo(50);
  });
  it("has nothing to say about one day", () => {
    expect(dailyChanges([p("2026-02-05", 1)], [p("2026-02-05", 1)])).toEqual([]);
    expect(dailyChanges([], [])).toEqual([]);
  });
});
