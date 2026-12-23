// Shows a small class live: one teacher and three made-up students, each in their own window, using the running app
// at the same time. It plays by itself, then leaves the windows open to try by hand. Closing the teacher's window
// ends it and deletes the made-up class.
// Usage: npm run classroom-demo   (start the app first)
// CHECK=1 runs it quickly without showing windows, and saves pictures in .data/classroom-demo.
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { siteToTest, inviteCode } from "./test-site.mjs";

const base = siteToTest(process.argv[2]), check = Boolean(process.env.CHECK), PIN = "482615";
const pause = (ms) => new Promise((done) => setTimeout(done, check ? ms / 4 : ms));
const say = (text) => console.log(`${new Date().toLocaleTimeString("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit", second: "2-digit" })}  ${text}`);
const folder = mkdtempSync(join(tmpdir(), "opening-bell-demo-"));

async function call(cookie, path, body) {
  const res = await fetch(`${base}/api${path}`, { method: "POST", headers: { Origin: base, cookie, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return { cookies: res.headers.getSetCookie().map((c) => c.split(";")[0]), data: res.status === 204 ? null : await res.json() };
}
const password = randomBytes(12).toString("base64url");
const { cookies } = await call("", "/auth/teacher/signup", { name: "Demo Teacher", email: `class-${randomBytes(4).toString("hex")}@example.test`, password, inviteCode });
const cookie = cookies.join("; ");

const contexts = [];
/** One window, placed on the screen, with its own sign-in. `scale` shrinks the page so four fit. */
async function open(title, place, scale) {
  const [x, y, width, height] = place;
  const args = ["--app=about:blank", `--window-position=${Math.round(x / scale)},${Math.round(y / scale)}`, `--window-size=${Math.round(width / scale)},${Math.round(height / scale)}`, `--force-device-scale-factor=${scale}`,
    "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion"];
  const options = { headless: check, args, viewport: check ? { width: Math.round(width / scale), height: Math.round(height / scale) - 40 } : null, timezoneId: "America/Denver" };
  const dir = join(folder, title.replace(/\W/g, ""));
  const context = await chromium.launchPersistentContext(dir, { channel: "chrome", ...options }).catch(() => chromium.launchPersistentContext(dir, { channel: "msedge", ...options }));
  contexts.push(context);
  await context.addInitScript((name) => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("stay in the window")); // The projector view would cover the students.
    setInterval(() => { if (!document.title.startsWith(name)) document.title = `${name} | ${document.title}`; }, 200);
  }, title);
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  return page;
}

const WORDS = {
  en: { name: "Your name", makePin: "Make a 6-digit PIN", pinAgain: "Type your PIN again", join: "Join class", next: /^Next/, confirm: /^(Buy|Sell) /, add: /Add a reason/, why: /Why are you making/, done: /^Bought|^Sold|Order placed/ },
  es: { name: "Tu nombre", makePin: "Crea un PIN de 6 números", pinAgain: "Escribe tu PIN otra vez", join: "Entrar a la clase", next: /^Siguiente/, confirm: /^(Comprar|Vender) /, add: /Agregar una razón/, why: /Por qué/, done: /^Compraste|^Vendiste|Orden enviada/ },
};
const type = (box, text) => box.pressSequentially(text, { delay: check ? 0 : 70 });

function student(page, name, lang = "en") {
  const w = WORDS[lang], ticket = page.locator("#ticket");
  return {
    async join(code) {
      await page.goto(base, { waitUntil: "networkidle" });
      if (lang === "es") await page.getByRole("button", { name: "Español" }).click();
      await pause(700);
      await page.locator("main input").first().click();
      await page.keyboard.type(code, { delay: check ? 0 : 180 });
      await page.getByRole("button", { name: w.join }).click().catch(() => {});
      await page.waitForURL(/join/);
      await type(page.getByLabel(w.name), name);
      await type(page.getByLabel(w.makePin), PIN);
      await type(page.getByLabel(w.pinAgain), PIN);
      await pause(500);
      await page.getByRole("button", { name: w.join }).click();
      await page.getByText(lang === "es" ? "Ya estás en" : "You're in").waitFor();
      say(`${name} joined the class`);
    },
    async order(symbol, dollars, why, what) {
      await page.goto(`${base}/trade/${symbol}`);
      const amount = ticket.locator("input[inputmode=decimal]");
      await amount.waitFor(); await amount.scrollIntoViewIfNeeded(); await pause(1200);
      await type(amount, dollars);
      if (await ticket.getByRole("button", { name: w.add }).count()) await ticket.getByRole("button", { name: w.add }).click();
      await type(ticket.getByLabel(w.why), why);
      await pause(800); await ticket.getByRole("button", { name: w.next }).click();
      await pause(3200); await ticket.getByRole("button", { name: w.confirm }).click();
      await ticket.getByText(w.done).first().waitFor();
      say(`${name} ${what}`);
    },
    async sellHalf(symbol, what) {
      await page.goto(`${base}/trade/${symbol}`);
      await ticket.getByText("Sell", { exact: true }).click(); await pause(900);
      await ticket.getByRole("button", { name: "Half" }).click(); await pause(900);
      await ticket.getByRole("button", { name: w.next }).click();
      await pause(3200); await ticket.getByRole("button", { name: w.confirm }).click();
      await ticket.getByText(w.done).first().waitFor();
      say(`${name} ${what}`);
    },
    go: (path) => page.goto(`${base}/${path}`, { waitUntil: "networkidle" }),
  };
}

let ended = false;
async function end(code = 0) {
  if (ended) return;
  ended = true;
  await Promise.all(contexts.map((c) => c.close().catch(() => {})));
  await call(cookie, "/teacher/delete-account", { password }).then(() => say("The made-up class is deleted."), (e) => { say(`Couldn't delete the made-up class: ${e.message}`); code = 1; });
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  process.exit(code);
}
process.on("SIGINT", () => end());

let shot = 0;
try {
  const section = (await call(cookie, "/teacher/sections", { name: "Live Demo Class" })).data;
  const W = 1920, H = 1030, third = Math.floor(W / 6);
  const [teacher, ...pages] = await Promise.all([
    open("TEACHER", [0, 0, W / 2, H], 0.8),
    ...[1, 2, 3].map((n) => open(`STUDENT ${n}`, [W / 2 + third * (n - 1), 0, third, H], 0.65)),
  ]);
  const everyone = [teacher, ...pages];
  const picture = async (label) => {
    if (!check) return;
    mkdirSync(".data/classroom-demo", { recursive: true }); shot += 1;
    await Promise.all(everyone.map((p, i) => p.screenshot({ path: `.data/classroom-demo/${shot}-${label}-${i}.png` })));
  };
  teacher.on("close", () => end());
  await teacher.context().addCookies(cookies.map((c) => { const [name, ...v] = c.split("="); return { name, value: v.join("="), url: base }; }));
  const [maya, leo, sofia] = [student(pages[0], "Maya Rivera"), student(pages[1], "Leo Park"), student(pages[2], "Sofía Torres", "es")];

  await Promise.all([teacher.goto(`${base}/teacher/sections/${section.id}`, { waitUntil: "networkidle" }), ...pages.map((p) => p.goto(base))]);
  await pause(1500);
  await teacher.getByRole("button", { name: "Project this" }).first().click();
  say("The teacher puts the join code on the projector");
  await pause(2500);
  await Promise.all([maya.join(section.joinCode), pause(4000).then(() => leo.join(section.joinCode)), pause(8000).then(() => sofia.join(section.joinCode))]);
  await teacher.getByText("3 students joined").waitFor({ timeout: 20_000 });
  say("The projector shows 3 students joined"); await picture("joined"); await pause(3000);

  await teacher.getByRole("button", { name: "Close" }).last().click(); await pause(800);
  await teacher.goto(`${base}/teacher/sections/${section.id}?tab=students`);
  say("The teacher watches the Students page, which updates by itself");
  await Promise.all([
    maya.order("BTC-USD", "500", "I think more people will use it", "bought $500 of Bitcoin"),
    pause(3000).then(() => leo.order("NKE", "6", "Everyone at school wears Nike", "ordered 6 shares of Nike")),
    pause(6000).then(() => sofia.order("ETH-USD", "1000", "Quiero probar algo diferente", "bought $1,000 of Ethereum, in Spanish")),
  ]);
  await picture("trading");
  const traded = Date.now(), row = teacher.getByRole("row").filter({ hasText: "Sofía Torres" });
  await row.filter({ hasNotText: "Hasn't traded" }).waitFor();
  say(`The teacher's page shows the trades, ${Math.round((Date.now() - traded) / 1000)} seconds after the last one`);
  await picture("teacher-sees"); await pause(6000);
  await teacher.getByRole("link", { name: "Trades", exact: true }).or(teacher.getByRole("tab", { name: "Trades", exact: true })).first().click();
  say("The teacher opens Trades");
  await Promise.all([maya.sellHalf("BTC-USD", "sold half of the Bitcoin"), leo.go("activity"), sofia.go("home")]);
  await pause(17_000);
  await Promise.all([maya.go("ranks"), leo.go("ranks"), sofia.go("ranks")]);
  await picture("end");
  say("That's the demo. The windows stay open, so try anything. Close the teacher's window to finish.");
  if (check) await end();
  else setTimeout(() => { say("Closing after an hour."); end(); }, 3_600_000);
} catch (e) {
  if (!ended) { console.error(e.message.split("\n").slice(0, 6).join("\n")); await end(1); }
}
