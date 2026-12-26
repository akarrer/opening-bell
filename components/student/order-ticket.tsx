"use client";

import Link from "next/link";
import { CircleCheck, CircleX, Hourglass, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Input, LinkButton, Segmented, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order, OrderRequest, Quote, Side } from "@/lib/types";
import { money, price, qty, share } from "@/lib/format";
import { toApiError, useSession, useStudentSession } from "@/lib/hooks/session";
import { usePortfolio } from "@/lib/hooks/student";
import { useLang } from "@/lib/hooks/lang";
import { say, type Lang } from "@/lib/i18n";
import { useAnnounce } from "@/components/shared/shell";
import { orderTitle, pendingWhen, shares, unit } from "@/components/shared/portfolio-parts";
import { ASSET_PLURAL, isUsListing, shortName } from "@/components/shared/text";
import { marketStatus, whenWords } from "@/lib/market-hours";
import { wholeSharesOnly } from "@/lib/whole-shares";
import { estimateOrder, floorShares, newClientId, sharesToSell, type AmountMode } from "./order-math";

const REASON_MAX = 500;
const QUICK_DOLLARS = [50, 100, 500, 1000];
const QUICK_SHARES = [1, 5, 10];
const HEADING = "scroll-mt-24 scroll-mb-24 font-display text-xl font-semibold text-ink outline-none";

type Step = "edit" | "review" | "done";

function whenItFills(quote: Quote, lang: Lang): string {
  if (quote.assetClass === "fund") return say(lang, "This fund has one price a day. Your order fills at its next daily price.");
  if (quote.gone) return say(lang, "Your order fills right away, at the last price.");
  if (quote.marketOpen) return say(lang, "The market is open. Your order fills right away.");
  if (!isUsListing(quote.symbol)) return say(lang, "Its market is closed. Your order fills when it next opens, at the opening price.");
  const now = Date.now(), { open, opens } = marketStatus(now);
  if (open) return say(lang, "Your order fills at the next price we get.");
  return say(lang, "The market is closed. Your order fills {when}, at the opening price.", { when: whenWords(opens, now, lang) });
}

/** The order waits for a later price instead of filling now. */
const waits = (quote: Quote) => !quote.gone && (quote.assetClass === "fund" || (quote.assetClass !== "crypto" && !quote.marketOpen));

/** With less than this share of the waiting orders left in cash, a normal overnight move can leave one of them short. */
const CUSHION = 0.05;

export function OrderTicket({ quote }: { quote: Quote }) {
  const { lang, t, tx, tm } = useLang();
  const portfolio = usePortfolio();
  const { expire } = useSession();
  const { section } = useStudentSession();
  const announce = useAnnounce();
  const reasonId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const stepped = useRef(false);

  const [side, setSide] = useState<Side>("buy");
  const whole = wholeSharesOnly(quote.assetClass);
  const [chosenMode, setMode] = useState<AmountMode>(whole ? "shares" : "dollars");
  const [text, setText] = useState("");
  const [sellAll, setSellAll] = useState(false);
  const [reason, setReason] = useState("");
  /** The box for a reason stays out of the way until someone wants it, unless the class requires one. */
  const [noting, setNoting] = useState(false);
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
    const heading = headingRef.current;
    if (!stepped.current || !heading) return;
    // The browser's own scroll on focus can leave the heading under the bar at the top. This one keeps its margin.
    const show = () => { if (document.activeElement === heading) heading.scrollIntoView({ block: "nearest" }); };
    heading.focus({ preventScroll: true });
    show();
    // After a trade, "What you own" can appear above the form a moment later and push the heading out of view.
    const settling = new ResizeObserver(show);
    settling.observe(document.body);
    const stop = setTimeout(() => settling.disconnect(), 2000);
    return () => { clearTimeout(stop); settling.disconnect(); };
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
  const units = unit(quote.assetClass, 2, lang);
  const sharesText = (n: number) => shares(n, quote.assetClass, lang);
  const kind = t(ASSET_PLURAL[quote.assetClass]);
  const heading = t("Trade {name}", { name });
  const account = portfolio.data;
  if (!account) {
    return (
      <TicketFrame heading={heading}>
        {portfolio.error ? (
          <Alert tone="danger" title={t("We couldn't load your cash")} action={<Button size="sm" variant="secondary" onClick={portfolio.reload}>{t("Try again")}</Button>}>
            {tm(portfolio.error.message)}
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
      setText(""); setSellAll(false); setReason(""); setNoting(false); setChecked(false); setResult(null); setError(null);
      goTo("edit");
    };
    return (
      <TicketFrame>
        <h2 ref={headingRef} tabIndex={-1} className={`${HEADING} flex items-start gap-2.5`}>
          {failed ? <CircleX className="mt-0.5 size-6 shrink-0 text-loss" aria-hidden /> : result.status === "pending" ? <Hourglass className="mt-0.5 size-6 shrink-0 text-ink-2" aria-hidden /> : <CircleCheck className="mt-0.5 size-6 shrink-0 text-gain" aria-hidden />}
          <span className="min-w-0">{failed ? t("Your order didn't go through") : result.status === "pending" ? t("Order placed") : orderTitle(result, lang)}</span>
        </h2>
        <div className="mt-2 grid gap-1 text-ink-2">
          {result.status === "filled" && result.totalCents !== null && result.price !== null && (
            <p>{tx(result.side === "buy" ? "You paid {total}, at {price} a {unit}." : "You got {total}, at {price} a {unit}.", {
              total: <b className="font-num font-semibold text-ink">{money(result.totalCents)}</b>, price: price(result.price), unit: unit(quote.assetClass, 1, lang),
            })}</p>
          )}
          {result.status === "pending" && <p>{orderTitle(result, lang)}. {pendingWhen(result, lang)}. {t("You can cancel it in Activity before then.")}</p>}
          {result.statusNote && result.status !== "pending" && <p>{tm(result.statusNote)}</p>}
          {portfolio.updatedAt > orderedAt && <p>{tx("You have {amount} to spend.", { amount: <b className="font-num font-semibold text-ink">{money(account.buyingPowerCents)}</b> })}</p>}
        </div>
        <div className="mt-6 grid gap-2">
          <LinkButton href="/home">{t("See my account")}</LinkButton>
          <Button variant="secondary" onClick={startOver}>{t("Make another trade")}</Button>
        </div>
      </TicketFrame>
    );
  }

  const available = sharesToSell(quote.symbol, account);
  const owns = account.holdings.some((h) => h.symbol === quote.symbol);
  const allowed = section.allowedAssets.includes(quote.assetClass) && !quote.gone;
  if (!section.tradingOpen && step === "edit") {
    return (
      <TicketFrame heading={heading}>
        {section.endedOn ? <Alert tone="info">{t("This class is over, so you can't trade.")}</Alert> : <Alert tone="warning" title={t("Trading is paused")}>{t("Your teacher has paused trading. You can trade again when they turn it back on.")}</Alert>}
      </TicketFrame>
    );
  }
  if (quote.gone && !owns) {
    return (
      <TicketFrame heading={heading}>
        <Alert tone="info" title={t("{name} no longer trades", { name })}>
          {t("You can't buy it. It may have been bought by another company, or closed.")} <Link href="/trade" className="underline">{t("Find something else")}</Link>
        </Alert>
      </TicketFrame>
    );
  }
  if (!allowed && !owns) {
    return (
      <TicketFrame heading={heading}>
        <Alert tone="info" title={t("Your class can't trade {kind}", { kind })}>
          {t("You can look at this one, but not buy it.")} <Link href="/trade" className="underline">{t("Find something else")}</Link>
        </Alert>
      </TicketFrame>
    );
  }

  const activeSide: Side = !allowed ? "sell" : owns ? side : "buy";
  const buying = activeSide === "buy";
  // Dollars are a handy way to say "as many as this buys". Whole shares are sold by the share.
  const mode: AmountMode = whole && !buying ? "shares" : chosenMode;
  /** The order is for an exact number of shares, so only its cost can still move. */
  const byShare = whole || mode === "shares" || sellAll;
  const estimate = estimateOrder({ side: activeSide, mode, text, sellAll, quote, portfolio: account, available });
  const amountProblem = (() => {
    if (!estimate) {
      if (text.trim()) return mode === "dollars" ? t("Enter dollars and cents, like 25.50.") : t(whole ? "Enter a whole number of {units}, like 2 or 5." : "Enter a number of {units}, like 2 or 0.5.", { units });
      return checked ? t("Enter an amount.") : undefined;
    }
    if (estimate.problem === "cash") return t("That's {cost}, but you have {cash} to spend. Enter a smaller amount.", { cost: money(estimate.askedCents), cash: money(account.buyingPowerCents) });
    if (estimate.problem === "one") return t("One share costs {price}. Enter at least that much.", { price: money(Math.ceil(quote.price * 100 - 1e-6)) });
    if (estimate.problem === "shares") return t("You can sell up to {shares}, worth about {value}.", { shares: whole ? sharesText(available) : `${qty(available)} ${units}`, value: money(Math.round(available * quote.price * 100)) });
    return estimate.problem === "small" && checked ? t("Orders must be at least $1.00.") : undefined;
  })();
  const reasonMissing = section.requireReason && !reason.trim();
  const reasonError = checked && reasonMissing;
  const aboutShares = estimate ? sharesText(Number(estimate.shares.toPrecision(6))) : `0 ${units}`;
  const action = sellAll
    ? t("Sell all your {name}", { name })
    : t(buying ? "Buy {amount} of {name}" : "Sell {amount} of {name}", { amount: byShare ? aboutShares : money(estimate?.cents ?? 0), name });
  const heavy = buying && (quote.assetClass === "stock" || quote.assetClass === "crypto")
    && estimate !== null && estimate.problem === null && estimate.weightAfter > 0.5;

  /** Whole shares only, so with less cash than one share costs there is nothing to fill in. */
  const oneShareCents = Math.round(quote.price * 100);
  const tooDear = whole && buying && oneShareCents > account.buyingPowerCents;
  /** Only amounts this account can pay for. */
  const quick = (mode === "dollars" ? QUICK_DOLLARS.filter((n) => n * 100 <= account.buyingPowerCents && (!whole || n >= quote.price)) : QUICK_SHARES.filter((n) => n * quote.price * 100 <= account.buyingPowerCents))
    .map((n) => ({ n, label: mode === "dollars" ? `$${n.toLocaleString("en-US")}` : sharesText(n) }));

  const pickAmount = (value: string) => { setSellAll(false); setText(value); };
  const clearAmount = () => { setText(""); setSellAll(false); setChecked(false); };
  const partOf = (part: number) => (whole ? Math.floor(available * part) : floorShares(available * part));
  const pickPart = (part: number) => {
    const n = partOf(part);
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
    else if (!byShare) request.dollarsCents = estimate.cents;
    else request.quantity = estimate.shares;
    if (reason.trim()) request.reason = reason.trim();
    try {
      const order = await api.placeOrder(request);
      setOrderedAt(portfolio.updatedAt);
      setResult(order);
      goTo("done");
      leaveReview();
      announce(`${order.status === "filled" ? orderTitle(order, lang) : order.status === "pending" ? `${t("Order placed")}. ${pendingWhen(order, lang)}` : t("Your order didn't go through")}.`);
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
    const tight = buying && byShare && !blocked && !error?.unsure && waits(quote) && estimate.cashAfterCents < (account.cashCents - account.buyingPowerCents + estimate.cents) * CUSHION;
    return (
      <TicketFrame>
        <h2 ref={headingRef} tabIndex={-1} className={HEADING}>{t("Check your order")}</h2>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          <Row label={t(buying ? "You buy" : "You sell")} value={t(byShare ? "{amount} of {name}" : "About {amount} of {name}", { amount: aboutShares, name })} />
          <Row label={t("Price now")} value={price(quote.price)} />
          <Row label={t(buying ? "Cost" : "You get about")} value={money(estimate.cents)} strong />
          {!error?.unsure && <Row label={t("Cash to spend after")} value={money(estimate.cashAfterCents)} />}
        </dl>
        <p className="mt-4 text-ink">{whenItFills(quote, lang)}</p>
        {tight ? <div className="mt-3"><Alert tone="info">{t("The price can go up before your order fills. You'd have only {cash} to cover that, so you may get fewer {units} or none.", { cash: money(estimate.cashAfterCents), units })}</Alert></div> : <p className="mt-1 text-sm text-ink-2">
          {byShare ? t("The total may change a little if the price moves first.") : t("The number of {units} may change a little if the price moves first.", { units })}
        </p>}
        {reason.trim() && (
          <p className="mt-4 break-words border-l-2 border-line-strong pl-3 text-sm text-ink"><span className="text-ink-2">{t("Why:")} </span>{reason.trim()}</p>
        )}
        {blocked && <div className="mt-4"><Alert tone="warning">{t("The price moved and this order no longer fits your account. Change the order to fix it.")}</Alert></div>}
        {error && (
          <div className="mt-4" role="alert">
            <Alert tone="danger" title={t(error.unsure ? "We're not sure the order went through" : "The order wasn't placed")}>
              {tm(error.message)}{error.unsure && ` ${t("You can press the button again. The same order won't be placed twice.")}`}
            </Alert>
          </div>
        )}
        <div className="mt-6 grid gap-2">
          <Button size="lg" loading={busy} disabled={blocked} onClick={(e) => { if (onPurpose(e)) void submit(); }}>{action}</Button>
          {error?.unsure
            ? <LinkButton variant="ghost" href="/activity">{t("See if it's in Activity")}</LinkButton>
            : <Button variant="ghost" disabled={busy} onClick={(e) => { if (!onPurpose(e)) return; setError(null); goTo("edit"); leaveReview(); }}>{t("Change order")}</Button>}
        </div>
      </TicketFrame>
    );
  }

  return (
    <TicketFrame>
      <h2 ref={headingRef} tabIndex={-1} className={`mb-3 short:mb-2 ${HEADING}`}>{heading}</h2>
      <form ref={form} className="grid gap-3 short:gap-2" noValidate onSubmit={(e) => { e.preventDefault(); nextPressedAt.current = e.timeStamp; review(); }}>
        {quote.gone && <Alert tone="info" title={t("{name} no longer trades", { name })}>{t("It may have been bought by another company, or closed. You can sell it at its last price.")}</Alert>}
        {!allowed && !quote.gone && <Alert tone="info">{t("Your class can't buy {kind} right now. You can sell what you own.", { kind })}</Alert>}
        {allowed && owns && (
          <Segmented<Side>
            label={t("Buy or sell")} value={side} onChange={(next) => { setSide(next); clearAmount(); }}
            options={[{ value: "buy", label: t("Buy") }, { value: "sell", label: t("Sell") }]}
          />
        )}
        {!buying && available <= 0 ? (
          <Alert tone="info">{t("All your shares are already in a waiting sell order.")} <Link href="/activity" className="underline">{t("See it in Activity")}</Link></Alert>
        ) : tooDear ? (
          <Alert tone="info" title={t("One share costs more than you have")}>
            {t("It's {price} a share, and you have {cash} to spend. You can only buy whole shares.", { price: money(oneShareCents), cash: money(account.buyingPowerCents) })} <Link href="/trade" className="underline">{t("Find something else")}</Link>
          </Alert>
        ) : (
          <>
            <div className="grid gap-3 short:gap-2">
              {(buying || !whole) && (
                <Segmented<AmountMode>
                  size="sm" label={t("Enter the amount in")} value={mode} onChange={(m) => { setMode(m); clearAmount(); }}
                  options={whole ? [{ value: "shares", label: t("Shares") }, { value: "dollars", label: t("Dollars") }]
                    : [{ value: "dollars", label: t("Dollars") }, { value: "shares", label: t("Coins") }]}
                />
              )}
              <Input
                label={mode === "dollars" ? t(buying ? "How much do you want to buy?" : "How much do you want to sell?")
                  : t(buying ? "How many {units} do you want to buy?" : "How many {units} do you want to sell?", { units })}
                inputMode="decimal" autoComplete="off" placeholder="0" maxLength={14} error={amountProblem}
                prefix={mode === "dollars" ? "$" : undefined} suffix={mode === "shares" ? units : undefined}
                value={sellAll ? (mode === "dollars" ? (available * quote.price).toFixed(2) : qty(available)) : text}
                onChange={(e) => pickAmount(e.target.value)}
              />
              {(!buying || quick.length > 0) && <div className="flex flex-wrap gap-2" role="group" aria-label={t("Quick amounts")}>
                {buying ? (
                  quick.map(({ n, label }) => <QuickButton key={n} onClick={() => pickAmount(String(n))}>{label}</QuickButton>)
                ) : (
                  <>
                    {partOf(0.25) > 0 && <QuickButton onClick={() => pickPart(0.25)}>{t("A quarter")}</QuickButton>}
                    {partOf(0.5) > 0 && <QuickButton onClick={() => pickPart(0.5)}>{t("Half")}</QuickButton>}
                    <QuickButton onClick={() => { setText(""); setSellAll(true); }}>{t("All of it")}</QuickButton>
                  </>
                )}
              </div>}
            </div>

            <p className="rounded-control bg-sunken ring-1 ring-(--well-edge) ring-inset px-3 py-2 text-ink" aria-live="polite">
              {estimate && (!estimate.problem || estimate.problem === "small")
                ? whole && mode === "dollars" ? tx("That buys {shares} for about {cost}. {cash} left.", { shares: aboutShares, cost: money(estimate.cents), cash: <b className="font-num font-semibold">{money(estimate.cashAfterCents)}</b> })
                : tx(buying ? "About {amount}. {cash} left." : "About {amount}. You'll have {cash} to spend.", { amount: mode === "dollars" ? aboutShares : money(estimate.cents), cash: <b className="font-num font-semibold">{money(estimate.cashAfterCents)}</b> })
                : buying ? tx("You have {amount} to spend.", { amount: <b className="font-num font-semibold">{money(account.buyingPowerCents)}</b> })
                : tx("You can sell {shares}, worth {value}.", { shares: sharesText(available), value: <b className="font-num font-semibold">{money(Math.round(available * quote.price * 100))}</b> })}
            </p>

            {heavy && (
              <Alert tone="info">
                {t("This would put about {share} of your account in {name}. If its price drops, most of your account drops with it. It's your choice.", { share: share(estimate.weightAfter), name })}
              </Alert>
            )}

            {!section.requireReason && !noting ? (
              <button type="button" onClick={() => setNoting(true)} className="-my-1 inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-control font-medium text-accent underline-offset-4 hover:underline">
                <Plus size={18} aria-hidden />{t("Add a reason")} <span className="font-normal text-ink-2">{t("(optional)")}</span>
              </button>
            ) : <div>
              <label htmlFor={reasonId} className="mb-1.5 block font-medium text-ink short:mb-1">
                {t("Why are you making this trade?")}{!section.requireReason && <span className="font-normal text-ink-2"> {t("(optional)")}</span>}
              </label>
              <textarea
                id={reasonId} rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
                autoFocus={noting} required={section.requireReason} aria-invalid={reasonError} aria-describedby={`${reasonId}-hint`}
                className={`block w-full rounded-control border bg-surface px-3 py-2 text-ink short:h-11 ${reasonError ? "border-loss" : "border-line-strong"}`}
              />
              <p id={`${reasonId}-hint`} className={`mt-1 text-sm ${reasonError ? "text-loss" : "text-ink-2"}`}>
                {t(reasonError ? "Write a reason before you go on. One sentence is enough." : "Your teacher can read this. Classmates can't.")}
              </p>
            </div>}

            <Button type="submit" size="lg">{t("Next: check your order")}</Button>
            <p className="text-sm text-ink-2">{whenItFills(quote, lang)}</p>
          </>
        )}
      </form>
    </TicketFrame>
  );
}

function TicketFrame({ heading, children }: { heading?: string; children: ReactNode }) {
  const { t } = useLang();
  return (
    <section id="ticket" aria-label={t("Order")} className="scroll-mt-20 rounded-card border border-line bg-raised p-card shadow-raised">
      {heading && <h2 className="mb-4 font-display text-xl font-semibold text-ink">{heading}</h2>}
      {children}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      {/* An amount of money can't wrap, so next to one the label does. */}
      <dt className={`text-ink-2 ${/\s/.test(value) ? "shrink-0" : ""}`}>{label}</dt>
      <dd className={`text-right font-num text-ink ${strong ? "text-lg font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}

function QuickButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-10 flex-1 rounded-control border border-edge bg-surface px-3 whitespace-nowrap font-num text-sm text-ink hover:bg-sunken">
      {children}
    </button>
  );
}
