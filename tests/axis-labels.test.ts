import { describe, expect, it } from "vitest";
import { tidy } from "@/components/charts/scale";

describe("tidy axis labels", () => {
  it("drops cents nobody needs", () => expect(tidy(["$350.00", "$360.00"])).toEqual(["$350", "$360"]));
  it("never leaves one digit of cents", () => expect(tidy(["$10.00", "$12.50"])).toEqual(["$10.00", "$12.50"]));
  it("still shortens cheap coins and percents", () => {
    expect(tidy(["$0.0540", "$0.0560"])).toEqual(["$0.054", "$0.056"]);
    expect(tidy(["+2.50%", "0.00%"])).toEqual(["+2.5%", "0.0%"]);
  });
});
