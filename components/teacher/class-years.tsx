"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, Delta, Table, type Column } from "@/components/ui";
import { RangeRows } from "@/components/charts";
import { api } from "@/lib/api";
import { dateShort, monthYear, pct } from "@/lib/format";
import { useSections } from "@/lib/hooks/teacher";
import { useResource } from "@/lib/hooks/use-resource";
import { MIN_GROUP } from "@/lib/math-lab";
import type { ClassResult } from "@/lib/types";
import { Reading } from "@/components/shared/reading";
import { ResourceView } from "@/components/shared/feedback";
import { usePrinting } from "@/lib/hooks/use-printing";

const AT_FIRST = 9;
const month = (day: string) => monthYear(`${day}T18:00:00Z`, "en");
const ahead = (c: ClassResult) => (c.returns && c.benchmarkReturn !== null ? c.returns.median - c.benchmarkReturn : NaN);

/** This year's classes next to earlier ones. Shows up once a class has been archived. */
export function ClassYears() {
  const sections = useSections();
  const list = sections.data ?? [];
  // Loads again when a class is added, archived, or gets a new last day.
  const key = list.map((s) => `${s.id}:${s.endsOn}`).join();
  if (list.length < 2 || !list.some((s) => s.archived && s.studentCount > 0)) return null;
  return <Loaded key={key} id={key} />;
}

function Loaded({ id }: { id: string }) {
  const results = useResource(`class-years:${id}`, api.classResults);
  return (
    <Card title="This year and past years" padded={false}>
      <div className="px-card pb-card">
        <ResourceView resource={results} what="your past sections">{(data) => <Years classes={data} />}</ResourceView>
      </div>
    </Card>
  );
}

function Years({ classes }: { classes: ClassResult[] }) {
  const router = useRouter();
  const [all, setAll] = useState(false);
  const printing = usePrinting();
  const open = (id: string) => router.push(`/teacher/sections/${id}`);
  const newest = classes.filter((c) => c.returns && c.tradedCount >= MIN_GROUP).reverse();
  const fair = newest.filter((c) => c.benchmarkReturn !== null), won = fair.filter((c) => ahead(c) > 0).length;
  const dates = (c: ClassResult) => (c.ended ? `${month(c.from)} to ${month(c.to)}` : `Since ${month(c.from)}`);
  const columns: Column<ClassResult>[] = [
    { key: "name", header: "Section", sortValue: (c) => c.name, render: (c) => <><span className="block font-medium text-ink">{c.name}</span><span className="block text-sm text-ink-2">{c.studentCount} students</span></> },
    { key: "dates", header: "Dates", hideBelow: "md", sortValue: (c) => c.from, render: (c) => <span className="whitespace-nowrap text-ink-2">{dateShort(c.from)} to {c.ended ? dateShort(c.to) : "now"}</span> },
    { key: "middle", header: "Middle return", align: "right", sortValue: (c) => c.returns?.median ?? NaN, render: (c) => (c.returns ? <Delta value={c.returns.median} /> : "None yet") },
    { key: "index", header: "S&P 500, same days", align: "right", hideBelow: "sm", sortValue: (c) => c.benchmarkReturn ?? NaN, render: (c) => (c.benchmarkReturn === null ? "Not ready" : <Delta value={c.benchmarkReturn} />) },
    { key: "beat", header: "Beat the S&P 500", align: "right", hideBelow: "sm", sortValue: (c) => (c.tradedCount ? c.beatBenchmarkCount / c.tradedCount : NaN), render: (c) => <span className="whitespace-nowrap">{c.beatBenchmarkCount} of {c.tradedCount}</span> },
    { key: "trades", header: "Trades per student", align: "right", hideBelow: "lg", sortValue: (c) => c.avgTrades, render: (c) => c.avgTrades.toFixed(1) },
  ];
  return (
    <>
      {newest.length >= 2 ? (
        <>
          <Reading>
            The middle student beat the S&amp;P 500 in {won} of {fair.length} sections. Some years are better for everyone, so compare each section with the S&amp;P 500 over its own days, not just with other sections.
          </Reading>
          <RangeRows
            rows={(all || printing ? newest : newest.slice(0, AT_FIRST)).map((c) => ({ key: c.id, label: c.name, sub: dates(c), stats: c.returns, mark: c.benchmarkReturn }))}
            valueFormat={pct} onSelect={open} markLabel="S&P 500, same days"
          />
          {newest.length > AT_FIRST && <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-10 text-accent underline">{all ? "Show fewer" : `Show all ${newest.length}`}</button>}
        </>
      ) : <p className="max-w-prose text-ink-2">The chart shows up when two sections each have {MIN_GROUP} students who traded. The table has what&apos;s in so far.</p>}
      <div className="-mx-card mt-4 -mb-card">
        <Table columns={columns} rows={classes} rowKey={(c) => c.id} onRowClick={(c) => open(c.id)} caption="Sections from this year and past years" initialSort={{ key: "dates", dir: "desc" }} />
      </div>
    </>
  );
}
