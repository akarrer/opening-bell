import type { Phrase } from "@/lib/i18n";
import type { AssetClass } from "@/lib/types";

/** Names that no rule gets right. */
const KNOWN_AS: Record<string, string> = { NKE: "Nike", AMZN: "Amazon", SPCX: "SpaceX" };

/** "Apple Inc." reads better as "Apple". For lists, where a long name can be cut off. */
export function plainName(asset: { name: string; symbol: string }): string {
  const name = asset.name
    .replace(/,?\s+(Class [A-C] )?(Common Stock|Ordinary Shares?)$/i, "")
    .replace(/(,?\s+((&|and)\s+)?(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.?|Ltd\.?|Limited|plc|N\.V\.|S\.A\.|AG|SE|PBC|Oyj))+$/i, "")
    .replace(/^(.{3,}?),? (Holdings|Group)$/, "$1")
    .replace(/^State Street (?=SPDR )/, "")
    .replace(/ (ETF Trust|Index Fund ETF Shares)$/, " ETF")
    .replace(/ USD$/, "")
    .replace(/^The /, "")
    .trim();
  return KNOWN_AS[asset.symbol] ?? (name || asset.symbol);
}

/** The price feed's names for these sectors say nothing to most people. */
const SECTORS: Record<string, string> = { "Consumer Cyclical": "Shopping and travel", "Consumer Defensive": "Food and basics", "Communication Services": "Media and phones", "Financial Services": "Banks and money", "Basic Materials": "Raw materials" };
export const sectorName = (sector: string) => SECTORS[sector] ?? sector;

/** For buttons and sentences. Long names fall back to the symbol. */
export function shortName(asset: { name: string; symbol: string }): string {
  const name = plainName(asset);
  return name.length <= 26 ? name : asset.symbol;
}

/** Symbols hold characters like ^ and =, so never build this path by hand. */
export const assetHref = (symbol: string) => `/trade/${encodeURIComponent(symbol)}`;

/** Route params can arrive still encoded. No symbol contains "%", so decoding is safe either way. */
export function symbolFromParam(param: string): string {
  try {
    return decodeURIComponent(param).toUpperCase();
  } catch {
    return param.toUpperCase();
  }
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

export const ASSET_PLURAL = { stock: "stocks", etf: "ETFs", fund: "funds", crypto: "crypto" } as const satisfies Record<AssetClass, Phrase>;

export function listWords(words: string[]): string {
  return words.length < 3 ? words.join(" and ") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** Only U.S. listings follow New York hours. Foreign symbols carry a suffix, like SHEL.L. */
export const isUsListing = (symbol: string) => !symbol.includes(".");

/** "NasdaqGS" and "NYSEArca" are parts of Nasdaq and the NYSE. Coins have no exchange students would know, so they get none. */
export function exchangeName(asset: { exchange: string; assetClass: AssetClass }): string {
  if (asset.assetClass === "crypto") return "";
  if (/^nasdaq/i.test(asset.exchange)) return "Nasdaq";
  if (/^nyse/i.test(asset.exchange)) return "NYSE";
  if (/^cboe/i.test(asset.exchange)) return "Cboe";
  return /^otc/i.test(asset.exchange) ? "OTC" : asset.exchange;
}
