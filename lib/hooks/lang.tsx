"use client";

import { createContext, Fragment, useContext, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isLang, LANG_COOKIE, pieces, say, sayMessage, type Lang, type Phrase, type Vars } from "@/lib/i18n";

const YEAR = 31_536_000;
const writeCookie = (value: string, seconds: number) => {
  document.cookie = `${LANG_COOKIE}=${value}; path=/; max-age=${seconds}; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
};
/** The language picked on this device, if any. Not what the browser asks for. */
export function pickedLang(): Lang | null {
  const value = document.cookie.split("; ").find((c) => c.startsWith(`${LANG_COOKIE}=`))?.split("=")[1];
  return isLang(value) ? value : null;
}
/** At sign-out, so the next person on a shared Chromebook starts fresh. The account remembers the choice. */
export const forgetLang = () => writeCookie("", 0);

let justPicked = false;
/** True if the person used the switch since the page loaded, maybe before signing in. */
export const pickedThisVisit = () => justPicked;
export const notePick = () => { justPicked = true; };

interface LangValue {
  lang: Lang;
  t(phrase: Phrase, vars?: Vars): string;
  /** Like `t`, with elements in the holes. */
  tx(phrase: Phrase, vars: Record<string, ReactNode>): ReactNode;
  /** For text the server sent in English. */
  tm(text: string): string;
  show(lang: Lang): void;
}
const make = (lang: Lang, show: LangValue["show"]): LangValue => ({
  lang, show,
  t: (phrase, vars) => say(lang, phrase, vars),
  tx: (phrase, vars) => pieces(lang, phrase).map((part, i) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    return <Fragment key={i}>{name && name in vars ? vars[name] : part}</Fragment>;
  }),
  tm: (text) => sayMessage(lang, text),
});
const ENGLISH = make("en", () => {});
const LangContext = createContext<LangValue>(ENGLISH);
export const useLang = () => useContext(LangContext);

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLang] = useState(initial);
  const value = useMemo(() => make(lang, (next) => {
    writeCookie(next, YEAR);
    document.documentElement.setAttribute("lang", next);
    setLang(next);
    router.refresh(); // Page titles and the start page are written by the server.
  }), [lang, router]);
  return <LangContext value={value}>{children}</LangContext>;
}

/** Teacher pages are written in English only, whatever this device is set to. */
export function EnglishOnly({ children }: { children: ReactNode }) {
  return <LangContext value={ENGLISH}><div lang="en" className="contents">{children}</div></LangContext>;
}
