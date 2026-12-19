"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Input, LinkButton, Segmented, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order, OrderRequest, Quote, Side } from "@/lib/types";
import { money, price, qty, share } from "@/lib/format";
import { toApiError, useSession, useStudentSession } from "@/lib/hooks/session";
import { usePortfolio } from "@/lib/hooks/student";
import { useAnnounce } from "@/components/shared/shell";
import { orderTitle, pendingWhen, shares, unit } from "@/components/shared/portfolio-parts";
import { ASSET_PLURAL, isUsListing, shortName } from "@/components/shared/text";
import { clockTime, dayWord, marketStatus } from "@/lib/market-hours";
import { estimateOrder, floorShares, newClientId, sharesToSell, type AmountMode } from "./order-math";

const REASON_MAX = 500;
const QUICK_DOLLARS = [50, 100, 500, 1000];
const QUICK_SHARES = [1, 5, 10];
const HEADING = "font-display text-xl font-semibold text-ink outline-none";

type Step = "edit" | "review" | "done";

function whenItFills(quote: Quote): string {
  if (quote.assetClass === "fund") return "This fund has one price a day. Your order fills at its next daily price.";
  if (quote.marketOpen) return "The market is open. Your order fills right away.";
  if (!isUsListing(quote.symbol)) return "Its market is closed. Your order fills when it next opens, at the opening price.";
  const now = Date.now(), { open, opens } = marketStatus(now);
  if (open) return "Your order fills at the next price we get.";
  return `The market is closed. Your order fills ${dayWord(opens, now)} at ${clockTime(opens)}, at the opening price.`;
}

export function OrderTicket({ quote }: { quote: Quote }) {
  const portfolio = usePortfolio();
  const { expire } = useSession();
  const { section } = useStudentSession();
  const announce = useAnnounce();
  const reasonId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const stepped = useRef(false);

  const [side, setSide] = useState<Side>("buy");
  const [mode, setMode] = useState<AmountMode>("dollars");
  const [text, setText] = useState("");
  const [sellAll, setSellAll] = useState(false);
  const [reason, setReason] = useState("");
  /** The "Next" button was pressed, so it's time to point out what's missing. */
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState<Step>("edit");
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; unsure: boolean } | null>(null);
  const [result, setResult] = useState<Order | null>(null);
  /** When the cash on screen was loaded, as of the last order. Until it reloads, it doesn't count that order. */
  const [orderedAt, setOrderedAt] = useState(0);
  /** The review step has its own history entry, so Back returns to the form and not to the last page. */
  const historyEntry = useRef(false);
  /** When "Next" was pressed. The second half of a double-click must not land on a button in the review step. */
  const nextPressedAt = useRef(0);
  const onPurpose = (e: { timeStamp: number }) => e.timeStamp - nextPressedAt.current > 500;

  useEffect(() => {
    if (stepped.current) headingRef.current?.focus();
  }, [step]);
  useEffect(() => {
    const onBack = () => {
      if (!historyEntry.current) return;
      historyEntry.current = false;
      setStep((s) => (s === "review" ? "edit" : s));
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  const leaveReview = () => { if (historyEntry.current) window.history.back(); };
  const goTo = (next: Step) => { stepped.current = true; setStep(next); };

  const name = shortName(quote);
  const units = unit(quote.assetClass, 2);
  const sharesText = (n: number) => shares(n, quote.assetClass);
  const account = portfolio.data;
  if (!account) {
    return (
      <TicketFrame heading={`Trade ${name}`}>
        {portfolio.error ? (
          <Alert tone="danger" title="We couldn't load your cash" action={<Button size="sm" variant="secondary" onClick={portfolio.reload}>Try again</Button>}>
            {portfolio.error.message}
          </Alert>
        ) : (
          <div className="grid gap-3" aria-busy="true"><Skeleton className="h-10" /><Skeleton className="h-12" /><Skeleton className="h-24" /></div>
        )}
      </TicketFrame>
    );
  }

  if (step === "done" && result) {
    const failed = result.status === "rejected" || result.status === "cancelled";
    const startOver = () => {
      setText(""); setSellAll(false); setReason(""); setChecked(false); setResult(null); setError(null);
      goTo("edit");
    };
    return (
      <TicketFrame>
        <h2 ref={headingRef} tabIndex={-1} className={HEADING}>
          {failed ? "Your order didn't go through" : result.status === "pending" ? "Order placed" : orderTitle(result)}
        </h2>
        <div className="mt-2 grid gap-1 text-ink-2">
          {result.status === "filled" && result.totalCents !== null && result.price !== null && (
            <p>{result.side === "buy" ? "You paid" : "You got"} <b className="font-num font-semibold text-ink">{money(result.totalCents)}</b>, at {price(result.price)} a {unit(quote.assetClass)}.</p>
          )}
          {result.status === "pending" && <p>{orderTitle(result)}. {pendingWhen(result)}. You can cancel it in Activity before then.</p>}
          {result.statusNote && result.status !== "pending" && <p>{result.statusNote}</p>}
          {portfolio.updatedAt > orderedAt && <p>You have <b className="font-num font-semibold text-ink">{money(account.buyingPowerCents)}</b> to spend.</p>}
        </div>
        <div className="mt-6 grid gap-2">
          <LinkButton href="/home">See my account</LinkButton>
          <Button variant="secondary" onClick={startOver}>Make another trade</Button>
        </div>
      </TicketFrame>
    );
  }

  const available = sharesToSell(quote.symbol, account);
  const owns = account.holdings.some((h) => h.symbol === quote.symbol);
  const allowed = section.allowedAssets.includes(quote.assetClass);
  if (!section.tradingOpen && step === "edit") {
    return (
      <TicketFrame heading={`Trade ${name}`}>
        <Alert tone="warning" title="Trading is paused">Your teacher has paused trading. You can trade again when they turn it back on.</Alert>
      </TicketFrame>
    );
  }
  if (!allowed && !owns) {
    return (
      <TicketFrame heading={`Trade ${name}`}>
        <Alert tone="info" title={`Your class can't trade ${ASSET_PLURAL[quote.assetClass]}`}>
          You can look at this one, but not buy it. <Link href="/trade" className="underline">Find something else</Link>
        </Alert>
      </TicketFrame>
    );
  }

  const activeSide: Side = !allowed ? "sell" : owns ? side : "buy";
  const buying = activeSide === "buy";
  const estimate = estimateOrder({ side: activeSide, mode, text, sellAll, quote, portfolio: account, available });
  const amountProblem = (() => {
    if (!estimate) {
      if (text.trim()) return mode === "dollars" ? "Enter dollars and cents, like 25.50." : `Enter a number of ${units}, like 2 or 0.5.`;
      return checked ? "Enter an amount." : undefined;
    }
    if (estimate.problem === "cash") return `That's ${money(estimate.cents)}, but you have ${money(account.buyingPowerCents)} to spend. Enter a smaller amount.`;
    if (estimate.problem === "shares") return `You can sell up to ${sharesText(available)}, worth about ${money(Math.round(available * quote.price * 100))}.`;
    return estimate.problem === "small" && checked ? "Orders must be at least $1.00." : undefined;
  })();
  const reasonMissing = section.requireReason && !reason.trim();
  const reasonError = checked && reasonMissing;
  const aboutShares = estimate ? sharesText(Number(estimate.shares.toPrecision(6))) : `0 ${units}`;
  const action = sellAll
    ? `Sell all your ${name}`
    : `${buying ? "Buy" : "Sell"} ${mode === "dollars" ? money(estimate?.cents ?? 0) : aboutShares} of ${name}`;
  const heavy = buying && (quote.assetClass === "stock" || quote.assetClass === "crypto")
    && estimate !== null && estimate.problem === null && estimate.weightAfter > 0.5;

  const pickAmount = (value: string) => { setSellAll(false); setText(value); };
  const clearAmount = () => { setText(""); setSellAll(false); setChecked(false); };
  const pickPart = (part: number) => {
    const n = floorShares(available * part);
    pickAmount(mode === "dollars" ? (Math.floor(n * quote.price * 100) / 100).toFixed(2) : String(Number(n.toFixed(6))));
  };

  const review = () => {
    setChecked(true);
    if (!estimate || estimate.problem || reasonMissing) {
      const field = !estimate || estimate.problem ? "input[inputmode=decimal]" : "textarea";
      form.current?.querySelector<HTMLElement>(field)?.focus();
      return;
    }
    // One id per attempt. Retrying the same order reuses it, so it can't fill twice.
    setClientId(newClientId());
    setError(null);
    if (!historyEntry.current) { window.history.pushState(null, "", window.location.href); historyEntry.current = true; }
    goTo("review");
  };

  const submit = async () => {
    if (!estimate) return;
    setBusy(true);
    setError(null);
    const request: OrderRequest = { symbol: quote.symbol, side: activeSide, clientId };
    if (sellAll) request.sellAll = true;
    else if (mode === "dollars") request.dollarsCents = estimate.cents;
    else request.quantity = estimate.shares;
    if (reason.trim()) request.reason = reason.trim();
    try {
      const order = await api.placeOrder(request);
      setOrderedAt(portfolio.updatedAt);
      setResult(order);
      goTo("done");
      leaveReview();
      announce(order.status === "filled" ? `${orderTitle(order)}.` : order.status === "pending" ? `Order placed. ${pendingWhen(order)}.` : "Your order didn't go through.");
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      setError({ message: err.message, unsure: err.status === 0 || err.status >= 500 });
    } finally {
      setBusy(false);
    }
    portfolio.reload();
  };

  if (step === "review" && estimate) {
    // After an unsure result the order may exist, so don't block a retry on the new, lower cash.
    const blocked = estimate.problem !== null && !error?.unsure;
    return (
      <TicketFrame>
        <h2 ref={headingRef} tabIndex={-1} className={HEADING}>Check your order</h2>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          <Row label={buying ? "You buy" : "You sell"} value={`${mode === "dollars" && !sellAll ? "About " : ""}${aboutShares} of ${name}`} />
          <Row label="Price now" value={price(quote.price)} />
          <Row label={buying ? "Cost" : "You get about"} value={money(estimate.cents)} strong />
          {!error?.unsure && <Row label="Cash to spend after" value={money(estimate.cashAfterCents)} />}
        </dl>
        <p className="mt-4 text-ink">{whenItFills(quote)}</p>
        <p className="mt-1 text-sm text-ink-2">
          {mode === "dollars" && !sellAll ? `The number of ${units} may change a little if the price moves first.` : "The total may change a little if the price moves first."}
        </p>
        {reason.trim() && (
          <p className="mt-4 break-words rounded-control bg-sunken px-3 py-2 text-sm text-ink"><span className="text-ink-2">Why: </span>{reason.trim()}</p>
        )}
        {blocked && <div className="mt-4"><Alert tone="warning">The price moved and this order no longer fits your account. Change the order to fix it.</Alert></div>}
        {error && (
          <div className="mt-4" role="alert">
            <Alert tone="danger" title={error.unsure ? "We're not sure the order went through" : "The order wasn't placed"}>
              {error.message}{error.unsure && " You can press the button again. The same order won't be placed twice."}
            </Alert>
          </div>
        )}
        <div className="mt-6 grid gap-2">
          <Button size="lg" loading={busy} disabled={blocked} onClick={(e) => { if (onPurpose(e)) void submit(); }}>{action}</Button>
          {error?.unsure
            ? <LinkButton variant="ghost" href="/activity">See if it&apos;s in Activity</LinkButton>
            : <Button variant="ghost" disabled={busy} onClick={(e) => { if (!onPurpose(e)) return; setError(null); goTo("edit"); leaveReview(); }}>Change order</Button>}
        </div>
      </TicketFrame>
    );
  }

  return (
    <TicketFrame>
      <h2 ref={headingRef} tabIndex={-1} className={`mb-3 ${HEADING}`}>Trade {name}</h2>
      <form ref={form} className="grid gap-3" noValidate onSubmit={(e) => { e.preventDefault(); nextPressedAt.current = e.timeStamp; review(); }}>
        {!allowed && <Alert tone="info">Your class can&apos;t buy {ASSET_PLURAL[quote.assetClass]} right now. You can sell what you own.</Alert>}
        {allowed && owns && (
          <Segmented<Side>
            label="Buy or sell" value={side} onChange={(next) => { setSide(next); clearAmount(); }}
            options={[{ value: "buy", label: "Buy" }, { value: "sell", label: "Sell" }]}
          />
        )}
        {!buying && available <= 0 ? (
          <Alert tone="info">All your shares are already in a waiting sell order. <Link href="/activity" className="underline">See it in Activity</Link></Alert>
        ) : (
          <>
            <div className="grid gap-3">
              <Segmented<AmountMode>
                size="sm" label="Enter the amount in" value={mode} onChange={(m) => { setMode(m); clearAmount(); }}
                options={[{ value: "dollars", label: "Dollars" }, { value: "shares", label: units === "coins" ? "Coins" : "Shares" }]}
              />
              <Input
                label={`How ${mode === "dollars" ? "much" : `many ${units}`} do you want to ${activeSide}?`}
                inputMode="decimal" autoComplete="off" placeholder="0" maxLength={14} error={amountProblem}
                prefix={mode === "dollars" ? "$" : undefined} suffix={mode === "shares" ? units : undefined}
                value={sellAll ? (mode === "dollars" ? (available * quote.price).toFixed(2) : qty(available)) : text}
                onChange={(e) => pickAmount(e.target.value)}
              />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick amounts">
                {buying ? (
                  (mode === "dollars" ? QUICK_DOLLARS : QUICK_SHARES).map((n) => (
                    <QuickButton key={n} onClick={() => pickAmount(String(n))}>{mode === "dollars" ? `$${n.toLocaleString("en-US")}` : sharesText(n)}</QuickButton>
                  ))
                ) : (
                  <>
                    <QuickButton onClick={() => pickPart(0.25)}>A quarter</QuickButton>
                    <QuickButton onClick={() => pickPart(0.5)}>Half</QuickButton>
                    <QuickButton onClick={() => { setText(""); setSellAll(true); }}>All of it</QuickButton>
                  </>
                )}
              </div>
            </div>

            <p className="rounded-control bg-sunken px-3 py-2 text-ink" aria-live="polite">
              {estimate && (!estimate.problem || estimate.problem === "small")
                ? <>{mode === "dollars" ? `About ${aboutShares}` : `About ${money(estimate.cents)}`}. <b className="font-num font-semibold">{money(estimate.cashAfterCents)}</b> left.</>
                : <>You have <b className="font-num font-semibold">{money(account.buyingPowerCents)}</b> to spend.</>}
            </p>

            {heavy && (
              <Alert tone="info">
                This would put about {share(estimate.weightAfter)} of your account in {name}. If its price drops, most of your account drops with it. It&apos;s your choice.
              </Alert>
            )}

            <div>
              <label htmlFor={reasonId} className="mb-1.5 block font-medium text-ink">
                Why are you making this trade?{!section.requireReason && <span className="font-normal text-ink-2"> (optional)</span>}
              </label>
              <textarea
                id={reasonId} rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
                required={section.requireReason} aria-invalid={reasonError} aria-describedby={`${reasonId}-hint`}
                className={`w-full rounded-control border bg-surface px-3 py-2 text-ink ${reasonError ? "border-loss" : "border-line-strong"}`}
              />
              <p id={`${reasonId}-hint`} className={`mt-1 text-sm ${reasonError ? "text-loss" : "text-ink-2"}`}>
                {reasonError ? "Write a reason before you go on. One sentence is enough." : "Your teacher can read this. Classmates can't."}
              </p>
            </div>

            <Button type="submit" size="lg">Next: check your order</Button>
            <p className="text-sm text-ink-2">{whenItFills(quote)}</p>
          </>
        )}
      </form>
    </TicketFrame>
  );
}

function TicketFrame({ heading, children }: { heading?: string; children: ReactNode }) {
  return (
    <section id="ticket" aria-label="Order" className="scroll-mt-20 rounded-card border border-line bg-raised p-card shadow-raised">
      {heading && <h2 className="mb-4 font-display text-xl font-semibold text-ink">{heading}</h2>}
      {children}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-ink-2">{label}</dt>
      <dd className={`text-right font-num text-ink ${strong ? "text-lg font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}

function QuickButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-10 rounded-control border border-line-strong bg-surface px-3 font-num text-sm text-ink hover:bg-sunken">
      {children}
    </button>
  );
}
