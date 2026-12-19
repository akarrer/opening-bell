import { expect, it } from "vitest";
import { familiar } from "@/lib/server/market/familiar";

const first = (q: string) => familiar(q)[0]?.symbol;

it.each([["appel", "AAPL"], ["nkie", "NKE"], ["tesler", "TSLA"], ["amazn", "AMZN"], ["robolox", "RBLX"], ["bitcon", "BTC-USD"],
  ["mcdonals", "MCD"], ["dinsey", "DIS"], ["McDonald's", "MCD"], ["coca-cola", "KO"], ["Pokémon", "NTDOY"]])("finds %s", (q, symbol) => {
  expect(first(q)).toBe(symbol);
});
it("finds the company behind a brand and says why", () => {
  expect(familiar("youtube")[0]).toEqual({ symbol: "GOOGL", note: "Owns YouTube" });
  expect(familiar("jordan")[0]).toEqual({ symbol: "NKE", note: "Owns Jordan" });
});
it("doesn't guess from short or unrelated text", () => {
  for (const q of ["a", "zz", "vanguard", "clean energy", "fidelity index", "tiktok"]) expect(familiar(q), q).toEqual([]);
});
