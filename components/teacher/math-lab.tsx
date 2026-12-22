"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Button, Card, Facts, Input, Segmented, Select, Skeleton } from "@/components/ui";
import { LineChart, ScatterPlot, type PlotLine } from "@/components/charts";
import { Key } from "@/components/charts/frame";
import { extent, ticks } from "@/components/charts/scale";
import { api } from "@/lib/api";
import type { Analytics, AssetDetail, StudentRow } from "@/lib/types";
import { dateShort, moneyCompact, price, share } from "@/lib/format";
import { averageMiss, at, bestLine, equation, letter, pieces, steps, through, tidy, trendOf, twoWay } from "@/lib/math-lab";
import { useResource } from "@/lib/hooks/use-resource";
import { ResourceView } from "@/components/shared/feedback";
import { Reading } from "@/components/shared/reading";
import { plainName, plural } from "@/components/shared/text";
import { MIN_GROUP } from "./analytics-panels";

/** Made to be shown on the board: no names or nicknames anywhere, and nothing links to a student. */
export function MathLab({ data }: { data: Analytics }) {
  const router = useRouter();
  const pathname = usePathname();
  const unit = useSearchParams().get("unit") === "6" ? "6" : "5";
  return (
    <div className="grid grid-cols-1 gap-gap">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <Segmented label="Unit" value={unit} onChange={(u) => router.replace(`${pathname}?tab=math${u === "6" ? "&unit=6" : ""}`, { scroll: false })}
          options={[{ value: "5", label: "Unit 5: Functions" }, { value: "6", label: "Unit 6: Data" }]} className="max-sm:w-full" />
        <p className="text-ink-2">Safe to show the class. There are no names or nicknames here.</p>
      </div>
      {unit === "5" ? <Functions data={data} /> : <ClassData data={data} />}
    </div>
  );
}

function Ask({ children }: { children: ReactNode[] }) {
  return (
    <div className="mt-6 border-t border-line pt-4">
      <h3 className="font-semibold text-ink">Ask the class</h3>
      <ul className="mt-1.5 grid max-w-prose list-disc gap-1.5 pl-5 text-ink-2">{children.map((q, i) => <li key={i}>{q}</li>)}</ul>
    </div>
  );
}

// ---------- Unit 5 ----------

const ALWAYS = [{ symbol: "SPY", name: "S&P 500 ETF" }, { symbol: "NKE", name: "Nike" }, { symbol: "AAPL", name: "Apple" }];

function Functions({ data }: { data: Analytics }) {
  const choices = useMemo(() => {
    const held = data.topHoldings.map((h) => ({ symbol: h.symbol, name: plainName(h) }));
    return [...held, ...ALWAYS.filter((a) => !held.some((h) => h.symbol === a.symbol))];
  }, [data.topHoldings]);
  const [picked, setPicked] = useState(choices[0].symbol);
  const symbol = choices.some((c) => c.symbol === picked) ? picked : choices[0].symbol;
  const name = choices.find((c) => c.symbol === symbol)!.name;
  const asset = useResource(`asset:${symbol}:3M`, (signal) => api.asset(symbol, "3M", signal), { keepPrevious: true });
  return (
    <>
      <Select label="Investment" className="max-w-sm" value={symbol} onChange={(e) => setPicked(e.target.value)} options={choices.map((c) => ({ value: c.symbol, label: `${c.name} (${c.symbol.replace(/-USD$/, "")})` }))} />
      <ResourceView resource={asset} what="these prices" skeleton={<Skeleton className="h-96" />}>
        {(detail) => (
          <>
            <PriceFunction detail={detail} name={name} />
            <AccountFunction key={detail.quote.symbol} now={detail.quote.price} name={name} />
          </>
        )}
      </ResourceView>
    </>
  );
}

const PIECES = [{ value: "0", label: "None" }, { value: "1", label: "1" }, { value: "2", label: "2" }, { value: "4", label: "4" }] as const;

function PriceFunction({ detail, name }: { detail: AssetDetail; name: string }) {
  const [count, setCount] = useState<(typeof PIECES)[number]["value"]>("0");
  const { points } = detail;
  const values = points.map((p) => p.price);
  if (points.length < 3) return <Card title="Price is a function of the day"><p className="text-ink-2">There aren&apos;t enough days of prices yet. Pick another investment.</p></Card>;
  const day = (i: number) => dateShort(points[i].t);
  const moves = steps(values);
  const split = pieces(values, Number(count));
  const knots = split.length ? [split[0].from, ...split.map((p) => p.to)] : [];
  const [low, high] = extent(values);
  return (
    <Card title="Price is a function of the day" description="Lessons 2 to 7 and 10">
      <Reading>The input is the day. The output is {name}&apos;s price when that day ended. Each day has exactly one price, so price is a function of the day.</Reading>
      <Facts className="mb-5" items={[["Days it rose", moves.up], ["Days it fell", moves.down], ["Lowest price", price(low)], ["Highest price", price(high)]]} />
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span aria-hidden="true" className="font-semibold text-ink">Straight pieces</span>
        <Segmented label="Straight pieces" size="sm" value={count} onChange={setCount} options={[...PIECES]} />
      </div>
      <LineChart
        height={320} yFormat={price} xFormat={dateShort} ariaLabel={`${name}, price at the end of each day`}
        series={[
          { id: "price", label: "Price", color: "accent", points: points.map((p) => ({ x: p.t, y: p.price })) },
          ...(knots.length ? [{ id: "pieces", label: "Straight pieces", color: 2 as const, points: knots.map((i) => ({ x: points[i].t, y: values[i] })) }] : []),
        ]}
      />
      {split.length > 0 && (
        <table className="mt-4 w-full max-w-2xl">
          <caption className="sr-only">Rate of change of each piece</caption>
          <thead className="text-left text-sm text-ink-2"><tr><th scope="col" className="py-2 font-semibold">From and to</th><th scope="col" className="py-2 text-right font-semibold">Rate of change</th></tr></thead>
          <tbody>{split.map((p) => (
            <tr key={p.from} className="border-t border-line">
              <th scope="row" className="py-2.5 pr-4 text-left font-normal">{day(p.from)} to {day(p.to)}</th>
              <td className="py-2.5 text-right">{Math.abs(p.slope) < 0.005 && Math.abs(values[p.to]) >= 1 ? "about level" : <>{p.slope > 0 ? "up" : "down"} <b className="font-num font-semibold">{price(Math.abs(p.slope))}</b> a day</>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <Ask>{[
        "Where is the function increasing? Where is it decreasing?",
        "Turn it around: if you only know the price, can you always tell the day? Is the day a function of the price?",
        "How many straight pieces does it take before the model is good enough? What does it still miss?",
      ]}</Ask>
    </Card>
  );
}

const SPEND = [{ value: "2500", label: "$2,500" }, { value: "5000", label: "$5,000" }, { value: "10000", label: "All $10,000" }] as const;
const whole = (dollars: number) => moneyCompact(dollars * 100);

function AccountFunction({ now, name }: { now: number; name: string }) {
  const [spend, setSpend] = useState<(typeof SPEND)[number]["value"]>("5000");
  // Rounded first, so the equation on the board gives the same answers as the table.
  const shares = Number((Number(spend) / now).toPrecision(3));
  const cash = spend === "10000" ? 0 : Math.round(10_000 - shares * now);
  const line = { slope: shares, intercept: cash };
  const inputs = ticks(0, now * 1.25, 5);
  // One scale for all three choices, so a steeper line really is a faster change.
  const top = (10_000 / now) * inputs[inputs.length - 1];
  return (
    <Card title="An account is a linear function of the price" description="Lessons 3, 4, 7 and 8">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span aria-hidden="true" className="font-semibold text-ink">Spend on {name}</span>
        <Segmented label={`Spend on ${name}`} size="sm" value={spend} onChange={setSpend} options={[...SPEND]} />
      </div>
      <Equation line={line} x={`the price of one share of ${name}`} y="the value of the whole account" />
      <Reading>
        {cash === 0
          ? <>You own {tidy(shares)} shares and no cash. The line goes through zero, so the account is proportional to the price.</>
          : <>You own {tidy(shares)} shares and keep {whole(cash)} in cash. Each time the price goes up $1, the account goes up {price(shares)}. If the price fell to $0, you would still have the cash.</>}
      </Reading>
      <ScatterPlot
        points={inputs.map((x, i) => ({ id: String(x), label: `Point ${letter(i)}`, x, y: at(line, x) }))} lines={[{ label: "Account value", ...line, color: "var(--accent)" }]}
        xLabel="Price of one share" yLabel="Account value" yRange={[0, top]} xFormat={(n) => (Number.isInteger(n) ? whole(n) : price(n))} yFormat={whole} ariaLabel={`Account value at different prices of ${name}`}
      />
      <Ask>{[
        "What does the slope mean here? What does the y-intercept mean?",
        "Which choice makes the account change the most when the price changes? How can you tell from the graph?",
        "Which choice is a proportional relationship? Why aren't the others?",
      ]}</Ask>
    </Card>
  );
}

function Equation({ line, x, y }: { line: { slope: number; intercept: number }; x: string; y: string }) {
  return (
    <div className="mb-4 rounded-control bg-sunken px-4 py-3">
      <p className="font-num text-2xl font-semibold text-ink">{equation(line)}</p>
      <p className="mt-1 text-sm text-ink-2"><i>x</i> is {x}. <i>y</i> is {y}.</p>
    </div>
  );
}

// ---------- Unit 6 ----------

interface Measure { label: string; of(s: StudentRow): number; format(n: number): string; /** "For each ... more" */ one: string; /** "goes up 2 ..." */ many: string }
const percentOf = (n: number) => `${tidy(n)}%`;
const MEASURES = {
  owned: { label: "Investments owned", of: (s) => s.holdingsCount, format: tidy, one: "1 more investment", many: "investments" },
  trades: { label: "Trades made", of: (s) => s.tradeCount, format: tidy, one: "1 more trade", many: "trades" },
  spread: { label: "Spread-out score", of: (s) => s.diversification, format: tidy, one: "1 more point of spread-out score", many: "points" },
  biggest: { label: "Biggest holding, % of account", of: (s) => (s.topHolding?.weight ?? 0) * 100, format: percentOf, one: "1 more percentage point in the biggest holding", many: "percentage points" },
  cash: { label: "Cash, % of account", of: (s) => s.cashPct * 100, format: percentOf, one: "1 more percentage point in cash", many: "percentage points" },
  gain: { label: "Return, %", of: (s) => s.gainPct * 100, format: percentOf, one: "1 more percentage point of return", many: "percentage points" },
} satisfies Record<string, Measure>;
type MeasureId = keyof typeof MEASURES;
const MEASURE_IDS = Object.keys(MEASURES) as MeasureId[];

function ClassData({ data }: { data: Analytics }) {
  const students = useMemo(() => data.students.filter((s) => s.tradeCount > 0).sort((a, b) => (a.id < b.id ? -1 : 1)), [data.students]);
  if (students.length < MIN_GROUP) {
    return (
      <Card title="Your class as a data set">
        <p className="max-w-prose text-ink-2">These charts show up when {MIN_GROUP} students have traded. So far {students.length === 1 ? "1 has" : `${students.length} have`}. With fewer, people could guess whose point is whose.</p>
      </Card>
    );
  }
  return <><FitALine students={students} /><TwoWayTable students={students} /></>;
}

function FitALine({ students }: { students: StudentRow[] }) {
  const [xId, setX] = useState<MeasureId>("owned");
  const [yId, setY] = useState<MeasureId>("cash");
  const list = MEASURE_IDS.map((id) => ({ value: id, label: MEASURES[id].label }));
  // Picking what the other one already has swaps them.
  const chooseX = (id: MeasureId) => { if (id === yId) setY(xId); setX(id); };
  const chooseY = (id: MeasureId) => { if (id === xId) setX(yId); setY(id); };
  return (
    <Card title="Scatter plot: does this predict that?" description="Lessons 1 to 8">
      <div className="mb-5 grid gap-4 sm:max-w-2xl sm:grid-cols-2">
        <Select label="Across (x)" value={xId} onChange={(e) => chooseX(e.target.value as MeasureId)} options={list} />
        <Select label="Up (y)" value={yId} onChange={(e) => chooseY(e.target.value as MeasureId)} options={list} />
      </div>
      <Fit key={`${xId}:${yId}`} students={students} x={MEASURES[xId]} y={MEASURES[yId]} />
      <Ask>{[
        "Pick one point. What do its two numbers tell you about that student's account?",
        "Is there an association? Is it positive or negative? Is it linear?",
        "Do you see any clusters or outliers? What could explain them?",
        "Does changing x cause y to change, or do they just go together?",
      ]}</Ask>
    </Card>
  );
}

function Fit({ students, x, y }: { students: StudentRow[]; x: Measure; y: Measure }) {
  const points = students.map((s, i) => ({ id: s.id, label: `Point ${letter(i)}`, x: x.of(s), y: y.of(s) }));
  const [x0, x1] = extent(points.map((p) => p.x)), [y0, y1] = extent(points.map((p) => p.y));
  const middle = (y0 + y1) / 2, room = (y1 - y0) * 0.25 || 1;
  const [ends, setEnds] = useState({ left: middle, right: middle });
  const [shown, setShown] = useState(false);
  const [guess, setGuess] = useState("");
  const mine = through({ x: x0, y: ends.left }, { x: x1, y: ends.right });
  const best = bestLine(points);
  if (!mine || !best) return <p className="text-ink-2">Every student has the same number for &ldquo;{x.label}&rdquo;, so there&apos;s nothing to compare. Pick something else.</p>;

  const lines: PlotLine[] = [{ label: "Our line", ...mine, color: "var(--ink)" }, ...(shown ? [{ label: "Computer's line", ...best, color: "var(--chart-2)", dash: true }] : [])];
  const mineMiss = averageMiss(points, mine), bestMiss = averageMiss(points, best);
  const far = (n: number) => `${tidy(n)} ${y.many}`;
  const typed = guess.trim() === "" ? NaN : Number(guess.replace(/[,%$\s]/g, ""));
  const trend = trendOf(best.r);
  return (
    <>
      <ScatterPlot points={points} lines={lines} height={380} xLabel={x.label} yLabel={y.label} xFormat={x.format} yFormat={y.format} ariaLabel={`${y.label} and ${x.label.toLowerCase()} for each student`} />
      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <section aria-label="Our line">
          <h3 className="mb-3 text-lg font-semibold text-ink">Move our line</h3>
          <Slider label="Left end" value={ends.left} min={y0 - room} max={y1 + room} text={y.format(ends.left)} onChange={(left) => setEnds({ ...ends, left })} />
          <Slider label="Right end" value={ends.right} min={y0 - room} max={y1 + room} text={y.format(ends.right)} onChange={(right) => setEnds({ ...ends, right })} />
          <Input label="Use our line to predict" hint={`Type a number for "${x.label.toLowerCase()}".`} inputMode="decimal" autoComplete="off" className="mt-5 max-w-72" value={guess} onChange={(e) => setGuess(e.target.value)} />
          <p aria-live="polite" className="mt-2 min-h-12 text-ink">
            {guess.trim() !== "" && (Number.isFinite(typed)
              ? <>Our line predicts <b className="font-num font-semibold">{y.format(at(mine, typed))}</b>. {typed < x0 || typed > x1 ? "That's outside our data, so trust it less." : ""}</>
              : "Type a number, like 4.")}
          </p>
        </section>
        <section aria-label="Equation and computer's line">
          <Equation line={mine} x={x.label.toLowerCase()} y={y.label.toLowerCase()} />
          <p className="max-w-prose text-ink-2">{slopeSentence("our line", mine.slope, x, y)} On average, points are <b className="font-num font-semibold text-ink">{far(mineMiss)}</b> above or below it.</p>
          <Button variant="secondary" className="mt-4" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? "Hide the computer's line" : "Show the computer's line"}</Button>
          {shown && (
            <div className="mt-4 max-w-prose text-ink-2">
              <p className="font-num text-xl font-semibold text-ink">{equation(best)}</p>
              <p className="mt-1">
                {trend === "none" ? "The points don't follow this line closely, so there's no clear linear association."
                  : `The points show a ${trend} association. ${slopeSentence("this line", best.slope, x, y)}`} On average, points are {far(bestMiss)} away.
              </p>
              {mineMiss < bestMiss && <p className="mt-2">Our line has a smaller average distance. That can happen: the computer squares each distance, so far-away points count extra.</p>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function slopeSentence(which: string, slope: number, x: Measure, y: Measure) {
  const size = tidy(Math.abs(slope));
  return size === "0" ? `${which[0].toUpperCase()}${which.slice(1)} is flat.` : `For each ${x.one}, ${which} goes ${slope > 0 ? "up" : "down"} ${size} ${y.many}.`;
}

function Slider({ label, value, min, max, text, onChange }: { label: string; value: number; min: number; max: number; text: string; onChange(n: number): void }) {
  const id = useId();
  return (
    <div className="mb-2">
      <div className="flex items-baseline justify-between gap-4"><label htmlFor={id} className="font-medium text-ink">{label}</label><span className="font-num text-ink-2">{text}</span></div>
      <input id={id} type="range" min={min} max={max} step={(max - min) / 200} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} className="block h-11 w-full cursor-pointer accent-accent" />
    </div>
  );
}

interface Question { label: string; yes: string; no: string; test(s: StudentRow): boolean }

function TwoWayTable({ students }: { students: StudentRow[] }) {
  const questions = useMemo(() => {
    const sorted = students.map((s) => s.tradeCount).sort((a, b) => a - b), usual = sorted[Math.floor((sorted.length - 1) / 2)];
    return {
      trades: { label: `Made more than ${plural(usual, "trade")}`, yes: `More than ${plural(usual, "trade")}`, no: `${usual} or fewer`, test: (s) => s.tradeCount > usual },
      spread: { label: "Spread-out score of 50 or more", yes: "Score 50 or more", no: "Score under 50", test: (s) => s.diversification >= 50 },
      crypto: { label: "Owns crypto", yes: "Owns crypto", no: "No crypto", test: (s) => s.owns.includes("crypto") },
      funds: { label: "Owns an ETF or mutual fund", yes: "Owns a fund", no: "No fund", test: (s) => s.owns.includes("etf") || s.owns.includes("fund") },
      cash: { label: "Keeps half or more in cash", yes: "Half or more in cash", no: "Less than half in cash", test: (s) => s.cashPct >= 0.5 },
      up: { label: "Account is up", yes: "Account is up", no: "Not up", test: (s) => s.gainPct > 0 },
      ahead: { label: "Ahead of the S&P 500", yes: "Ahead of S&P 500", no: "Not ahead", test: (s) => s.beatBenchmark === true },
    } satisfies Record<string, Question>;
  }, [students]);
  type Id = keyof typeof questions;
  const [rowId, setRow] = useState<Id>("funds");
  const [colId, setCol] = useState<Id>("up");
  const [mode, setMode] = useState<"count" | "percent">("count");
  const r: Question = questions[rowId], c: Question = questions[colId];
  const t = twoWay(students, r.test, c.test);
  const rows = [{ label: r.yes, yes: t.yesYes, no: t.yesNo }, { label: r.no, yes: t.noYes, no: t.noNo }];
  const total = { label: "Total", yes: t.yesYes + t.noYes, no: t.yesNo + t.noNo };
  const cell = (n: number, of: number) => (mode === "count" ? n : of ? share(n / of) : "—");
  const list = (Object.keys(questions) as Id[]).map((id) => ({ value: id, label: questions[id].label }));
  const chooseRow = (id: Id) => { if (id === colId) setCol(rowId); setRow(id); };
  const chooseCol = (id: Id) => { if (id === rowId) setRow(colId); setCol(id); };
  const colors = ["var(--chart-1)", "var(--chart-2)"];
  return (
    <Card title="Two-way table: do these go together?" description="Lessons 9 and 10">
      <div className="mb-5 grid gap-4 sm:max-w-2xl sm:grid-cols-2">
        <Select label="Rows" value={rowId} onChange={(e) => chooseRow(e.target.value as Id)} options={list} />
        <Select label="Columns" value={colId} onChange={(e) => chooseCol(e.target.value as Id)} options={list} />
      </div>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section aria-label="Two-way table">
          <Segmented label="Show" size="sm" value={mode} onChange={setMode} options={[{ value: "count", label: "Students" }, { value: "percent", label: "Percent of row" }]} />
          <table className="mt-3 w-full">
            <caption className="sr-only">{r.label}, by {c.label}</caption>
            <thead className="align-bottom text-sm text-ink-2"><tr><td /><th scope="col" className="py-2 pl-3 text-right font-semibold">{c.yes}</th><th scope="col" className="py-2 pl-3 text-right font-semibold">{c.no}</th><th scope="col" className="py-2 pl-3 text-right font-semibold">Total</th></tr></thead>
            <tbody>{[...rows, total].map((row) => (
              <tr key={row.label} className="border-t border-line last:font-semibold">
                <th scope="row" className="py-3 text-left font-medium text-ink">{row.label}</th>
                {[row.yes, row.no, row.yes + row.no].map((n, i) => <td key={i} className="py-3 pl-3 text-right font-num text-lg">{cell(n, row.yes + row.no)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </section>
        <section aria-label="Segmented bars">
          <ul className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">{[c.yes, c.no].map((label, i) => <li key={label} className="inline-flex items-center gap-1.5"><Key color={colors[i]} />{label}</li>)}</ul>
          <div className="mt-3 grid gap-5">{rows.map((row) => {
            const n = row.yes + row.no;
            return (
              <div key={row.label}>
                <p className="mb-1.5 flex items-baseline justify-between gap-4"><span className="font-medium text-ink">{row.label}</span><span className="text-sm text-ink-2">{plural(n, "student")}</span></p>
                {n === 0 ? <p className="text-ink-2">No one is in this group.</p> : (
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
      <Ask>{[
        "Why do we compare percents and not just the counts?",
        "Do the two bars look about the same or different? What does that say about an association?",
        "How many students are in each group? Would a few more students change your answer?",
      ]}</Ask>
    </Card>
  );
}
