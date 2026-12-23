import { describe, expect, it } from "vitest";
import { plainName, shortName } from "@/components/shared/text";

describe("plainName", () => {
  it.each([
    ["AAPL", "Apple Inc.", "Apple"],
    ["NKE", "NIKE, Inc.", "Nike"],
    ["AMZN", "Amazon.com, Inc.", "Amazon"],
    ["SPY", "State Street SPDR S&P 500 ETF Trust", "SPDR S&P 500 ETF"],
    ["VOO", "Vanguard S&P 500 ETF", "Vanguard S&P 500 ETF"],
    ["VXUS", "Vanguard Total International Stock Index Fund ETF Shares", "Vanguard Total International Stock ETF"],
    ["GRAB", "Grab Holdings Limited", "Grab"],
    ["CAVA", "CAVA Group, Inc.", "CAVA"],
    ["SONY", "Sony Group Corporation", "Sony"],
    ["C", "Citigroup Inc.", "Citigroup"],
    ["ANT", "Anthropic, PBC Class A Common Stock", "Anthropic"],
    ["BTC-USD", "Bitcoin USD", "Bitcoin"],
    ["KO", "The Coca-Cola Company", "Coca-Cola"],
    ["JPM", "JPMorgan Chase & Co.", "JPMorgan Chase"],
    ["LLY", "Eli Lilly and Company", "Eli Lilly"],
    ["MRK", "Merck & Co., Inc.", "Merck"],
    ["X", "", "X"],
  ])("%s", (symbol, name, plain) => expect(plainName({ symbol, name })).toBe(plain));

  it("falls back to the symbol in buttons when a name is long", () => {
    expect(shortName({ symbol: "VTI", name: "Vanguard Morningstar Total Stock Market ETF" })).toBe("VTI");
    expect(shortName({ symbol: "SPY", name: "State Street SPDR S&P 500 ETF Trust" })).toBe("SPDR S&P 500 ETF");
  });
});
