"use client";

import { useState } from "react";
import { Button, Card, Input, Segmented, Select } from "@/components/ui";
import { ScatterPlot, type PlotLine } from "@/components/charts";
import { Key } from "@/components/charts/frame";
import { extent } from "@/components/charts/scale";
import { share } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { at, averageMiss, bestLine, equation, through, tidy, trendOf, twoWay } from "@/lib/math-lab";
import { Ask, Equation, Slider } from "./parts";

/** Words already in the reader's language. `one` fits "For each ...", `many` fits "goes up 2 ...". */
export interface Axis { label: string; /** The label inside a sentence. */ inText: string; one: string; many: string; format(n: number): string }
export const percentOf = (n: number) => `${tidy(n)}%`;
interface Dot { id: string; label: string; x: number; y: number }

/** Grade 8 Unit 6, lessons 1 to 8: a line to move, its equation, predictions, then the computer's line. */
export function Fit({ points, x, y, mine: me }: { points: Dot[]; x: Axis; y: Axis; mine?: string }) {
  const { t, tx } = useLang();
  const [x0, x1] = extent(points.map((p) => p.x)), [y0, y1] = extent(points.map((p) => p.y));
  const middle = (y0 + y1) / 2, room = (y1 - y0) * 0.25 || 1;
  const [ends, setEnds] = useState({ left: middle, right: middle });
  const [shown, setShown] = useState(false);
  const [guess, setGuess] = useState("");
  const mine = through({ x: x0, y: ends.left }, { x: x1, y: ends.right });
  const best = bestLine(points);
  if (!mine || !best) return <p className="text-ink-2">{t("Every point has the same number for “{label}”, so there's nothing to compare. Pick something else.", { label: x.label })}</p>;

  const lines: PlotLine[] = [{ label: t("Your line"), ...mine, color: "var(--ink)" }, ...(shown ? [{ label: t("Computer's line"), ...best, color: "var(--chart-2)", dash: true }] : [])];
  const mineMiss = averageMiss(points, mine), bestMiss = averageMiss(points, best);
  const far = (n: number) => `${tidy(n)} ${y.many}`;
  const typed = guess.trim() === "" ? NaN : Number(guess.replace(/[,%$\s]/g, "").replace(/\u2212/g, "-"));
  const trend = trendOf(best.r);
  const slopeWords = (slope: number) => {
    const size = tidy(Math.abs(slope));
    return size === "0" ? t("The line is flat.") : t(slope > 0 ? "For each {one}, the line goes up {size} {many}." : "For each {one}, the line goes down {size} {many}.", { one: x.one, size, many: y.many });
  };
  return (
    <>
      <ScatterPlot points={points} mine={me} lines={lines} height={380} xLabel={x.label} yLabel={y.label} xFormat={x.format} yFormat={y.format} ariaLabel={t("Scatter plot: {x} across, {y} up", { x: x.label, y: y.label })} />
      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <section aria-label={t("Move your line")}>
          <h3 className="mb-3 text-lg font-semibold text-ink">{t("Move your line")}</h3>
          <Slider label={t("Left end")} value={ends.left} min={y0 - room} max={y1 + room} text={y.format(ends.left)} onChange={(left) => setEnds({ ...ends, left })} />
          <Slider label={t("Right end")} value={ends.right} min={y0 - room} max={y1 + room} text={y.format(ends.right)} onChange={(right) => setEnds({ ...ends, right })} />
          <Input label={t("Use your line to predict")} hint={t("Type a value for x ({label}).", { label: x.label })} inputMode="text" autoComplete="off" className="mt-5 sm:max-w-72" value={guess} onChange={(e) => setGuess(e.target.value)} />
          <p aria-live="polite" className="mt-2 text-ink lg:min-h-12 xl:min-h-6">
            {guess.trim() !== "" && (Number.isFinite(typed)
              ? <>{tx("Your line predicts {number}.", { number: <b className="font-num font-semibold">{y.format(at(mine, typed))}</b> })} {typed < x0 || typed > x1 ? t("That's outside the data, so trust it less.") : ""}</>
              : t("Type a number, like 4."))}
          </p>
        </section>
        <section aria-label={t("Equations")}>
          <Equation line={mine} x={x.inText} y={y.inText} />
          <p className="max-w-prose text-ink-2">{slopeWords(mine.slope)} {tx("On average, points are {distance} above or below it.", { distance: <b className="font-num font-semibold text-ink">{far(mineMiss)}</b> })}</p>
          <Button variant="secondary" className="mt-4" aria-expanded={shown} onClick={() => setShown(!shown)}>{t(shown ? "Hide the computer's line" : "Show the computer's line")}</Button>
          {shown && (
            <div className="mt-4 max-w-prose text-ink-2">
              <p className="font-num text-xl font-semibold text-ink">{equation(best)}</p>
              <p className="mt-1">
                {trend === "none" ? t("The points don't follow this line closely, so there's no clear linear association.")
                  : `${t(trend === "positive" ? "The points show a positive association." : "The points show a negative association.")} ${slopeWords(best.slope)}`}{" "}
                {t("On average, points are {distance} away.", { distance: far(bestMiss) })}
              </p>
              {mineMiss < bestMiss && <p className="mt-2">{t("Your line has a smaller average distance. That can happen: the computer squares each distance, so far-away points count extra.")}</p>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/** Two pickers that never hold the same thing: picking what the other one has swaps them. */
export function usePair<Id extends string>(first: Id, second: Id) {
  const [[a, b], set] = useState<[Id, Id]>([first, second]);
  return { a, b, pickA: (id: Id) => set(id === b ? [b, a] : [id, b]), pickB: (id: Id) => set(id === a ? [b, a] : [a, id]) };
}
export function PairPicker<Id extends string>({ labels, pair, options }: { labels: [string, string]; pair: ReturnType<typeof usePair<Id>>; options: { value: Id; label: string }[] }) {
  return (
    <div className="mb-5 grid gap-4 sm:max-w-2xl sm:grid-cols-2">
      <Select label={labels[0]} value={pair.a} onChange={(e) => pair.pickA(e.target.value as Id)} options={options} />
      <Select label={labels[1]} value={pair.b} onChange={(e) => pair.pickB(e.target.value as Id)} options={options} />
    </div>
  );
}

export interface Question<T> { label: string; yes: string; no: string; test(item: T): boolean }

/** Lessons 9 and 10. `heading` names the count column, `count` says "12 students" or "40 days". */
export function TwoWayTable<T, Id extends string>({ items, questions, start, heading, count, board, extra }: {
  items: T[]; questions: Record<Id, Question<T>>; start: [NoInfer<Id>, NoInfer<Id>]; heading: string; count(n: number): string; board?: boolean; extra: Phrase;
}) {
  const { t } = useLang();
  const pair = usePair<Id>(...start);
  const [mode, setMode] = useState<"count" | "percent">("count");
  const r = questions[pair.a], c = questions[pair.b];
  const counts = twoWay(items, r.test, c.test);
  const rows = [{ label: r.yes, yes: counts.yesYes, no: counts.yesNo }, { label: r.no, yes: counts.noYes, no: counts.noNo }];
  const total = { label: t("Total"), yes: counts.yesYes + counts.noYes, no: counts.yesNo + counts.noNo };
  const cell = (n: number, of: number) => (mode === "count" ? n : of ? share(n / of) : "—");
  const colors = ["var(--chart-1)", "var(--chart-2)"];
  return (
    <Card title={t("Two-way table: do these go together?")} description={board ? "Lessons 9 and 10" : undefined}>
      <PairPicker labels={[t("Rows"), t("Columns")]} pair={pair} options={(Object.keys(questions) as Id[]).map((id) => ({ value: id, label: questions[id].label }))} />
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section aria-label={t("Two-way table")}>
          <Segmented label={t("Show")} size="sm" value={mode} onChange={setMode} options={[{ value: "count", label: heading }, { value: "percent", label: t("Percent of row") }]} />
          <table className="mt-3 w-full table-fixed">
            <caption className="sr-only">{`${r.label} / ${c.label}`}</caption>
            <thead className="align-bottom text-sm text-ink-2"><tr><td className="w-[34%]" /><th scope="col" className="py-2 pl-3 text-right max-[18rem]:pl-1.5 font-semibold text-balance">{c.yes}</th><th scope="col" className="py-2 pl-3 text-right max-[18rem]:pl-1.5 font-semibold text-balance">{c.no}</th><th scope="col" className="py-2 w-[18%] pl-3 text-right max-[18rem]:w-[22%] max-[18rem]:pl-1.5 font-semibold">{t("Total")}</th></tr></thead>
            <tbody>{[...rows, total].map((row) => (
              <tr key={row.label} className="border-t border-line last:font-semibold">
                <th scope="row" className="py-3 text-left font-medium text-ink">{row.label}</th>
                {[row.yes, row.no, row.yes + row.no].map((n, i) => <td key={i} className="py-3 pl-3 text-right font-num text-lg max-[18rem]:pl-1.5">{cell(n, row.yes + row.no)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </section>
        <section aria-label={t("Segmented bars")}>
          <ul className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">{[c.yes, c.no].map((label, i) => <li key={label} className="inline-flex items-center gap-1.5"><Key color={colors[i]} />{label}</li>)}</ul>
          <div className="mt-3 grid gap-5">{rows.map((row) => {
            const n = row.yes + row.no;
            return (
              <div key={row.label}>
                <p className="mb-1.5 flex items-baseline justify-between gap-4"><span className="font-medium text-ink">{row.label}</span><span className="text-sm text-ink-2">{count(n)}</span></p>
                {n === 0 ? <p className="text-ink-2">{t("Nothing is in this group.")}</p> : (
                  <>
                    <div aria-hidden="true" className="flex h-9 gap-0.5 overflow-hidden rounded-[4px]">{[row.yes, row.no].map((k, i) => k > 0 && <span key={i} className="chart-mark" style={{ width: `${(k / n) * 100}%`, background: colors[i] }} />)}</div>
                    <p className="mt-1 flex justify-between font-num text-sm text-ink"><span>{share(row.yes / n)}<span className="sr-only"> {c.yes}</span></span><span>{share(row.no / n)}<span className="sr-only"> {c.no}</span></span></p>
                  </>
                )}
              </div>
            );
          })}</div>
        </section>
      </div>
      <Ask board={board} questions={["Why do we compare percents and not just the counts?", "Do the two bars look about the same or different? What does that say about an association?", extra]} />
    </Card>
  );
}
