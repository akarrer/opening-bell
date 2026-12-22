"use client";
import { useId, useSyncExternalStore, type ReactNode } from "react";
import { Check } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import type { AccentId, Preferences, ThemeId } from "@/lib/types";
import { Segmented } from "../ui/fields";
import { cx } from "../ui/cx";
import { ACCENTS, getPreferences, getServerPreferences, resolveTheme, setPreferences, subscribe, THEMES } from "./store";

const THEME_TEXT: Record<Preferences["theme"], [Phrase, Phrase]> = {
  system: ["Match this device", "Light or dark, like your computer"],
  light: ["Light", "Good in a bright room"],
  dark: ["Dark", "Easy on the eyes"],
  midnight: ["Midnight", "Deep blue"],
  chalkboard: ["Chalkboard", "Green slate and chalk lines"],
  sunrise: ["Sunrise", "Warm and soft"],
  contrast: ["High contrast", "The easiest to read"],
};
const ACCENT_TEXT: Record<AccentId, Phrase> = { blue: "Blue", violet: "Violet", teal: "Teal", orange: "Orange", pink: "Pink" };

/** A tiny page drawn with the real tokens of that theme. */
function Preview({ theme, accent, half }: { theme: ThemeId; accent: AccentId; half?: boolean }) {
  return (
    <span data-theme={theme} data-accent={accent} aria-hidden="true" className="chart-mark flex min-w-0 flex-1 flex-col justify-between gap-1.5 bg-canvas p-2.5 text-ink">
      <span className="block rounded-card bg-surface p-2 [border:var(--card-border)]">
        <span className="flex items-baseline justify-between gap-1 pb-1 [border-bottom:var(--card-head)]">
          <span className="font-display text-xs leading-none font-bold">Aa</span>
          {!half && <span className="font-num text-sm leading-none font-bold">123</span>}
        </span>
        <svg viewBox="0 0 80 26" className="mt-1.5 block h-6 w-full" preserveAspectRatio="none" fill="none">
          <path d="M0 25.5H80" stroke="var(--line)" />
          <path d="M0 21 14 16 26 19 42 9 56 12 80 3" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-8 rounded-control bg-accent" />
        <span className="h-1 flex-1 bg-line-strong" />
      </span>
    </span>
  );
}

function Choice({ name, value, checked, onPick, className, children }: { name: string; value: string; checked: boolean; onPick(): void; className?: string; children: ReactNode }) {
  return (
    <label className={cx("relative block rounded-control has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent", className)}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onPick} className="absolute inset-0 z-10 size-full cursor-pointer opacity-0" />
      {children}
    </label>
  );
}

export function AppearancePicker({ className }: { className?: string }) {
  const { t } = useLang();
  const id = useId();
  const { theme, accent, density } = useSyncExternalStore(subscribe, getPreferences, getServerPreferences);
  const shown = useSyncExternalStore(subscribe, () => resolveTheme(getPreferences().theme), () => "light" as const);
  return (
    <div className={cx("flex flex-col gap-6", className)}>
      <fieldset>
        <legend className="mb-2 font-semibold">{t("Theme")}</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3">
          {(["system", ...THEMES] as const).map((one) => (
            <Choice key={one} name={`${id}-theme`} value={one} checked={theme === one} onPick={() => setPreferences({ theme: one })}>
              <span className={cx("flex h-29 overflow-hidden rounded-control border-2", theme === one ? "border-ink" : "border-line")}>
                {one === "system" ? <><Preview half theme="light" accent={accent} /><Preview half theme="dark" accent={accent} /></> : <Preview theme={one} accent={accent} />}
              </span>
              <span className="mt-1.5 flex items-start gap-1.5 leading-tight font-semibold">
                {theme === one && <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden="true" />}{t(THEME_TEXT[one][0])}
              </span>
              <span className="block text-sm leading-snug text-ink-2">{t(THEME_TEXT[one][1])}</span>
            </Choice>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">{t("Color")}</legend>
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => (
            <Choice key={a} name={`${id}-accent`} value={a} checked={accent === a} onPick={() => setPreferences({ accent: a })}>
              <span className={cx("flex min-h-11 items-center gap-2 rounded-control border-2 pr-3.5 pl-2 font-medium", accent === a ? "border-ink" : "border-line")}>
                <span data-theme={shown} data-accent={a} className="chart-mark grid size-7 place-items-center rounded-control bg-accent text-on-accent">
                  {accent === a && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
                </span>
                {t(ACCENT_TEXT[a])}
              </span>
            </Choice>
          ))}
        </div>
      </fieldset>
      <div>
        <p className="mb-2 font-semibold" aria-hidden="true">{t("Spacing")}</p>
        <Segmented label={t("Spacing")} value={density} onChange={(d) => setPreferences({ density: d })} options={[{ value: "comfortable", label: t("Roomy") }, { value: "compact", label: t("Tight") }]} />
      </div>
    </div>
  );
}
