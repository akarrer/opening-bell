"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Card, Delta, Facts, Table, type Column } from "@/components/ui";
import { AllocationBar, BarList, Histogram, LineChart, RangeRows, ScatterPlot, StackedColumns } from "@/components/charts";
import type { Analytics } from "@/lib/types";
import { ASSET_LABEL, dateShort, moneyCompact, pct, share } from "@/lib/format";
import { useStudentLabel } from "@/lib/hooks/teacher";
import { Define } from "@/components/shared/define";
import { Reading } from "@/components/shared/reading";
import { plainName, plural } from "@/components/shared/text";
import { MIN_GROUP } from "@/lib/math-lab";
import { rangeQuery } from "@/lib/hooks/date-range";
import { rangeWords } from "./date-picker";
import { CheckIns } from "./flags";

type SectionSummary = Analytics["sections"][number];

export function AnalyticsPanels({ data }: { data: Analytics }) {
  const all = data.scope.kind === "all";
  return (
    <div className="grid grid-cols-1 gap-gap">
      <Headline data={data} />
      <div className="grid gap-gap xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <MedianPath data={data} />
        <CheckIns students={data.students} showSection={all} ended={data.range.ended} />
      </div>
      {all && data.sections.length > 1 && <><SectionComparison data={data} /><SectionsOverTime data={data} /></>}
      <div className="grid gap-gap xl:grid-cols-2">
        <ReturnSpread data={data} />
        <TradesOverTime data={data} />
      </div>
      <div className="grid gap-gap xl:grid-cols-2">
        <Allocation data={data} />
        <MostHeld data={data} />
      </div>
      <DiversificationPlot data={data} />
    </div>
  );
}

function TooFew({ what, have }: { what: string; have: number }) {
  return (
    <p className="max-w-prose text-ink-2">
      {what} shows up when {MIN_GROUP} students have traded. So far {have === 1 ? "1 has" : `${have} have`}. With fewer, it would mostly show one person&apos;s choices.
    </p>
  );
}

function Headline({ data }: { data: Analytics }) {
  const { returns, benchmarkReturn, beatBenchmarkCount, studentCount, tradedCount, waitingCount } = data;
  const up = data.students.filter((s) => s.lastTradeAt !== null && s.gainPct > 0).length, ahead = data.students.filter((s) => s.beatBenchmark);
  // A class that has ended is spoken of in the past, even for all its dates.
  const { to, today, ended } = data.range, custom = data.range.custom || ended, past = custom && (ended || to < today);
  const sentence = past && tradedCount === 0 ? (studentCount ? "No one had traded yet." : "No one had joined yet.") : tradedCount === 0
    // On a first day with the market closed, orders are in but nothing has filled.
    ? waitingCount ? `${waitingCount} of ${plural(studentCount, "student")} ${waitingCount === 1 ? "has" : "have"} an order waiting to fill.`
      : (studentCount === 1 ? "Your 1 student hasn't traded yet." : studentCount ? `None of your ${studentCount} students have traded yet.` : "No students have joined yet.")
    : benchmarkReturn === null
      ? `${tradedCount} of ${plural(studentCount, "student")} ${tradedCount === 1 ? "has" : "have"} traded.`
      : `${up || "None"} of ${plural(tradedCount, "student")} who ${custom ? "had traded" : "traded"} ${custom ? `made money ${rangeWords(data.range)}` : `${up === 1 ? "has" : "have"} made money so far`}.`;
  // Beating a falling market can still mean losing money, or just sitting in cash, so the comparison says both.
  const lost = ahead.filter((s) => s.gainPct < 0).length, cash = ahead.filter((s) => s.cashPct > 0.8).length;
  const but = [lost && `${lost} still lost money`, cash && `${cash} ${past ? (cash === 1 ? "was" : "were") : cash === 1 ? "is" : "are"} mostly in cash`].filter(Boolean).join(" and ");
  const compared = tradedCount === 0 || benchmarkReturn === null ? null
    : `${beatBenchmarkCount || "None"} ${custom ? "did better than" : beatBenchmarkCount === 1 ? "is ahead of" : "are ahead of"} the S&P 500, which ${custom ? "was" : "is"} ${Math.abs(benchmarkReturn) < 0.00005 ? "flat" : `${benchmarkReturn > 0 ? "up" : "down"} ${pct(Math.abs(benchmarkReturn)).replace("+", "")}`}.${but ? ` Of those, ${but}.` : ""}`;
  const facts: [ReactNode, ReactNode][] = [
    [<Define key="m" term="Middle return">Line up every student who has traded, from lowest return to highest. This is the one in the middle, also called the median.</Define>, returns ? <Delta value={returns.median} size="inherit" /> : "None yet"],
    ["S&P 500, same days", benchmarkReturn === null ? "Not ready" : <Delta key="b" value={benchmarkReturn} size="inherit" />],
    ["Have traded", `${tradedCount} of ${studentCount}`],
    ...(waitingCount ? [["Have an order waiting", `${waitingCount} of ${studentCount}`] as [ReactNode, ReactNode]] : []),
    // For all of an ended class's dates, this would only repeat "Have traded".
    ...(ended && !data.range.custom ? [] : [custom ? ["Traded on these dates", `${data.students.filter((s) => s.tradeCount > 0).length} of ${studentCount}`] : ["Traded in the last 7 days", `${data.activeThisWeek} of ${studentCount}`]] as [ReactNode, ReactNode][]),
    [data.range.custom ? "Trades on these dates" : ended ? "Trades" : "Trades so far", data.tradeCount.toLocaleString("en-US")],
    ["All accounts together", moneyCompact(data.totalValueCents)],
  ];
  return (
    <section aria-label="Summary" className="pb-2">
      <p className="max-w-4xl font-display text-3xl font-semibold leading-tight text-balance text-ink sm:text-4xl short:max-w-none short:text-3xl">{sentence}</p>
      {compared && <p className="mt-2 max-w-4xl text-lg text-pretty text-ink-2">{compared}</p>}
      <Facts items={facts} className="mt-5 sm:!grid sm:grid-cols-[repeat(3,max-content)] xl:!flex" />
    </section>
  );
}

function MedianPath({ data }: { data: Analytics }) {
  const path = data.medianHistory;
  const last = path[path.length - 1];
  const title = "The middle student and the S&P 500";
  if (data.tradedCount < MIN_GROUP) return <Card title={title}><TooFew what="This chart" have={data.tradedCount} /></Card>;
  if (path.length < 2) return <Card title={title}><p className="text-ink-2">This chart needs at least two days of prices. {data.range.custom ? "Pick more days." : "Check back tomorrow."}</p></Card>;
  return (
    <Card title={title}>
      <div className="flex h-full flex-col">
      <Reading>
        The middle student&apos;s return is {pct(last.median)}. The S&amp;P 500 is at {pct(last.benchmark)} over the same days. Half of the students who traded are between {pct(last.q1)} and {pct(last.q3)}.
      </Reading>
      <LineChart
        fill height={320} yFormat={pct} xFormat={dateShort} baseline={0} ariaLabel="Middle return over time compared with the S&P 500"
        series={[
          { id: "median", label: "Middle student", color: "accent", points: path.map((p) => ({ x: p.date, y: p.median })) },
          { id: "benchmark", label: "S&P 500", color: "benchmark", points: path.map((p) => ({ x: p.date, y: p.benchmark })) },
        ]}
        band={{ label: "Middle half of students who traded", points: path.map((p) => ({ x: p.date, lo: p.q1, hi: p.q3 })) }}
      />
      </div>
    </Card>
  );
}

/** Sections big enough for a fair spread go in the chart; every section is in the table. */
function SectionComparison({ data }: { data: Analytics }) {
  const router = useRouter();
  const open = (id: string) => router.push(`/teacher/sections/${id}${data.range.custom ? `?${rangeQuery(data.range)}` : ""}`);
  const traded = (s: SectionSummary) => Math.round(s.participation * s.studentCount);
  const charted = data.sections.filter((s) => s.returns && traded(s) >= MIN_GROUP).sort((a, b) => b.returns!.median - a.returns!.median);
  const left = data.sections.length - charted.length;
  const columns: Column<SectionSummary>[] = [
    { key: "name", header: "Section", sortValue: (s) => s.name, render: (s) => <><span className="block font-medium text-ink">{s.name}</span><span className="block text-sm text-ink-2 @table-sm:hidden">{share(s.participation)} traded</span></> },
    { key: "students", header: "Students", align: "right", sortValue: (s) => s.studentCount, render: (s) => s.studentCount },
    { key: "traded", header: "Have traded", align: "right", hideBelow: "sm", sortValue: (s) => s.participation, render: (s) => share(s.participation) },
    { key: "median", header: "Middle return", align: "right", sortValue: (s) => s.returns?.median ?? NaN, render: (s) => (s.returns ? <Delta value={s.returns.median} /> : "None yet") },
    { key: "trades", header: "Trades per student", align: "right", hideBelow: "lg", sortValue: (s) => s.avgTrades, render: (s) => s.avgTrades.toFixed(1) },
    { key: "spread", header: "Spread-out score", align: "right", hideBelow: "md", sortValue: (s) => s.avgDiversification, render: (s) => Math.round(s.avgDiversification) },
  ];
  return (
    <Card title="Compare sections" padded={false}>
      <div className="px-card pt-0.5 pb-6">
        {charted.length >= 2 ? (
          <>
            <Reading>
              {charted[0].name} has the highest middle return, at {pct(charted[0].returns!.median)}. {charted[charted.length - 1].name} has the lowest, at {pct(charted[charted.length - 1].returns!.median)}. Each bar shows the middle half of that section.
            </Reading>
            <RangeRows
              rows={charted.map((s) => ({ key: s.id, label: s.name, stats: s.returns }))} valueFormat={pct} onSelect={open}
              marker={data.benchmarkReturn === null ? undefined : { value: data.benchmarkReturn, label: "S&P 500" }}
            />
            {left > 0 && <p className="mt-3 text-sm text-ink-2">{plural(left, "section")} with fewer than {MIN_GROUP} students trading {left === 1 ? "is" : "are"} only in the table.</p>}
          </>
        ) : <p className="max-w-prose text-ink-2">The comparison chart shows up when two sections each have {MIN_GROUP} students trading. The table has what&apos;s in so far.</p>}
      </div>
      <Table columns={columns} rows={data.sections} rowKey={(s) => s.id} onRowClick={(s) => open(s.id)} caption="Sections compared" initialSort={{ key: "name", dir: "asc" }} />
    </Card>
  );
}

function ReturnSpread({ data }: { data: Analytics }) {
  const { returns } = data;
  return (
    <Card title="How returns are spread out">
      {!returns || data.tradedCount < MIN_GROUP ? <TooFew what="The spread" have={data.tradedCount} /> : (
        <>
          <Reading>Half of the students who traded are between {pct(returns.q1)} and {pct(returns.q3)}. The full range goes from {pct(returns.min)} to {pct(returns.max)}.</Reading>
          <Histogram
            buckets={data.returnBuckets} unit="students" ariaLabel="Number of students at each level of return"
            marker={data.benchmarkReturn === null ? undefined : { value: data.benchmarkReturn, label: "S&P 500" }}
          />
        </>
      )}
    </Card>
  );
}

function Allocation({ data }: { data: Analytics }) {
  const parts = data.allocation.filter((a) => a.valueCents > 0);
  const lead = parts.reduce<(typeof parts)[number] | null>((a, b) => (a && a.valueCents >= b.valueCents ? a : b), null);
  const name = (key: (typeof parts)[number]["key"]) => (key === "cash" ? "Cash" : ASSET_LABEL[key]);
  return (
    <Card title="Where the money is">
      {lead && <Reading>{name(lead.key)} is the biggest part, at {share(lead.weight)} of all the money.</Reading>}
      <AllocationBar items={parts.map((a) => ({ key: a.key, label: name(a.key), value: a.valueCents }))} valueFormat={moneyCompact} />
    </Card>
  );
}

function MostHeld({ data }: { data: Analytics }) {
  const top = data.topHoldings.slice(0, 5);
  return (
    <Card title="What students own most">
      {!top.length ? <p className="text-ink-2">No one owns anything yet.</p> : (
        <>
          <Reading>{plainName(top[0])} is owned by {top[0].holders} of {plural(data.studentCount, "student")}.</Reading>
          <BarList items={top.map((h) => ({ key: h.symbol, label: h.symbol.replace(/-USD$/, ""), sub: plainName(h), value: h.holders, kind: h.assetClass }))} valueFormat={(n) => plural(n, "student")} />
        </>
      )}
    </Card>
  );
}

const LINES = 8; // as many colors as can be told apart

/** Each section's middle student, day by day. A section keeps its color whatever its place. */
function SectionsOverTime({ data }: { data: Analytics }) {
  const lines = data.sections.slice(0, LINES).map((s, i) => ({ ...s, color: (i + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 }))
    .filter((s) => Math.round(s.participation * s.studentCount) >= MIN_GROUP && s.history.length > 1);
  const left = data.sections.length - lines.length;
  if (lines.length < 2) return (
    <Card title="Sections over time"><p className="max-w-prose text-ink-2">This chart shows up when two sections each have {MIN_GROUP} students trading and at least two days of prices.</p></Card>
  );
  const end = (s: (typeof lines)[number]) => s.history[s.history.length - 1].median;
  const leader = lines.reduce((a, b) => (end(b) > end(a) ? b : a));
  // Fair only on days when every section in the chart had someone trading.
  const on = lines.map((s) => new Map(s.history.map((h) => [h.date, h.median])));
  const shared = lines[0].history.map((h) => h.date).filter((d) => on.every((m) => m.has(d)));
  const ledOn = shared.filter((d) => on.every((m) => m.get(d)! <= on[lines.indexOf(leader)].get(d)!)).length;
  return (
    <Card title="Sections over time">
      <Reading>
        {leader.name} {data.range.custom ? "finished" : "is"} highest, at {pct(end(leader))}. It had the highest middle return, or tied for it, on {ledOn} of {plural(shared.length, "day")}. Each line is that section&apos;s middle student.
      </Reading>
      <LineChart
        height={320} yFormat={pct} xFormat={dateShort} baseline={0} nameLines ariaLabel="Middle return of each section over time"
        series={[
          ...lines.map((s) => ({ id: s.id, label: s.name, color: s.color, points: s.history.map((h) => ({ x: h.date, y: h.median })) })),
          { id: "benchmark", label: "S&P 500", color: "benchmark", points: data.medianHistory.map((p) => ({ x: p.date, y: p.benchmark })) },
        ]}
      />
      {left > 0 && <p className="mt-3 text-sm text-ink-2">{plural(left, "section")} {left === 1 ? "isn't" : "aren't"} in this chart. It shows up to {LINES} sections with at least {MIN_GROUP} students trading.</p>}
    </Card>
  );
}

type Step = "day" | "week" | "month";
const monthName = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** Adds the days up into weeks that start on Monday, or into months. */
function addUp(days: Analytics["tradesByDay"], step: "week" | "month"): Analytics["tradesByDay"] {
  const weeks = new Map<string, Analytics["tradesByDay"][number]>();
  for (const d of days) {
    const day = new Date(`${d.date}T00:00:00Z`);
    day.setUTCDate(step === "month" ? 1 : day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    const date = day.toISOString().slice(0, 10), week = weeks.get(date) ?? { date, buys: 0, sells: 0 };
    weeks.set(date, { date, buys: week.buys + d.buys, sells: week.sells + d.sells });
  }
  return [...weeks.values()];
}

export function TradesOverTime({ data }: { data: Analytics }) {
  // After about 12 weeks the daily bars get too thin to read, so each bar becomes a week. After about a year, a month.
  const count = data.tradesByDay.length, step: Step = count > 300 ? "month" : count > 60 ? "week" : "day";
  const days = step === "day" ? data.tradesByDay : addUp(data.tradesByDay, step);
  const busiest = days.reduce<(typeof days)[number] | null>((a, b) => (a && a.buys + a.sells >= b.buys + b.sells ? a : b), null);
  return (
    <Card title={`Trades by ${step}`}>
      {!busiest || busiest.buys + busiest.sells === 0 ? <p className="text-ink-2">{data.range.custom ? "No trades on these dates." : "No trades yet."}</p> : (
        <>
          <Reading>{step === "week" ? "Each bar is a week, starting on the date shown. The busiest started" : `The busiest ${step} was`} {step === "month" ? monthName(busiest.date) : dateShort(busiest.date)}, with {plural(busiest.buys + busiest.sells, "trade")}.</Reading>
          <StackedColumns
            data={days.map((d) => ({ x: step === "month" ? monthName(d.date) : d.date, values: { buys: d.buys, sells: d.sells } }))}
            series={[{ key: "buys", label: "Buys" }, { key: "sells", label: "Sells" }]} ariaLabel={`Buys and sells each ${step}`}
          />
        </>
      )}
    </Card>
  );
}

function DiversificationPlot({ data }: { data: Analytics }) {
  const router = useRouter();
  const { label } = useStudentLabel();
  const points = data.diversificationVsReturn;
  const byId = new Map(data.students.map((s) => [s.id, s]));
  const spread = points.filter((p) => p.diversification >= 50).length;
  return (
    <Card title="Spreading money out, and return">
      {points.length < MIN_GROUP ? <TooFew what="This chart" have={points.length} /> : (
        <>
          <Reading>
            {spread} of {points.length} students score 50 or higher for spreading out their money. Each dot is one student. The chart shows where they {data.range.ended || (data.range.custom && data.range.to < data.range.today) ? "were on the last day" : "are now"}, not what caused it.
          </Reading>
          <ScatterPlot
            points={points.map((p) => { const s = byId.get(p.studentId); return { id: p.studentId, label: s ? label(s) : p.alias, x: p.diversification, y: p.gainPct }; })}
            edges={{ above: "Higher", below: "Lower", note: "An arrow is a return too far out to fit the scale. Point at it to see how far." }}
            xLabel="Spread-out score (0 is all in one place)" yLabel="Return" xFormat={(n) => String(Math.round(n))} yFormat={pct}
            onSelect={(id) => router.push(`/teacher/students/${id}`)} ariaLabel="Spread-out score and return for each student"
          />
        </>
      )}
    </Card>
  );
}
