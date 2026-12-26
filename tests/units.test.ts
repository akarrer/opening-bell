import { afterEach, describe, expect, it, vi } from "vitest";
import { hideForeignCopies } from "@/lib/server/market/symbols";
import { csvCell } from "@/lib/server/exports";
import { isEasyPin, personName } from "@/lib/server/inputs";
import { pendingFill, splitCurrency, toDailySeries } from "@/lib/server/market/daily";
import { assetClassOf, type RawChart } from "@/lib/server/market/provider";
import { parseSymbol } from "@/lib/server/market/symbols";
import { YahooProvider } from "@/lib/server/market/yahoo";
import { costCents, costPortion, proceedsCents, sharesFor, sharesWorth, splitDelta, toMicros } from "@/lib/server/money";
import { normalizeName } from "@/lib/server/names";
import { rankByGain } from "@/lib/server/valuation";
import { diversification, maxDrawdown, returnBuckets, summarize, volatility } from "@/lib/server/stats";

describe("money", () => {
  it("never charges more than the dollars asked for, or pays more than shares are worth", () => {
    for (const price of [0.00000123, 0.0731, 1, 3.33, 337.76, 46771.51953125, 700_000.01]) {
      for (const cents of [100, 101, 3333, 99_999, 1_000_000]) {
        const shares = sharesFor(cents, price);
        expect(costCents(shares, price)).toBeLessThanOrEqual(cents);
        expect(proceedsCents(shares, price)).toBeLessThanOrEqual(costCents(shares, price));
        expect(proceedsCents(sharesWorth(cents, price), price)).toBeGreaterThanOrEqual(cents);
      }
    }
  });
  it("buys a round number exactly", () => {
    expect(sharesFor(100_00, 25)).toBe(BigInt(4_000_000));
    expect(costCents(toMicros(4), 25)).toBe(100_00);
  });
  it("splits cost and shares without losing any", () => {
    expect(costPortion(1000, toMicros(3), toMicros(3))).toBe(1000);
    expect(costPortion(1000, toMicros(1), toMicros(3))).toBe(333);
    expect(splitDelta(toMicros(2), 10, 1)).toBe(toMicros(18));
    expect(splitDelta(toMicros(1), 1, 3)).toBe(toMicros(0.333333) - toMicros(1));
  });
});

describe("statistics, checked by hand", () => {
  it("summarizes", () => {
    // 1,2,3,4: mean 2.5, quartiles 1.75 and 3.25, variance (2.25+.25+.25+2.25)/4 = 1.25
    expect(summarize([4, 1, 3, 2])).toEqual({ mean: 2.5, median: 2.5, q1: 1.75, q3: 3.25, min: 1, max: 4, stdDev: Math.sqrt(1.25) });
    expect(summarize([])).toBeNull();
  });
  it("finds the biggest drop", () => {
    expect(maxDrawdown([100, 120, 90, 130, 117])).toBeCloseTo(0.25); // 120 to 90
    expect(maxDrawdown([100])).toBeNull();
  });
  it("annualizes volatility from sample deviation", () => {
    const values = [100, 101, 99.99, 100.9899, 99.980001, 100.97980101]; // +1%, -1%, ...
    // mean 0.002, deviations 0.008 x3 and 0.012 x2: sqrt(0.00048 / 4) = 0.0109545
    expect(volatility(values)).toBeCloseTo(0.0109545 * Math.sqrt(252), 4);
    expect(volatility([1, 2])).toBeNull();
  });
  it("scores diversification", () => {
    const h = (assetClass: string, valueCents: number) => ({ assetClass, valueCents });
    expect(diversification([h("stock", 50), h("stock", 50)])).toBe(50);
    expect(diversification([h("stock", 100)])).toBe(0);
    expect(diversification([h("etf", 100)])).toBe(100);
    expect(diversification([h("stock", 50), h("fund", 50)])).toBe(75);
  });
  it("makes round buckets that hold everyone exactly once", () => {
    const tight = returnBuckets([-0.012, 0.004, 0.011, 0.018]);
    expect(tight.map((b) => [b.from, b.to, b.count])).toEqual([[-0.015, -0.01, 1], [-0.01, -0.005, 0], [-0.005, 0, 0], [0, 0.005, 1], [0.005, 0.01, 0], [0.01, 0.015, 1], [0.015, 0.02, 1]]);
    const outlier = returnBuckets([0.01, 0.02, 0.03, 0.02, 0.01, 0.03, 9, -0.9]);
    expect(outlier[0].from).toBeNull();
    expect(outlier.at(-1)!.to).toBeNull();
    expect(outlier.reduce((n, b) => n + b.count, 0)).toBe(8);
    expect(outlier.some((b) => b.from === 0)).toBe(true);
    expect(returnBuckets([0, 0])[0]).toMatchObject({ from: 0, count: 2 });
    expect(returnBuckets([])).toEqual([]);
  });
});

describe("text safety", () => {
  it("defuses spreadsheet formulas", () => {
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", " =cmd|' /C calc'!A0"]) expect(csvCell(bad).replace(/^"/, "")).toMatch(/^'/);
    expect(csvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
    expect(csvCell("O'Neil, Sam")).toBe('"O\'Neil, Sam"');
    expect(csvCell(-0.5)).toBe("-0.5");
  });
  it("matches names by case, accents and spacing, but keeps other scripts apart", () => {
    expect(normalizeName("  José   GARCÍA ")).toBe(normalizeName("jose garcia"));
    expect(normalizeName("कि")).not.toBe(normalizeName("का"));
  });
  it("rejects emails, IDs and easy PINs", () => {
    expect(personName.safeParse("a@b.org").success).toBe(false);
    expect(personName.safeParse("Sam 123456").success).toBe(false);
    expect(personName.safeParse("Nguyễn Thị Ánh").success).toBe(true);
    for (const p of ["000000", "123456", "654321", "121212", "123123", "112233"]) expect(isEasyPin(p)).toBe(true);
    expect(isEasyPin("482915")).toBe(false);
  });
  it("only lets clean symbols through", () => {
    expect(parseSymbol(" brk-b ")).toBe("BRK-B");
    expect(() => parseSymbol("^GSPC")).toThrow(/index/);
    expect(() => parseSymbol("GBPUSD=X")).toThrow(/currency/);
    expect(() => parseSymbol("CL=F")).toThrow(/future/);
    for (const bad of ["../x", "A/B", "A?b=1", "", "A".repeat(30), "A B"]) expect(() => parseSymbol(bad)).toThrow(/ticker/);
  });
});

const t = (day: string) => Date.parse(`${day}T14:30:00Z`);
const raw = (over: Partial<RawChart>): RawChart => ({
  symbol: "X", name: "X", type: "EQUITY", exchange: "", currency: "USD", timeZone: "America/New_York", price: 10, priceTime: t("2026-02-04"), prevClose: 10,
  session: { start: t("2026-02-04"), end: t("2026-02-04") + 23_400_000 }, dayLow: null, dayHigh: null, yearLow: null, yearHigh: null, volume: null,
  bars: [], dividends: [], splits: [], ...over,
});

describe("daily history", () => {
  it("undoes split adjustment, so old prices match the shares held then", () => {
    const s = toDailySeries(raw({
      bars: [{ t: t("2026-02-02"), open: 10, close: 10 }, { t: t("2026-02-03"), open: 11, close: 12 }],
      splits: [{ t: t("2026-02-03"), numerator: 10, denominator: 1 }], dividends: [{ t: t("2026-02-02"), amount: 0.05 }],
    }), "stock", () => 1);
    expect(s.bars.map((b) => b.close)).toEqual([100, 12]);
    expect(s.dividends[0].amount).toBeCloseTo(0.5);
  });
  it("merges a live point into today's session and skips empty bars", () => {
    const now = t("2026-02-04") + 3_600_000;
    const s = toDailySeries(raw({ priceTime: now, bars: [{ t: t("2026-02-03"), open: null, close: null }, { t: t("2026-02-04"), open: 9, close: 9.5 }, { t: now, open: 10, close: 10 }] }), "stock", () => 1);
    expect(s.bars).toEqual([{ day: "2026-02-04", t: t("2026-02-04"), open: 9, close: 10 }]);
  });
  it("waits for a fund's price to be published", () => {
    const fund = toDailySeries(raw({ priceTime: t("2026-02-03"), bars: [{ t: t("2026-02-03"), open: 50, close: 50 }, { t: t("2026-02-04"), open: 51, close: 51 }] }), "fund", () => 1);
    const evening = t("2026-02-04") + 8 * 3_600_000;
    expect(pendingFill(fund, t("2026-02-03"), evening)?.price).toBe(50);
    expect(pendingFill(fund, t("2026-02-04"), evening)).toBeNull();
  });
  it("knows hundredth currencies", () => {
    expect(splitCurrency("GBp")).toEqual({ code: "GBP", unit: 0.01 });
    expect(splitCurrency("ZAc")).toEqual({ code: "ZAR", unit: 0.01 });
    expect(splitCurrency("ILA")).toEqual({ code: "ILS", unit: 0.01 });
    expect(splitCurrency("EUR")).toEqual({ code: "EUR", unit: 1 });
  });
});

describe("Yahoo parsing", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reads a chart, tolerates gaps, and tries a second host", async () => {
    const body = { chart: { error: null, result: [{
      meta: { symbol: "ABC", currency: "USD", instrumentType: "EQUITY", fullExchangeName: "NasdaqGS", exchangeTimezoneName: "America/New_York", regularMarketPrice: 5, regularMarketTime: 200, chartPreviousClose: 4, shortName: "Abc", currentTradingPeriod: { regular: { start: 100, end: 300 } } },
      timestamp: [100, 200], indicators: { quote: [{ open: [null, 4.5], close: [null, 5] }] }, events: { dividends: { "100": { amount: 0.1, date: 100 } } },
    }] } };
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("reset")).mockResolvedValueOnce(Response.json(body));
    vi.stubGlobal("fetch", fetchMock);
    const chart = await new YahooProvider().chart("ABC", "1d", "1d");
    expect(chart).toMatchObject({ name: "Abc", price: 5, priceTime: 200_000, prevClose: 4, session: { start: 100_000, end: 300_000 } });
    expect(chart.bars[0]).toEqual({ t: 100_000, open: null, close: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("finds a fund's last price while the market is open and the fund has none for today yet", async () => {
    // What Yahoo sent on Monday 2026-12-21 at noon: AAPL has prints, VFIAX has today's empty bar only.
    const spark = {
      AAPL: { timestamp: [500], close: [341.16], chartPreviousClose: 337.76 },
      VFIAX: { timestamp: [], close: null, chartPreviousClose: 665.75 },
    };
    const chart = { chart: { error: null, result: [{
      meta: { symbol: "VFIAX", currency: "USD", instrumentType: "MUTUALFUND", exchangeTimezoneName: "America/New_York", regularMarketPrice: 675.46, regularMarketTime: 450, chartPreviousClose: 646.01, currentTradingPeriod: { regular: { start: 490, end: 700 } } },
      timestamp: [100, 200, 300, 490], indicators: { quote: [{ open: [null, null, null, null], close: [645.16, 665.75, 675.46, null] }] },
    }] } };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(Response.json(url.includes("/spark") ? spark : chart))));
    const found = await new YahooProvider().latest(["AAPL", "VFIAX"]);
    expect(found.get("AAPL")).toEqual({ price: 341.16, prevClose: 337.76, sessionStart: 500_000 });
    expect(found.get("VFIAX")).toEqual({ price: 675.46, prevClose: 665.75, sessionStart: 300_000 });
  });
  it("tells an unknown symbol from an outage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 404 })));
    await expect(new YahooProvider().chart("NOPE", "1d", "1d")).rejects.toThrow("unknown symbol");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    await expect(new YahooProvider().chart("ABC", "1d", "1d")).rejects.toThrow("429");
  });
});

describe("ranks", () => {
  it("gives the same place to everyone who sees the same gain", () => {
    const rows = [{ alias: "Dove", gainPct: -0.0000021 }, { alias: "Bear", gainPct: 0.0000034 }, { alias: "Ant", gainPct: 0 }, { alias: "Cat", gainPct: 0.0123 }, { alias: "Elk", gainPct: -0.02 }];
    expect(rankByGain(rows).map((r) => [r.rank, r.alias])).toEqual([[1, "Cat"], [2, "Ant"], [2, "Bear"], [2, "Dove"], [5, "Elk"]]);
    expect(rankByGain(rows).some((r) => Object.is(r.gainPct, -0))).toBe(false);
  });
});

describe("copies of one company on foreign exchanges", () => {
  const nike = [{ symbol: "NKE", name: "NIKE, Inc." }, { symbol: "NKE.DE", name: "NIKE, Inc." }, { symbol: "NKE.TO", name: "Nike Inc" }, { symbol: "7203.T", name: "Toyota Motor" }];
  it("keeps the U.S. one, and companies that only trade abroad", () => {
    expect(hideForeignCopies(nike, "nike").map((r) => r.symbol)).toEqual(["NKE", "7203.T"]);
  });
  it("keeps a foreign listing when its symbol is typed", () => {
    expect(hideForeignCopies(nike, "nke.de").map((r) => r.symbol)).toContain("NKE.DE");
  });
  it("knows a company by its name without Inc., Co. or The", () => {
    const rows = [{ symbol: "DIS", name: "The Walt Disney Company" }, { symbol: "WDP.MU", name: "The Walt Disney Co" }, { symbol: "4661.T", name: "Oriental Land Co., Ltd." }];
    expect(hideForeignCopies(rows, "disney").map((r) => r.symbol)).toEqual(["DIS", "4661.T"]);
  });
  it("calls a fund an ETF when the feed says stock but the name says ETF", () => {
    expect(assetClassOf("EQUITY", "Purpose Bitcoin ETF")).toBe("etf");
    expect(assetClassOf("EQUITY", "Nike, Inc.")).toBe("stock");
  });
  it("keeps U.S. share classes apart", () => {
    const rows = [{ symbol: "BRK-A", name: "Berkshire Hathaway" }, { symbol: "BRK-B", name: "Berkshire Hathaway" }];
    expect(hideForeignCopies(rows, "berkshire")).toHaveLength(2);
  });
});
