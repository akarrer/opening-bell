// Fills the local database with a demo teacher, 3 classes and 84 made-up students whose trades
// happened over the last 60 days at real past prices.
//
//   node scripts/seed-demo.mjs                 (stop the dev server first)
//   DATA_DIR=.data-demo node scripts/seed-demo.mjs   (a separate database; start the app with the same DATA_DIR)
//
//   node scripts/seed-demo.mjs --students=12 --days=91 --name=three-months   (another made-up teacher beside the first,
//     with 3 classes of 12 and 91 days of trading. Sign-in details go to three-months-login.json)
//
// Running it again replaces the demo teacher and nothing else. Sign-in details are written to
// demo-login.json in the data folder.
import "./ts-hooks.mjs";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

if ((process.env.NODE_ENV === "production" || process.env.DATABASE_URL) && !process.argv.includes("--force")) {
  console.error("This looks like a real server (NODE_ENV=production or DATABASE_URL is set), so nothing was changed. Add --force if you are sure.");
  process.exit(1);
}

const { runtime, ensureDataDir } = await import("../lib/server/runtime.ts");
const { insertStudent, signUpTeacher } = await import("../lib/server/auth.ts");
const { createSection } = await import("../lib/server/sections.ts");
const { catchUp, fill, freeCash, withLockedAccount } = await import("../lib/server/accounts.ts");
const { insertOrder } = await import("../lib/server/orders.ts");
const { isEasyPin } = await import("../lib/server/inputs.ts");
const { hashSecret } = await import("../lib/server/crypto.ts");
const { addDays, marketDay } = await import("../lib/server/dates.ts");
const { FUND_SESSION } = await import("../lib/server/market/daily.ts");
const { overallAnalytics } = await import("../lib/server/analytics.ts");

const option = (name, usual) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? usual;
const NAME = option("name", "demo");
const STUDENTS_PER_CLASS = Number(option("students", 28)), DAYS = Number(option("days", 60));
if (!/^[a-z0-9-]{1,30}$/.test(NAME) || !(STUDENTS_PER_CLASS >= 1 && STUDENTS_PER_CLASS <= 28) || !(DAYS >= 30 && DAYS <= 150)) {
  console.error("Use --students=1 to 28, --days=30 to 150, and a --name of small letters, numbers and dashes.");
  process.exit(1);
}
const EMAIL = `${NAME}@openingbell.test`;
const STOCKS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "TSLA", "DIS", "NKE", "SBUX", "KO", "COST", "WMT", "JPM", "AMD", "NFLX", "F", "RBLX", "MCD"];
const ETFS = ["SPY", "VTI", "QQQ", "VXUS", "SCHD"];
const FUNDS = ["VFIAX", "VTSAX"];
const COINS = ["BTC-USD", "ETH-USD", "SOL-USD", "DOGE-USD"];
const FIRST = ["Ari", "Bexley", "Cato", "Dario", "Elowen", "Farah", "Gideon", "Hana", "Idris", "Juno", "Kaia", "Lior", "Mateo", "Nadia", "Otis", "Priya", "Quincy", "Rosa", "Soren", "Talia", "Uma", "Viktor", "Wren", "Ximena", "Yusuf", "Zora", "Amara", "Bodhi"];
const LAST = ["Applewick", "Brambleton", "Copperfield", "Dunmarrow", "Everhollow", "Fennimore", "Greystone"];
const REASONS = ["I use their products every day.", "The price dropped, so I think it is a good deal.", "I want to spread out my risk.", "The news said sales went up.", "It has gone up a lot this month.", "My group is comparing tech companies.", "I want to lock in my gain.", "This fund holds hundreds of companies.", null, null];

/** Repeatable random numbers, so every demo tells the same kind of story. */
let state = 20_260_901;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
const some = (list, n) => [...list].sort(() => random() - 0.5).slice(0, n);

/** Each plan is a list of [trading day number, symbol, side, share of free cash (buys)]. Sells sell everything. */
const PLANS = {
  indexHolder: (last) => [[between(0, 3), pick(["SPY", "VTI"]), "buy", 0.6], [between(4, 8), pick([...FUNDS, "VXUS"]), "buy", 0.5], [between(15, last - 3), "SCHD", "buy", 0.5]],
  mixed: (last) => some([...STOCKS, ...ETFS], between(4, 8)).map((s) => [between(0, last), s, "buy", 0.15 + random() * 0.2]),
  concentrated: (last) => [[between(0, 5), pick(STOCKS), "buy", 0.85], [between(10, last - 5), pick(STOCKS), "buy", 0.3]],
  dayTrader: (last) => Array.from({ length: between(18, 32) }, () => { const s = pick(STOCKS); const d = between(0, last - 2); return [[d, s, "buy", 0.35], [d + between(1, 2), s, "sell"]]; }).flat(),
  cryptoFan: (last) => [[between(0, 4), pick(["BTC-USD", "ETH-USD"]), "buy", 0.6], [between(5, last), pick(COINS), "buy", 0.5], [between(5, last), pick(STOCKS), "buy", 0.3]],
  cashHoarder: (last) => [[between(0, last), pick([...STOCKS, ...ETFS]), "buy", 0.06 + random() * 0.08]],
  quitter: () => some(STOCKS, 2).map((s) => [between(0, 6), s, "buy", 0.3]),
  neverStarted: () => [],
};
const MIX = ["mixed", "mixed", "mixed", "mixed", "mixed", "mixed", "mixed", "mixed", "mixed", "indexHolder", "indexHolder", "indexHolder", "indexHolder", "indexHolder", "concentrated", "concentrated", "concentrated", "concentrated", "dayTrader", "dayTrader", "cryptoFan", "cryptoFan", "cryptoFan", "cashHoarder", "cashHoarder", "quitter", "neverStarted", "neverStarted"];

const { db, market, now } = await runtime();
await db.query("DELETE FROM teachers WHERE email = $1", [EMAIL]);

const start = addDays(marketDay(now()), -DAYS);
console.log(`Loading real prices since ${start}...`);
const series = await market.daily([...STOCKS, ...ETFS, ...FUNDS, ...COINS], addDays(start, -10));
const calendar = series.get("SPY")?.bars.filter((b) => b.day >= start);
if (!calendar?.length) throw new Error("Couldn't load price history. Check the internet connection and try again.");
const lastDay = calendar.length - 1;

const password = randomBytes(12).toString("base64url");
let pin;
do pin = String(randomInt(1_000_000)).padStart(6, "0"); while (isEasyPin(pin));
const pinHash = await hashSecret(pin);
const teacherId = await signUpTeacher({ name: "Demo Teacher", email: EMAIL, password, inviteCode: process.env.TEACHER_INVITE_CODE });

async function trade(tx, account, [dayNumber, symbol, side, portion]) {
  const prices = series.get(symbol);
  const bar = prices?.bars.find((b) => b.day >= calendar[Math.min(dayNumber, lastDay)].day);
  if (!bar) return;
  const isFund = prices.assetClass === "fund";
  const at = isFund ? bar.t + FUND_SESSION : bar.t;
  if (at > now()) return;
  await catchUp(tx, account, series, at); // splits and dividends up to this moment
  const cents = side === "buy" ? Math.floor((freeCash(account) * portion) / 100) * 100 : null;
  if (cents !== null ? cents < 100 : !account.positions.has(symbol)) return;
  const order = { id: randomUUID(), symbol, side, assetClass: prices.assetClass, requestedCents: cents, requestedMicros: null, sellAll: side === "sell" };
  const price = isFund ? bar.close : bar.open;
  const filled = await fill(tx, account, order, price, at, bar.day);
  if (!filled) return;
  await insertOrder(tx, {
    ...order, studentId: account.id, clientId: randomUUID(), reason: pick(REASONS), filled, price, placedAt: at, fillFrom: at, filledAt: at,
    reserve: { cents: 0, micros: BigInt(0) }, note: filled.note,
  });
}

const classes = [];
for (const [c, name] of ["Algebra 1", "Geometry", "Personal Finance"].entries()) {
  const section = await createSection(teacherId, { name, period: String(c + 2), requireReason: c === 2, shareMath: c === 0 });
  await db.query("UPDATE sections SET created_at = $2 WHERE id = $1", [section.id, new Date(calendar[0].t - 3_600_000 + c * 1000).toISOString()]);
  const plans = some(MIX, STUDENTS_PER_CLASS);
  for (let i = 0; i < STUDENTS_PER_CLASS; i++) {
    const studentName = `${FIRST[i]} ${LAST[(i * 3 + c) % LAST.length]}`;
    const id = await insertStudent(db, { sectionId: section.id, name: studentName, pinHash, createdAt: calendar[0].t - between(5, 50) * 60_000 });
    // Trade in the order things happened, so cash and average cost work out as they would have.
    const when = ([day, symbol]) => series.get(symbol)?.bars.find((b) => b.day >= calendar[Math.min(day, lastDay)].day)?.t ?? 0;
    const trades = PLANS[plans[i]](lastDay).sort((a, b) => when(a) - when(b));
    await withLockedAccount(id, async (tx, account) => {
      for (const t of trades) await trade(tx, account, t);
      await catchUp(tx, account, series, now());
    });
    if (i === 0) classes.push({ class: name, joinCode: section.joinCode, exampleStudent: studentName, pin });
  }
  console.log(`${name}: ${STUDENTS_PER_CLASS} students`);
}

const file = path.join(ensureDataDir(), `${NAME}-login.json`);
fs.writeFileSync(file, JSON.stringify({ teacher: { email: EMAIL, password }, classes, note: "Every demo student uses the same PIN." }, null, 2) + "\n", { mode: 0o600 });

const began = performance.now();
const summary = await overallAnalytics(teacherId);
console.log(`${summary.tradeCount} trades by ${summary.tradedCount} of ${summary.studentCount} students. Middle return ${(summary.returns.median * 100).toFixed(1)}%, ` +
  `S&P 500 ${(summary.benchmarkReturn * 100).toFixed(1)}%. Analytics took ${Math.round(performance.now() - began)} ms.`);
console.log(`Sign-in details: ${file}`);
await db.close();
