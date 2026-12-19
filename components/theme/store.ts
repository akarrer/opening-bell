import { api } from "@/lib/api";
import { DEFAULT_PREFERENCES, type AccentId, type Density, type Preferences, type ThemeId } from "@/lib/types";

// Only looks are kept on the device (never names or account data), so the next page load has no flash.
const KEY = "opening-bell-look";
export const THEMES: ThemeId[] = ["light", "dark", "midnight", "chalkboard", "sunrise", "contrast"];
export const ACCENTS: AccentId[] = ["blue", "violet", "teal", "orange", "pink"];
const DENSITIES: Density[] = ["comfortable", "compact"];

/** Runs in <head> before the first paint. Must match `applyLook` below. */
export const PREPAINT = `(function(){var h=document.documentElement,p={};try{p=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}))||{}}catch(e){}
var T=${JSON.stringify(THEMES)},t=p.theme;if(T.indexOf(t)<0){t=matchMedia("(prefers-contrast: more)").matches?"contrast":matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}
h.setAttribute("data-theme",t);h.setAttribute("data-accent",${JSON.stringify(ACCENTS)}.indexOf(p.accent)<0?"blue":p.accent);h.setAttribute("data-density",p.density==="compact"?"compact":"comfortable")})()`;

function readLook(): Partial<Preferences> {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Preferences> | null;
    return {
      ...(p?.theme && (p.theme === "system" || THEMES.includes(p.theme)) && { theme: p.theme }),
      ...(p?.accent && ACCENTS.includes(p.accent) && { accent: p.accent }),
      ...(p?.density && DENSITIES.includes(p.density) && { density: p.density }),
    };
  } catch {
    return {}; // Storage is blocked or damaged: use the defaults.
  }
}

let state: Preferences | null = null;
let signedIn = false;
const listeners = new Set<() => void>();

export const getPreferences = (): Preferences => (state ??= { ...DEFAULT_PREFERENCES, ...readLook() });
export const getServerPreferences = () => DEFAULT_PREFERENCES;
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function resolveTheme(theme: Preferences["theme"]): ThemeId {
  if (theme !== "system") return theme;
  if (matchMedia("(prefers-contrast: more)").matches) return "contrast";
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export function applyLook() {
  const { theme, accent, density } = getPreferences();
  const root = document.documentElement;
  root.setAttribute("data-theme", resolveTheme(theme));
  root.setAttribute("data-accent", accent);
  root.setAttribute("data-density", density);
}
function commit(next: Preferences) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify({ theme: next.theme, accent: next.accent, density: next.density }));
  } catch { /* Storage is blocked: the choice still holds until the page closes. */ }
  applyLook();
  listeners.forEach((fn) => fn());
}
/** Another tab changed the look. */
export function syncFromStorage(e: StorageEvent) {
  if (e.key !== KEY) return;
  state = { ...getPreferences(), ...readLook() };
  applyLook();
  listeners.forEach((fn) => fn());
}

// Saves go one at a time with the newest values merged, so a slow request can't undo a later choice.
let unsaved: Partial<Preferences> = {};
let saving = false;
async function flush() {
  if (saving) return;
  saving = true;
  try {
    while (Object.keys(unsaved).length) {
      const patch = unsaved;
      unsaved = {};
      await api.savePreferences(patch);
    }
  } catch { /* The look is already applied and kept on this device. The next change tries again. */ }
  saving = false;
}

export function setPreferences(p: Partial<Preferences>, opts?: { persist?: boolean }) {
  commit({ ...getPreferences(), ...p });
  if (opts?.persist === false || !signedIn) return;
  unsaved = { ...unsaved, ...p };
  void flush();
}
export function hydrate(p: Preferences) {
  signedIn = true;
  commit(p);
}
