import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Analytics, AuditEntry, LeaderboardRow, Order, Section, Session, StudentDetail } from "@/lib/types";
import { flat, makeWorld, type World } from "./helpers/world";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const modules = import.meta.glob<Record<string, Handler>>("../app/api/**/route.ts", { eager: true });
const routes = Object.entries(modules).map(([file, handlers]) => {
  const pattern = file.replace("../app/api", "").replace("/route.ts", "");
  const names = [...pattern.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
  return { handlers, names, regex: new RegExp(`^${pattern.replace(/\[\w+\]/g, "([^/]+)")}$`) };
}).sort((a, b) => a.names.length - b.names.length);

/** A browser: keeps its cookie and sends the headers a real one would. */
class Browser {
  cookie = "";
  constructor(private ip = "203.0.113.5") {}
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    const url = new URL(`http://localhost:3000/api${path}`);
    const name = url.pathname.slice(4);
    const route = routes.find((r) => r.regex.test(name))!;
    const params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(route.regex.exec(name)![i + 1])]));
    const res = await route.handlers[method](new Request(url, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-forwarded-for": this.ip, "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
    }), { params: Promise.resolve(params) });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    return res;
  }
  async ok<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.call(method, path, body);
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return (res.status === 204 ? undefined : await res.json()) as T;
  }
}

const NAMES = ["Zebulon Quackenbush", "Marisol Íñiguez"];
const REASON = "My uncle Ferdinand works there";
let w: World;
const teacher = new Browser(), rival = new Browser(), zeb = new Browser(), mari = new Browser();
let section: Section, rivalSection: Section, zebSession: Session, mariSession: Session, order: Order;

beforeAll(async () => {
  w = await makeWorld([{ symbol: "ACME", name: "Acme", sector: "Industrials", bars: flat(100) }]);
  await teacher.ok("POST", "/auth/teacher/signup", { name: "Ms. T", email: "T@School.test", password: "correct horse" });
  await rival.ok("POST", "/auth/teacher/signup", { name: "Mr. R", email: "r@school.test", password: "battery staple" });
  section = await teacher.ok("POST", "/teacher/sections", { name: "Period 1", period: "1" });
  rivalSection = await rival.ok("POST", "/teacher/sections", { name: "Rival" });
  zebSession = await zeb.ok("POST", "/auth/student/join", { code: section.joinCode.toLowerCase(), name: NAMES[0], pin: "482915" });
  mariSession = await mari.ok("POST", "/auth/student/join", { code: section.joinCode, name: NAMES[1], pin: "593026" });
  order = await zeb.ok("POST", "/student/orders", { symbol: "ACME", side: "buy", dollarsCents: 500_000, reason: REASON, clientId: randomUUID() });
  await mari.ok("POST", "/student/orders", { symbol: "ACME", side: "buy", dollarsCents: 10_000, clientId: randomUUID() });
});
afterEach(() => vi.unstubAllEnvs());

describe("signing in", () => {
  it("sets a locked-down cookie, stores only its hash, and forgets it on sign-out", async () => {
    const b = new Browser();
    const res = await b.call("POST", "/auth/teacher/login", { email: "t@school.test", password: "correct horse" });
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax; Max-Age=604800/);
    const token = b.cookie.split("=")[1];
    expect(JSON.stringify(await w.db.query("SELECT * FROM sessions"))).not.toContain(token);
    const copy = new Browser();
    copy.cookie = b.cookie;
    expect((await copy.call("GET", "/me")).status).toBe(200);
    await b.ok("POST", "/auth/logout");
    expect((await copy.call("GET", "/me")).status).toBe(401);
  });
  it("is Secure in production, where signup needs an invite code", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const b = new Browser();
    const res = await b.call("POST", "/auth/teacher/login", { email: "t@school.test", password: "correct horse" });
    expect(res.headers.get("set-cookie")).toMatch(/^__Host-.*Secure/);
    const form = { name: "X", email: "x@school.test", password: "long enough pw" };
    expect((await b.call("POST", "/auth/teacher/signup", form)).status).toBe(403);
    vi.stubEnv("TEACHER_INVITE_CODE", "letmein");
    expect((await b.call("POST", "/auth/teacher/signup", { ...form, inviteCode: "nope" })).status).toBe(403);
    expect((await b.call("POST", "/auth/teacher/signup", { ...form, inviteCode: "letmein" })).status).toBe(200);
  });
  it("finds a returning student whatever the accents, case or spacing", async () => {
    const b = new Browser();
    const s = await b.ok<Session>("POST", "/auth/student/login", { code: section.joinCode, name: " marisol  iniguez", pin: "593026" });
    expect(s.id).toBe(mariSession.id);
  });
  it("explains a duplicate name, a weak PIN and an unknown code", async () => {
    const b = new Browser();
    const dup = await b.call("POST", "/auth/student/join", { code: section.joinCode, name: "zebulon QUACKENBUSH", pin: "118273" });
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toMatchObject({ field: "name", message: expect.stringContaining("last initial") });
    const weak = await b.call("POST", "/auth/student/join", { code: section.joinCode, name: "Newkid", pin: "123456" });
    expect((await weak.json()).error.field).toBe("pin");
    expect((await b.call("GET", "/join/QQQQQQ")).status).toBe(404);
    expect(await b.ok("GET", `/join/${section.joinCode}`)).toEqual({ sectionName: "Period 1", joinOpen: true });
  });
  it("locks an account after five wrong PINs, even in parallel, with one message for every failure", async () => {
    const b = new Browser("203.0.113.9");
    await b.ok("POST", "/auth/student/join", { code: section.joinCode, name: "Lockable Kid", pin: "482915" });
    const guess = (name: string, pin: string) => b.call("POST", "/auth/student/login", { code: section.joinCode, name, pin });
    const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => guess("Lockable Kid", String(700000 + i))));
    expect(tries.filter((r) => r.status === 401)).toHaveLength(5);
    expect(tries.filter((r) => r.status === 429)).toHaveLength(7);
    expect((await guess("Lockable Kid", "482915")).status).toBe(429);
    const unknown = await guess("Nobody Here", "482915");
    expect((await unknown.json()).error).toEqual((await tries.find((r) => r.status === 401)!.json()).error);
    w.setTime(w.now() + 5 * 60_000 + 1000);
    expect((await guess("Lockable Kid", "482915")).status).toBe(200);
    expect(JSON.stringify(await w.db.query("SELECT * FROM rate_limits"))).not.toContain("203.0.113");
  });
  it("blocks requests from other sites", async () => {
    const evil = await teacher.call("DELETE", `/teacher/sections/${section.id}`, undefined, { origin: "https://evil.test" });
    expect(evil.status).toBe(403);
    expect((await teacher.call("GET", `/teacher/export?identified=1`, undefined, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});

describe("who can see what", () => {
  it("hides another teacher's sections and students completely", async () => {
    const id = section.id, student = zebSession.id;
    const attempts: [string, string, unknown?][] = [
      ["PATCH", `/teacher/sections/${id}`, { name: "Mine" }], ["DELETE", `/teacher/sections/${id}`], ["POST", `/teacher/sections/${id}/rotate-code`],
      ["GET", `/teacher/sections/${id}/analytics`], ["GET", `/teacher/sections/${id}/export?identified=1`],
      ["GET", `/teacher/students/${student}`], ["PATCH", `/teacher/students/${student}`, { name: "Hacked" }], ["DELETE", `/teacher/students/${student}`],
      ["GET", `/teacher/students/${student}/export`], ["GET", "/teacher/students/not-an-id"],
    ];
    for (const [method, path, body] of attempts) expect((await rival.call(method, path, body)).status, `${method} ${path}`).toBe(404);
    expect((await rival.ok<Analytics>("GET", "/teacher/analytics")).students).toEqual([]);
    expect((await teacher.call("PATCH", `/teacher/students/${student}`, { sectionId: rivalSection.id })).status).toBe(404);
  });
  it("keeps students and teachers on their own routes", async () => {
    expect((await mari.call("DELETE", `/student/orders/${order.id}`)).status).toBe(404);
    expect((await zeb.call("GET", "/teacher/sections")).status).toBe(403);
    expect((await teacher.call("GET", "/student/portfolio")).status).toBe(403);
    expect((await new Browser().call("GET", "/market/search?q=a")).status).toBe(401);
  });
  it("never sends a classmate's name, id or reason to a student", async () => {
    const paths = ["/me", "/student/portfolio", "/student/history", "/student/orders", "/student/leaderboard", "/student/math", "/student/watchlist", "/student/watched-years", "/market/movers", "/market/quotes?symbols=ACME", "/market/search?q=acme", "/market/asset/ACME?range=1M"];
    for (const path of paths) {
      const text = JSON.stringify(await mari.ok("GET", path));
      for (const secret of ["Zebulon", "Quackenbush", "Ferdinand", zebSession.id]) expect(text, path).not.toContain(secret);
    }
    const rows = await mari.ok<LeaderboardRow[]>("GET", "/student/leaderboard");
    expect(Object.keys(rows[0]).sort()).toEqual(["alias", "gainPct", "isMe", "rank"]);
    expect(rows.filter((r) => r.isMe)).toHaveLength(1);
    await teacher.ok("PATCH", `/teacher/sections/${section.id}`, { showLeaderboard: false });
    expect((await mari.call("GET", "/student/leaderboard")).status).toBe(403);
  });
  it("encrypts names and reasons at rest", async () => {
    const dump = JSON.stringify([await w.db.query("SELECT * FROM students"), await w.db.query("SELECT * FROM orders"), await w.db.query("SELECT * FROM ledger")]);
    for (const secret of [...NAMES, "Quackenbush", "Ferdinand", "482915"]) expect(dump).not.toContain(secret);
    expect((await zeb.ok<Order[]>("GET", "/student/orders"))[0].reason).toBe(REASON);
  });
});

describe("using the app", () => {
  it("merges preferences and keeps a watchlist", async () => {
    expect(await mari.ok("PUT", "/me/preferences", { theme: "dark" })).toMatchObject({ theme: "dark", accent: "blue" });
    expect((await mari.call("PUT", "/me/preferences", { theme: "hacker" })).status).toBe(400);
    expect(await mari.ok("PUT", "/me/preferences", { language: "es" })).toMatchObject({ theme: "dark", language: "es" });
    expect((await mari.call("PUT", "/me/preferences", { language: "fr" })).status).toBe(400);
    await mari.ok("PUT", "/student/watchlist/acme");
    await mari.ok("PUT", "/student/watchlist/ACME");
    expect(await mari.ok("GET", "/student/watchlist")).toMatchObject([{ symbol: "ACME", price: 100 }]);
    expect(await mari.ok("GET", "/student/watched-years")).toEqual([]); // one day of prices isn't a line yet
    await mari.ok("DELETE", "/student/watchlist/ACME");
    expect(await mari.ok("GET", "/student/watchlist")).toEqual([]);
  });
  it("rejects a muddled order in plain words", async () => {
    const res = await mari.call("POST", "/student/orders", { symbol: "ACME", side: "buy", dollarsCents: 500, quantity: 1, clientId: randomUUID() });
    expect((await res.json()).error.message).toBe("Enter one amount: dollars or shares.");
  });
});

describe("teacher tools", () => {
  const log = async () => teacher.ok<AuditEntry[]>("GET", "/teacher/audit");
  it("shows the real record and writes down that it was opened, once", async () => {
    const d = await teacher.ok<StudentDetail>("GET", `/teacher/students/${zebSession.id}`);
    await teacher.ok("GET", `/teacher/students/${zebSession.id}`);
    expect(d.student.name).toBe(NAMES[0]);
    expect(d.orders[0].reason).toBe(REASON);
    expect((await log()).filter((e) => e.action === "student.view")).toHaveLength(1);
  });
  it("exports aliases by default and names only when asked, safe for spreadsheets", async () => {
    await teacher.ok("PATCH", `/teacher/sections/${section.id}`, { name: "=cmd()" });
    const plain = await (await teacher.call("GET", `/teacher/sections/${section.id}/export?identified=0`)).text();
    expect(plain).not.toContain("Zebulon");
    expect(plain).toContain("'=cmd()");
    const before = (await log()).length;
    const named = await teacher.call("GET", "/teacher/export?identified=1");
    expect(await named.text()).toContain("Zebulon Quackenbush");
    expect((await log()).length).toBe(before + 1);
    await teacher.ok("PATCH", `/teacher/sections/${section.id}`, { name: "Period 1" });
  });
  it("exports everything about one student", async () => {
    const record = await (await teacher.call("GET", `/teacher/students/${zebSession.id}/export`)).json();
    expect(record).toMatchObject({ student: { name: NAMES[0] }, orders: [{ reason: REASON }], ledger: [{ kind: "buy" }] });
    expect(JSON.stringify(record)).not.toMatch(/scrypt|token_hash/);
  });
  it("resets a PIN, which signs the student out", async () => {
    await teacher.ok("PATCH", `/teacher/students/${mariSession.id}`, { pin: "771934" });
    expect((await mari.call("GET", "/me")).status).toBe(401);
    await mari.ok("POST", "/auth/student/login", { code: section.joinCode, name: NAMES[1], pin: "771934" });
  });
  it("renames and moves a student, who can still sign in and read their reasons", async () => {
    const other = await teacher.ok<Section>("POST", "/teacher/sections", { name: "Period 2" });
    await teacher.ok("PATCH", `/teacher/students/${zebSession.id}`, { name: "Zeb Q", sectionId: other.id });
    await new Browser().ok("POST", "/auth/student/login", { code: other.joinCode, name: "zeb q", pin: "482915" });
    expect((await zeb.ok<Order[]>("GET", "/student/orders"))[0].reason).toBe(REASON);
    const text = JSON.stringify(await log());
    for (const secret of ["Zeb Q", "Zebulon", "Marisol"]) expect(text).not.toContain(secret);
  });
  it("deletes a student, then the whole account, leaving nothing behind", async () => {
    await teacher.ok("DELETE", `/teacher/students/${zebSession.id}`);
    expect((await zeb.call("GET", "/me")).status).toBe(401);
    expect(await w.db.query("SELECT 1 FROM orders WHERE student_id = $1", [zebSession.id])).toEqual([]);
    expect((await teacher.call("POST", "/teacher/delete-account", { password: "wrong password" })).status).toBe(403);
    await teacher.ok("POST", "/teacher/delete-account", { password: "correct horse" });
    expect((await mari.call("GET", "/me")).status).toBe(401);
    for (const table of ["students", "orders", "ledger", "holdings", "audit_log"]) expect(await w.db.query(`SELECT * FROM ${table}`), table).toEqual([]);
    expect(await rival.ok<Section[]>("GET", "/teacher/sections")).toHaveLength(1);
  });
});
