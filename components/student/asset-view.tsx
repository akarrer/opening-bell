"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Star } from "lucide-react";
import { Alert, AssetBadge, Button, Delta, LinkButton, Segmented, TickerMark, useToast } from "@/components/ui";
import { LineChart } from "@/components/charts";
import { api } from "@/lib/api";
import type { AssetDetail, Range } from "@/lib/types";
import { dateShort, dateTime, money, price, share, wentWords } from "@/lib/format";
import { toApiError } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { usePortfolio } from "@/lib/hooks/student";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { Define } from "@/components/shared/define";
import { useAnnounce } from "@/components/shared/shell";
import { shares } from "@/components/shared/portfolio-parts";
import { plainName, shortName } from "@/components/shared/text";
import { OrderTicket } from "./order-ticket";
import { WHAT_IS } from "./trade-view";

const RANGE_WORDS: Record<Range, string> = {
  "1D": "today", "1W": "over the past week", "1M": "over the past month",
  "3M": "over the past 3 months", "1Y": "over the past year", "5Y": "over the past 5 years",
};
const RANGE_LABEL: Record<Range, string> = { "1D": "1 day", "1W": "1 week", "1M": "1 month", "3M": "3 months", "1Y": "1 year", "5Y": "5 years" };
const RANGES = (Object.keys(RANGE_LABEL) as Range[]).map((r) => ({ value: r, label: RANGE_LABEL[r] }));
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const monthYear = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const STALE_MS = 20 * 60_000;

export function AssetView({ symbol }: { symbol: string }) {
  const [range, setRange] = useState<Range>("1M");
  const asset = useResource(`asset:${symbol}:${range}`, (signal) => api.asset(symbol, range, signal), { refreshMs: 30_000, keepPrevious: true });

  if (asset.error?.status === 404) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">We can&apos;t find {symbol}</h1>
        <p className="mt-2 text-ink-2">Check the symbol, or search by company name.</p>
        <div className="mt-6"><LinkButton href="/trade">Search again</LinkButton></div>
      </div>
    );
  }
  return (
    <>
      <Link href="/trade" className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={16} aria-hidden /> Back to search
      </Link>
      <ResourceView resource={asset} what={symbol} skeleton={<PageSkeleton />}>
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
            <div className="min-w-0 lg:sticky lg:top-20"><OrderTicket quote={detail.quote} /></div>
          </div>
        )}
      </ResourceView>
    </>
  );
}

function Headline({ detail, updatedAt }: { detail: AssetDetail; updatedAt: number }) {
  const { quote } = detail;
  const stale = quote.marketOpen && quote.assetClass !== "fund" && updatedAt - Date.parse(quote.asOf) > STALE_MS;
  return (
    <header>
      <div className="flex items-start gap-4">
        <TickerMark symbol={quote.symbol} assetClass={quote.assetClass} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold leading-tight text-ink">{plainName(quote)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">{quote.symbol} · {quote.exchange} <AssetBadge assetClass={quote.assetClass} /></p>
        </div>
        <WatchButton detail={detail} />
      </div>
      <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-num text-4xl font-semibold text-ink sm:text-5xl">{price(quote.price)}</span>
        <span className="flex items-baseline gap-2"><Delta value={quote.changePct} /><span className="text-ink-2">{dateShort(quote.asOf) === dateShort(new Date(updatedAt).toISOString()) ? "today" : `on ${dateShort(quote.asOf)}`}</span></span>
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {quote.assetClass === "fund" ? "One price a day." : quote.marketOpen ? "Market open." : "Market closed."} Price from {dateTime(quote.asOf)}.
        {quote.nativeCurrency !== "USD" && " Shown in U.S. dollars."}
      </p>
      {stale && (
        <div className="mt-3"><Alert tone="warning">This price is older than usual. Your order fills at the newest price we can get.</Alert></div>
      )}
      <a href="#ticket" className="mt-4 flex min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-4 font-semibold text-ink lg:hidden">Go to the order form</a>
    </header>
  );
}

function WatchButton({ detail }: { detail: AssetDetail }) {
  const { quote } = detail;
  const watchlist = useResource("watchlist", api.watchlist);
  const toast = useToast();
  const announce = useAnnounce();
  const [busy, setBusy] = useState(false);
  if (!watchlist.data) return null;
  const watching = watchlist.data.some((q) => q.symbol === quote.symbol);
  const toggle = async () => {
    setBusy(true);
    try {
      await (watching ? api.unwatch(quote.symbol) : api.watch(quote.symbol));
      watchlist.setData((list) => (watching ? list.filter((q) => q.symbol !== quote.symbol) : [...list, quote]));
      announce(watching ? `Stopped watching ${shortName(quote)}` : `Watching ${shortName(quote)}`);
    } catch (e) {
      toast({ tone: "danger", title: "Your watchlist didn't change", body: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="secondary" loading={busy} onClick={toggle} aria-label={watching ? `Stop watching ${shortName(quote)}` : `Watch ${shortName(quote)}`}
      icon={<Star size={16} aria-hidden fill={watching ? "currentColor" : "none"} />}
    >
      {watching ? "Watching" : "Watch"}
    </Button>
  );
}

function PriceChart({ detail, range, onRange, switching }: {
  detail: AssetDetail; range: Range; onRange: (r: Range) => void; switching: boolean;
}) {
  const { points, quote } = detail;
  const words = RANGE_WORDS[detail.range];
  const change = points.length > 1 && points[0].price > 0 ? points[points.length - 1].price / points[0].price - 1 : null;
  return (
    <section aria-labelledby="price-chart" className="mt-6" aria-busy={switching}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="price-chart" className="text-ink-2">
          {change === null ? "Price over time" : <>The price <span className="font-medium text-ink">{wentWords(change)}</span> {words}.</>}
        </h2>
        <Segmented<Range> size="sm" label="How far back to look" value={range} onChange={onRange} options={RANGES} />
      </div>
      <div className={switching ? "opacity-60" : undefined}>
        <LineChart
          height={280} yFormat={price} xFormat={detail.range === "1D" ? clock : detail.range === "5Y" ? monthYear : dateShort}
          ariaLabel={`${quote.name} price ${words}`}
          series={[{ id: "price", label: quote.symbol, color: "accent", points: points.map((p) => ({ x: p.t, y: p.price })) }]}
        />
      </div>
    </section>
  );
}

function Position({ symbol }: { symbol: string }) {
  const { data } = usePortfolio();
  const holding = data?.holdings.find((h) => h.symbol === symbol);
  const waiting = data?.pendingOrders.filter((o) => o.symbol === symbol).length ?? 0;
  if (!holding && !waiting) return null;
  return (
    <section aria-labelledby="position" className="rounded-card bg-sunken p-card lg:mt-8">
      <h2 id="position" className="mb-1 font-semibold text-ink">What you own</h2>
      {holding ? (
        <>
          <p className="text-ink-2">
            {shares(holding.quantity, holding.assetClass)}, worth <span className="font-num font-medium text-ink">{money(holding.valueCents)}</span>. That&apos;s {share(holding.weight)} of your account.
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-ink-2">Total gain or loss <Delta value={holding.gainCents} format="cents" size="sm" /></p>
        </>
      ) : <p className="text-ink-2">None yet.</p>}
      {waiting > 0 && (
        <p className="mt-1 text-ink-2">
          {waiting === 1 ? "1 order is" : `${waiting} orders are`} waiting to fill. <Link href="/activity" className="text-accent underline">See Activity</Link>
        </p>
      )}
    </section>
  );
}

function KeyFacts({ detail }: { detail: AssetDetail }) {
  const { quote, dayLow, dayHigh, yearLow, yearHigh, volume, sector, industry } = detail;
  const facts: { term: string; meaning: string; value: string }[] = [];
  if (dayLow !== null && dayHigh !== null) facts.push({ term: "Day's range", meaning: "The lowest and highest price on the latest trading day.", value: `${price(dayLow)} to ${price(dayHigh)}` });
  if (volume) facts.push({ term: "Volume", meaning: "How much of this was traded by everyone on the latest trading day.", value: compact.format(volume) });
  if (sector) facts.push({ term: "Sector", meaning: "The part of the economy this company works in.", value: sector });
  if (industry) facts.push({ term: "Industry", meaning: "The kind of business it is, inside its sector.", value: industry });
  return (
    <section aria-labelledby="facts" className="mt-8">
      <h2 id="facts" className="mb-2 font-display text-lg font-semibold text-ink">About {shortName(quote)}</h2>
      <p className="mb-5 max-w-prose text-ink-2">{WHAT_IS[quote.assetClass]}</p>
      {yearLow !== null && yearHigh !== null && yearHigh > yearLow && (
        <YearRange low={yearLow} high={yearHigh} now={quote.price} />
      )}
      {facts.length > 0 && (
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.term} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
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
  const spot = Math.min(1, Math.max(0, (now - low) / (high - low)));
  return (
    <div className="mb-5 max-w-xl">
      <div className="mb-2 text-ink-2">
        <Define term="Lowest and highest this year">The lowest and highest price over the past 12 months. The dot shows where the price is now.</Define>
      </div>
      <div className="relative h-2 rounded-full bg-sunken" aria-hidden>
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent" style={{ left: `${spot * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between font-num text-sm text-ink">
        <span><span className="sr-only">Lowest </span>{price(low)}</span>
        <span><span className="sr-only">Highest </span>{price(high)}</span>
      </div>
    </div>
  );
}
