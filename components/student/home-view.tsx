"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { CircleSlash, Hourglass, ReceiptText, SlidersHorizontal, Star, Wallet } from "lucide-react";
import { Alert, Button, Card, Delta, EmptyState, Facts, LinkButton, Skeleton, Stat } from "@/components/ui";
import { useTheme } from "@/components/theme";
import { api } from "@/lib/api";
import { STARTING_CASH_CENTS, type DashboardWidget, type LeaderboardRow, type Portfolio, type Quote, type WidgetId } from "@/lib/types";
import { dateTime, money } from "@/lib/format";
import { useStudentSession } from "@/lib/hooks/session";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { useNow } from "@/lib/hooks/use-now";
import { useResource } from "@/lib/hooks/use-resource";
import { usePortfolio } from "@/lib/hooks/student";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { MarketLine } from "@/components/shared/market-time";
import { AllocationSummary, HistoryChart, HoldingsTable, OrderList, orderTitle, pendingWhen, useDayLabel } from "@/components/shared/portfolio-parts";
import { assetHref } from "@/components/shared/text";
import { AssetSearch } from "./asset-search";
import { LayoutEditor, WIDGET_INFO } from "./layout-editor";
import { MoversList, QuoteList } from "./quote-list";
import { RankList } from "./rank-list";
import { WaysToInvest } from "./ways-to-invest";

const isFresh = (p: Portfolio) =>
  p.holdings.length === 0 && p.pendingOrders.length === 0 && p.cashCents === STARTING_CASH_CENTS && p.gainCents === 0;

export function HomeView() {
  const { t } = useLang();
  const portfolio = usePortfolio();
  return (
    <ResourceView resource={portfolio} what={t("your account")} skeleton={<PageSkeleton />}>
      {(data) => (isFresh(data) ? <FirstTrade /> : <Dashboard portfolio={data} />)}
    </ResourceView>
  );
}

function FirstTrade() {
  const { t, tx } = useLang();
  const { section, alias } = useStudentSession();
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLDivElement>(null);
  const movers = useResource("movers", api.movers, { refreshMs: 60_000 });
  const watchlist = useResource("watchlist", api.watchlist, { refreshMs: 60_000 });
  const years = useWatchedYears(watchlist.data);
  const lookUp = (term: string) => {
    setQuery(term);
    searchBox.current?.querySelector("input")?.focus();
  };
  return (
    <>
      <div className="mb-4"><MarketLine crypto={section.allowedAssets.includes("crypto")} /></div>
      <MissedOrders />
      <section aria-labelledby="start" className="on-board grid gap-8 rounded-card p-card [border:var(--card-border)] sm:p-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center lg:gap-12">
        <div className="min-w-0">
        <p className="mb-4 max-w-prose text-pretty text-ink-2"><b className="font-semibold text-brass">{t("Your nickname is {alias}", { alias })}.</b> {t("That's what classmates see instead of your name.")}</p>
        <h1 id="start" className="max-w-2xl font-display text-[1.625rem] font-bold leading-tight text-ink sm:text-4xl">
          {tx("You have {amount} in pretend money to invest", { amount: <span className="font-num">$10,000</span> })}
        </h1>
        <p className="mt-3 max-w-prose text-ink-2">
          {t("Prices are real. The money isn't. Start by looking up a company you know. You'll see its price before you decide anything.")}
        </p>
        <div ref={searchBox} className="mt-6 max-w-2xl"><AssetSearch allowed={section.allowedAssets} query={query} onQuery={setQuery} /></div>
        </div>
        <ol className="grid gap-5 text-ink sm:max-lg:grid-cols-3 lg:rounded-card lg:bg-sunken lg:p-6">
          {([
            ["Find", "Look up a company or fund. Press Watch to save it for later."],
            ["Decide", section.requireReason ? "Pick an amount and write down why." : "Pick an amount. You can start small."],
            ["Follow", "Come back here to see how it's doing."],
          ] satisfies [Phrase, Phrase][]).map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="font-num text-2xl font-semibold leading-none text-brass" aria-hidden>{i + 1}</span>
              <span><b className="block font-semibold">{t(title)}</b><span className="text-ink-2">{t(body)}</span></span>
            </li>
          ))}
        </ol>
      </section>
      {/* Research comes before the first trade, so what they saved has to be here too. */}
      {!!watchlist.data?.length && (
        <div className="mt-gap"><Card title={t("You're watching")}><QuoteList quotes={watchlist.data} years={years.data ?? []} wide={watchlist.data.length > 1} /></Card></div>
      )}
      <WaysToInvest allowed={section.allowedAssets} onLook={lookUp} className="mt-8" />
      <div className="mt-8">
        <Card title={t("In the market")}>
          <ResourceView resource={movers} what={t("today's market")}>{(data) => <MoversList movers={data} allowed={section.allowedAssets} limit={8} wide />}</ResourceView>
        </Card>
      </div>
    </>
  );
}

function Dashboard({ portfolio }: { portfolio: Portfolio }) {
  const { lang, t } = useLang();
  const { preferences } = useTheme();
  const { section } = useStudentSession();
  const [editing, setEditing] = useState(false);
  const usable = (w: DashboardWidget) => w.id !== "leaderboard" || section.showLeaderboard;
  const visible = preferences.widgets.filter((w) => w.visible && usable(w));

  if (editing) return <LayoutEditor usable={usable} onDone={() => setEditing(false)} />;
  return (
    <>
      <PageHeader
        beside title={t("Your account")} description={<MarketLine crypto={section.allowedAssets.includes("crypto")} />}
        actions={<Button variant="secondary" icon={<SlidersHorizontal size={18} aria-hidden />} onClick={() => setEditing(true)}>{t("Edit layout")}</Button>}
      />
      {portfolio.pricesStale && (
        <div className="mb-6"><Alert tone="warning">{t("Prices may be out of date. These are from {when}. We'll keep checking for new ones.", { when: dateTime(portfolio.pricesAsOf, lang) })}</Alert></div>
      )}
      <MissedOrders />
      <PendingOrders portfolio={portfolio} />
      {visible.length === 0 ? (
        <EmptyState title={t("Everything is hidden")} body={t("Choose what you want to see on this page.")} action={<Button onClick={() => setEditing(true)}>{t("Edit layout")}</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-gap lg:grid-cols-2">
          {visible.map((w) => (
            <div key={w.id} className={`grid min-w-0 grid-cols-1 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
              <Widget id={w.id} wide={w.size === "full"} portfolio={portfolio} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const SEEN_KEY = "opening-bell-missed-seen";
const MISSED_FOR_MS = 7 * 86_400_000;

/** Waiting orders fill while nobody is looking, so one that couldn't fill has to say so here. */
function MissedOrders() {
  const { lang, t, tm } = useLang();
  const now = useNow();
  const { data } = useResource("orders", api.orders, { refreshMs: 120_000 });
  const [seen, setSeen] = useState<string[]>(() => {
    try { return (localStorage.getItem(SEEN_KEY) ?? "").split(","); } catch { return []; }
  });
  if (!data || now === null) return null;
  const missed = data.filter((o) => o.status === "rejected" && !seen.includes(o.id) && now - Date.parse(o.placedAt) < MISSED_FOR_MS);
  if (!missed.length) return null;
  const dismiss = () => {
    const ids = [...seen, ...missed.map((o) => o.id)].filter(Boolean).slice(-50);
    setSeen(ids);
    try { localStorage.setItem(SEEN_KEY, ids.join(",")); } catch { /* It will show again next time. */ }
  };
  return (
    <section aria-labelledby="missed" className="mb-gap flex flex-wrap items-center justify-between gap-x-6 rounded-card border border-warn/30 bg-warn-soft px-card pt-3 pb-1 sm:pb-3">
      <div className="grid gap-1">
        <h2 id="missed" className="flex items-center gap-2 font-semibold text-ink"><CircleSlash size={18} aria-hidden className="shrink-0 text-warn" /> {t(missed.length === 1 ? "{n} order didn't go through" : "{n} orders didn't go through", { n: missed.length })}</h2>
        <ul className="grid gap-1 text-ink">
          {missed.slice(0, 3).map((o) => <li key={o.id}>{orderTitle(o, lang)}. {o.statusNote && <span className="text-ink-2">{tm(o.statusNote)}</span>}</li>)}
          {missed.length > 3 && <li className="text-ink-2">{t("And {n} more.", { n: missed.length - 3 })}</li>}
        </ul>
      </div>
      <div className="flex gap-5 font-semibold text-ink">
        <Link href="/activity?show=cancelled" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("See it in Activity")}</Link>
        <button type="button" onClick={dismiss} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("Got it")}</button>
      </div>
    </section>
  );
}

function PendingOrders({ portfolio }: { portfolio: Portfolio }) {
  const { lang, t } = useLang();
  const orders = portfolio.pendingOrders;
  if (!orders.length) return null;
  const setAside = portfolio.cashCents - portfolio.buyingPowerCents;
  return (
    <section aria-labelledby="waiting" className="mb-gap rounded-card border border-warn/30 bg-warn-soft px-card py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="waiting" className="flex items-center gap-2 font-semibold text-ink"><Hourglass size={18} aria-hidden className="text-warn" /> {t(orders.length === 1 ? "{n} order waiting" : "{n} orders waiting", { n: orders.length })}</h2>
        <Link href="/activity?show=pending" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">{t("See or cancel")}</Link>
      </div>
      <ul className="grid gap-1 text-ink">
        {orders.slice(0, 3).map((o) => <li key={o.id}>{orderTitle(o, lang)}. <span className="text-ink-2">{pendingWhen(o, lang)}.</span></li>)}
        {orders.length > 3 && <li className="text-ink-2">{t("And {n} more.", { n: orders.length - 3 })}</li>}
      </ul>
      {/* Without this, the cash below and "Cash to spend" at the top look like they disagree. */}
      {setAside > 0 && <p className="mt-1 text-ink-2">{t("{amount} of your cash is set aside for this. You have {left} left to spend.", { amount: money(setAside), left: money(portfolio.buyingPowerCents) })}</p>}
    </section>
  );
}

function Widget({ id, wide, portfolio }: { id: WidgetId; wide: boolean; portfolio: Portfolio }) {
  const { t } = useLang();
  switch (id) {
    case "value": return <ValueWidget portfolio={portfolio} wide={wide} />;
    case "chart": return <ChartWidget />;
    case "holdings": return <HoldingsWidget portfolio={portfolio} />;
    case "allocation": return <Card title={t(WIDGET_INFO.allocation.title)}><AllocationSummary portfolio={portfolio} /></Card>;
    case "watchlist": return <WatchlistWidget />;
    case "leaderboard": return <LeaderboardWidget />;
    case "movers": return <MoversWidget />;
    case "activity": return <ActivityWidget />;
  }
}

/** The one number that leads the page. */
function ValueWidget({ portfolio: p, wide }: { portfolio: Portfolio; wide: boolean }) {
  const { t } = useLang();
  const day = useDayLabel(p);
  const facts: [ReactNode, ReactNode][] = [
    [t("Total gain or loss"), <Delta key="g" value={p.gainCents} format="cents" size="inherit" />],
    [day, <Delta key="t" value={p.dayChangeCents} format="cents" size="inherit" />],
    [t("Invested"), money(p.investedCents)],
    [t("Cash"), money(p.cashCents)],
  ];
  return (
    <section aria-label={t("Account value")} className={`flex flex-wrap items-end justify-between gap-x-12 gap-y-5 on-board rounded-card p-card shadow-card [border:var(--card-border)] ${wide ? "[align-items:last_baseline] sm:px-6 sm:py-6" : "flex-col !items-start"}`}>
      <Stat size="hero" label={t("Total value")} value={money(p.totalCents)} delta={p.gainPct} deltaLabel={t("since you started with $10,000")} />
      <Facts items={facts} className="max-sm:w-full" />
    </section>
  );
}

function ChartWidget() {
  const { t } = useLang();
  const history = useResource("history", api.history, { refreshMs: 120_000 });
  return (
    <Card title={t(WIDGET_INFO.chart.title)}>
      <ResourceView resource={history} what={t("your chart")} skeleton={<Skeleton className="h-72" />}>
        {(data) => <HistoryChart history={data} who="you" height={280} />}
      </ResourceView>
    </Card>
  );
}

function HoldingsWidget({ portfolio }: { portfolio: Portfolio }) {
  const { t } = useLang();
  const router = useRouter();
  return (
    <Card title={t(WIDGET_INFO.holdings.title)} padded={false} actions={<LinkButton href="/trade" variant="secondary"><span className="sm:hidden">{t("Trade")}</span><span className="max-sm:hidden">{t("Find something to trade")}</span></LinkButton>}>
      <HoldingsTable
        portfolio={portfolio} onSelect={(symbol) => router.push(assetHref(symbol))}
        empty={<EmptyState icon={<Wallet className="size-6" />} title={t("You don't own anything right now")} body={t(portfolio.pendingOrders.length ? "Your order is waiting to fill. It will show up here." : "Your money is all in cash.")} />}
      />
    </Card>
  );
}

const useWatchedYears = (quotes?: Quote[]) =>
  useResource(quotes?.length ? `watched-years:${quotes.map((q) => q.symbol).join()}` : null, api.watchedYears, { refreshMs: 10 * 60_000 });

function WatchlistWidget() {
  const { t } = useLang();
  const watchlist = useResource("watchlist", api.watchlist, { refreshMs: 60_000 });
  const years = useWatchedYears(watchlist.data);
  return (
    <Card title={t(WIDGET_INFO.watchlist.title)}>
      <ResourceView resource={watchlist} what={t("your watchlist")}>
        {(quotes) => quotes.length
          ? <QuoteList quotes={quotes} years={years.data ?? []} />
          : <EmptyState icon={<Star className="size-6" />} title={t("You aren't watching anything")} body={t("Open a company or fund and press Watch to follow its price here.")} action={<LinkButton href="/trade" variant="secondary">{t("Find something to watch")}</LinkButton>} />}
      </ResourceView>
    </Card>
  );
}

function LeaderboardWidget() {
  const { t } = useLang();
  const ranks = useResource<LeaderboardRow[]>("leaderboard", api.leaderboard, { refreshMs: 60_000 });
  return (
    <Card title={t(WIDGET_INFO.leaderboard.title)} actions={<Link href="/ranks" className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline">{t("See everyone")}</Link>}>
      <ResourceView resource={ranks} what={t("the ranks")}>{(rows) => <RankList rows={nearMe(rows)} />}</ResourceView>
    </Card>
  );
}

/** The top of the class, plus your own row if it isn't there. */
function nearMe(rows: LeaderboardRow[]): LeaderboardRow[] {
  const top = rows.slice(0, 6);
  const me = rows.find((r) => r.isMe);
  return me && !top.includes(me) ? [...top, me] : rows.slice(0, 7);
}

function MoversWidget() {
  const { t } = useLang();
  const { section } = useStudentSession();
  const movers = useResource("movers", api.movers, { refreshMs: 60_000 });
  return (
    <Card title={t(WIDGET_INFO.movers.title)}>
      <ResourceView resource={movers} what={t("today's market")}>{(data) => <MoversList movers={data} allowed={section.allowedAssets} />}</ResourceView>
    </Card>
  );
}

function ActivityWidget() {
  const { t } = useLang();
  const orders = useResource("orders", api.orders, { refreshMs: 60_000 });
  return (
    <Card title={t(WIDGET_INFO.activity.title)} actions={<Link href="/activity" className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline">{t("See all")}</Link>}>
      <ResourceView resource={orders} what={t("your orders")}>
        {(data) => (data.length ? <OrderList orders={data.slice(0, 5)} linkAssets /> : <EmptyState icon={<ReceiptText className="size-6" />} title={t("No orders yet")} />)}
      </ResourceView>
    </Card>
  );
}
