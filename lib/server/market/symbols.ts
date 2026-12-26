import { AppError, badInput } from "../errors";

const SYMBOL = /^[A-Z0-9][A-Z0-9.&-]{0,19}$/;
export const isSymbol = (text: string) => SYMBOL.test(text);

/** A big company is listed all over the world, so one search can bring back seven Nikes. Keeps the U.S. one.
 *  A company with no U.S. listing stays, and so does any listing whose exact symbol was typed. */
export function hideForeignCopies<T extends { symbol: string; name: string }>(rows: T[], query: string, also: { symbol: string; name: string }[] = []): T[] {
  // "The Walt Disney Company" and "The Walt Disney Co" are one company.
  const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\b(the|inc|incorporated|corp|corporation|company|co|ltd|limited|plc)\b/g, " ").replace(/\s+/g, " ").trim();
  const foreign = (symbol: string) => symbol.includes("."); // Yahoo writes U.S. share classes with a dash: BRK-B.
  const home = new Set([...also, ...rows].filter((r) => !foreign(r.symbol)).map((r) => plain(r.name)));
  const typed = query.trim().toUpperCase();
  return rows.filter((r) => !foreign(r.symbol) || r.symbol === typed || !home.has(plain(r.name)));
}

/** Cleans and checks a ticker before it goes anywhere near a URL. */
export function parseSymbol(input: string): string {
  const symbol = input.trim().toUpperCase();
  if (/^\^[A-Z0-9.-]{1,19}$/.test(symbol)) throw untradable("INDEX");
  if (/^[A-Z0-9.-]{1,17}=X$/.test(symbol)) throw untradable("CURRENCY");
  if (/^[A-Z0-9.-]{1,17}=F$/.test(symbol)) throw untradable("FUTURE");
  if (!isSymbol(symbol)) throw badInput("That doesn't look like a ticker symbol. Try something like AAPL.", "symbol");
  return symbol;
}

const KINDS: Record<string, string> = {
  INDEX: "a market index. You can't buy an index, but you can buy a fund that follows it, like SPY",
  FUTURE: "a future",
  OPTION: "an option",
  CURRENCY: "a currency",
};
export const untradable = (type: string) => new AppError(422, "untradable",
  `That is ${KINDS[type] ?? "a type of investment we don't support"}. Here you can trade stocks, ETFs, mutual funds and crypto.`, "symbol");

export const unknownSymbol = () => new AppError(404, "unknown_symbol",
  "We couldn't find that symbol. Check the spelling or search by name.", "symbol");
