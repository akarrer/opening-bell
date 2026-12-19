"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Card, Delta, Table, type Column } from "@/components/ui";
import { AllocationBar, BarList, Histogram, LineChart, RangeRows, ScatterPlot, StackedColumns } from "@/components/charts";
import type { Analytics } from "@/lib/types";
import { ASSET_LABEL, dateShort, moneyCompact, pct, share } from "@/lib/format";
import { useStudentLabel } from "@/lib/hooks/teacher";
import { Define } from "@/components/shared/define";
import { Meter, Reading } from "@/components/shared/reading";
import { plural } from "@/components/shared/text";
import { CheckIns } from "./flags";

/** Below this many students a spread says more about one person than about the class. */
export const MIN_GROUP = 5;

type SectionSummary = Analytics["sections"][number];

export function AnalyticsPanels({ data }: { data: Analytics }) {
  const all = data.scope.kind === "all";
  return (
    <div className="grid gap-gap">
      <Headline data={data} />
      <div className="grid items-start gap-gap xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <MedianPath data={data} />
        <CheckIns students={data.students} showSection={all} />
      </div>
      {all && data.sections.length > 1 && <SectionComparison data={data} />}
      <div className="grid items-start gap-gap xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <ReturnSpread data={data} />
        <Participation data={data} />
      </div>
      <div className="grid items-start gap-gap xl:grid-cols-2">
        <Allocation data={data} />
        <MostHeld data={data} />
      </div>
      <div className="grid items-start gap-gap xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <TradesOverTime data={data} />
        <DiversificationPlot data={data} />
      </div>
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
  const { returns, benchmarkReturn, beatBenchmarkCount, studentCount, tradedCount } = data;
  const sentence = tradedCount === 0
    ? `None of your ${plural(studentCount, "student")} has traded yet.`
    : benchmarkReturn === null
      ? `${tradedCount} of ${plural(studentCount, "student")} ${tradedCount === 1 ? "has" : "have"} traded.`
      : `${beatBenchmarkCount} of ${plural(tradedCount, "student")} who traded ${beatBenchmarkCount === 1 ? "is" : "are"} ahead of the S&P 500.`;
  const facts: [ReactNode, ReactNode][] = [
    [<Define key="m" term="Middle return">Line up every student who has traded, from lowest return to highest. This is the one in the middle, also called the median.</Define>, returns ? <Delta value={returns.median} /> : "None yet"],
    ["S&P 500, same days", benchmarkReturn === null ? "Not ready" : <Delta key="b" value={benchmarkReturn} />],
    ["Active this week", `${data.activeThisWeek} of ${studentCount}`],
    ["Trades so far", data.tradeCount.toLocaleString("en-US")],
    ["All accounts together", moneyCompact(data.totalValueCents)],
  ];
  return (
    <section aria-label="Summary" className="pb-2">
      <p className="max-w-4xl font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">{sentence}</p>
      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-4">
        {facts.map(([label, value], i) => (
          <div key={i}>
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className="mt-0.5 font-num text-xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function MedianPath({ data }: { data: Analytics }) {
  const path = data.medianHistory;
  const last = path[path.length - 1];
  const title = "The middle student and the S&P 500";
  if (data.tradedCount < MIN_GROUP) return <Card title={title}><TooFew what="This chart" have={data.tradedCount} /></Card>;
  if (path.length < 2) return <Card title={title}><p className="text-ink-2">This chart needs at least two days of prices. Check back tomorrow.</p></Card>;
  return (
    <Card title={title}>
      <Reading>
        The middle student&apos;s return is {pct(last.median)}. The S&amp;P 500 is at {pct(last.benchmark)} over the same days. Half of the students who traded are between {pct(last.q1)} and {pct(last.q3)}.
      </Reading>
      <LineChart
        height={320} yFormat={pct} xFormat={dateShort} baseline={0} ariaLabel="Middle return over time compared with the S&P 500"
        series={[
          { id: "median", label: "Middle student", color: "accent", points: path.map((p) => ({ x: p.date, y: p.median })) },
          { id: "benchmark", label: "S&P 500", color: "benchmark", points: path.map((p) => ({ x: p.date, y: p.benchmark })) },
        ]}
        band={{ label: "Middle half of students who traded", points: path.map((p) => ({ x: p.date, lo: p.q1, hi: p.q3 })) }}
      />
    </Card>
  );
}

/** Sections big enough for a fair spread go in the chart; every section is in the table. */
function SectionComparison({ data }: { data: Analytics }) {
  const router = useRouter();
  const open = (id: string) => router.push(`/teacher/sections/${id}`);
  const traded = (s: SectionSummary) => Math.round(s.participation * s.studentCount);
  const charted = data.sections.filter((s) => s.returns && traded(s) >= MIN_GROUP).sort((a, b) => b.returns!.median - a.returns!.median);
  const left = data.sections.length - charted.length;
  const columns: Column<SectionSummary>[] = [
    { key: "name", header: "Section", sortValue: (s) => s.name, render: (s) => <span className="font-medium text-ink">{s.name}</span> },
    { key: "students", header: "Students", align: "right", sortValue: (s) => s.studentCount, render: (s) => s.studentCount },
    { key: "traded", header: "Have traded", align: "right", sortValue: (s) => s.participation, render: (s) => share(s.participation) },
    { key: "median", header: "Middle return", align: "right", sortValue: (s) => s.returns?.median ?? NaN, render: (s) => (s.returns ? <Delta value={s.returns.median} size="sm" /> : "None yet") },
    { key: "trades", header: "Trades per student", align: "right", hideBelow: "md", sortValue: (s) => s.avgTrades, render: (s) => s.avgTrades.toFixed(1) },
    { key: "spread", header: "Spread-out score", align: "right", hideBelow: "md", sortValue: (s) => s.avgDiversification, render: (s) => Math.round(s.avgDiversification) },
  ];
  return (
    <Card title="Compare sections" padded={false}>
      <div className="p-card pb-6">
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

function Participation({ data }: { data: Analytics }) {
  const waiting = data.studentCount - data.tradedCount;
  return (
    <Card title="Taking part">
      <Reading>{waiting === 0 ? "Every student has made at least one trade." : `${plural(waiting, "student")} ${waiting === 1 ? "hasn't" : "haven't"} traded yet.`}</Reading>
      <div className="grid gap-5">
        <Meter label="Have made a trade" value={data.tradedCount} total={data.studentCount} />
        <Meter label="Traded in the last 7 days" value={data.activeThisWeek} total={data.studentCount} />
      </div>
      {data.studentCount > 0 && (
        <p className="mt-5 text-ink-2">That&apos;s {(data.tradeCount / data.studentCount).toFixed(1)} trades per student so far.</p>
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
  const top = data.topHoldings.slice(0, 8);
  return (
    <Card title="What students own most">
      {!top.length ? <p className="text-ink-2">No one owns anything yet.</p> : (
        <>
          <Reading>{top[0].name} is owned by {top[0].holders} of {plural(data.studentCount, "student")}.</Reading>
          <BarList items={top.map((h) => ({ key: h.symbol, label: h.symbol, sub: h.name, value: h.holders }))} valueFormat={(n) => plural(n, "student")} />
        </>
      )}
    </Card>
  );
}

export function TradesOverTime({ data }: { data: Analytics }) {
  const days = data.tradesByDay;
  const busiest = days.reduce<(typeof days)[number] | null>((a, b) => (a && a.buys + a.sells >= b.buys + b.sells ? a : b), null);
  return (
    <Card title="Trades by day">
      {!busiest || busiest.buys + busiest.sells === 0 ? <p className="text-ink-2">No trades yet.</p> : (
        <>
          <Reading>The busiest day was {dateShort(busiest.date)}, with {plural(busiest.buys + busiest.sells, "trade")}.</Reading>
          <StackedColumns
            data={days.map((d) => ({ x: d.date, values: { buys: d.buys, sells: d.sells } }))}
            series={[{ key: "buys", label: "Buys" }, { key: "sells", label: "Sells" }]} ariaLabel="Buys and sells each day"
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
            {spread} of {points.length} students score 50 or higher for spreading out their money. Each dot is one student. The chart shows where they are now, not what caused it.
          </Reading>
          <ScatterPlot
            points={points.map((p) => { const s = byId.get(p.studentId); return { id: p.studentId, label: s ? label(s) : p.alias, x: p.diversification, y: p.gainPct }; })}
            xLabel="Spread-out score (0 is all in one place)" yLabel="Return" xFormat={(n) => String(Math.round(n))} yFormat={pct}
            onSelect={(id) => router.push(`/teacher/students/${id}`)} ariaLabel="Spread-out score and return for each student"
          />
        </>
      )}
    </Card>
  );
}
