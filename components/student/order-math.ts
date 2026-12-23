import { wholeSharesOnly } from "@/lib/whole-shares";
import type { Holding, Order, Portfolio, Quote, Side } from "@/lib/types";

export type AmountMode = "dollars" | "shares";
export const MIN_ORDER_CENTS = 100;

/**
 * Commas normally group thousands ("1,234.50"). But many students learned to write 25.50 as "25,50", so a
 * comma that can't be grouping is a decimal point. Dropping it would turn $25.50 into $2,550.
 */
function plainNumber(text: string): string {
  const s = text.replace(/[$\s]/g, "").replace(/,$/, "");
  if (/^(0|\d+,\d{1,2}$|\d{1,3}(\.\d{3})+,)/.test(s) && /^[\d.]*,\d+$/.test(s)) return s.replace(/\./g, "").replace(",", ".");
  return /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s) ? s.replace(/,/g, "") : s;
}

/** "1,234.5" -> 123450. Null when it isn't a plain amount. */
export function parseDollars(text: string): number | null {
  const clean = plainNumber(text);
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** Up to 6 decimal places, the smallest piece of a share an account can hold. */
export function parseShares(text: string): number | null {
  const clean = plainNumber(text);
  if (!/^(\d+\.?\d{0,6}|\.\d{1,6})$/.test(clean)) return null;
  return Number(clean);
}

export const floorShares = (n: number) => Math.floor(n * 1e6 + 1e-6) / 1e6;

/** Shares not already promised to a waiting sell order. */
export function sharesToSell(symbol: string, portfolio: Portfolio): number {
  const holding = portfolio.holdings.find((h) => h.symbol === symbol);
  if (!holding) return 0;
  const reserved = portfolio.pendingOrders
    .filter((o) => o.symbol === symbol && o.side === "sell")
    .reduce((sum, o) => sum + reservedBy(o, holding), 0);
  return Math.max(0, floorShares(holding.quantity - reserved));
}

function reservedBy(o: Order, h: Holding): number {
  if (o.requestedQuantity !== null) return o.requestedQuantity;
  if (o.requestedDollarsCents !== null) return o.requestedDollarsCents / (h.price * 100);
  return h.quantity;
}

export interface Estimate {
  /** What the order costs or brings in. */
  cents: number;
  /** What was typed, in cents. Whole shares can cost less than that. */
  askedCents: number;
  shares: number;
  /** Cash to spend after the order. */
  cashAfterCents: number;
  /** This asset's part of the whole account after the order. */
  weightAfter: number;
  /** "one": the dollars typed don't cover one whole share. */
  problem: "small" | "one" | "cash" | "shares" | null;
}

/** Null when the typed amount isn't a number yet, or isn't a whole number of shares where it has to be. */
export function estimateOrder({ side, mode, text, sellAll, quote, portfolio, available }: {
  side: Side; mode: AmountMode; text: string; sellAll: boolean; quote: Quote; portfolio: Portfolio; available: number;
}): Estimate | null {
  const unitCents = quote.price * 100;
  const whole = wholeSharesOnly(quote.assetClass);
  let cents: number;
  let shares: number;
  let asked: number | null = null;
  if (sellAll) {
    shares = available;
    cents = Math.round(available * unitCents);
  } else if (mode === "dollars") {
    const parsed = parseDollars(text);
    if (parsed === null) return null;
    asked = parsed;
    shares = whole ? Math.floor(parsed / unitCents + 1e-9) : parsed / unitCents;
    cents = whole ? Math.round(shares * unitCents) : parsed;
  } else {
    const parsed = parseShares(text);
    if (parsed === null) return null;
    // Part of a share, left over from a stock split, can only go with all the rest.
    if (whole && !Number.isInteger(parsed) && !(side === "sell" && Math.abs(parsed - available) < 1e-9)) return null;
    shares = parsed;
    cents = Math.round(shares * unitCents);
  }
  const cash = portfolio.buyingPowerCents;
  const held = portfolio.holdings.find((h) => h.symbol === quote.symbol)?.valueCents ?? 0;
  const signed = side === "buy" ? cents : -cents;
  let problem: Estimate["problem"] = null;
  const askedCents = asked ?? cents;
  if (side === "buy" && askedCents > cash) problem = "cash";
  else if (whole && askedCents > 0 && shares === 0 && side === "buy") problem = "one";
  // Dollars compare with the rounded value on screen, so typing that exact amount works.
  else if (side === "sell" && !sellAll && (mode === "dollars" ? cents > Math.round(available * unitCents) : shares > available + 1e-9)) problem = "shares";
  else if (shares <= 0 || (cents < MIN_ORDER_CENTS && !(side === "sell" && shares >= available))) problem = "small";
  return {
    cents, askedCents, shares, problem,
    cashAfterCents: cash - signed,
    weightAfter: portfolio.totalCents > 0 ? (held + signed) / portfolio.totalCents : 0,
  };
}

/** crypto.randomUUID is missing on plain-http school networks, so build a v4 UUID by hand there. */
export function newClientId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
