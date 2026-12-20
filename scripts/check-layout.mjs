// Measures whether things line up, on every screen, at three sizes, and in Spanish for students. Signs in to the demo school (npm run seed).
// Usage: node scripts/check-layout.mjs [http://localhost:3010] [folder for screenshots]
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3010";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("Local servers only.");
const shots = process.argv[3] ?? ".data/layout";
mkdirSync(shots, { recursive: true });
const demo = JSON.parse(readFileSync(".data/demo-login.json", "utf8"));
const SIZES = { computer: { width: 1366, height: 900 }, tablet: { width: 820, height: 1100 }, phone: { width: 375, height: 740 } };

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
  const out = [], near = (a, b) => Math.abs(a - b) <= 1;
  const text = (el) => el.textContent.trim().replace(/\s+/g, " ").slice(0, 40);
  const rows = (els) => els.reduce((all, el) => { const top = el.getBoundingClientRect().top, row = all.find((r) => near(r.top, top)); if (row) row.els.push(el); else all.push({ top, els: [el] }); return all; }, []).map((r) => r.els).filter((r) => r.length > 1);
  const textBox = (el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), boxes = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest(".sr-only")) { const r = document.createRange(); r.selectNodeContents(walk.currentNode); boxes.push(r.getBoundingClientRect()); }
    return { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)), right: Math.max(...boxes.map((b) => b.right)) };
  };
  if (document.documentElement.scrollWidth > innerWidth) out.push("the page scrolls sideways");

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
    if (!head || !last?.className.includes("text-right")) continue;
    const right = card.getBoundingClientRect().right - parseFloat(getComputedStyle(head).marginRight), gap = right - textBox(last).right;
    if (Math.abs(gap) > 2) out.push(`the last column of "${table.caption?.textContent}" ends ${Math.round(gap)}px from the margin`);
  }
  // Words inside a chart stay within their card's margins.
  for (const card of document.querySelectorAll("main section")) {
    const head = card.querySelector(":scope > header"); if (!head) continue;
    const c = card.getBoundingClientRect(), pad = parseFloat(getComputedStyle(head).marginLeft);
    for (const e of card.querySelectorAll("span.font-num > span, svg text")) { const r = e.getBoundingClientRect(); if (r.width && !e.closest(".sr-only") && (r.left < c.left + pad - 1.5 || r.right > c.right - pad + 1.5)) { out.push(`chart label "${text(e)}" sticks out of "${text(head.querySelector("h2"))}"`); } }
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
  return [...new Set(out)];
}

const PAGES = [
  [student, { start: "/", join: "/join", home: "/home", trade: "/trade", investment: `/trade/AAPL`, activity: "/activity", ranks: "/ranks" }],
  [teacher, { "all-sections": "/teacher", section: `/teacher/sections/${section.id}`, students: `/teacher/sections/${section.id}?tab=students`, trades: `/teacher/sections/${section.id}?tab=trades`, "section-settings": `/teacher/sections/${section.id}?tab=settings`, student: `/teacher/students/${busy.id}`, settings: "/teacher/settings" }],
];
const inSpanish = [...student, { name: "opening-bell-lang", value: "es", url: base }];
PAGES.push([inSpanish, Object.fromEntries(Object.entries(PAGES[0][1]).map(([n, p]) => [`${n}-spanish`, p]))]);
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const problems = [];
await Promise.all(Object.entries(SIZES).flatMap(([size, viewport]) => PAGES.map(async ([cookies, pages]) => {
  const context = await browser.newContext({ viewport });
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${size}: the page crashed: ${e.message.slice(0, 120)}`));
  for (const [name, path] of Object.entries(pages)) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.querySelector("h1, h2") && !/Loading|Cargando/.test(document.body.innerText), null, { timeout: 30_000 }).catch(() => problems.push(`${size} ${name}: never finished loading`));
    await page.addStyleTag({ content: "nextjs-portal{display:none}" });
    await page.evaluate(() => document.fonts.ready);
    for (const p of await page.evaluate(measure)) problems.push(`${size} ${name}: ${p}`);
    await page.screenshot({ path: join(shots, `${size}-${name}.png`), fullPage: true });
  }
  await context.close();
})));
await browser.close();
console.log(problems.length ? `${problems.length} problems\n${problems.sort().join("\n")}` : "Everything lines up");
process.exit(problems.length ? 1 : 0);
