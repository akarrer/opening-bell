"use client";

import { Languages } from "lucide-react";
import { setPreferences } from "@/components/theme/store";
import { Segmented } from "@/components/ui/fields";
import { notePick, useLang } from "@/lib/hooks/lang";
import type { Lang } from "@/lib/i18n";

// Each language is written in itself, so people can find theirs.
const NAME: Record<Lang, string> = { en: "English", es: "Español" };

function usePick() {
  const { show } = useLang();
  return (lang: Lang) => {
    notePick();
    show(lang);
    setPreferences({ language: lang }); // Goes to the account too, when signed in.
  };
}

/** One button that names the other language. For page headers. */
export function LanguageButton({ className = "" }: { className?: string }) {
  const { lang } = useLang();
  const pick = usePick();
  const other: Lang = lang === "en" ? "es" : "en";
  return (
    <button
      type="button" lang={other} onClick={() => pick(other)}
      className={`inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-3 font-medium text-ink hover:bg-sunken ${className}`}
    >
      <Languages size={18} aria-hidden />{NAME[other]}
    </button>
  );
}

export function LanguagePicker() {
  const { lang, t } = useLang();
  const pick = usePick();
  return (
    <Segmented<Lang> label={t("Language")} value={lang} onChange={pick} options={[{ value: "en", label: NAME.en }, { value: "es", label: NAME.es }]} />
  );
}
