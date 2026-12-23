// End-to-end check against a running LOCAL server, using throwaway accounts it deletes afterwards.
// Usage: node scripts/smoke.mjs [http://localhost:3010]
import { randomBytes, randomUUID } from "node:crypto";
import { siteToTest, inviteCode } from "./test-site.mjs";
const base = siteToTest(process.argv[2]);
let failed = 0;
const ok = (name, pass, extra = "") => { if (!pass) failed++; console.log(`${pass ? "pass" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`); };
function client() {
  let cookie = "";
  return async (method, path, body, headers = {}) => {
    const t = Date.now();
    const res = await fetch(`${base}/api${path}`, { method, headers: { Origin: base, cookie, ...(body ? { "Content-Type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, text, json, set, ms: Date.now() - t };
  };
}
const password = randomBytes(12).toString("base64url"), pin = "482615";
const teacher = client(), other = client(), a = client(), b = client(), anon = client();
const tag = randomBytes(4).toString("hex");
let r = await teacher("POST", "/auth/teacher/signup", { name: "Smoke Teacher", email: `smoke-${tag}@example.test`, password, inviteCode });
ok("teacher signup", r.status < 300, r.status); ok("session cookie is HttpOnly + SameSite", /HttpOnly/i.test(r.set[0] ?? "") && /SameSite=Lax/i.test(r.set[0] ?? ""));
await other("POST", "/auth/teacher/signup", { name: "Other Teacher", email: `other-${tag}@example.test`, password, inviteCode });
const section = (await teacher("POST", "/teacher/sections", { name: "Smoke Period" })).json;
ok("section has 6-character code", /^[A-Z0-9]{6}$/.test(section?.joinCode ?? ""));
r = await anon("GET", `/join/${section.joinCode}`); ok("code lookup", r.status === 200);
ok("unknown code is 404", (await anon("GET", "/join/ZZZZZZ")).status === 404);
r = await a("POST", "/auth/student/join", { code: section.joinCode, name: "Zebulon Quartz", pin }); ok("student A joins", r.status < 300, r.json?.alias ?? r.text);
r = await b("POST", "/auth/student/join", { code: section.joinCode.toLowerCase(), name: "Peregrine Flint", pin }); ok("student B joins with lower-case code", r.status < 300);
r = await anon("POST", "/auth/student/join", { code: section.joinCode, name: " zebulon  QUARTZ", pin }); ok("duplicate name refused", r.status >= 400, r.json?.error?.message);
let p = (await a("GET", "/student/portfolio")).json; ok("starts with $10,000", p.cashCents === 1_000_000 && p.totalCents === 1_000_000);
for (const q of ["apple", "VFIAX", "SPY", "bitcoin"]) { r = await a("GET", `/market/search?q=${q}`); ok(`search ${q}`, r.json?.length > 0, r.json?.slice(0, 3).map((x) => `${x.symbol}/${x.assetClass}`).join(" ")); }
const clientId = randomUUID(), order = { symbol: "BTC-USD", side: "buy", dollarsCents: 100_000, clientId };
const twice = await Promise.all([a("POST", "/student/orders", order), a("POST", "/student/orders", order)]);
ok("double click makes one order", twice[0].json?.id && twice[0].json.id === twice[1].json?.id, twice.map((x) => x.json?.status ?? x.text).join());
p = (await a("GET", "/student/portfolio")).json; ok("bitcoin fills now, costs $1,000 or a few cents less (share rounding)", p.cashCents >= 900_000 && p.cashCents <= 900_010 && p.holdings.length === 1, p.cashCents);
const flood = await Promise.all(Array.from({ length: 6 }, () => a("POST", "/student/orders", { symbol: "ETH-USD", side: "buy", dollarsCents: 400_000, clientId: randomUUID() })));
p = (await a("GET", "/student/portfolio")).json; ok("6 parallel $4,000 buys with $9,000: only 2 go through", flood.filter((x) => x.status < 300).length === 2 && p.cashCents >= 100_000 && p.cashCents <= 100_020, p.cashCents);
for (const s of ["AAPL", "VFIAX", "SPY"]) { r = await b("POST", "/student/orders", { symbol: s, side: "buy", quantity: 1, clientId: randomUUID() }); ok(`buy ${s}`, r.status < 300, `${r.json?.status}: ${r.json?.statusNote ?? r.json?.error?.message}`); }
r = await b("POST", "/student/orders", { symbol: "BTC-USD", side: "sell", sellAll: true, clientId: randomUUID() }); ok("can't sell what you don't own", r.status >= 400, r.json?.error?.message);
r = await b("POST", "/student/orders", { symbol: "AAPL", side: "buy", quantity: 1.5, clientId: randomUUID() }); ok("part of a share refused", r.status === 400, r.json?.error?.message);
r = await b("POST", "/student/orders", { symbol: "AAPL", side: "buy", dollarsCents: -500, clientId: randomUUID() }); ok("negative amount refused", r.status === 400 || r.status === 422, r.status);
const oid = twice[0].json.id; ok("B can't cancel A's order", (await b("DELETE", `/student/orders/${oid}`)).status === 404);
r = await a("POST", "/student/orders", { symbol: "BTC-USD", side: "sell", sellAll: true, clientId: randomUUID() }); ok("sell all bitcoin", r.json?.status === "filled", `realized ${r.json?.realizedCents}c`);
let leak = ""; for (const path of ["/me", "/student/portfolio", "/student/leaderboard", "/student/math", "/student/orders", "/student/history"]) { const t = (await b("GET", path)).text; if (/zebulon|quartz/i.test(t)) leak += path; }
ok("classmate B never receives A's name", !leak, leak);
const roster = (await teacher("GET", `/teacher/sections/${section.id}/analytics`)); ok("teacher sees real names", /Zebulon Quartz/.test(roster.text), `${roster.ms}ms`);
const sid = roster.json.students[0].id;
for (const [m, path, body] of [["GET", `/teacher/sections/${section.id}/analytics`], ["GET", `/teacher/students/${sid}`], ["GET", `/teacher/sections/${section.id}/export?identified=1`], ["GET", `/teacher/students/${sid}/export`], ["PATCH", `/teacher/students/${sid}`, { pin: "918273" }], ["DELETE", `/teacher/sections/${section.id}`]]) {
  r = await other(m, path, body); ok(`other teacher blocked: ${m} ${path.replace(/[0-9a-f-]{36}/, ":id")}`, r.status === 404, r.status); }
r = await a("GET", "/teacher/analytics"); ok("student blocked from teacher data", [401, 403].includes(r.status), r.status);
r = await anon("GET", "/market/quotes?symbols=AAPL"); ok("signed-out blocked from market data", r.status === 401, r.status);
r = await a("POST", "/auth/logout", undefined, { Origin: "https://evil.example" }); ok("cross-site request refused", r.status === 403, r.status);
const deid = (await teacher("GET", `/teacher/sections/${section.id}/export?identified=0`)).text; ok("default export has no names", deid.length > 50 && !/zebulon|peregrine/i.test(deid));
ok("identified export has names", /Zebulon/.test((await teacher("GET", `/teacher/sections/${section.id}/export?identified=1`)).text));
ok("audit log has no names", !/zebulon|peregrine/i.test((await teacher("GET", "/teacher/audit")).text));
const guess = client(); let last; for (let i = 0; i < 6; i++) last = await guess("POST", "/auth/student/login", { code: section.joinCode, name: "Peregrine Flint", pin: "111222" }); ok("PIN guessing locks out", last.status === 429, last.json?.error?.message);
await a("POST", "/auth/logout"); ok("signed out means signed out", (await a("GET", "/me")).status === 401);
ok("teacher deletes account", (await teacher("POST", "/teacher/delete-account", { password })).status < 300); await other("POST", "/teacher/delete-account", { password });
ok("student records are gone too", (await b("GET", "/me")).status === 401);
console.log(failed ? `\n${failed} failed` : "\nAll passed"); process.exit(failed ? 1 : 0);
