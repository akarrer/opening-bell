import type { ReactNode } from "react";
import Link from "next/link";
import { AssetBadge, Delta, LinkButton, Logo, TickerMark } from "@/components/ui";
import { CodeForm } from "@/components/ui/code-form";
import { BellTime, MarketNote } from "@/components/shared/market-time";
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

// These add up: $10,000 bought $2,880.00, $4,080.00 and $1,938.37 of them, and the $1,101.63 left is cash.
const EXAMPLE: { symbol: string; name: string; assetClass: AssetClass; value: number; change: number }[] = [
  { symbol: "NKE", name: "Nike", assetClass: "stock", value: 3120.4, change: 0.0835 },
  { symbol: "SPY", name: "S&P 500 ETF", assetClass: "etf", value: 4286.15, change: 0.0505 },
  { symbol: "BTC", name: "Bitcoin", assetClass: "crypto", value: 1904.62, change: -0.0174 },
];

/** What an account looks like. The numbers are made up, and it says so. */
function Example({ t }: { t: (phrase: Phrase) => string }) {
  const dollars = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return (
    <figure data-theme="light" className="w-full max-w-md rounded-card bg-surface p-6 text-ink shadow-raised max-lg:hidden">
      <figcaption className="flex items-baseline justify-between gap-4 text-sm text-ink-2"><span>{t("Total value")}</span><span>{t("Example account")}</span></figcaption>
      <p className="mt-1 font-num text-4xl font-semibold tracking-tight">$10,412.80</p>
      <p className="mt-1.5"><Delta value={0.0413} size="sm" /></p>
      <svg viewBox="0 0 360 96" className="chart-mark mt-5 w-full" aria-hidden="true" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d="M0 78 L24 74 L48 80 L72 66 L96 70 L120 56 L144 62 L168 48 L192 58 L216 42 L240 46 L264 30 L288 38 L312 22 L336 26 L360 12 V96 H0Z" fill="var(--accent-soft)" />
        <path d="M0 78 L24 74 L48 80 L72 66 L96 70 L120 56 L144 62 L168 48 L192 58 L216 42 L240 46 L264 30 L288 38 L312 22 L336 26 L360 12" stroke="var(--accent)" strokeWidth="2" />
      </svg>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {EXAMPLE.map((e) => (
          <li key={e.symbol} className="flex items-center gap-3 py-3 last:pb-0">
            <TickerMark symbol={e.symbol} assetClass={e.assetClass} size="sm" />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><AssetBadge assetClass={e.assetClass} className="flex" /></span>
            <span className="flex flex-col items-end"><span className="font-num">{dollars(e.value)}</span><Delta value={e.change} size="sm" /></span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

const isWords = (time: unknown): time is { words: Phrase } => typeof time === "object" && time !== null && "words" in time;

export default async function Home() {
  const lang = await currentLang();
  const t = (phrase: Phrase) => say(lang, phrase);
  return (
    <>
      <header className="on-board"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Logo />
        <div className="flex flex-wrap items-center gap-2"><LanguageButton /><LinkButton href="/login" variant="secondary" className="max-sm:hidden">{t("Teacher sign in")}</LinkButton></div>
      </div></header>
      <main>
        <section className="on-board -mt-px forced-colors:border-y">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-16 lg:pt-14 lg:pb-20">
            <div className="min-w-0">
              <MarketNote />
              <h1 className="mt-5 max-w-[18ch] font-display text-4xl leading-[1.1] font-bold tracking-tight sm:text-5xl">{t("Start with $10,000 of pretend money")}</h1>
              <p className="mt-4 mb-9 max-w-[46ch] text-lg leading-relaxed opacity-90">{t("Buy and sell real stocks, funds and crypto at real prices. See how your picks do next to your class.")}</p>
              <CodeForm />
            </div>
            <Example t={t} />
          </div>
        </section>
        <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <section aria-labelledby="day" className="min-w-0">
            <h2 id="day" className="font-display text-2xl font-semibold tracking-tight">{t("A day in the market")}</h2>
            <p className="mt-1.5 text-ink-2">{t("Monday to Friday, except holidays. All times are Mountain Time.")}</p>
            <dl className="mt-6 divide-y divide-line border-t border-line">
              {SCHEDULE.map((s) => (
                <div key={s.title} className="grid gap-x-6 py-4 sm:grid-cols-[6.5rem_1fr]">
                  <dt className="font-num text-lg font-semibold">{isWords(s.time) ? t(s.time.words) : s.time}</dt>
                  <dd><strong className="block text-lg font-semibold">{t(s.title)}</strong><span className="text-ink-2">{t(s.body)}</span></dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="kinds" className="min-w-0">
            <h2 id="kinds" className="font-display text-2xl font-semibold tracking-tight">{t("What you can trade")}</h2>
            <p className="mt-1.5 text-ink-2">{t("Your teacher picks which kinds your class can use.")}</p>
            <ul className="mt-6 divide-y divide-line border-t border-line">
              {KINDS.map((k) => (
                <li key={k.symbol} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-6 py-4 max-[18rem]:grid-cols-1 max-[18rem]:gap-y-2 sm:grid-cols-[6.5rem_1fr]">
                  <TickerMark symbol={k.symbol} assetClass={k.assetClass} className="mt-0.5" />
                  <div><AssetBadge assetClass={k.assetClass} className="!flex !text-lg font-semibold !text-ink" /><p className="text-ink-2">{t(k.body)}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-6xl px-4 text-ink-2 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line py-6">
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
