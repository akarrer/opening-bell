// Looks up every symbol in lib/server/market/familiar.ts in the live feed. Run it now and then: companies get bought or renamed.
import "./ts-hooks.mjs";
const { familiarSymbols } = await import("../lib/server/market/familiar.ts");
const { YahooProvider } = await import("../lib/server/market/yahoo.ts");
const feed = new YahooProvider();
const todo = familiarSymbols(); let bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let s; (s = todo.shift()); ) {
    const c = await feed.chart(s, "1d", "1d").catch((e) => ({ error: e.constructor.name }));
    const old = c.priceTime && Date.now() - c.priceTime > 7 * 86_400_000;
    if (c.error || old) { bad++; console.log(`MISSING  ${s}  ${c.error ?? "no recent price"}`); } else console.log(`${s}  ${c.name}`);
  }
}));
process.exit(bad ? 1 : 0);
