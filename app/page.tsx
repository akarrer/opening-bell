import Link from "next/link";
import { AssetBadge, LinkButton, Logo, TickerMark } from "@/components/ui";
import { CodeForm } from "@/components/ui/code-form";
import type { AssetClass } from "@/lib/types";

const SCHEDULE: { time: string; title: string; body: string }[] = [
  { time: "9:30 a.m.", title: "The opening bell", body: "The market opens. Orders go through right away at the latest price." },
  { time: "4:00 p.m.", title: "The closing bell", body: "The market closes. Orders you place now wait until it opens again." },
  { time: "Evening", title: "Funds get a price", body: "Mutual funds have one price a day. Fund orders wait for it." },
  { time: "Any time", title: "Crypto stays open", body: "You can trade coins at night and on weekends." },
];
const KINDS: { symbol: string; assetClass: AssetClass; body: string }[] = [
  { symbol: "AAPL", assetClass: "stock", body: "A small piece of one company." },
  { symbol: "SPY", assetClass: "etf", body: "Many stocks in one basket. It trades all day." },
  { symbol: "VFIAX", assetClass: "fund", body: "A basket with one price a day." },
  { symbol: "BTC", assetClass: "crypto", body: "Digital coins. Prices can jump a lot." },
];

/** The hall clock at 9:30, when the bell rings in New York. */
function HallClock() {
  return (
    <figure className="hidden shrink-0 flex-col items-center gap-4 md:flex">
      <svg viewBox="0 0 320 320" className="w-60 text-board-ink lg:w-80" role="img" aria-label="A round school clock that shows 9:30">
        <circle cx="160" cy="160" r="152" fill="none" stroke="currentColor" strokeWidth="10" />
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} x1="160" x2="160" y1="20" y2={i % 5 ? 27 : 36} stroke="currentColor" strokeWidth={i % 5 ? 2 : 5} transform={`rotate(${i * 6} 160 160)`} />
        ))}
        {Array.from({ length: 12 }, (_, i) => {
          const a = ((i + 1) * Math.PI) / 6;
          return <text key={i} x={(160 + 104 * Math.sin(a)).toFixed(1)} y={(160 - 104 * Math.cos(a) + 13).toFixed(1)} textAnchor="middle" fontSize="36" fontWeight="700" fill="currentColor" className="font-num">{i + 1}</text>;
        })}
        <path d="M160 160V240" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        <path d="M160 160V96" stroke="currentColor" strokeWidth="13" strokeLinecap="round" transform="rotate(285 160 160)" />
        <circle cx="160" cy="160" r="12" fill="currentColor" />
      </svg>
      <figcaption className="text-board-ink">9:30 a.m. in New York. The market opens.</figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Logo />
        <LinkButton href="/login" variant="secondary">Teacher sign in</LinkButton>
      </header>
      <main>
        <section className="bg-board text-board-ink forced-colors:border-y">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-10 px-4 py-10 sm:px-6 lg:py-12">
            <div className="min-w-0">
              <h1 className="max-w-[15ch] font-display text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">Start with $10,000 of pretend money</h1>
              <p className="mt-4 mb-8 max-w-[44ch] text-lg">Buy and sell real stocks, funds and crypto at real prices. See how your picks do next to your class.</p>
              <CodeForm />
            </div>
            <HallClock />
          </div>
        </section>
        <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.25fr_1fr]">
          <section aria-labelledby="day">
            <h2 id="day" className="font-display text-2xl font-bold">A day in the market</h2>
            <p className="mt-1 text-ink-2">Times are New York time, Monday to Friday.</p>
            <dl className="mt-5 border-t-2 border-ink">
              {SCHEDULE.map((s) => (
                <div key={s.time} className="grid gap-x-6 border-b border-line-strong py-3.5 sm:grid-cols-[9rem_1fr]">
                  <dt className="font-num text-2xl leading-snug font-bold">{s.time}</dt>
                  <dd><strong className="font-semibold">{s.title}.</strong> <span className="text-ink-2">{s.body}</span></dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="kinds">
            <h2 id="kinds" className="font-display text-2xl font-bold">What you can trade</h2>
            <p className="mt-1 text-ink-2">Your teacher picks which kinds your class can use.</p>
            <ul className="mt-5 border-t-2 border-ink">
              {KINDS.map((k) => (
                <li key={k.symbol} className="flex items-center gap-4 border-b border-line-strong py-3.5">
                  <TickerMark symbol={k.symbol} assetClass={k.assetClass} />
                  <div><AssetBadge assetClass={k.assetClass} className="border-0 pl-0 text-base font-semibold text-ink" /><p className="text-ink-2">{k.body}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line-strong px-4 py-6 text-ink-2 sm:px-6">
        <p className="max-w-prose">No real money is used. Your teacher can see your trades. Classmates see a nickname, not your name.</p>
        <nav aria-label="More" className="flex gap-6">
          <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">Privacy</Link>
          <Link href="/login" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">For teachers</Link>
        </nav>
      </footer>
    </>
  );
}
