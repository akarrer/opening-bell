"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Alert, AssetBadge, Badge, Button, Delta, Dialog, EmptyState, Table, TickerMark, type Column } from "@/components/ui";
import { AllocationBar, LineChart } from "@/components/charts";
import { STARTING_CASH_CENTS, type AssetClass, type HistoryPoint, type Holding, type Order, type Portfolio } from "@/lib/types";
import { dateShort, dateTime, money, moneyCompact, pct, price, qtyShort, share, wentWords } from "@/lib/format";
import { marketStatus, tradedToday, whenWords } from "@/lib/market-hours";
import { useLang } from "@/lib/hooks/lang";
import { useNow } from "@/lib/hooks/use-now";
import { say, type Lang, type Phrase } from "@/lib/i18n";
import { assetHref, isUsListing, plainName, shortName } from "./text";
import { Reading } from "./reading";
import { Define } from "./define";

/** Stocks and funds come in shares. Crypto comes in coins. */
export const unit = (kind: AssetClass, n: number, lang: Lang) =>
  say(lang, kind === "crypto" ? (n === 1 ? "coin" : "coins") : n === 1 ? "share" : "shares");
export const shares = (n: number, kind: AssetClass, lang: Lang) => `${qtyShort(n)} ${unit(kind, n, lang)}`;

/** What an order asked for, or did, in words: "Buy $200.00 of Apple", "Sold 3 shares of Apple". */
export function orderTitle(o: Order, lang: Lang): string {
  const buy = o.side === "buy";
  const name = shortName(o);
  if (o.status === "filled" && o.quantity !== null) return say(lang, buy ? "Bought {amount} of {name}" : "Sold {amount} of {name}", { amount: shares(o.quantity, o.assetClass, lang), name });
  const amount = o.requestedDollarsCents !== null ? money(o.requestedDollarsCents) : o.requestedQuantity !== null ? shares(o.requestedQuantity, o.assetClass, lang) : null;
  // No amount means "sell all". Only sells can do that.
  if (amount === null) return say(lang, "Sell all {units} of {name}", { units: unit(o.assetClass, 2, lang), name });
  return say(lang, buy ? "Buy {amount} of {name}" : "Sell {amount} of {name}", { amount, name });
}

const STATUS: Record<Order["status"], { label: Phrase; tone: "neutral" | "good" | "warning" | "danger" }> = {
  filled: { label: "Filled", tone: "good" },
  pending: { label: "Waiting", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  rejected: { label: "Not filled", tone: "danger" },
};

export function pendingWhen(o: Pick<Order, "assetClass" | "symbol">, lang: Lang): string {
  if (o.assetClass === "fund") return say(lang, "Fills at the fund's next daily price");
  if (o.assetClass === "crypto") return say(lang, "Fills at the next price we get");
  if (!isUsListing(o.symbol)) return say(lang, "Fills when its market next opens");
  const now = Date.now(), { open, opens } = marketStatus(now);
  return open ? say(lang, "Fills at the next price we get") : say(lang, "Fills {when}, when the market opens", { when: whenWords(opens, now, lang) });
}

export function OrderList({ orders, onCancel, linkAssets = false }: {
  orders: Order[];
  /** Student only. Resolves when the order is cancelled; throws to show an error in the dialog. */
  onCancel?: (order: Order) => Promise<void>;
  linkAssets?: boolean;
}) {
  const { lang, t, tx, tm } = useLang();
  const [target, setTarget] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => { setTarget(null); setError(null); };

  const confirm = async () => {
    if (!target || !onCancel) return;
    setBusy(true);
    setError(null);
    try {
      await onCancel(target);
      close();
    } catch (e) {
      setError(e instanceof Error ? tm(e.message) : t("The order wasn't cancelled. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ul className="divide-y divide-line">
        {orders.map((o) => (
          <li key={o.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
            <TickerMark symbol={o.symbol} assetClass={o.assetClass} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-4 max-[18rem]:flex-wrap">
                <p className="min-w-0 font-medium text-ink">
                  {linkAssets ? <Link className="hover:underline" href={assetHref(o.symbol)}>{orderTitle(o, lang)}</Link> : orderTitle(o, lang)}
                </p>
                {o.totalCents !== null && <p className="shrink-0 font-num text-ink">{money(o.totalCents)}</p>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                {/* "Bought" already says it filled, so only the others need a label. */}
                {o.status !== "filled" && <Badge tone={STATUS[o.status].tone}>{t(STATUS[o.status].label)}</Badge>}
                {o.price !== null && <span>{tx("at {price} each", { price: <span className="font-num">{price(o.price)}</span> })}</span>}
                <span>{o.filledAt ? dateTime(o.filledAt, lang) : t("Placed {when}", { when: dateTime(o.placedAt, lang) })}</span>
                {o.realizedCents !== null && (
                  <span className="inline-flex items-center gap-1">{t("Gain or loss")} <Delta value={o.realizedCents} format="cents" size="sm" /></span>
                )}
              </div>
              {(o.statusNote || o.status === "pending") && <p className="mt-1 text-sm text-ink-2">{o.statusNote ? tm(o.statusNote) : `${pendingWhen(o, lang)}.`}</p>}
              {o.reason && (
                <p className="mt-2 max-w-prose break-words border-l-2 border-line-strong pl-3 text-sm text-ink">
                  <span className="text-ink-2">{t("Why:")} </span>{o.reason}
                </p>
              )}
              {onCancel && o.status === "pending" && (
                <Button variant="secondary" className="mt-3" onClick={() => setTarget(o)} aria-label={t("Cancel order: {order}", { order: orderTitle(o, lang) })}>{t("Cancel order")}</Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {onCancel && (
        <Dialog
          open={target !== null} onClose={close} size="sm" title={t("Cancel this order?")}
          description={target ? t("{order}. It hasn't filled yet. If you cancel, whatever was set aside for it is yours to use again.", { order: orderTitle(target, lang) }) : undefined}
          footer={
            <>
              <Button variant="secondary" onClick={close}>{t("Keep order")}</Button>
              <Button variant="danger" loading={busy} onClick={confirm}>{t("Cancel order")}</Button>
            </>
          }
        >
          {error && <div role="alert"><Alert tone="danger">{error}</Alert></div>}
        </Dialog>
      )}
    </>
  );
}

/** What day the latest change is from. On a weekend, Friday's change isn't "today". */
export function useDayLabel({ holdings, pricesAsOf, endedOn }: Pick<Portfolio, "holdings" | "pricesAsOf" | "endedOn">): string {
  const { lang, t } = useLang();
  const now = useNow();
  if (endedOn) return t("On {date}", { date: dateShort(endedOn, lang) });
  const coins = holdings.filter((h) => h.assetClass === "crypto").length;
  if (now === null || coins === holdings.length || tradedToday(now)) return t("Today");
  // Coins moved today and stocks didn't, so no one date fits both.
  return coins ? t("Latest day") : t("On {date}", { date: dateShort(pricesAsOf, lang) });
}

export function HoldingsTable({ portfolio, onSelect, empty }: {
  portfolio: Portfolio; onSelect?: (symbol: string) => void; empty?: ReactNode;
}) {
  const { holdings } = portfolio;
  const day = useDayLabel(portfolio);
  const { lang, t } = useLang();
  const columns: Column<Holding>[] = [
    {
      key: "name", header: t("Investment"), sortValue: (h) => h.name,
      render: (h) => (
        <span className="flex min-w-0 items-center gap-3">
          {/* Very large text on a phone: the name matters more than the tile. */}
          <TickerMark symbol={h.symbol} assetClass={h.assetClass} size="sm" className="@max-[16rem]:hidden" />
          <span className="min-w-0">
            <span className="max-w-26 @max-[16rem]:max-w-20 line-clamp-3 leading-5 text-pretty font-medium text-ink @min-[20rem]:max-w-36 @min-[22rem]:max-w-46 @table-sm:max-w-44 @min-[76rem]:max-w-72">{plainName(h)}</span>
            <AssetBadge assetClass={h.assetClass} className="flex" />
            {h.gone && <span className="block text-sm text-ink-2">{t("No longer trades")}</span>}
          </span>
        </span>
      ),
    },
    { key: "shares", header: t("Amount"), align: "right", hideBelow: "lg", sortValue: (h) => h.quantity, render: (h) => <span className="font-num">{shares(h.quantity, h.assetClass, lang)}</span> },
    { key: "price", header: t("Price"), align: "right", hideBelow: "md", sortValue: (h) => h.price, render: (h) => <span className="font-num">{price(h.price)}</span> },
    { key: "today", header: day, align: "right", hideBelow: "sm", sortValue: (h) => h.dayChangePct, render: (h) => <Delta value={h.dayChangePct} /> },
    { key: "value", header: t("Value"), align: "right", sortValue: (h) => h.valueCents, render: (h) => <><span className="block font-num">{money(h.valueCents)}</span><Delta value={h.gainCents} format="cents" size="sm" className="@table-sm:hidden" /></> },
    {
      key: "gain", header: t("Total gain"), align: "right", hideBelow: "sm", sortValue: (h) => h.gainCents,
      render: (h) => (
        <span className="inline-flex items-baseline justify-end">
          <Delta value={h.gainCents} format="cents" />
          <span className="w-20 font-num text-ink-2">{pct(h.gainPct)}</span>
        </span>
      ),
    },
    { key: "weight", header: t("Part of account"), align: "right", hideBelow: "lg", sortValue: (h) => h.weight, render: (h) => <span className="font-num">{share(h.weight)}</span> },
  ];
  return (
    <Table
      columns={columns} rows={holdings} rowKey={(h) => h.symbol} caption={t("Holdings")} initialSort={{ key: "value", dir: "desc" }}
      onRowClick={onSelect ? (h) => onSelect(h.symbol) : undefined} empty={empty}
    />
  );
}

export function AllocationSummary({ portfolio }: { portfolio: Portfolio }) {
  const { t } = useLang();
  const sorted = portfolio.holdings
    .map((h): { key: string; label: string; value: number; kind?: AssetClass } => ({ key: h.symbol, label: shortName(h), value: h.valueCents, kind: h.assetClass }))
    .sort((a, b) => b.value - a.value);
  const items = sorted.slice(0, 6);
  const rest = sorted.slice(6).reduce((sum, i) => sum + i.value, 0);
  if (rest > 0) items.push({ key: "other", label: t("Everything else"), value: rest });
  items.push({ key: "cash", label: t("Cash"), value: portfolio.cashCents });
  const lead = items.filter((i) => i.key !== "other").reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <>
      {portfolio.totalCents > 0 && <Reading>{t("{name} is the biggest single piece, at {share}.", { name: lead.label, share: share(lead.value / portfolio.totalCents) })}</Reading>}
      <AllocationBar items={items} valueFormat={money} />
    </>
  );
}

export function HistoryChart({ history, who, height = 300 }: { history: HistoryPoint[]; who: "you" | "student"; height?: number }) {
  const { lang, t, tx } = useLang();
  const you = who === "you"; // The other wording is for teachers, whose pages are in English.
  if (history.length < 2) {
    return (
      <EmptyState
        title={t("Not enough days yet")}
        body={you ? t("This chart needs at least two days of prices to show your account next to the S&P 500.") : "This chart needs at least two days of prices to show this account next to the S&P 500."}
      />
    );
  }
  const last = history[history.length - 1];
  const went = wentWords(last.valueCents / STARTING_CASH_CENTS - 1, lang);
  const date = dateShort(history[0].date, lang);
  const gap = last.valueCents - last.benchmarkCents;
  const amount = money(Math.abs(gap));
  const index = <Define term="S&P 500">{t("A list of about 500 large U.S. companies. People use it to see how the stock market is doing overall.")}</Define>;
  return (
    <>
      <div className="mb-4 max-w-prose text-ink-2">
        {you ? t("Since {date}, your account {went}.", { date, went }) : `Since ${date}, this account ${went}.`}{" "}
        {tx("The same $10,000 in the {index} {went}.", { index, went: wentWords(last.benchmarkCents / STARTING_CASH_CENTS - 1, lang) })}{" "}
        {gap === 0 ? t("They're even.")
          : you ? t(gap > 0 ? "You're {amount} ahead." : "You're {amount} behind.", { amount })
          : `This account is ${amount} ${gap > 0 ? "ahead" : "behind"}.`}
      </div>
      <LineChart
        height={height} yFormat={moneyCompact} baseline={STARTING_CASH_CENTS}
        ariaLabel={you ? t("Your account value compared with the S&P 500") : "Account value compared with the S&P 500"}
        series={[
          { id: "account", label: you ? t("Your account") : "Account", color: "accent", points: history.map((p) => ({ x: p.date, y: p.valueCents })) },
          { id: "benchmark", label: "S&P 500", color: "benchmark", points: history.map((p) => ({ x: p.date, y: p.benchmarkCents })) },
        ]}
      />
    </>
  );
}
