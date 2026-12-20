import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { fromHeader, isLang, LANG_COOKIE, say, type Lang, type Phrase } from "@/lib/i18n";

/** What this person picked, or what their browser asks for. */
export async function currentLang(): Promise<Lang> {
  const picked = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(picked) ? picked : fromHeader((await headers()).get("accept-language"));
}
export const titled = async (phrase: Phrase): Promise<Metadata> => ({ title: say(await currentLang(), phrase) });
