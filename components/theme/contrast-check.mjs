// Reads the shipped tokens in app/globals.css and checks every theme x accent pair.
// Run: node components/theme/contrast-check.mjs
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const THEMES = ["light", "dark", "midnight", "chalkboard", "sunrise", "contrast"];
const ACCENTS = ["blue", "violet", "teal", "orange", "pink"];

function tokens(theme, accent) {
  const vars = {};
  const wanted = new Set([`[data-theme="${theme}"]`, `[data-theme="${theme}"][data-accent="${accent}"]`, "[data-theme]"]);
  // Generic first, then by specificity, which is how the cascade resolves it.
  const rules = [...css.split("@media (forced-colors")[0].matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ sels: m[1].split(",").map((s) => s.trim()), body: m[2] }));
  for (const exact of [false, true])
    for (const r of rules) {
      const hit = r.sels.filter((s) => wanted.has(s));
      if (!hit.length || hit.some((s) => s.includes("accent")) !== exact) continue;
      for (const d of r.body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\b\s*;/gi)) vars[d[1]] = d[2];
    }
  return vars;
}
const rgb = (h) => (h.length === 4 ? [...h.slice(1)].map((c) => c + c) : h.slice(1).match(/../g)).map((x) => {
  const c = parseInt(x, 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const mix = (a, b, p) => { const x = (h) => (h.length === 4 ? [...h.slice(1)].map((c) => c + c) : h.slice(1).match(/../g)).map((c) => parseInt(c, 16)); const [m, n] = [x(a), x(b)]; return `#${m.map((c, i) => Math.round(c * p + n[i] * (1 - p)).toString(16).padStart(2, "0")).join("")}`; };
const lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Machado et al. 2009, severity 1.0
const SIM = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const cvd = (a, b, M) => {
  const f = (h) => { const v = rgb(h); return oklab(M.map((row) => Math.max(0, row.reduce((t, k, i) => t + k * v[i], 0)))); };
  const [x, y] = [f(a), f(b)];
  return 100 * Math.hypot(...x.map((v, i) => v - y[i]));
};

let checked = 0, failed = 0;
const summary = [];
for (const theme of THEMES) {
  const floor = theme === "contrast" ? 7 : 4.5;
  let worst = { r: 99 };
  for (const accent of ACCENTS) {
    const v = tokens(theme, accent);
    const pairs = [];
    const bases = ["canvas", "surface", "raised", "sunken"];
    for (const t of ["ink", "ink-2", "ink-3", "accent", "gain", "loss", "warn"]) for (const b of bases) pairs.push([t, b, floor]);
    for (const s of ["accent", "gain", "loss", "warn"]) pairs.push([s, `${s}-soft`, floor], ["ink", `${s}-soft`, floor], ["ink-2", `${s}-soft`, floor]);
    pairs.push(["on-accent", "accent", floor], ["surface", "loss", floor], ["board-ink", "board", 7]);
    for (const b of bases) pairs.push(["line-strong", b, 3]);
    for (const [f, b, min] of pairs) {
      if (!v[f] || !v[b]) throw new Error(`missing token ${f} or ${b} in ${theme}`);
      const r = ratio(v[f], v[b]);
      checked++;
      if (min === floor && r < worst.r) worst = { r, f, b, accent };
      if (r < min) { failed++; console.log(`FAIL ${theme}/${accent} ${f} on ${b}: ${r.toFixed(2)} < ${min}`); }
    }
  }
  const v = tokens(theme, "blue");
  // Inside .on-board: these shares of board-ink over the board, then two fixed colors, as in globals.css.
  const block = css.match(/\.on-board \{([^}]*)\}/)[1];
  const on = { board: v.board, ink: v["board-ink"] };
  for (const m of block.matchAll(/--([\w-]+): color-mix\(in srgb, var\(--board-ink\) (\d+)%, var\(--board\)\)/g)) on[m[1]] = mix(v["board-ink"], v.board, m[2] / 100);
  for (const m of block.matchAll(/--(gain|loss): (#[0-9a-f]{6})/g)) on[m[1]] = m[2];
  for (const b of ["board", "raised", "sunken", "accent-soft"]) for (const [f, min] of [["ink", floor], ["ink-2", floor], ["ink-3", floor], ["gain", floor], ["loss", floor], ["line-strong", 3]]) {
    const r = ratio(on[f], on[b]);
    checked++;
    if (!(r >= min)) { failed++; console.log(`FAIL ${theme} on the board: ${f} on ${b}: ${r.toFixed(2)} < ${min}`); }
  }
  const d = Math.min(cvd(v.gain, v.loss, SIM.protan), cvd(v.gain, v.loss, SIM.deutan));
  if (d < 8) { failed++; console.log(`FAIL ${theme} gain vs loss for color-blind readers: ${d.toFixed(1)} < 8`); }
  summary.push({ theme, "lowest text contrast": worst.r.toFixed(2), pair: `${worst.f} on ${worst.b}`, "gain/loss color-blind dE": d.toFixed(1) });
}
console.table(summary);
console.log(`${checked} pairs checked, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
