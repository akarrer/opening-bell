// Measures whether things line up: every screen and pop-up, at three sizes and the widths between them, in every theme and both spacings,
// and in Spanish for students. It opens pop-ups but can't change anything: every request that would save is blocked. Signs in to the demo school (npm run seed).
// Usage: node scripts/check-layout.mjs [http://localhost:3010] [folder for screenshots, or "none" to measure only, which is much faster]
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3010";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("Local servers only.");
const shots = process.argv[3] ?? ".data/layout";
if (shots !== "none") mkdirSync(shots, { recursive: true });
const demo = JSON.parse(readFileSync(".data/demo-login.json", "utf8"));
const SIZES = { computer: { width: 1366, height: 900 }, tablet: { width: 820, height: 1100 }, phone: { width: 375, height: 740 }, chromebook: { width: 1366, height: 620 } };

async function signIn(path, body) {
  const res = await fetch(`${base}/api${path}`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.headers.getSetCookie().map((c) => { const [name, ...value] = c.split(";")[0].split("="); return { name, value: value.join("="), url: base }; });
}
const get = async (path) => (await fetch(`${base}/api${path}`, { headers: { cookie: teacher.map((c) => `${c.name}=${c.value}`).join("; ") } })).json();
const teacher = await signIn("/auth/teacher/login", demo.teacher);
const { joinCode, pin, class: className } = demo.classes[0];
const sections = await get("/teacher/sections");
const section = sections.find((s) => s.name === className) ?? sections[0];
// Someone with several holdings, so every list has rows.
const busy = (await get(`/teacher/sections/${section.id}/analytics`)).students.sort((a, b) => b.holdingsCount - a.holdingsCount)[0];
const student = await signIn("/auth/student/login", { code: joinCode, name: busy.name, pin });

/** Runs in the page. Returns what doesn't line up. */
function measure() {
  const popup = document.querySelector("dialog[open]");
  const out = [], near = (a, b) => Math.abs(a - b) <= 1;
  const text = (el) => el.textContent.trim().replace(/\s+/g, " ").slice(0, 40);
  const rows = (els) => els.reduce((all, el) => { const top = el.getBoundingClientRect().top, row = all.find((r) => near(r.top, top)); if (row) row.els.push(el); else all.push({ top, els: [el] }); return all; }, []).map((r) => r.els).filter((r) => r.length > 1);
  // A note floating beside a word isn't part of the label it explains.
  const textBox = (el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), boxes = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest(".sr-only, [role=tooltip]")) { const r = document.createRange(); r.selectNodeContents(walk.currentNode); boxes.push(r.getBoundingClientRect()); }
    return { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)), left: Math.min(...boxes.map((b) => b.left)), right: Math.max(...boxes.map((b) => b.right)) };
  };
  if (document.documentElement.scrollWidth > innerWidth) out.push("the page scrolls sideways");
  // Nothing covers anything else. Bars that stay put, notes and the insides of charts are meant to sit on top.
  const solid = [...document.querySelectorAll(":is(header, main, footer, aside) :is(button, a, input, select, textarea, h1, h2, h3, p, dt, dd, figure, table, dl, section, [role=slider])")].filter((e) => {
    const c = getComputedStyle(e);
    return c.display !== "inline" && c.visibility !== "hidden" && e.offsetWidth > 4 && e.offsetHeight > 4 && !e.closest(".sr-only, dialog, [popover], [role=tooltip], [aria-hidden=true], nav.fixed") && !e.parentElement.closest("[role=slider], label") && !e.matches("input[type=radio], input[type=checkbox]");
  }).map((e) => {
    // Only the part that shows: a long table inside a scrolling box ends where the box does.
    const b = e.getBoundingClientRect(), r = { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowY !== "visible") { const c = p.getBoundingClientRect(); r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right); r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); }
    return { e, r, bar: e.closest("header.sticky, aside") }; });
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i], b = solid[j];
    if (a.bar !== b.bar || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 2 && h > 5) out.push(`"${text(a.e) || a.e.tagName}" and "${text(b.e) || b.e.tagName}" overlap by ${Math.round(w)} x ${Math.round(h)}px`);
  }

  const cards = [...document.querySelectorAll("main section")].filter((s) => s.className.includes("rounded-card") && s.querySelector(":scope > header"));
  for (const row of rows(cards)) {
    const spread = (f) => { const v = row.map(f); return Math.max(...v) - Math.min(...v); }, names = row.map((c) => `"${text(c.querySelector("h2"))}"`).join(" and ");
    if (spread((c) => c.getBoundingClientRect().height) > 1) out.push(`cards side by side end at different heights (${Math.round(spread((c) => c.getBoundingClientRect().height))}px): ${names}`);
    if (spread((c) => c.querySelector("header").getBoundingClientRect().height) > 1) out.push(`card headings differ in height: ${names}`);
  }
  // Rows of results: labels and numbers each on one line, numbers one size.
  for (const dl of document.querySelectorAll("main dl")) {
    const items = [...dl.children].filter((d) => d.querySelector("dt") && d.querySelector("dd") && getComputedStyle(d).borderBottomWidth === "0px" && d.querySelector("dd").getBoundingClientRect().top >= d.querySelector("dt").getBoundingClientRect().bottom - 4);
    for (const row of rows(items)) {
      const dds = row.map((d) => d.querySelector("dd")), sizes = new Set(dds.map((d) => getComputedStyle(d.firstElementChild ?? d).fontSize));
      const bottoms = dds.map((d) => textBox(d).bottom), tops = row.map((d) => textBox(d.querySelector("dt")).top);
      if (!dds.every((d) => getComputedStyle(d).fontFamily.includes("rchivo") || d.className.includes("font-num"))) continue;
      if (Math.max(...bottoms) - Math.min(...bottoms) > 1) out.push(`numbers sit at different heights (${(Math.max(...bottoms) - Math.min(...bottoms)).toFixed(0)}px): ${row.map(text).join(" | ")}`);
      if (Math.max(...tops) - Math.min(...tops) > 1) out.push(`labels sit at different heights: ${row.map((d) => text(d.querySelector("dt"))).join(" | ")}`);
      if (sizes.size > 1) out.push(`numbers in one row have ${sizes.size} sizes: ${[...sizes].join(", ")}`);
    }
  }
  // In a card, list rows and links start and end at the card's own margins.
  for (const card of document.querySelectorAll("main section")) {
    const body = card.className.includes("rounded-card") && card.querySelector(":scope > header") && card.lastElementChild;
    if (!body || parseFloat(getComputedStyle(body).paddingLeft) === 0) continue;
    const b = body.getBoundingClientRect(), pad = parseFloat(getComputedStyle(body).paddingLeft), left = b.left + pad, right = b.right - pad;
    const seen = new Set(), flag = (what) => { if (!seen.has(what)) { seen.add(what); out.push(`${what} in "${text(card.querySelector("h2"))}"`); } };
    for (const li of body.querySelectorAll("li")) {
      const boxes = [...li.querySelectorAll("span, b, a, p")].filter((e) => !e.className.includes?.("sr-only") && e.getBoundingClientRect().width > 4 && ![...e.children].length).map((e) => e.getBoundingClientRect());
      if (!boxes.length || li.closest("[aria-label], .flex-wrap")) continue;
      const l = Math.min(...boxes.map((r) => r.left)) - left, r = right - Math.max(...boxes.map((x) => x.right));
      if (l > 1.5 && l < 20) flag(`list is ${Math.round(l)}px in from the left margin`);
      if (r > 1.5 && r < 20) flag(`list is ${Math.round(r)}px in from the right margin`);
    }
    for (const button of body.querySelectorAll("button[aria-controls]")) { const gap = right - textBox(button).right; if (gap > 1.5) flag(`"${text(button)}" is ${Math.round(gap)}px in from the right margin`); }
  }
  // Nothing is cut off, and no button in a set is left alone on a second line.
  for (const table of document.querySelectorAll("main table")) { const box = table.parentElement, over = box.scrollWidth - box.clientWidth; if (over > 1) out.push(`the table "${table.caption?.textContent}" is cut off by ${over}px`); }
  for (const list of document.querySelectorAll("main [role=tablist]")) if (list.parentElement.scrollWidth - list.parentElement.clientWidth > 1) out.push("some tabs are off the edge");
  for (const table of document.querySelectorAll("main section > * table, main section table")) {
    const card = table.closest("section"), head = card?.querySelector(":scope > header"), last = table.tHead && [...table.tHead.rows[0].cells].filter((c) => c.offsetWidth).at(-1);
    if (!last?.className.includes("text-right") || (!head && card.className.includes("rounded-card"))) continue;
    // A section inside a card has no margins of its own, so its table fills it.
    const right = card.getBoundingClientRect().right - card.clientLeft - (head ? parseFloat(getComputedStyle(head).marginRight) : 0), gap = right - textBox(last).right;
    if (Math.abs(gap) > 2) out.push(`the last column of "${table.caption?.textContent}" ends ${Math.round(gap)}px from the margin`);
  }
  // Words inside a chart stay within their card's margins.
  for (const card of document.querySelectorAll("main section")) {
    const head = card.querySelector(":scope > header"); if (!head) continue;
    const c = card.getBoundingClientRect(), pad = parseFloat(getComputedStyle(head).marginLeft) + card.clientLeft;
    for (const e of card.querySelectorAll("span.font-num > span, svg text")) { const r = e.getBoundingClientRect(); if (r.width && !e.closest(".sr-only") && (r.left < c.left + pad - 1.5 || r.right > c.right - pad + 1.5)) { out.push(`chart label "${text(e)}" sticks out of "${text(head.querySelector("h2"))}"`); } }
  }
  for (const svg of document.querySelectorAll("main [role=slider] svg")) {
    const b = svg.getBoundingClientRect(), past = Math.max(0, ...[...svg.querySelectorAll("path, circle, rect")].map((e) => e.getBoundingClientRect().right - b.right));
    if (past > 2) out.push(`bars or dots run ${Math.round(past)}px past the chart in "${text(svg.closest("section")?.querySelector("h2") ?? svg)}"`);
  }
  for (const set of document.querySelectorAll("main fieldset")) {
    const options = [...set.querySelectorAll(":scope > label")], lines = {};
    for (const o of options) (lines[Math.round(o.getBoundingClientRect().top)] ??= []).push(o);
    const counts = Object.values(lines).map((l) => l.length);
    if (counts.length > 1 && counts.at(-1) === 1 && counts[0] > 1) out.push(`"${text(options.at(-1))}" is alone on a second line`);
  }
  // Numbers in one table row are one size and share a line.
  for (const table of document.querySelectorAll("main table")) {
    const cells = [...(table.tBodies[0]?.rows[0]?.cells ?? [])].filter((c) => c.className.includes("text-right") && c.offsetWidth && !c.querySelector("button"));
    const leaves = cells.map((c) => [...c.querySelectorAll("*")].find((e) => !e.className.includes?.("sr-only") && e.tagName !== "svg" && e.textContent.trim() && e.getBoundingClientRect().width) ?? c);
    if (new Set(leaves.map((e) => getComputedStyle(e).fontSize)).size > 1) out.push(`numbers in the table "${table.caption?.textContent}" have different sizes`);
    const mids = leaves.map((e) => { const r = textBox(e); return (r.top + r.bottom) / 2; });
    if (mids.length && Math.max(...mids) - Math.min(...mids) > 3) out.push(`numbers in the table "${table.caption?.textContent}" sit at different heights`);
  }
  const controlsIn = () => {
  // Fields and the buttons beside them share a top and a bottom. Buttons hold their words.
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector("main") ?? document.body;
  for (const row of root.querySelectorAll(".flex, .grid")) {
    const controls = [...row.querySelectorAll("button, input:not([type=radio],[type=checkbox]), select")].map((e) => (e.matches("button") ? e : e.parentElement)).filter((e) => e.offsetWidth && e.closest(".flex-wrap, .grid, form, section") === row);
    const boxes = controls.map((e) => e.getBoundingClientRect());
    for (let i = 1; i < boxes.length; i++) {
      const a = boxes[i - 1], b = boxes[i], field = controls[i - 1].matches("div") || controls[i].matches("div");
      if (!field) continue;
      const sameRow = b.left >= a.right - 1, note = controls[i - 1].nextElementSibling, above = note?.matches("p") ? note.getBoundingClientRect().bottom : a.bottom;
      if (sameRow && (!near(a.top, b.top) || !near(a.bottom, b.bottom))) out.push(`"${text(controls[i])}" is ${Math.round(Math.abs(a.top - b.top) || Math.abs(a.bottom - b.bottom))}px off the field beside it`);
      if (!sameRow && controls[i].matches("button") && !note?.matches("span") && b.top - above > 28) out.push(`"${text(controls[i])}" sits ${Math.round(b.top - above)}px below its field`);
    }
  }
  for (const b of root.querySelectorAll("button, a")) if (b.offsetWidth > 2 && !b.querySelector(".truncate") && b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).display !== "inline") out.push(`"${text(b)}" doesn't fit its button`);
  };
  controlsIn();

  if (popup) out.length = 0; // The page behind a pop-up is checked on its own.
  if (popup) controlsIn();
  // The page moves focus to a new heading or a mistake. The bars at the top and bottom must not cover it.
  const focus = !popup && document.activeElement?.closest("main") && document.activeElement, top = [...document.querySelectorAll("header")].find((h) => getComputedStyle(h).position === "sticky");
  if (focus && top && focus.getBoundingClientRect().top < top.getBoundingClientRect().bottom) out.push(`"${text(focus) || focus.tagName}" is hidden behind the top bar`);
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
  if (dialog) {
    const d = dialog.getBoundingClientRect(), header = dialog.querySelector("header"), title = dialog.querySelector("h2");
    if (d.left < 0 || d.right > innerWidth + 1 || d.top < 0 || d.bottom > innerHeight + 1) out.push("the pop-up runs off the screen");
    if (header) {
      if (Math.abs(d.left - (innerWidth - d.right)) > 2) out.push("the pop-up is off center");
      const footer = dialog.querySelector("footer"), body = footer.previousElementSibling === header ? header : footer.previousElementSibling;
      if (body.scrollWidth > body.clientWidth) out.push(`the pop-up scrolls sideways by ${body.scrollWidth - body.clientWidth}px`);
      const left = textBox(title).left, inner = (el) => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return [r.left + parseFloat(c.paddingLeft), r.left + el.clientWidth - parseFloat(c.paddingRight)]; };
      const [bl, br] = inner(body), [, hr] = inner(header);
      if (Math.abs(bl - left) > 1) out.push("the pop-up's title and body start at different places");
      for (const e of body.querySelectorAll("h3, p, dl, label, li, button, fieldset, [class*=border]")) {
        const r = e.getBoundingClientRect(); if (!r.width || e.closest(".sr-only") || (body === header && e.matches("button"))) continue;
        if (r.left < bl - 1 || r.right > br + 1) { out.push(`"${text(e)}" sticks out of the pop-up's margins`); break; }
        if (r.left > bl + 1 && r.left < bl + 12 && !e.parentElement.closest("button, label, a, [class*=border], [class*=bg-]")) { out.push(`"${text(e)}" starts ${Math.round(r.left - bl)}px in from the pop-up's margin`); }
      }
      const icon = header.querySelector("button svg")?.getBoundingClientRect(), line = title.getBoundingClientRect(), lh = parseFloat(getComputedStyle(title).lineHeight);
      if (icon && Math.abs(icon.right - hr) > 3) out.push(`the close button is ${Math.round(hr - icon.right)}px in from the margin`);
      if (icon && Math.abs((icon.top + icon.bottom) / 2 - (line.top + lh / 2)) > 2) out.push(`the close button is ${Math.round((icon.top + icon.bottom) / 2 - (line.top + lh / 2))}px lower than the title`);
      const buttons = [...footer.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      if (buttons.length) {
        if (Math.abs(Math.max(...buttons.map((b) => b.right)) - inner(footer)[1]) > 1) out.push("the pop-up's buttons don't end at its margin");
        if (Math.max(...buttons.map((b) => b.height)) - Math.min(...buttons.map((b) => b.height)) > 1) out.push("the pop-up's buttons differ in height");
      }
    }
  }
  for (const tip of document.querySelectorAll("[role=tooltip], [popover]:popover-open, div[aria-hidden=true].pointer-events-none.absolute")) {
    const r = tip.getBoundingClientRect(); if (!r.width) continue;
    if (r.left < 0 || r.right > document.documentElement.clientWidth) out.push(`the note "${text(tip)}" runs off the side`);
  }
  return [...new Set(out)];
}

const say = (page, pattern) => page.getByRole("button", { name: pattern }).first().click();
const at = `/teacher/sections/${section.id}`;
const ago = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), dates = `from=${ago(40)}&to=${ago(12)}`;
// [name, path, how to open the pop-up or state, sizes it exists at]
const STUDENT = [
  ["new-home", "/home"], // What every student sees first: nothing bought yet, two things saved.
  ["start", "/"], ["join", "/join"], ["home", "/home"], ["trade", "/trade"], ["investment", "/trade/AAPL"], ["activity", "/activity"], ["ranks", "/ranks"], ["math-functions", "/math"], ["math-days", "/math?unit=6"], ["math-class", "/math?unit=6&data=class"],
  ["popup-account", "/home", (p) => p.locator("header [aria-haspopup=dialog]").click()],
  ["popup-word", "/home", (p) => p.locator("main button[aria-expanded].cursor-help").first().click()],
  ["popup-chart-left", "/home", (p) => hoverChart(p, 0.45)], ["popup-chart-right", "/home", (p) => hoverChart(p, 0.97)],
  ["popup-cancel-order", "/activity", (p) => say(p, /^(Cancel order|Cancelar (la )?orden)/)],
  ["edit-layout", "/home", (p) => say(p, /Edit layout|Cambiar el diseño/)],
  ["search", "/trade", async (p) => { await p.getByRole("searchbox").or(p.getByRole("combobox")).first().fill("nike"); await p.getByText("NKE").first().waitFor(); }],
  ["check-order", "/trade/NKE", async (p) => { await p.locator("form input[inputmode=decimal]").first().fill("1"); await p.locator("form button[type=submit]").click(); await p.locator("form button[type=submit]").waitFor({ state: "detached" }); }],
  ["order-dollars", "/trade/NKE", async (p) => { await p.locator("#ticket label").filter({ hasText: /^(Dollars|Dólares)$/ }).click(); await p.locator("form input[inputmode=decimal]").first().fill("50"); }],
  ["order-too-little", "/trade/SPY", async (p) => { await p.locator("#ticket label").filter({ hasText: /^(Dollars|Dólares)$/ }).click(); await p.locator("form input[inputmode=decimal]").first().fill("50"); }],
  ["order-error", "/trade/AAPL", async (p) => { await p.locator("form input[inputmode=decimal]").first().fill("99999"); await p.locator("form button[type=submit]").click(); }],
];
const TEACHER = [
  ["all-sections", "/teacher"], ["all-sections-dates", `/teacher?${dates}`], ["section-dates", `${at}?${dates}`], ["trades-dates", `${at}?tab=trades&${dates}`], ["section", at], ["students", `${at}?tab=students`], ["trades", `${at}?tab=trades`], ["math-functions", `${at}?tab=math`], ["math-data", `${at}?tab=math&unit=6`], ["section-settings", `${at}?tab=settings`], ["student", `/teacher/students/${busy.id}`], ["settings", "/teacher/settings"],
  ["popup-menu", "/teacher", (p) => say(p, /^Menu$/), ["phone", "tablet"]],
  ["popup-new-section", "/teacher", (p) => say(p, /New section/), ["computer"]],
  ["popup-new-section-error", "/teacher", async (p) => { if (!(await p.getByRole("button", { name: /New section/ }).first().isVisible().catch(() => false))) await say(p, /^Menu$/); await say(p, /New section/); await say(p, /Create section/); }],
  ["popup-word", "/teacher", (p) => p.locator("main button[aria-expanded].cursor-help").first().click()],
  ["popup-chart-left", "/teacher", (p) => hoverChart(p, 0.45)], ["popup-chart-right", "/teacher", (p) => hoverChart(p, 0.97)],
  ["popup-export", `${at}?tab=students`, (p) => say(p, /^Export with names/)],
  ["popup-manage", `${at}?tab=students`, (p) => say(p, /^Manage /)],
  ["popup-manage-errors", `${at}?tab=students`, async (p) => { await say(p, /^Manage /); await say(p, /^Reset PIN/); }],
  ["popup-join-code", at, (p) => say(p, /Show join code/)],
  ["popup-message", at, async (p) => { await say(p, /Show join code/); await say(p, /Copy code/); await p.locator("[popover]:popover-open").waitFor(); }],
  ["popup-projector", at, async (p) => { await say(p, /Show join code/); await say(p, /Project this/); await p.locator("#project-title").waitFor(); }],
  ["popup-new-code", `${at}?tab=settings`, (p) => say(p, /Get a new code/)],
  ["popup-delete-section", `${at}?tab=settings`, (p) => say(p, /Delete section/)],
  ["popup-delete-account", "/teacher/settings", (p) => say(p, /Delete account/)],
];
async function hoverChart(page, share) {
  const plot = page.locator("main [role=slider]").first();
  await plot.scrollIntoViewIfNeeded();
  const b = await plot.boundingBox();
  await page.mouse.move(b.x + b.width * share, b.y + b.height * 0.5);
}
const THEMES = ["light", "dark", "midnight", "chalkboard", "sunrise", "contrast"];
const LOOKS = THEMES.flatMap((theme) => ["comfortable", "compact"].map((density) => ({ theme, density })));
const inSpanish = [...student, { name: "opening-bell-lang", value: "es", url: base }];
const only = process.argv[4] && new RegExp(process.argv[4]); // Try just some screens: a pattern, such as "popup".
const jobs = ["computer", "tablet", "phone"].flatMap((size) => [[student, "", STUDENT], [inSpanish, "-spanish", STUDENT], [teacher, "", TEACHER]].flatMap(([cookies, suffix, screens]) => screens
  .filter(([name, , , sizes]) => (!sizes || sizes.includes(size)) && (!only || only.test(`${size}-${cookies === teacher ? "teacher-" : ""}${name}${suffix}`)))
  .map(([name, path, open]) => ({ size, cookies, path, open, name: `${cookies === teacher ? "teacher-" : ""}${name}${suffix}`, pictures: suffix ? ["light"] : THEMES }))));

// Every page at the widths in between, where columns start to squeeze. One look is enough for this.
// 250 is a phone with its text set to 150%.
const BETWEEN = [250, 320, 430, 560, 640, 700, 768, 818, 900, 1023, 1024, 1120, 1280, 1536, 1920];
if (!only || only.test("widths")) for (const [cookies, suffix, screens] of [[student, "", STUDENT], [inSpanish, "-spanish", STUDENT], [teacher, "", TEACHER]])
  for (const [name, path, open] of screens) if (!open) jobs.push({ size: "computer", cookies, path, name: `${cookies === teacher ? "teacher-" : ""}${name}${suffix}`, pictures: [], widths: BETWEEN });

// A Chromebook has about this much room once the browser bars take their share. The whole order form has to fit, down to its button.
if (!only || only.test("chromebook")) for (const [cookies, suffix] of [[student, ""], [inSpanish, "-spanish"]])
  jobs.push({ size: "chromebook", cookies, path: "/trade/AAPL", name: `investment${suffix}`, pictures: [], fits: "#ticket button[type=submit]" });

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const found = new Map(); // problem -> the looks it shows up in
const report = (problem, look = "every look") => found.set(problem, [...(found.get(problem) ?? []), look]);

async function check({ size, cookies, path, open, name, pictures, widths, fits }) {
  const context = await browser.newContext({ viewport: SIZES[size], permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce" });
  try {
    await context.addCookies(cookies);
    const page = await context.newPage();
    page.on("pageerror", (e) => report(`${size} ${name}: the page crashed: ${e.message.slice(0, 120)}`));
    await page.route("**/api/**", (r) => (r.request().method() === "GET" ? r.fallback() : r.abort()));
    // The account's saved language would win over the one being checked.
    await page.route("**/api/me", async (r) => {
      if (r.request().method() !== "GET") return r.abort();
      const res = await r.fetch(), me = await res.json().catch(() => null);
      if (me?.preferences) me.preferences.language = name.endsWith("-spanish") ? "es" : "en";
      await r.fulfill({ response: res, json: me });
    });
    if (name.startsWith("new-home")) {
      const cents = 1_000_000;
      await page.route("**/api/student/portfolio", async (r) => {
        const res = await r.fetch(), p = await res.json();
        await r.fulfill({ response: res, json: { ...p, totalCents: cents, cashCents: cents, buyingPowerCents: cents, investedCents: 0, gainCents: 0, gainPct: 0, dayChangeCents: 0, dayChangePct: 0, dividendsCents: 0, holdings: [], pendingOrders: [] } });
      });
      const saved = async (symbol) => (await (await page.request.get(`${base}/api/market/asset/${symbol}?range=1M`)).json()).quote;
      const quotes = [await saved("NKE"), await saved("SPY")];
      await page.route("**/api/student/watchlist", (r) => r.fulfill({ json: quotes }));
    }
    // No demo order is waiting, so show the newest one as if it were.
    if (name.includes("cancel-order")) await page.route("**/api/student/orders", async (r) => {
      const res = await r.fetch(), orders = await res.json();
      await r.fulfill({ response: res, json: orders.map((o, i) => (i ? o : { ...o, status: "pending", price: null, totalCents: null, filledAt: null, realizedCents: null })) });
    });
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.querySelector("h1, h2") && !/Loading|Cargando/.test(document.body.innerText), null, { timeout: 30_000 }).catch(() => report(`${size} ${name}: never finished loading`));
    await page.addStyleTag({ content: "nextjs-portal{display:none}" });
    await page.evaluate(() => document.fonts.ready);
    if (open) await open(page);
    if (fits) {
      const box = await page.locator(fits).boundingBox();
      if (!box || box.y + box.height > SIZES[size].height) report(`${size} ${name}: the button is below the bottom of the screen`);
    }
    else if (widths) for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(120); // Charts redraw to fit.
      // With text this large, a teacher's wide tables and tabs are meant to slide sideways, and short words may wrap.
      const fine = (p) => width === 250 && (/alone on a second line/.test(p) || (cookies === teacher && /^(some tabs|the table|the last column|chart label)/.test(p)));
      for (const p of await page.evaluate(measure)) if (!fine(p)) report(`${name}: ${p}`, `${width} wide`);
    }
    else for (const { theme, density } of LOOKS) {
      // Set on the page only, so no one's saved colors change.
      await page.evaluate(async ([t, d]) => {
        document.documentElement.setAttribute("data-theme", t); document.documentElement.setAttribute("data-density", d);
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      }, [theme, density]);
      let off = await page.evaluate(measure);
      if (off.length) { await page.waitForTimeout(250); const still = await page.evaluate(measure); off = off.filter((p) => still.includes(p)); }
      for (const p of off) report(`${size} ${name}: ${p}`, `${theme}${density === "compact" ? " tight" : ""}`);
      if (shots !== "none" && density === "comfortable" && pictures.includes(theme)) {
        // Charts redraw after the spacing changes. A picture taken too soon shows them half done.
        await page.waitForTimeout(200);
        await page.screenshot({ path: join(shots, `${size}-${name}${theme === "light" ? "" : `-${theme}`}.png`), fullPage: !open });
      }
    }
  } catch (e) { report(`${size} ${name}: couldn't be checked: ${e.message.split("\n")[0]}`); }
  await context.close();
}
// A few at a time, so the computer and the server keep up.
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = jobs.shift()); ) await check(job); }));
await browser.close();
const lines = [...found].map(([p, looks]) => (looks.length >= LOOKS.length || looks[0] === "every look" ? p : `${p}  [${looks.join(", ")}]`)).sort();
console.log(lines.length ? `${lines.length} problems\n${lines.join("\n")}` : "Everything lines up");
process.exitCode = lines.length ? 1 : 0;
