import type { ReactNode } from "react";
import Link from "next/link";
import { AssetBadge, LinkButton, Logo, TickerMark } from "@/components/ui";
import { CodeForm } from "@/components/ui/code-form";
import { BellTime, MarketBoard } from "@/components/shared/market-time";
import { LanguageButton } from "@/components/shared/language";
import { say, type Phrase } from "@/lib/i18n";
import { currentLang } from "@/lib/server/lang";
import type { AssetClass } from "@/lib/types";

const SCHEDULE: { time: ReactNode | { words: Phrase }; title: Phrase; body: Phrase }[] = [
  { time: <BellTime at="opens" />, title: "The opening bell", body: "The market opens. Orders go through right away at the latest price." },
  { time: <BellTime at="closes" />, title: "The closing bell", body: "The market closes. Orders you place now wait until it opens again." },
  { time: { words: "Evening" }, title: "Funds get a price", body: "Mutual funds have one price a day. Fund orders wait for it." },
  { time: { words: "Any time" }, title: "Crypto stays open", body: "You can trade coins at night and on weekends." },
];
const KINDS: { symbol: string; assetClass: AssetClass; body: Phrase }[] = [
  { symbol: "AAPL", assetClass: "stock", body: "A small piece of one company." },
  { symbol: "SPY", assetClass: "etf", body: "Many stocks in one basket. It trades all day." },
  { symbol: "VFIAX", assetClass: "fund", body: "A basket with one price a day." },
  { symbol: "BTC", assetClass: "crypto", body: "Digital coins. Prices can jump a lot." },
];

const isWords = (time: unknown): time is { words: Phrase } => typeof time === "object" && time !== null && "words" in time;

export default async function Home() {
  const lang = await currentLang();
  const t = (phrase: Phrase) => say(lang, phrase);
  return (
    <>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Logo />
        <div className="flex flex-wrap items-center gap-2"><LanguageButton /><LinkButton href="/login" variant="secondary">{t("Teacher sign in")}</LinkButton></div>
      </header>
      <main>
        <section className="bg-board text-board-ink forced-colors:border-y">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-10 px-4 py-10 md:flex-row md:items-center sm:px-6 lg:py-12">
            <div className="min-w-0">
              <h1 className="max-w-[16ch] font-display text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">{t("Start with $10,000 of pretend money")}</h1>
              <p className="mt-4 mb-8 max-w-[44ch] text-lg">{t("Buy and sell real stocks, funds and crypto at real prices. See how your picks do next to your class.")}</p>
              <CodeForm />
            </div>
            <MarketBoard />
          </div>
        </section>
        <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.25fr_1fr]">
          <section aria-labelledby="day">
            <h2 id="day" className="font-display text-2xl font-bold">{t("A day in the market")}</h2>
            <p className="mt-1 text-ink-2">{t("Monday to Friday, except holidays. Times are for where you are.")}</p>
            <dl className="mt-5 border-t-2 border-ink">
              {SCHEDULE.map((s) => (
                <div key={s.title} className="grid gap-x-6 border-b border-line-strong py-3.5 sm:grid-cols-[9rem_1fr]">
                  <dt className="font-num text-2xl leading-snug font-bold">{isWords(s.time) ? t(s.time.words) : s.time}</dt>
                  <dd><strong className="font-semibold">{t(s.title)}.</strong> <span className="text-ink-2">{t(s.body)}</span></dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="kinds">
            <h2 id="kinds" className="font-display text-2xl font-bold">{t("What you can trade")}</h2>
            <p className="mt-1 text-ink-2">{t("Your teacher picks which kinds your class can use.")}</p>
            <ul className="mt-5 border-t-2 border-ink">
              {KINDS.map((k) => (
                <li key={k.symbol} className="flex items-center gap-4 border-b border-line-strong py-3.5">
                  <TickerMark symbol={k.symbol} assetClass={k.assetClass} />
                  <div><AssetBadge assetClass={k.assetClass} className="border-0 pl-0 text-base font-semibold text-ink" /><p className="text-ink-2">{t(k.body)}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-6xl px-4 text-ink-2 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line-strong py-6">
        <p className="max-w-prose">{t("No real money is used. Your teacher can see your trades. Classmates see a nickname, not your name.")}</p>
          <nav aria-label={t("More")} className="flex gap-6">
            <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">{t("Privacy")}</Link>
            <Link href="/login" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">{t("For teachers")}</Link>
          </nav>
          </div>
      </footer>
    </>
  );
}
