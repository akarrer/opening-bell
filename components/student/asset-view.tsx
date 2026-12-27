"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Star } from "lucide-react";
import { Alert, AssetBadge, Button, Delta, LinkButton, Segmented, TickerMark, useToast, Skeleton } from "@/components/ui";
import { LineChart } from "@/components/charts";
import { api } from "@/lib/api";
import type { AssetDetail, Range } from "@/lib/types";
import { clockTime, dateShort, dateTime, money, monthYear, price, share, wentWords, newSince } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { toApiError } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { usePortfolio } from "@/lib/hooks/student";
import { ResourceView } from "@/components/shared/feedback";
import { Define } from "@/components/shared/define";
import { useAnnounce } from "@/components/shared/shell";
import { shares } from "@/components/shared/portfolio-parts";
import { exchangeName, plainName, sectorName, shortName } from "@/components/shared/text";
import { OrderTicket } from "./order-ticket";
import { WHAT_IS } from "./trade-view";

const RANGE_WORDS: Record<Range, Phrase> = {
  "1D": "today", "1W": "over the past week", "1M": "over the past month",
  "3M": "over the past 3 months", "1Y": "over the past year", "5Y": "over the past 5 years",
};
const RANGE_LABEL: Record<Range, Phrase> = { "1D": "1 day", "1W": "1 week", "1M": "1 month", "3M": "3 months", "1Y": "1 year", "5Y": "5 years" };
const RANGES = Object.keys(RANGE_LABEL) as Range[];
// "1.2B" means a billion in English, which Spanish calls "mil millones".
const compact = { en: new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }), es: new Intl.NumberFormat("es-US", { notation: "compact", maximumFractionDigits: 1 }) };
const STALE_MS = 20 * 60_000;

export function AssetView({ symbol }: { symbol: string }) {
  const { t } = useLang();
  const [range, setRange] = useState<Range>("1M");
  const asset = useResource(`asset:${symbol}:${range}`, (signal) => api.asset(symbol, range, signal), { refreshMs: 30_000, keepPrevious: true });

  if (asset.error?.status === 404) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">{t("We can't find {symbol}", { symbol })}</h1>
        <p className="mt-2 text-ink-2">{t("Check the symbol, or search by company name.")}</p>
        <div className="mt-6"><LinkButton href="/trade">{t("Search again")}</LinkButton></div>
      </div>
    );
  }
  return (
    <>
      <Link href="/trade" className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={16} aria-hidden /> {t("Back to search")}
      </Link>
      <ResourceView resource={asset} what={symbol} skeleton={<AssetSkeleton />}>
        {(detail) => (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="contents lg:block lg:min-w-0">
              <div className="min-w-0">
                <Headline detail={detail} updatedAt={asset.updatedAt} />
                <PriceChart detail={detail} range={range} onRange={setRange} switching={asset.switching} />
              </div>
              {/* On phones the order form comes right after the chart, before the background facts. */}
              <div className="order-last min-w-0">
                <Position symbol={detail.quote.symbol} />
                <KeyFacts detail={detail} />
              </div>
            </div>
            <div className="min-w-0 lg:sticky lg:top-20 lg:-mt-12 print:hidden"><OrderTicket quote={detail.quote} /></div>
          </div>
        )}
      </ResourceView>
    </>
  );
}

function Headline({ detail, updatedAt }: { detail: AssetDetail; updatedAt: number }) {
  const { lang, t } = useLang();
  const { quote } = detail;
  const exchange = exchangeName(quote);
  const day = dateShort(quote.asOf, lang);
  // A long fund name gets its own row on a phone, instead of a tall, narrow column beside the button. So does any name on the smallest phones or when the text is very large.
  const long = plainName(quote).length > 22;
  const stale = quote.marketOpen && quote.assetClass !== "fund" && updatedAt - Date.parse(quote.asOf) > STALE_MS;
  return (
    <header>
      <div className={`flex items-start gap-x-4 gap-y-3 ${long ? "max-sm:flex-wrap max-sm:justify-between" : "max-[22.4rem]:flex-wrap max-[22.4rem]:justify-between"}`}>
        <TickerMark symbol={quote.symbol} assetClass={quote.assetClass} size="lg" />
        <div className={`min-w-0 flex-1 ${long ? "max-sm:order-last max-sm:basis-full" : "max-[22.4rem]:order-last max-[22.4rem]:basis-full"}`}>
          <h1 className="font-display text-2xl font-semibold leading-tight text-ink">{plainName(quote)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-2"><AssetBadge assetClass={quote.assetClass} className="font-medium text-ink" />{/* The tile beside this already shows the symbol, so only a screen reader needs it here. */}
            <span className="sr-only">{quote.symbol}</span>{exchange && <><span aria-hidden="true" className="max-sm:hidden">·</span><span className="max-sm:sr-only">{exchange}</span></>}</p>
        </div>
        <WatchButton detail={detail} />
      </div>
      <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-num text-4xl font-semibold text-ink sm:text-5xl">{price(quote.price)}</span>
        {!quote.gone && <span className="flex items-baseline gap-2"><Delta value={quote.changePct} /><span className="text-ink-2">{day === dateShort(new Date(updatedAt).toISOString(), lang) ? t("today") : t("on {date}", { date: day })}</span></span>}
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {t(quote.gone ? "No longer trades." : quote.assetClass === "fund" ? "One price a day." : quote.marketOpen ? "Market open." : "Market closed.")} {t("Price from {when}.", { when: dateTime(quote.asOf, lang) })}
        {quote.nativeCurrency !== "USD" && ` ${t("Shown in U.S. dollars.")}`}
      </p>
      {stale && (
        <div className="mt-3"><Alert tone="warning">{t("This price is older than usual. Your order fills at the newest price we can get.")}</Alert></div>
      )}
      <a href="#ticket" className="mt-4 flex min-h-11 items-center justify-center rounded-control border border-edge bg-surface px-4 font-semibold text-ink lg:hidden print:hidden">{t("Go to the order form")}</a>
    </header>
  );
}

function WatchButton({ detail }: { detail: AssetDetail }) {
  const { quote } = detail;
  const watchlist = useResource("watchlist", api.watchlist);
  const toast = useToast();
  const announce = useAnnounce();
  const { t, tm } = useLang();
  const [busy, setBusy] = useState(false);
  // Holds its place while it loads, so nothing beside it jumps.
  if (!watchlist.data) return <Button variant="secondary" disabled aria-hidden className="invisible" icon={<Star size={16} aria-hidden />}>{t("Watch")}</Button>;
  const watching = watchlist.data.some((q) => q.symbol === quote.symbol);
  const toggle = async () => {
    setBusy(true);
    try {
      await (watching ? api.unwatch(quote.symbol) : api.watch(quote.symbol));
      watchlist.setData((list) => (watching ? list.filter((q) => q.symbol !== quote.symbol) : [...list, quote]));
      announce(t(watching ? "Stopped watching {name}" : "Watching {name}", { name: shortName(quote) }));
    } catch (e) {
      toast({ tone: "danger", title: t("Your watchlist didn't change"), body: tm(toApiError(e).message) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="secondary" loading={busy} onClick={toggle} aria-label={t(watching ? "Stop watching {name}" : "Watch {name}", { name: shortName(quote) })}
      icon={<Star size={16} aria-hidden fill={watching ? "currentColor" : "none"} />}
    >
      {t(watching ? "Watching" : "Watch")}
    </Button>
  );
}

function PriceChart({ detail, range, onRange, switching }: {
  detail: AssetDetail; range: Range; onRange: (r: Range) => void; switching: boolean;
}) {
  const { lang, t, tx } = useLang();
  const { points, quote } = detail;
  const period = t(RANGE_WORDS[detail.range]);
  // A coin's day ends at midnight UTC, which is the afternoon before in Denver. Use the day it ended, and today for the newest price.
  const dayOf = (iso: string) => (quote.assetClass !== "crypto" || !iso.includes("T00:00:00") ? iso : iso === points[points.length - 1].t ? quote.asOf : iso.slice(0, 10));
  const inDay = (iso: string) => dateShort(dayOf(iso), lang), inYears = (iso: string) => monthYear(iso, lang);
  const since = newSince(detail.range, points);
  const change = !quote.gone && points.length > 1 && points[0].price > 0 ? points[points.length - 1].price / points[0].price - 1 : null;
  return (
    <section aria-labelledby="price-chart" className="mt-6 rounded-card bg-surface p-card shadow-card [border:var(--card-border)]" aria-busy={switching}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="price-chart" className="text-pretty text-ink-2">
          {change === null ? t("Price over time") : tx("The price {went} {period}.", { went: <span className="font-medium text-ink">{wentWords(change, lang)}</span>, period: since ? t("since it started trading on {date}", { date: dateShort(since, lang) }) : period })}
        </h2>
        <Segmented<Range> size="sm" className="max-sm:grid max-sm:w-full max-sm:grid-cols-3" label={t("How far back to look")} value={range} onChange={onRange} options={RANGES.map((r) => ({ value: r, label: t(RANGE_LABEL[r]) }))} />
      </div>
      <div className={switching ? "opacity-60" : undefined}>
        <LineChart
          height={280} yFormat={price} xFormat={detail.range === "1D" ? clockTime : detail.range === "5Y" ? inYears : inDay}
          ariaLabel={t("{name} price {period}", { name: quote.name, period })}
          series={[{ id: "price", label: quote.symbol, color: "accent", points: points.map((p) => ({ x: p.t, y: p.price })) }]}
        />
      </div>
    </section>
  );
}

function Position({ symbol }: { symbol: string }) {
  const { lang, t, tx } = useLang();
  const { data } = usePortfolio();
  const holding = data?.holdings.find((h) => h.symbol === symbol);
  const waiting = data?.pendingOrders.filter((o) => o.symbol === symbol).length ?? 0;
  if (!holding && !waiting) return null;
  return (
    <section aria-labelledby="position" className="rounded-card bg-surface p-card shadow-card [border:var(--card-border)] lg:mt-gap">
      <h2 id="position" className="mb-1 font-semibold text-ink">{t("What you own")}</h2>
      {holding ? (
        <>
          <p className="text-ink-2">
            {tx("{shares}, worth {value}. That's {share} of your account.", {
              shares: shares(holding.quantity, holding.assetClass, lang), share: share(holding.weight),
              value: <span className="font-num font-medium text-ink">{money(holding.valueCents)}</span>,
            })}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-ink-2">{t("Total gain or loss")} <Delta value={holding.gainCents} format="cents" size="sm" /></p>
        </>
      ) : <p className="text-ink-2">{t("None yet.")}</p>}
      {waiting > 0 && (
        <p className="mt-1 text-ink-2">
          {waiting === 1 ? t("1 order is waiting to fill.") : t("{n} orders are waiting to fill.", { n: waiting })} <Link href="/activity" className="text-accent underline">{t("See Activity")}</Link>
        </p>
      )}
    </section>
  );
}

function KeyFacts({ detail }: { detail: AssetDetail }) {
  const { lang, t, tm } = useLang();
  const { quote, dayLow, dayHigh, yearLow, yearHigh, volume, sector, industry } = detail;
  const facts: { term: string; meaning: string; value: string }[] = [];
  if (dayLow !== null && dayHigh !== null) facts.push({ term: t("Day's range"), meaning: t("The lowest and highest price on the latest trading day."), value: t("{low} to {high}", { low: price(dayLow), high: price(dayHigh) }) });
  if (volume) facts.push({ term: t("Volume"), meaning: t("How much of this was traded by everyone on the latest trading day."), value: compact[lang].format(volume) });
  if (sector) facts.push({ term: t("Sector"), meaning: t("The part of the economy this company works in."), value: tm(sectorName(sector)) });
  if (industry) facts.push({ term: t("Industry"), meaning: t("The kind of business it is, inside its sector."), value: tm(industry) });
  return (
    <section aria-labelledby="facts" className="mt-gap rounded-card bg-surface p-card shadow-card [border:var(--card-border)]">
      <h2 id="facts" className="mb-2 font-display text-lg font-semibold text-ink">{t("About {name}", { name: shortName(quote) })}</h2>
      <p className="mb-5 max-w-prose text-ink-2">{t(WHAT_IS[quote.assetClass])}</p>
      {yearLow !== null && yearHigh !== null && yearHigh > yearLow && (
        <YearRange low={yearLow} high={yearHigh} now={quote.price} />
      )}
      {facts.length > 0 && (
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.term} className="flex items-baseline justify-between gap-x-4 max-[18rem]:flex-wrap border-t border-line py-2.5">
              <dt className="shrink-0 text-ink-2"><Define term={f.term}>{f.meaning}</Define></dt>
              <dd className="text-right font-num text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function YearRange({ low, high, now }: { low: number; high: number; now: number }) {
  const { t } = useLang();
  const spot = Math.min(1, Math.max(0, (now - low) / (high - low)));
  return (
    <div className="mb-5">
      <div className="mb-2 text-ink-2">
        <Define term={t("Lowest and highest this year")}>{t("The lowest and highest price over the past 12 months. The dot shows where the price is now.")}</Define>
      </div>
      <div className="chart-mark relative h-2 rounded-full bg-sunken" aria-hidden>
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 chart-mark rounded-full border-2 border-surface bg-accent" style={{ left: `${spot * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between font-num text-sm text-ink">
        <span><span className="font-sans text-ink-2">{t("Lowest")} </span>{price(low)}</span>
        <span><span className="font-sans text-ink-2">{t("Highest")} </span>{price(high)}</span>
      </div>
    </div>
  );
}

/** The same shape as the page, so nothing jumps when the price arrives. */
function AssetSkeleton() {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div>
        <Skeleton className="h-14 w-72 max-w-full" />
        <Skeleton className="mt-5 h-16 w-56 max-w-full" />
        <Skeleton className="mt-6 h-96" />
      </div>
      <Skeleton className="h-150 short:h-136 max-lg:hidden lg:-mt-12" />
    </div>
  );
}
