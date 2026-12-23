// Works out every number on the analysis pages a second way, from each student's own orders, holdings and daily values,
// and compares. It shares no code with the app. Read only. Signs in to the demo school (npm run seed).
// Usage: node scripts/check-analytics.mjs [http://localhost:3010] [demo]   (the name given to seed-demo.mjs)
import { readFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3010";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("Local servers only.");
const demo = JSON.parse(readFileSync(`.data/${process.argv[3] ?? "demo"}-login.json`, "utf8"));
const login = await fetch(`${base}/api/auth/teacher/login`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify(demo.teacher) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const get = async (p) => { const r = await fetch(`${base}/api${p}`, { headers: { cookie } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };

let checks = 0; const wrong = [];
const same = (what, app, mine, slack = 1e-9) => { checks++; if (app === mine || (app == null && mine == null)) return; if (typeof app === "number" && typeof mine === "number" && Math.abs(app - mine) <= slack) return; wrong.push(`${what}: app ${app}, checked ${mine}`); };
const add = (xs) => xs.reduce((a, b) => a + b, 0), avg = (xs) => add(xs) / xs.length;
// Quartiles by position, written differently from the app: weight the two nearest students.
const cut = (xs, q) => { const s = [...xs].sort((a, b) => a - b), at = (s.length - 1) * q, hi = Math.ceil(at), lo = Math.floor(at); return hi === lo ? s[lo] : s[lo] * (hi - at) + s[hi] * (at - lo); };
// Crypto prices move all night, so a price can change between two requests.
const PRICE = 0.004, near = (cents) => Math.max(3, Math.abs(cents) * PRICE);

const sections = (await get("/teacher/sections")).filter((s) => !s.archived);
const details = new Map();
for (const s of sections) {
  const a = await get(`/teacher/sections/${s.id}/analytics`);
  for (let i = 0; i < a.students.length; i += 6) await Promise.all(a.students.slice(i, i + 6).map(async (r) => details.set(r.id, { ...(await get(`/teacher/students/${r.id}`)), section: s.id })));
}
function check(where, a, people) {
  const trades = (p) => p.orders.filter((o) => o.status === "filled");
  for (const row of a.students) {
    const p = details.get(row.id), who = `${where}, ${row.alias}`, held = p.portfolio.holdings, fills = trades(p);
    const worth = add(held.map((h) => h.quantity * h.price * 100));
    same(`${who} total`, row.totalCents, p.portfolio.cashCents + worth, near(row.totalCents));
    // Cash from the orders alone, plus dividends.
    const spent = add(fills.map((o) => (o.side === "buy" ? -o.totalCents : o.totalCents)));
    same(`${who} cash`, p.portfolio.cashCents, p.portfolio.startingCents + spent + p.portfolio.dividendsCents, 0.5);
    same(`${who} return`, row.gainPct, (p.portfolio.cashCents + worth) / p.portfolio.startingCents - 1, PRICE);
    same(`${who} cash share`, row.cashPct, p.portfolio.cashCents / (p.portfolio.cashCents + worth), PRICE);
    same(`${who} trades`, row.tradeCount, fills.length); same(`${who} holdings`, row.holdingsCount, held.length);
    for (const h of held) { const q = add(fills.filter((o) => o.symbol === h.symbol).map((o) => (o.side === "buy" ? o.quantity : -o.quantity))); if (!/split/i.test(JSON.stringify(p.orders))) same(`${who} shares of ${h.symbol}`, h.quantity, q, 2e-6); }
    const bets = held.filter((h) => ["stock", "crypto"].includes(h.assetClass)).map((h) => (h.quantity * h.price * 100) / worth);
    same(`${who} spread-out score`, row.diversification, held.length ? 100 - 100 * add(bets.map((b) => b * b)) : 0, 0.6);
    if (row.beatBenchmark !== undefined && fills.length) { const b = p.history.at(-1).benchmarkCents / p.portfolio.startingCents - 1; if (Math.abs(b - row.gainPct) > PRICE) same(`${who} ahead of S&P`, row.beatBenchmark, row.gainPct > b); }
    if (row.owns) same(`${who} owns`, [...row.owns].sort().join(), [...new Set(held.map((h) => h.assetClass))].sort().join());
    if (row.maxDrawdown !== null) { const v = p.history.map((h) => h.valueCents); let worst = 0; for (let i = 0; i < v.length; i++) for (let j = i; j < v.length; j++) worst = Math.max(worst, 1 - v[j] / v[i]); const crypto = p.orders.some((o) => o.assetClass === "crypto"); if (!crypto) same(`${who} biggest drop`, row.maxDrawdown, worst, PRICE); }
  }
  const active = people.filter((p) => trades(p).length), gains = active.map((p) => p.student.gainPct);
  same(`${where} students`, a.studentCount, people.length); same(`${where} traded`, a.tradedCount, active.length); same(`${where} waiting`, a.waitingCount, people.filter((p) => p.orders.some((o) => o.status === "pending")).length);
  same(`${where} trades`, a.tradeCount, add(people.map((p) => trades(p).length)));
  same(`${where} total`, a.totalValueCents, add(people.map((p) => p.portfolio.totalCents)), near(a.totalValueCents));
  const week = Date.now() - 7 * 864e5;
  same(`${where} active this week`, a.activeThisWeek, people.filter((p) => trades(p).some((o) => Date.parse(o.filledAt) >= week)).length);
  if (gains.length) {
    const m = avg(gains), r = a.returns;
    for (const [k, v] of Object.entries({ mean: m, median: cut(gains, 0.5), q1: cut(gains, 0.25), q3: cut(gains, 0.75), min: Math.min(...gains), max: Math.max(...gains), stdDev: Math.sqrt(avg(gains.map((g) => g * g)) - m * m) })) same(`${where} ${k}`, r[k], v, PRICE);
    const market = active.map((p) => p.history.at(-1).benchmarkCents / p.portfolio.startingCents - 1);
    same(`${where} S&P 500`, a.benchmarkReturn, avg(market), 1e-3);
    const ahead = active.map((p, i) => p.student.gainPct - market[i]), unsure = ahead.filter((x) => Math.abs(x) < PRICE).length;
    same(`${where} ahead of S&P`, a.beatBenchmarkCount, ahead.filter((x) => x > 0).length, unsure);
    same(`${where} bars add up`, add(a.returnBuckets.map((b) => b.count)), active.length);
    for (const b of a.returnBuckets) { const edge = gains.filter((g) => [b.from, b.to].some((e) => e !== null && Math.abs(g - e) < PRICE)).length; same(`${where} bar ${b.label}`, b.count, gains.filter((g) => (b.from === null || g >= b.from) && (b.to === null || g < b.to)).length, edge); }
  }
  // Each day of the class chart, from the students' own charts.
  for (const h of a.medianHistory) {
    const here = active.flatMap((p) => { const d = p.history.find((x) => x.date === h.date); return d ? [d.valueCents / p.portfolio.startingCents - 1] : []; });
    for (const [k, q] of [["median", 0.5], ["q1", 0.25], ["q3", 0.75]]) same(`${where} ${h.date} ${k}`, h[k], cut(here, q), PRICE);
  }
  const all = people.flatMap((p) => p.portfolio.holdings), money = (f) => add(all.filter(f).map((h) => h.quantity * h.price * 100));
  for (const x of a.allocation) same(`${where} money in ${x.key}`, x.valueCents, x.key === "cash" ? add(people.map((p) => p.portfolio.cashCents)) : money((h) => h.assetClass === x.key), near(x.valueCents) + all.length);
  same(`${where} shares of money`, add(a.allocation.map((x) => x.weight)), 1, 1e-6); if (a.sectors.length) same(`${where} parts of economy`, add(a.sectors.map((x) => x.weight)), 1, 1e-6);
  for (const t of a.topHoldings) { const own = all.filter((h) => h.symbol === t.symbol); same(`${where} owners of ${t.symbol}`, t.holders, own.length); same(`${where} money in ${t.symbol}`, t.valueCents, add(own.map((h) => h.quantity * h.price * 100)), near(t.valueCents) + own.length); }
  same(`${where} trades in the chart`, add(a.tradesByDay.map((d) => d.buys + d.sells)), a.tradeCount);
  // Why each student stands out, from the orders and values alone. Skips anyone a price wiggle could tip over a line.
  for (const p of people) {
    const done = trades(p), v = p.portfolio, up = v.totalCents / v.startingCents - 1, cash = v.cashCents / v.totalCents, waiting = p.orders.some((o) => o.status === "pending");
    if ([up + 0.15, cash - 0.5, cash - 0.8].some((x) => Math.abs(x) < PRICE) || v.holdings.some((h) => Math.abs(h.weight - 0.5) < PRICE)) continue;
    // The student's own chart starts the day they joined. It has no time of day, so a rate right at the line is skipped.
    const rate = done.length / Math.max(1, (Date.now() - Date.parse(p.history[0]?.date ?? new Date().toISOString())) / (7 * 864e5)); if (Math.abs(rate - 3) < 0.1) continue;
    const quiet = done.length > 0 && !waiting && cash > 0.5 && !done.some((o) => Date.now() - Date.parse(o.filledAt) <= 14 * 864e5), busy = !quiet && done.filter((o) => Date.now() - Date.parse(o.filledAt) <= 30 * 864e5).length > 10 || !quiet && done.length > 10 && rate >= 3;
    const mine = [up < -0.15 && "big_loss", !done.length && !waiting && "not_started", quiet && "inactive", busy && "high_turnover", v.holdings.some((h) => ["stock", "crypto"].includes(h.assetClass) && h.weight > 0.5) && "concentrated", done.length > 0 && cash > 0.8 && !quiet && !busy && "mostly_cash"].filter(Boolean);
    same(`${where}, ${p.student.alias} stands out for`, [...p.student.flags].sort().join(), mine.sort().join());
  }
  for (const f of a.flags) same(`${where} flag ${f.id}`, f.count, people.filter((p) => p.student.flags.includes(f.id)).length);
  for (const s of a.sections) {
    const inside = people.filter((p) => p.section === s.id), g = inside.filter((p) => trades(p).length).map((p) => p.student.gainPct), inv = inside.filter((p) => p.portfolio.holdings.length);
    same(`${s.name} taking part`, s.participation, g.length / inside.length); same(`${s.name} middle`, s.returns?.median, g.length ? cut(g, 0.5) : undefined, PRICE);
    same(`${s.name} trades each`, s.avgTrades, avg(inside.map((p) => trades(p).length))); same(`${s.name} spread-out`, s.avgDiversification, inv.length ? avg(inv.map((p) => p.student.diversification)) : 0, 0.6);
  }
}
for (const s of sections) check(s.name, await get(`/teacher/sections/${s.id}/analytics`), [...details.values()].filter((d) => d.section === s.id));
const whole = await get("/teacher/analytics");
check("All classes", whole, [...details.values()]);

// Any range of dates, from each student's own daily values and orders. Returns count from the close before the first day.
const before = (d, n = 1) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);
// Coins trade around the clock and their day starts at midnight UTC, so an order filled right then belongs to the new day.
const easternDay = (t) => /T00:00:00(\.000)?Z$/.test(t) ? t.slice(0, 10) : new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const last = (h, d) => h.filter((x) => x.date <= d).at(-1);
function rangeOf(p, from, to) {
  const end = last(p.history, to); if (!end) return null; // hadn't joined
  const start = last(p.history, before(from)), money = p.portfolio.startingCents, done = p.orders.filter((o) => o.status === "filled" && easternDay(o.filledAt) <= to);
  const shares = new Map(); for (const o of done) shares.set(o.symbol, (shares.get(o.symbol) ?? 0) + (o.side === "buy" ? o.quantity : -o.quantity));
  const since = (h) => h.valueCents / (start?.valueCents ?? money) - 1;
  return { id: p.student.id, section: p.section, traded: done.length > 0, trades: done.filter((o) => easternDay(o.filledAt) >= from).length, total: end.valueCents, gain: since(end),
    market: end.benchmarkCents / (start?.benchmarkCents ?? money) - 1, owns: [...shares.values()].filter((q) => q > 1e-6).length, on: (d) => (d >= p.history[0].date ? since(last(p.history, d)) : null) };
}
function checkRange(where, a, from, to, people) {
  // A live price can move between requests, so days that end today get the usual room.
  const room = to >= a.range.today ? PRICE : 1e-4, mine = people.map((p) => rangeOf(p, from, to)).filter(Boolean), in2 = mine.filter((m) => m.traded);
  same(`${where} students`, a.studentCount, mine.length); same(`${where} traded`, a.tradedCount, in2.length); same(`${where} trades`, a.tradeCount, add(mine.map((m) => m.trades)));
  same(`${where} trades in the chart`, add(a.tradesByDay.map((d) => d.buys + d.sells)), a.tradeCount); same(`${where} total`, a.totalValueCents, add(mine.map((m) => m.total)), Math.max(5, a.totalValueCents * room));
  for (const m of mine) { const r = a.students.find((s) => s.id === m.id), who = `${where}, ${r?.alias}`; same(`${who} return`, r?.gainPct, m.gain, room); same(`${who} trades`, r?.tradeCount, m.trades); same(`${who} holdings`, r?.holdingsCount, m.owns); if (m.traded && Math.abs(m.gain - m.market) > room) same(`${who} ahead of S&P`, r?.beatBenchmark, m.gain > m.market); }
  if (in2.length) { same(`${where} middle`, a.returns.median, cut(in2.map((m) => m.gain), 0.5), room); same(`${where} S&P 500`, a.benchmarkReturn, avg(in2.map((m) => m.market)), room); }
  for (const s of a.sections) { const inside = in2.filter((m) => m.section === s.id); for (const h of s.history) same(`${where}, ${s.name} on ${h.date}`, h.median, cut(inside.map((m) => m.on(h.date)).filter((v) => v !== null), 0.5), h.date >= a.range.today ? PRICE : room); if (s.history.length) same(`${where}, ${s.name} line ends at its middle return`, s.history.at(-1).median, s.returns.median, 1e-9); }
}
const { first, today } = whole.range, span = Math.round((Date.parse(today) - Date.parse(first)) / 864e5), third = before(today, Math.round(span / 3)), half = before(today, Math.round(span / 2)), early = before(today, Math.round(span * 0.8));
const ranges = [["all dates", first, today], ["last 7 days", before(today, 6), today], ["last 30 days", before(today, 29), today], ["the middle", half, third], ["the start", first, early], ["one day", half, half], ["today", today, today]].map(([n, f, t]) => [n, f < first ? first : f, t]);
for (const [name, f, t] of ranges) {
  const q = `?from=${f}&to=${t}`;
  checkRange(`All classes, ${name}`, await get(`/teacher/analytics${q}`), f, t, [...details.values()]);
  for (const s of sections) checkRange(`${s.name}, ${name}`, await get(`/teacher/sections/${s.id}/analytics${q}`), f, t, [...details.values()].filter((d) => d.section === s.id));
}
// Two ranges side by side miss no trade and count none twice.
const [left, right] = await Promise.all([get(`/teacher/analytics?from=${first}&to=${before(half)}`), get(`/teacher/analytics?from=${half}&to=${today}`)]);
same("Trades before and after one day", left.tradeCount + right.tradeCount, whole.tradeCount);
console.log(`${checks.toLocaleString("en-US")} numbers checked for ${details.size} students`);
console.log(wrong.length ? `${wrong.length} DON'T MATCH\n${wrong.slice(0, 40).join("\n")}` : "Every number matches"); process.exit(wrong.length ? 1 : 0);
