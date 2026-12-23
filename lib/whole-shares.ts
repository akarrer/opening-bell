import type { AssetClass } from "./types";

/**
 * Stocks, ETFs and mutual funds are bought and sold in whole shares. Crypto can be split into parts, because one
 * bitcoin costs more than a whole account. A stock split can still leave part of a share, which "sell all" clears.
 */
export const wholeSharesOnly = (assetClass: AssetClass) => assetClass !== "crypto";
