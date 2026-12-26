"use client";

import { useMemo, useState } from "react";
import { Card, Facts, Segmented, Select, Skeleton } from "@/components/ui";
import { LineChart, ScatterPlot } from "@/components/charts";
import { extent, ticks } from "@/components/charts/scale";
import { ResourceView } from "@/components/shared/feedback";
import { Reading } from "@/components/shared/reading";
import { api } from "@/lib/api";
import { dateShort, money, moneyCompact, price } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { useResource } from "@/lib/hooks/use-resource";
import { at, letter, pieces, steps, tidy } from "@/lib/math-lab";
import type { AssetDetail } from "@/lib/types";
import { wholeSharesOnly } from "@/lib/whole-shares";
import { Ask, Choice, Equation } from "./parts";

export interface Choosable { symbol: string; name: string }
/** Something the student owns: how many shares, and what the rest of the account is worth. */
export interface Owned { shares: number; restCents: number }
const ALWAYS: Choosable[] = [{ symbol: "SPY", name: "S&P 500 ETF" }, { symbol: "NKE", name: "Nike" }, { symbol: "AAPL", name: "Apple" }];
export const withFamiliar = (held: Choosable[]) => [...held, ...ALWAYS.filter((a) => !held.some((h) => h.symbol === a.symbol))];
export const optionOf = (c: Choosable) => ({ value: c.symbol, label: `${c.name} (${c.symbol.replace(/-USD$/, "")})` });

/** Grade 8 Unit 5. On the board (`board`) it names the lessons and explains; for a student the explanation waits for a tap. */
export function Functions({ held, owned, board }: { held: Choosable[]; owned?: Map<string, Owned>; board?: boolean }) {
  const { t } = useLang();
  const choices = useMemo(() => withFamiliar(held), [held]);
  const [picked, setPicked] = useState(choices[0].symbol);
  const { symbol, name } = choices.find((c) => c.symbol === picked) ?? choices[0];
  const asset = useResource(`asset:${symbol}:3M`, (signal) => api.asset(symbol, "3M", signal), { keepPrevious: true });
  return (
    <>
      <Select label={t("Investment")} className="max-w-sm" value={symbol} onChange={(e) => setPicked(e.target.value)} options={choices.map(optionOf)} />
      <ResourceView resource={asset} what={t("these prices")} skeleton={<Skeleton className="h-96" />}>
        {(detail) => {
          // While the next one loads, the old prices keep their own name.
          const shown = choices.find((c) => c.symbol === detail.quote.symbol)?.name ?? name;
          return (
            <>
              <PriceFunction detail={detail} name={shown} board={board} />
              <AccountFunction key={detail.quote.symbol} now={detail.quote.price} parts={!wholeSharesOnly(detail.quote.assetClass)} name={shown} owned={owned?.get(detail.quote.symbol)} board={board} />
            </>
          );
        }}
      </ResourceView>
    </>
  );
}

type PieceCount = "0" | "1" | "2" | "4";

function PriceFunction({ detail, name, board }: { detail: AssetDetail; name: string; board?: boolean }) {
  const { lang, t, tx } = useLang();
  const [count, setCount] = useState<PieceCount>("0");
  const { points } = detail;
  const values = points.map((p) => p.price);
  const title = t("Price is a function of the day");
  if (points.length < 3) return <Card title={title}><p className="text-ink-2">{t("There aren't enough days of prices yet. Pick another investment.")}</p></Card>;
  const day = (i: number) => dateShort(points[i].t, lang);
  const moves = steps(values);
  const split = pieces(values, Number(count));
  const knots = split.length ? [split[0].from, ...split.map((p) => p.to)] : [];
  const [low, high] = extent(values);
  return (
    <Card title={title} description={board ? "Lessons 2 to 7 and 10" : undefined}>
      <Reading>{t("The input is the day. The output is the price of {name} when that day ended. Each day has exactly one price, so price is a function of the day.", { name })}</Reading>
      <Facts className="mb-5" items={[[t("Days it rose"), moves.up], [t("Days it fell"), moves.down], [t("Lowest price"), price(low)], [t("Highest price"), price(high)]]} />
      <Choice label={t("Straight pieces")}>
        <Segmented label={t("Straight pieces")} size="sm" value={count} onChange={setCount} options={[{ value: "0", label: t("None|pieces") }, { value: "1", label: "1" }, { value: "2", label: "2" }, { value: "4", label: "4" }]} />
      </Choice>
      <LineChart
        height={320} yFormat={price} ariaLabel={t("{name}, price at the end of each day", { name })}
        series={[
          { id: "price", label: t("Price"), color: "accent", points: points.map((p) => ({ x: p.t, y: p.price })) },
          ...(knots.length ? [{ id: "pieces", label: t("Straight pieces"), color: 2 as const, points: knots.map((i) => ({ x: points[i].t, y: values[i] })) }] : []),
        ]}
      />
      {split.length > 0 && (
        <table className="mt-4 w-full max-w-2xl">
          <caption className="sr-only">{t("Rate of change of each piece")}</caption>
          <thead className="text-left text-sm text-ink-2"><tr><th scope="col" className="py-2 font-semibold">{t("From and to")}</th><th scope="col" className="py-2 text-right font-semibold">{t("Rate of change")}</th></tr></thead>
          <tbody>{split.map((p) => (
            <tr key={p.from} className="border-t border-line">
              <th scope="row" className="py-2.5 pr-4 text-left font-normal">{t("{from} to {to}", { from: day(p.from), to: day(p.to) })}</th>
              <td className="py-2.5 text-right">{Math.abs(p.slope) < 0.005 && Math.abs(values[p.to]) >= 1 ? t("about level")
                : tx(p.slope > 0 ? "up {amount} a day" : "down {amount} a day", { amount: <b className="font-num font-semibold">{Math.abs(values[p.to]) >= 1 ? money(Math.abs(p.slope) * 100) : price(Math.abs(p.slope))}</b> })}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <Ask board={board} questions={[
        "Where is the function increasing? Where is it decreasing?",
        "Turn it around: if you only know the price, can you always tell the day? Is the day a function of the price?",
        "How many straight pieces does it take before the model is good enough? What does it still miss?",
      ]} />
    </Card>
  );
}

type Spend = "mine" | "2500" | "5000" | "10000";
const AMOUNTS = [{ value: "2500", label: "$2,500" }, { value: "5000", label: "$5,000" }, { value: "10000", label: "$10,000" }] as const;
const whole = (dollars: number) => moneyCompact(dollars * 100);

/** `parts`: it can be bought in parts of a share, as crypto can. */
function AccountFunction({ now, parts, name, owned, board }: { now: number; parts: boolean; name: string; owned?: Owned; board?: boolean }) {
  const { t } = useLang();
  const [picked, setSpend] = useState<Spend>(owned ? "mine" : "5000");
  const options = [...(owned ? [{ value: "mine" as const, label: t("Mine") }] : []), ...AMOUNTS.filter((a) => parts || Number(a.value) >= now)];
  if (!options.length) return null; // one share costs more than a whole account
  const spend = options.some((o) => o.value === picked) ? picked : options[0].value;
  const mine = spend === "mine" ? owned : undefined;
  // Rounded first, so the equation gives the same answers as the table.
  const bought = Number(spend) / now;
  const shares = !mine && !parts ? Math.floor(bought + 1e-9) : mine && Number.isInteger(mine.shares) ? mine.shares : Number((mine ? mine.shares : bought).toPrecision(3));
  const rest = mine ? Math.round(mine.restCents / 100) : parts && spend === "10000" ? 0 : Math.round(10_000 - shares * now);
  const line = { slope: shares, intercept: rest };
  const inputs = ticks(0, now * 1.25, 5);
  const last = inputs[inputs.length - 1];
  // One scale for the made-up choices, so a steeper line really is a faster change.
  const top = mine ? at(line, last) : (10_000 / now) * last;
  const per = price(shares);
  const meaning = rest === 0 ? t("You own {shares} shares and nothing else. The line goes through zero, so the account is proportional to the price.", { shares: tidy(shares) })
    : mine ? t("The slope is {shares} because you own about that many shares. Each time the price goes up $1, your account goes up {amount}. The y-intercept is {rest}: your cash and everything else you own. This works only while the rest stays the same.", { shares: tidy(shares), amount: per, rest: whole(rest) })
    : spend === "10000" ? t("The slope is {shares}, the number of shares you own. You can only buy whole shares, so {cash} is left in cash. Without that cash, the account would be proportional to the price.", { shares: tidy(shares), cash: whole(rest) })
    : t("The slope is {shares}, the number of shares you own. Each time the price goes up $1, the account goes up {amount}. The y-intercept is {cash}, the cash you keep. If the price fell to $0, you would still have it.", { shares: tidy(shares), cash: whole(rest), amount: per });
  const label = t(owned ? "Which account" : "Spend on {name}", { name });
  return (
    <Card title={t("An account is a linear function of the price")} description={board ? "Lessons 3, 4, 7 and 8" : undefined}>
      <Choice label={label}>
        <Segmented label={label} size="sm" className={owned && "max-sm:grid max-sm:w-full max-sm:grid-cols-2"} value={spend} onChange={setSpend} options={options} />
      </Choice>
      <p className="mb-4 max-w-prose text-ink-2">{t(mine ? "This is your real account in the app, rounded." : !parts ? "This new $10,000 account spends up to {amount} on whole shares of {name}." : "This is a new $10,000 account that spends {amount} on {name}.", { amount: whole(Number(spend)), name })}</p>
      <Equation line={line} x={t("the price of one share of {name}", { name })} y={t("the value of the whole account")} />
      {board && <Reading>{meaning}</Reading>}
      <ScatterPlot
        points={inputs.map((x, i) => ({ id: String(x), label: t("Point {letter}", { letter: letter(i) }), x, y: at(line, x) }))} lines={[{ label: t("Account value"), ...line, color: "var(--accent)" }]}
        xLabel={t("Price of one share")} yLabel={t("Account value")} yRange={[0, top]} xFormat={(n) => (Number.isInteger(n) ? whole(n) : price(n))} yFormat={whole} ariaLabel={t("Account value at different prices of {name}", { name })}
      />
      <Ask key={spend} board={board} answer={board ? undefined : meaning} questions={[
        "What does the slope mean here? What does the y-intercept mean?",
        "Which choice makes the account change the most when the price changes? How can you tell from the graph?",
        "Which choice is closest to a proportional relationship? What would its y-intercept have to be?",
      ]} />
    </Card>
  );
}
