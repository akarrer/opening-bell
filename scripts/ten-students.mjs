// Ten made-up students use the real app at the same time, each in their own browser with their own
// device and habits. They join a throwaway class that is deleted at the end.
// Usage: node scripts/ten-students.mjs [http://localhost:3010] [folder for screenshots]
// These are scripts, not children. They find broken steps and dead ends. They can't tell you what's confusing.
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { siteToTest, inviteCode } from "./test-site.mjs";

const base = siteToTest(process.argv[2]);
const shots = process.argv[3] ?? ".data/ten-students";
mkdirSync(shots, { recursive: true });

async function call(cookie, method, path, body) {
  const res = await fetch(`${base}/api${path}`, { method, headers: { Origin: base, cookie, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  const set = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { cookie: set || cookie, data: res.status === 204 ? null : await res.json() };
}
const password = randomBytes(12).toString("base64url");
const teacher = (await call("", "POST", "/auth/teacher/signup", { name: "Test Teacher", email: `ten-${randomBytes(4).toString("hex")}@example.test`, password, inviteCode })).cookie;
const section = (await call(teacher, "POST", "/teacher/sections", { name: "Ten Student Test" })).data;

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const chromebook = { viewport: { width: 1366, height: 768 } };
const phone = { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const PIN = "482615";
const problems = [], passed = [];
/** The words the steps below press. Two of the ten use the app in Spanish. */
const WORDS = {
  en: { name: "Your name", makePin: "Make a 6-digit PIN", pinAgain: "Type your PIN again", join: "Join class", youreIn: "You're in", next: /^Next/, confirm: /^(Buy|Sell) / },
  es: { name: "Tu nombre", makePin: "Crea un PIN de 6 números", pinAgain: "Escribe tu PIN otra vez", join: "Entrar a la clase", youreIn: "Ya estás en", next: /^Siguiente/, confirm: /^(Comprar|Vender) / },
};

async function student(id, name, { lang = "en", ...options }, run) {
  const w = WORDS[lang];
  const context = await browser.newContext({ timezoneId: "America/Denver", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  let at = "start", n = 0;
  const fail = (what) => problems.push(`${id} (${at}): ${what}`);
  page.on("pageerror", (e) => fail(`page error: ${e.message.slice(0, 160)}`));
  page.on("response", (r) => { if (r.status() >= 500) fail(`server error ${r.status()} ${new URL(r.url()).pathname}`); });
  /** Checks that hold on every screen, then a picture. */
  const look = async (label) => {
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse.bg-sunken') && !/Loading your account|Cargando tu cuenta/.test(document.body.innerText), null, { timeout: 15_000 }).catch(() => fail(`${label}: still loading after 15 seconds`));
    const bad = await page.evaluate((lang) => {
      const out = [], w = document.documentElement;
      if (w.lang !== lang) out.push(`the page says it is in "${w.lang}"`);
      if (lang === "es") {
        // Names of companies, classes and nicknames stay as they are. These words only come from our own sentences.
        const english = /\b(you|your|you're|is|are|isn't|don't|with|price|prices|order|orders|buy|sell|bought|sold|cash|account|waiting|today|yesterday|gain|trade|share|shares|coins|class|teacher|watch|see|show|opens|closes|monday|back|about|makes|owns)\b/i;
        const left = new Set(), check = (text) => { if (text && english.test(text)) left.add(text.trim().slice(0, 60)); };
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) { const el = walk.currentNode.parentElement; if (!el.closest("script, style, [lang=en], [data-name]")) check(walk.currentNode.data); }
        for (const el of document.querySelectorAll("[aria-label], [placeholder], [title]")) for (const a of ["aria-label", "placeholder", "title"]) check(el.getAttribute(a));
        check(document.title.replace("Opening Bell", ""));
        if (left.size) out.push(`still in English: ${[...left].slice(0, 12).map((t) => `"${t}"`).join(", ")}`);
      }
      if (w.scrollWidth > w.clientWidth + 1) out.push(`page scrolls sideways (${w.scrollWidth} > ${w.clientWidth})`);
      const hit = new Set();
      for (const el of document.querySelectorAll("main button, main a, nav a, header button")) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || el.closest("p, dt, span.relative")) continue;
        if (r.height < 40 || r.width < 40) hit.add(`"${(el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      for (const el of document.querySelectorAll("main fieldset label")) { const r = el.getBoundingClientRect(); if (r.height && r.height < 40) hit.add(`choice "${el.textContent.trim()}" ${Math.round(r.height)} tall`); }
      if (hit.size) out.push(`hard to tap: ${[...hit].slice(0, 8).join(", ")}`);
      // Steps and mistakes move focus. The bar at the top must not cover what it lands on.
      const focus = document.activeElement?.closest("main") && !document.querySelector("dialog[open]") && document.activeElement, bar = [...document.querySelectorAll("header")].find((h) => getComputedStyle(h).position === "sticky")?.getBoundingClientRect();
      if (focus && bar && focus.getBoundingClientRect().top < bar.bottom) out.push(`"${(focus.textContent || focus.tagName).trim().slice(0, 30)}" is behind the top bar`);
      // The same gain on screen means the same place.
      const places = new Map();
      for (const li of location.pathname === "/ranks" ? document.querySelectorAll("main ol li") : []) { const t = li.innerText.split("\n").map((x) => x.trim()).filter(Boolean), gain = t.at(-1), place = t[0]; if (places.has(gain) && places.get(gain) !== place) out.push(`${gain} is in two places: ${places.get(gain)} and ${place}`); places.set(gain, place); }
      for (const svg of document.querySelectorAll("svg.lucide-clock, svg[aria-label*='clock']")) if (svg) out.push("shows an analog clock");
      return out;
    }, lang);
    bad.forEach((b) => fail(`${label}: ${b}`));
    // Taking a picture of the whole page can move it. Put it back where the student had it.
    const y = await page.evaluate(() => scrollY);
    await page.screenshot({ path: join(shots, `${id}-${++n}-${label}.png`), fullPage: true });
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
  };
  const tools = {
    page, context, look, fail,
    step: (s) => { at = s; },
    expect: async (text, why) => { try { await page.getByText(text).first().waitFor({ timeout: 12_000 }); return true; } catch { fail(why ?? `never saw ${text}`); return false; } },
    join: async () => {
      await page.goto(`${base}/join?code=${section.joinCode}`, { waitUntil: "networkidle" });
      await page.getByLabel(w.name).fill(name);
      await page.getByLabel(w.makePin).fill(PIN);
      await page.getByLabel(w.pinAgain).fill(PIN);
      await page.getByRole("button", { name: w.join }).click();
      await page.getByText(w.youreIn).waitFor();
    },
    open: async (symbol) => { await page.goto(`${base}/trade/${symbol}`); await page.locator("#ticket input[inputmode=decimal]").waitFor(); },
    amount: () => page.locator("#ticket input[inputmode=decimal]"),
    review: () => page.getByRole("button", { name: w.next }).click(),
    // The review buttons ignore the first half second, so wait like a person would.
    confirm: async () => { await page.waitForTimeout(700); await page.locator("#ticket").getByRole("button", { name: w.confirm }).click(); },
  };
  const started = Date.now();
  try { await run(tools); } catch (e) { fail(`got stuck: ${e.message.split("\n")[0]}`); await page.screenshot({ path: join(shots, `${id}-stuck.png`) }).catch(() => {}); }
  passed.push(`${id} finished in ${Math.round((Date.now() - started) / 1000)}s`);
  await context.close();
}

const everyone = [
  // 1. Clicks everything twice.
  student("01-double-clicker", "Ana Uno", chromebook, async (s) => {
    s.step("landing"); await s.page.goto(base, { waitUntil: "networkidle" }); await s.look("landing");
    await s.page.keyboard.press("Tab");
    await s.page.getByLabel(/class code/i).first().click(); await s.page.keyboard.type(section.joinCode.toLowerCase());
    await s.page.getByRole("button", { name: "Join class" }).dblclick();
    s.step("join"); await s.page.waitForURL(/join/); await s.join(); await s.look("welcome");
    s.step("buy twice"); await s.open("BTC-USD"); await s.page.getByRole("button", { name: "$500", exact: true }).dblclick();
    await s.page.getByRole("button", { name: /^Next/ }).dblclick();
    await s.page.waitForTimeout(700);
    const buy = s.page.locator("#ticket").getByRole("button", { name: /^Buy / }); if (await buy.isVisible()) await buy.dblclick({ timeout: 5000 }).catch(() => {}); else s.fail("the second click of a double-click skipped or left the review");
    await s.expect(/^Bought/); await s.look("bought");
    await s.page.goto(`${base}/activity`); await s.look("activity");
    const count = await s.page.getByText(/^Bought/).count(); if (count !== 1) s.fail(`double-clicking made ${count} orders`);
  }),
  // 2. Doesn't read. Presses the biggest button on each screen.
  student("02-skips-reading", "Beto Dos", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.page.getByRole("link", { name: /first investment/ }).click(); await s.page.waitForURL(/trade/);
    s.step("trade page"); await s.look("trade");
    await s.page.getByRole("button", { name: "Nike" }).click(); await s.page.getByRole("option").first().click(); await s.page.waitForURL(/trade\/.+/);
    s.step("order form"); await s.amount().waitFor(); await s.look("asset");
    await s.page.getByRole("button", { name: "5 shares", exact: true }).click(); await s.page.waitForTimeout(200);
    const box = await s.page.getByRole("button", { name: /^Next/ }).boundingBox();
    if (!box || box.y + box.height > 650) s.fail(`the button to go on ends at ${Math.round((box?.y ?? 0) + (box?.height ?? 0))}, below the 650 a Chromebook shows under its tabs`);
    await s.amount().fill(""); await s.review(); await s.expect("Enter an amount"); await s.amount().fill("1.5"); await s.expect("Enter a whole number of shares"); await s.page.getByText("Dollars", { exact: true }).click(); await s.amount().fill("1"); await s.expect("One share costs"); await s.look("one-share"); await s.page.getByRole("button", { name: "$100", exact: true }).click(); await s.expect("That buys"); await s.look("dollars"); await s.review(); await s.look("review"); await s.confirm();
    await s.expect(/Order placed|^Bought/); await s.expect(/You have \$9,9\d\d\.\d\d to spend/, "cash after ordering is wrong or never updates"); await s.look("placed");
  }),
  // 3. On a phone, set to English. Switches to Spanish, and expects the account to remember it.
  student("03-phone-spanish", "Cami Tres", { ...phone, lang: "es" }, async (s) => {
    s.step("landing"); await s.page.goto(base, { waitUntil: "networkidle" }); await s.page.getByRole("button", { name: "Español" }).tap(); await s.expect(/Mercado (abierto|cerrado)/); await s.expect("Empieza con"); await s.look("landing");
    s.step("join"); await s.join(); await s.look("welcome");
    s.step("buy"); await s.open("ETH-USD"); await s.look("asset"); await s.page.getByRole("button", { name: "$50", exact: true }).tap(); await s.review(); await s.look("review"); await s.confirm(); await s.expect(/^Compraste/); await s.look("bought");
    s.step("every page"); for (const path of ["home", "ranks", "trade", "activity", "privacy"]) { await s.page.goto(`${base}/${path}`); await s.look(path); }
    s.step("sign out"); await s.page.goto(`${base}/home`); await s.page.getByRole("button", { name: /idioma y colores/ }).tap(); await s.look("menu"); await s.page.getByRole("button", { name: "Cerrar sesión" }).tap(); await s.page.waitForURL(`${base}/`);
    await s.expect(/Market (open|closed)/, "the next person on this device still gets Spanish");
    s.step("sign in again, starting in English"); await s.page.goto(`${base}/join?code=${section.joinCode}`, { waitUntil: "networkidle" });
    await s.page.getByText("I've been here before").tap(); await s.page.getByLabel("Your name").fill("Cami Tres"); await s.page.getByLabel("Your 6-digit PIN").fill(PIN); await s.page.getByRole("button", { name: "Sign in", exact: true }).tap();
    await s.page.waitForURL(/home/); await s.expect("Valor total", "the account forgot its language");
  }),
  // 4. Keyboard only.
  student("04-keyboard", "Dara Cuatro", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.page.goto(`${base}/trade`, { waitUntil: "networkidle" });
    const focused = () => s.page.evaluate(() => { const e = document.activeElement; return `${e?.tagName} ${e?.getAttribute("aria-label") ?? e?.textContent?.trim().slice(0, 30) ?? ""}`; });
    const tabTo = async (pattern, max) => { for (let i = 0; i < max; i++) { await s.page.keyboard.press("Tab"); if (pattern.test(await focused())) return true; } s.fail(`couldn't reach ${pattern} in ${max} tabs`); return false; };
    s.step("search by keyboard"); await tabTo(/^INPUT/, 20); await s.page.keyboard.type("bitcoin"); await s.page.getByRole("option").first().waitFor(); await s.page.waitForTimeout(600);
    await s.page.keyboard.press("ArrowDown"); await s.page.keyboard.press("Enter"); await s.page.waitForURL(/trade\/.+/); await s.amount().waitFor();
    s.step("order by keyboard"); await tabTo(/^BUTTON \$100$/, 45); await s.page.keyboard.press("Enter"); await tabTo(/Next: check/, 10); await s.page.keyboard.press("Enter");
    await s.page.getByRole("heading", { name: "Check your order" }).waitFor(); await tabTo(/Buy /, 8); await s.page.waitForTimeout(600); await s.page.keyboard.press("Enter"); await s.expect(/^Bought/); await s.look("bought");
  }),
  // 5. Browser already in Spanish, name with accents, looks up brands as friends say them, writes 25.50 as "25,50".
  student("05-spanish-browser", "José Ángel Núñez", { ...chromebook, locale: "es-US", lang: "es" }, async (s) => {
    s.step("landing"); await s.page.goto(base, { waitUntil: "networkidle" }); await s.look("landing");
    s.step("join with mistakes"); await s.page.goto(`${base}/join?code=ZZZZZZ`, { waitUntil: "networkidle" }); await s.page.getByRole("button", { name: "Entrar a la clase" }).click(); await s.expect("Escribe tu nombre."); await s.look("join-errors");
    await s.page.goto(`${base}/join?code=${section.joinCode}`, { waitUntil: "networkidle" }); await s.page.getByLabel("Tu nombre").fill("José"); for (const l of ["Crea un PIN de 6 números", "Escribe tu PIN otra vez"]) await s.page.getByLabel(l).fill("123456"); await s.page.getByRole("button", { name: "Entrar a la clase" }).click(); await s.expect(/muy fácil de adivinar/); await s.look("easy-pin");
    s.step("join"); await s.join(); await s.page.goto(`${base}/home`); await s.look("first-home"); await s.page.goto(`${base}/trade`, { waitUntil: "networkidle" }); await s.look("trade");
    for (const [q, want] of [["mcdonalds", "MCD"], ["coca cola", "KO"], ["jordan", "NKE"], ["instagram", "META"], ["youtube", "GOOGL"], ["playstation", "SONY"], ["hot cheetos", "PEP"]]) {
      s.step(`search "${q}"`); await s.page.getByRole("combobox").fill(q); await s.page.waitForTimeout(1800);
      const first = await s.page.getByRole("option").first().textContent().catch(() => null).then((t) => t?.trim()); passed.push(`   search ${q} -> ${(first ?? "NOTHING").slice(0, 60)}`);
      if (!first?.startsWith(want)) s.fail(`first result isn't ${want}`);
    }
    await s.look("search"); await s.page.getByRole("combobox").fill("zzqqxxyy"); await s.page.waitForTimeout(1800); await s.look("search-nothing");
    s.step("types 25,50"); await s.open("BTC-USD"); await s.amount().fill("25,50"); await s.review(); await s.look("review"); await s.expect("$25.50", "25,50 wasn't read as $25.50"); await s.confirm(); await s.expect(/^Compraste/); await s.look("bought");
    s.step("whole shares"); await s.open("NKE"); await s.look("asset"); await s.review(); await s.expect("Escribe una cantidad."); await s.amount().fill("2,5"); await s.expect("Escribe un número entero de acciones"); await s.page.getByText("Dólares", { exact: true }).click(); await s.amount().fill("100"); await s.expect("Con eso compras"); await s.look("dollars"); await s.review(); await s.confirm(); await s.expect(/Orden enviada|^Compraste/); await s.look("placed");
    s.step("home, layout, activity"); await s.page.goto(`${base}/home`); await s.look("home"); await s.page.getByRole("button", { name: "Cambiar el diseño" }).click(); await s.look("layout");
    await s.page.goto(`${base}/activity`); await s.look("activity"); const cancel = s.page.getByRole("button", { name: /^Cancelar la orden/ }).first(); if (await cancel.isVisible()) { await cancel.click(); await s.look("cancel"); await s.page.locator("dialog").getByRole("button", { name: "Cancelar la orden" }).click(); await s.expect("Cancelada"); await s.look("cancelled"); }
    s.step("sell"); await s.open("BTC-USD"); await s.amount().fill("100"); await s.review(); await s.confirm(); await s.expect(/^Compraste/); await s.page.getByRole("button", { name: "Hacer otra orden" }).click(); await s.page.locator("#ticket").getByText("Vender", { exact: true }).click(); await s.look("sell"); await s.page.getByRole("button", { name: "La mitad" }).click(); await s.review(); await s.confirm(); await s.expect(/^Vendiste/); await s.look("sold");
    s.step("sign in again without accents"); await s.context.clearCookies(); await s.page.goto(`${base}/join?code=${section.joinCode}`, { waitUntil: "networkidle" });
    await s.page.getByText("Ya tengo cuenta").click(); await s.page.getByLabel("Tu nombre").fill("jose angel nunez"); await s.page.getByLabel("Tu PIN de 6 números").fill("918273"); await s.page.getByRole("button", { name: "Entrar", exact: true }).click(); await s.expect(/no coinciden/); await s.look("wrong-pin");
    await s.page.getByLabel("Tu PIN de 6 números").fill(PIN); await s.page.getByRole("button", { name: "Entrar", exact: true }).click(); await s.page.waitForURL(/home/, { timeout: 8000 }).catch(async () => { s.fail("can't sign in without typing accents"); await s.look("accent-login"); });
  }),
  // 6. Low vision: 200% zoom, high contrast.
  student("06-zoomed-in", "Eli Seis", { viewport: { width: 683, height: 384 }, deviceScaleFactor: 2, contrast: "more" }, async (s) => {
    s.step("join"); await s.join(); await s.page.goto(`${base}/home`); await s.look("first-home");
    s.step("contrast theme"); await s.page.getByRole("button", { name: /language and colors/ }).click(); await s.page.getByRole("radio", { name: /High contrast/ }).check({ force: true }); await s.page.waitForTimeout(800); await s.look("colors"); await s.page.keyboard.press("Escape");
    s.step("buy"); await s.open("BTC-USD"); await s.look("asset"); await s.page.getByRole("button", { name: "$1,000" }).click(); await s.review(); await s.confirm(); await s.expect(/^Bought/); await s.page.goto(`${base}/home`); await s.look("home");
  }),
  // 7. Spells things wrong.
  student("07-misspells", "Finn Siete", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.page.goto(`${base}/trade`, { waitUntil: "networkidle" });
    for (const [q, want] of [["appel", "AAPL"], ["nkie", "NKE"], ["tesler", "TSLA"], ["amazn", "AMZN"], ["robolox", "RBLX"], ["bitcon", "BTC"], ["mcdonals", "MCD"], ["dinsey", "DIS"]]) {
      s.step(`search "${q}"`); await s.page.getByRole("combobox").fill(q); await s.page.waitForTimeout(1800);
      const n = await s.page.getByRole("option").count(); const first = n ? (await s.page.getByRole("option").first().textContent()).trim() : "NOTHING"; passed.push(`   search ${q} -> ${first.slice(0, 60)}`);
      if (!first.startsWith(want)) s.fail(`first result isn't ${want}`);
    }
    await s.look("search");
  }),
  // 8. Forgets things: wrong PIN, joins again instead of signing in, mixes up the name.
  student("08-forgets", "Gabe Ocho", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.context.clearCookies();
    s.step("joins a second time"); await s.page.goto(`${base}/join?code=${section.joinCode}`, { waitUntil: "networkidle" });
    await s.page.getByLabel("Your name").fill("gabe ocho"); await s.page.getByLabel("Make a 6-digit PIN").fill(PIN); await s.page.getByLabel("Type your PIN again").fill(PIN); await s.page.getByRole("button", { name: "Join class" }).click(); await s.page.waitForTimeout(1500); await s.look("joined-twice"); await s.page.getByRole("button", { name: /Sign me in/ }).click(); await s.page.getByLabel("Your 6-digit PIN").waitFor();
    s.step("wrong PIN"); await s.page.getByLabel("Your name").fill("Gabe Ocho"); await s.page.getByLabel("Your 6-digit PIN").fill("111222"); await s.page.getByRole("button", { name: "Sign in", exact: true }).click(); await s.page.waitForTimeout(1500); await s.look("wrong-pin");
    await s.page.getByLabel("Your 6-digit PIN").fill(PIN); await s.page.getByRole("button", { name: "Sign in", exact: true }).click(); await s.page.waitForURL(/home/);
  }),
  // 9. Wants to bet everything, types amounts every which way, then sells.
  student("09-all-in", "Hugo Nueve", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.open("BTC-USD");
    for (const [typed, shouldWork] of [["$1,000", true], ["20000", false], ["1 000", true], ["all", false], ["-5", false], ["0", false]]) {
      s.step(`types "${typed}"`); await s.amount().fill(typed); await s.review(); await s.page.waitForTimeout(250);
      const ok = await s.page.getByRole("heading", { name: "Check your order" }).isVisible(); if (ok !== shouldWork) s.fail(ok ? "went on to review" : "was refused");
      if (ok) { await s.page.waitForTimeout(700); await s.page.getByRole("button", { name: "Change order" }).click(); await s.page.waitForTimeout(300); if (!(await s.amount().isVisible())) s.fail("Change order left the form"); } else if (typed === "20000") await s.look("too-much");
    }
    s.step("everything in one coin"); await s.amount().fill("9999"); await s.look("heavy"); await s.review(); await s.confirm(); await s.expect(/^Bought/);
    s.step("sell half"); await s.page.getByRole("button", { name: "Make another trade" }).click(); await s.page.locator("#ticket").getByText("Sell", { exact: true }).click(); await s.page.getByRole("button", { name: "Half" }).click(); await s.look("sell"); await s.review(); await s.confirm(); await s.expect(/^Sold/); await s.look("sold");
  }),
  // 10. Wanders: Back, reload in the middle, then hands a shared Chromebook to someone else.
  student("10-shared-chromebook", "Iris Diez", chromebook, async (s) => {
    s.step("join"); await s.join(); await s.open("SPY"); await s.page.getByRole("button", { name: "1 share", exact: true }).click(); await s.review();
    s.step("Back from review"); await s.page.goBack(); await s.page.waitForTimeout(800); if (!/trade\/SPY/.test(s.page.url()) || !(await s.amount().isVisible())) s.fail("Back from the review left the order form"); await s.look("after-back");
    s.step("order"); await s.open("SPY"); await s.page.getByRole("button", { name: "1 share", exact: true }).click(); await s.review(); await s.confirm(); await s.expect(/Order placed|^Bought/); await s.look("placed");
    s.step("home with a waiting order"); await s.page.goto(`${base}/home`); await s.look("home");
    s.step("sign out"); await s.page.getByRole("button", { name: /language and colors/ }).click(); await s.page.getByRole("button", { name: /sign out/i }).click(); await s.page.waitForURL((u) => !/home/.test(u.pathname));
    await s.page.goBack().catch(() => {}); await s.page.waitForTimeout(2500); const text = await s.page.locator("body").innerText(); if (/Iris|\$9,/.test(text)) s.fail("the next person can see Iris's account with the Back button"); await s.look("next-person");
  }),
];
await Promise.all(everyone);
await browser.close();
await call(teacher, "POST", "/teacher/delete-account", { password });
console.log(passed.join("\n")); console.log(problems.length ? `\n${problems.length} problems\n${problems.join("\n")}` : "\nNo problems found"); process.exit(problems.length ? 1 : 0);
