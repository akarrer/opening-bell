import { ES } from "./es";
import { ES_INDUSTRIES, ES_MESSAGES } from "./es-server";

export type Lang = "en" | "es";
export const LANGS: Lang[] = ["en", "es"];
export const LANG_COOKIE = "opening-bell-lang";
export const isLang = (v: unknown): v is Lang => v === "en" || v === "es";

/** English text the app shows. It doubles as the key, so a phrase without Spanish doesn't compile. */
export type Phrase = keyof typeof ES;
export type Vars = Record<string, string | number>;

/** Some English words need two Spanish ones. "Filled|many" reads "Filled" in English. */
const template = (lang: Lang, phrase: Phrase): string => (lang === "es" ? ES[phrase] : phrase.replace(/\|\w+$/, ""));

export function say(lang: Lang, phrase: Phrase, vars: Vars = {}): string {
  return template(lang, phrase).replace(/\{(\w+)\}/g, (hole, name) => (name in vars ? String(vars[name]) : hole));
}
/** The same phrase cut at its holes, for filling them with more than text. */
export const pieces = (lang: Lang, phrase: Phrase) => template(lang, phrase).split(/(\{\w+\})/);

const known = new Map<string, string>(Object.entries({ ...ES_INDUSTRIES, ...ES, ...ES_MESSAGES }));
const patterns = Object.entries(ES_MESSAGES)
  .filter(([en]) => en.includes("{"))
  // The most specific pattern first, so "Owns part of {x}" wins over "Owns {x}".
  .sort(([a], [b]) => b.replace(/\{\w+\}/g, "").length - a.replace(/\{\w+\}/g, "").length)
  .map(([en, es]) => {
    const names = [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const source = en.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)");
    return { names, es, test: new RegExp(`^${source}$`, "s") };
  });

/** For text that arrives in English from the server: errors, order notes, sectors. Unknown text stays as it is. */
export function sayMessage(lang: Lang, text: string): string {
  if (lang === "en") return text;
  const exact = known.get(text);
  if (exact !== undefined) return exact;
  for (const { names, es, test } of patterns) {
    const found = text.match(test);
    if (found) return es.replace(/\{(\w+)\}/g, (_, name) => { const v = found[names.indexOf(name) + 1]; return known.get(v) ?? v; });
  }
  return text;
}

/** The first of our languages in a browser's Accept-Language list. */
export function fromHeader(header: string | null): Lang {
  const ranked = (header ?? "").split(",").map((part) => {
    const [tag, ...rest] = part.trim().split(";");
    const q = rest.map((r) => r.trim()).find((r) => r.startsWith("q="));
    return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) || 0 : 1 };
  }).filter((x) => isLang(x.lang) && x.q > 0).sort((a, b) => b.q - a.q);
  return (ranked[0]?.lang as Lang | undefined) ?? "en";
}
