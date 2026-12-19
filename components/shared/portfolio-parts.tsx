"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Alert, Badge, Button, Delta, Dialog, EmptyState, Table, TickerMark, type Column } from "@/components/ui";
import { AllocationBar, LineChart } from "@/components/charts";
import { STARTING_CASH_CENTS, type AssetClass, type HistoryPoint, type Holding, type Order, type Portfolio } from "@/lib/types";
import { ASSET_LABEL, dateShort, dateTime, money, moneyCompact, pct, price, qty, share, wentWords } from "@/lib/format";
import { clockTime, dayWord, marketStatus } from "@/lib/market-hours";
import { assetHref, isUsListing, plainName, shortName } from "./text";
import { Reading } from "./reading";
import { Define } from "./define";

/** Stocks and funds come in shares. Crypto comes in coins. */
export const unit = (kind: AssetClass, n = 1) => `${kind === "crypto" ? "coin" : "share"}${n === 1 ? "" : "s"}`;
export const shares = (n: number, kind: AssetClass) => `${qty(n)} ${unit(kind, n)}`;

/** What an order asked for, or did, in words: "Buy $200.00 of Apple", "Sold 3 shares of Apple". */
export function orderTitle(o: Order): string {
  const verb = o.side === "buy" ? "Buy" : "Sell";
  const name = shortName(o);
  if (o.status === "filled" && o.quantity !== null) return `${o.side === "buy" ? "Bought" : "Sold"} ${shares(o.quantity, o.assetClass)} of ${name}`;
  if (o.requestedDollarsCents !== null) return `${verb} ${money(o.requestedDollarsCents)} of ${name}`;
  if (o.requestedQuantity !== null) return `${verb} ${shares(o.requestedQuantity, o.assetClass)} of ${name}`;
  return `${verb} all ${unit(o.assetClass, 2)} of ${name}`;
}

const STATUS: Record<Order["status"], { label: string; tone: "neutral" | "good" | "warning" | "danger" }> = {
  filled: { label: "Filled", tone: "good" },
  pending: { label: "Waiting", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  rejected: { label: "Not filled", tone: "danger" },
};

export function pendingWhen(o: Pick<Order, "assetClass" | "symbol">): string {
  if (o.assetClass === "fund") return "Fills at the fund's next daily price";
  if (o.assetClass === "crypto") return "Fills at the next price we get";
  if (!isUsListing(o.symbol)) return "Fills when its market next opens";
  const now = Date.now(), { open, opens } = marketStatus(now);
  return open ? "Fills at the next price we get" : `Fills ${dayWord(opens, now)} at ${clockTime(opens)}, when the market opens`;
}

export function OrderList({ orders, onCancel, linkAssets = false }: {
  orders: Order[];
  /** Student only. Resolves when the order is cancelled; throws to show an error in the dialog. */
  onCancel?: (order: Order) => Promise<void>;
  linkAssets?: boolean;
}) {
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
      setError(e instanceof Error ? e.message : "The order wasn't cancelled. Try again.");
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
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="font-medium text-ink">
                  {linkAssets ? <Link className="hover:underline" href={assetHref(o.symbol)}>{orderTitle(o)}</Link> : orderTitle(o)}
                </p>
                {o.totalCents !== null && <p className="font-num text-ink">{money(o.totalCents)}</p>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>
                {o.price !== null && <span>at <span className="font-num">{price(o.price)}</span> each</span>}
                <span>{o.filledAt ? dateTime(o.filledAt) : `Placed ${dateTime(o.placedAt)}`}</span>
                {o.realizedCents !== null && (
                  <span className="inline-flex items-center gap-1">Gain or loss <Delta value={o.realizedCents} format="cents" size="sm" /></span>
                )}
              </div>
              {(o.statusNote || o.status === "pending") && <p className="mt-1 text-sm text-ink-2">{o.statusNote ?? `${pendingWhen(o)}.`}</p>}
              {o.reason && (
                <p className="mt-2 max-w-prose break-words rounded-control bg-sunken px-3 py-2 text-sm text-ink">
                  <span className="text-ink-2">Why: </span>{o.reason}
                </p>
              )}
              {onCancel && o.status === "pending" && (
                <Button variant="secondary" className="mt-3" onClick={() => setTarget(o)} aria-label={`Cancel order: ${orderTitle(o)}`}>Cancel order</Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {onCancel && (
        <Dialog
          open={target !== null} onClose={close} size="sm" title="Cancel this order?"
          description={target ? `${orderTitle(target)}. It hasn't filled yet. If you cancel, whatever was set aside for it is yours to use again.` : undefined}
          footer={
            <>
              <Button variant="secondary" onClick={close}>Keep order</Button>
              <Button variant="danger" loading={busy} onClick={confirm}>Cancel order</Button>
            </>
          }
        >
          {error && <div role="alert"><Alert tone="danger">{error}</Alert></div>}
        </Dialog>
      )}
    </>
  );
}

export function HoldingsTable({ holdings, onSelect, empty }: {
  holdings: Holding[]; onSelect?: (symbol: string) => void; empty?: ReactNode;
}) {
  const columns: Column<Holding>[] = [
    {
      key: "name", header: "Investment", sortValue: (h) => h.name,
      render: (h) => (
        <span className="flex min-w-0 items-center gap-3">
          <TickerMark symbol={h.symbol} assetClass={h.assetClass} size="sm" />
          <span className="min-w-0">
            <span className="block max-w-28 truncate font-medium text-ink sm:max-w-56">{plainName(h)}</span>
            <span className="block text-sm text-ink-2">{h.symbol}<span className="hidden sm:inline"> · {ASSET_LABEL[h.assetClass]}</span></span>
          </span>
        </span>
      ),
    },
    { key: "shares", header: "Amount", align: "right", hideBelow: "md", sortValue: (h) => h.quantity, render: (h) => <span className="font-num">{shares(h.quantity, h.assetClass)}</span> },
    { key: "price", header: "Price", align: "right", hideBelow: "md", sortValue: (h) => h.price, render: (h) => <span className="font-num">{price(h.price)}</span> },
    { key: "today", header: "Today", align: "right", hideBelow: "sm", sortValue: (h) => h.dayChangePct, render: (h) => <Delta value={h.dayChangePct} size="sm" /> },
    { key: "value", header: "Value", align: "right", sortValue: (h) => h.valueCents, render: (h) => <><span className="block font-num">{money(h.valueCents)}</span><Delta value={h.gainCents} format="cents" size="sm" className="sm:hidden" /></> },
    {
      key: "gain", header: "Total gain", align: "right", hideBelow: "sm", sortValue: (h) => h.gainCents,
      render: (h) => (
        <span className="inline-flex flex-col items-end">
          <Delta value={h.gainCents} format="cents" size="sm" />
          <span className="font-num text-sm text-ink-2">{pct(h.gainPct)}</span>
        </span>
      ),
    },
    { key: "weight", header: "Part of account", align: "right", hideBelow: "lg", sortValue: (h) => h.weight, render: (h) => <span className="font-num">{share(h.weight)}</span> },
  ];
  return (
    <Table
      columns={columns} rows={holdings} rowKey={(h) => h.symbol} caption="Holdings" initialSort={{ key: "value", dir: "desc" }}
      onRowClick={onSelect ? (h) => onSelect(h.symbol) : undefined} empty={empty}
    />
  );
}

export function AllocationSummary({ portfolio }: { portfolio: Portfolio }) {
  const sorted = portfolio.holdings
    .map((h) => ({ key: h.symbol, label: shortName(h), value: h.valueCents }))
    .sort((a, b) => b.value - a.value);
  const items = sorted.slice(0, 6);
  const rest = sorted.slice(6).reduce((sum, i) => sum + i.value, 0);
  if (rest > 0) items.push({ key: "other", label: "Everything else", value: rest });
  items.push({ key: "cash", label: "Cash", value: portfolio.cashCents });
  const lead = items.filter((i) => i.key !== "other").reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <>
      {portfolio.totalCents > 0 && <Reading>{lead.label} is the biggest single piece, at {share(lead.value / portfolio.totalCents)}.</Reading>}
      <AllocationBar items={items} valueFormat={money} />
    </>
  );
}

export function HistoryChart({ history, who, height = 300 }: { history: HistoryPoint[]; who: "you" | "student"; height?: number }) {
  const you = who === "you";
  if (history.length < 2) {
    return (
      <EmptyState
        title="Not enough days yet"
        body={`This chart needs at least two days of prices to show ${you ? "your" : "this"} account next to the S&P 500.`}
      />
    );
  }
  const last = history[history.length - 1];
  const mine = last.valueCents / STARTING_CASH_CENTS - 1;
  const market = last.benchmarkCents / STARTING_CASH_CENTS - 1;
  const gap = last.valueCents - last.benchmarkCents;
  return (
    <>
      <div className="mb-4 max-w-prose text-ink-2">
        Since {dateShort(history[0].date)}, {you ? "your" : "this"} account {wentWords(mine)}. The same $10,000 in the{" "}
        <Define term="S&P 500">A list of about 500 large U.S. companies. People use it to see how the stock market is doing overall.</Define>{" "}
        {wentWords(market)}.{" "}
        {gap === 0 ? "They're even." : `${you ? "You're" : "This account is"} ${money(Math.abs(gap))} ${gap > 0 ? "ahead" : "behind"}.`}
      </div>
      <LineChart
        height={height} yFormat={moneyCompact} xFormat={dateShort} baseline={STARTING_CASH_CENTS}
        ariaLabel={`${you ? "Your account" : "Account"} value compared with the S&P 500`}
        series={[
          { id: "account", label: you ? "Your account" : "Account", color: "accent", points: history.map((p) => ({ x: p.date, y: p.valueCents })) },
          { id: "benchmark", label: "S&P 500", color: "benchmark", points: history.map((p) => ({ x: p.date, y: p.benchmarkCents })) },
        ]}
      />
    </>
  );
}
