// Calls the live price feed for each kind of asset and prints what we understood.
// Run: node scripts/check-feed.mjs
import "./ts-hooks.mjs";

const { PGlite } = await import("@electric-sql/pglite");
const { pgliteAdapter } = await import("../lib/server/db/index.ts");
const { migrate } = await import("../lib/server/db/migrations.ts");
const { MarketService } = await import("../lib/server/market/service.ts");
const { YahooProvider } = await import("../lib/server/market/yahoo.ts");

const db = pgliteAdapter(await PGlite.create());
await migrate(db);
const market = new MarketService(new YahooProvider(), db, Date.now);
const symbols = ["AAPL", "SPY", "VFIAX", "BTC-USD", "SHEL.L", "7203.T", "BRK-B"];
const from = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);

console.table(await market.quotes(symbols), ["symbol", "name", "assetClass", "price", "changePct", "marketOpen", "nativeCurrency", "asOf"]);
for (const [symbol, s] of await market.daily(symbols, from)) {
  const last = s.bars.at(-1);
  console.log(`${symbol}: ${s.bars.length} days, last ${last.day} closed at $${last.close.toFixed(2)}, ${s.dividends.length} dividends, ${s.splits.length} splits`);
}
const detail = await market.detail("AAPL", "1D");
console.log(`AAPL today: ${detail.points.length} points, ${detail.sector} / ${detail.industry}, year $${detail.yearLow} to $${detail.yearHigh}`);
console.log("Search 'vanguard':", (await market.search("vanguard")).map((r) => `${r.symbol} (${r.assetClass})`).join(", "));
const movers = await market.movers();
console.log("Movers:", Object.entries(movers).map(([k, v]) => `${k}: ${v.map((q) => q.symbol).join(" ")}`).join(" | "));
for (const symbol of ["AAPL", "VFIAX", "BTC-USD"]) {
  const live = await market.live(symbol);
  console.log(`${symbol}: an order now would ${live.canFillNow ? "fill" : "wait"} (price $${live.price})`);
}
for (const symbol of ["GC=F", "NOPEZZ"]) console.log(`${symbol}: ${await market.asset(symbol).catch((e) => e.message)}`);
await db.close();
