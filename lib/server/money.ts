/**
 * Exact money arithmetic. Cash is whole cents (number), shares are whole millionths
 * ("micros", bigint) and prices are USD doubles turned into fixed-point integers, so
 * rounding always goes the safe way: buys round the cost up, sells round the proceeds down.
 */
const ZERO = BigInt(0);
const MICROS = BigInt(1_000_000);
const PRICE_DIGITS = 12;
/** micros * 10^12 price units per cent. */
const PER_CENT = BigInt(10) ** BigInt(6 + PRICE_DIGITS - 2);

export const MIN_PRICE = 1e-8;
export const MAX_PRICE = 5_000_000;
export const isPlausiblePrice = (p: number | null | undefined): p is number =>
  typeof p === "number" && Number.isFinite(p) && p >= MIN_PRICE && p <= MAX_PRICE;

function fixed(price: number): bigint {
  if (!isPlausiblePrice(price)) throw new Error("implausible price");
  return BigInt(price.toFixed(PRICE_DIGITS).replace(".", ""));
}
const ceilDiv = (a: bigint, b: bigint) => (a + b - BigInt(1)) / b;

export const toMicros = (quantity: number) => BigInt(quantity.toFixed(6).replace(".", ""));
export const fromMicros = (micros: bigint) => Number(micros) / 1e6;
export const minBig = (a: bigint, b: bigint) => (a < b ? a : b);
export const maxBig = (a: bigint, b: bigint) => (a > b ? a : b);

/** Cost of buying: never less than the true cost. */
export const costCents = (micros: bigint, price: number) => Number(ceilDiv(micros * fixed(price), PER_CENT));
/** Money from selling: never more than the true value. */
export const proceedsCents = (micros: bigint, price: number) => Number((micros * fixed(price)) / PER_CENT);
/** Nearest-cent value, for showing only. */
export const valueCents = (micros: bigint, price: number) => Math.round((Number(micros) / 1e6) * price * 100);
/** The most shares `cents` can buy. costCents(result) is never more than `cents`. */
export const sharesFor = (cents: number, price: number) => (BigInt(cents) * PER_CENT) / fixed(price);
/** The fewest shares worth at least `cents`. */
export const sharesWorth = (cents: number, price: number) => ceilDiv(BigInt(cents) * PER_CENT, fixed(price));

/** Cost basis removed when `sold` of `held` shares leave. Selling all removes all of it. */
export const costPortion = (cost: number, sold: bigint, held: bigint) =>
  sold >= held ? cost : Number((BigInt(cost) * sold) / held);

/** Share change from a split, rounded down to a whole micro. */
export function splitDelta(held: bigint, numerator: number, denominator: number): bigint {
  if (held <= ZERO) return ZERO;
  return (held * toMicros(numerator)) / toMicros(denominator) - held;
}
/** Dividend cash for `held` shares, rounded down to a cent. */
export const dividendCents = (held: bigint, perShare: number) => Number((held * fixed(perShare)) / PER_CENT);

export const formatMoney = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const formatShares = (micros: bigint) =>
  fromMicros(micros).toLocaleString("en-US", { maximumFractionDigits: 6 });
export const ONE_SHARE = MICROS;
/** Drops any part of a share. */
export const wholeDown = (micros: bigint) => micros - (micros % MICROS);
/** Rounds any part of a share up to a full one. */
export const wholeUp = (micros: bigint) => ceilDiv(micros, MICROS) * MICROS;
