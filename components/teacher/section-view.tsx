"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { AssetBadge, Badge, Button, Card, Delta, Dialog, EmptyState, LinkButton, Table, Tabs, TickerMark, type Column } from "@/components/ui";
import { BarList } from "@/components/charts";
import { api } from "@/lib/api";
import type { Analytics, Section, StudentRow } from "@/lib/types";
import { dateShort, money, share } from "@/lib/format";
import { useResource } from "@/lib/hooks/use-resource";
import { useSections, useStudentLabel } from "@/lib/hooks/teacher";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { Reading } from "@/components/shared/reading";
import { PageHeader } from "@/components/shared/shell";
import { plainName, plural, sectorName } from "@/components/shared/text";
import { AnalyticsPanels, TradesOverTime } from "./analytics-panels";
import { cx } from "@/components/ui/cx";
import { useDateRange } from "@/lib/hooks/date-range";
import { DatePicker } from "./date-picker";
import { JoinPanel, ProjectView } from "./join-code";
import { MathLab } from "./math-lab";
import { SectionSettings } from "./section-settings";
import { StudentsPanel } from "./students-panel";
import { usePrinting } from "@/lib/hooks/use-printing";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "students", label: "Students" },
  { id: "trades", label: "Trades" },
  { id: "math", label: "Math" },
  { id: "settings", label: "Settings" },
];

export function SectionView({ id }: { id: string }) {
  const sections = useSections();
  return (
    <ResourceView resource={sections} what="this section" skeleton={<PageSkeleton />}>
      {(list) => {
        const section = list.find((s) => s.id === id);
        return section ? <SectionPage section={section} /> : (
          <EmptyState title="We can't find this section" body="It may have been deleted." action={<LinkButton href="/teacher">See all sections</LinkButton>} />
        );
      }}
    </ResourceView>
  );
}

function SectionPage({ section }: { section: Section }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wanted = params.get("tab");
  const tab = TABS.some((t) => t.id === wanted) ? wanted! : "overview";
  // Teachers keep several sections open at once, so each browser tab says which one it is.
  const tabTitle = `${section.name}${tab === "overview" ? "" : `, ${TABS.find((t) => t.id === tab)!.label}`} | Opening Bell`;
  useEffect(() => { document.title = tabTitle; }, [tabTitle]);
  const [inviting, setInviting] = useState(false);
  // Kept here, not in the panel: the "No students yet" panel goes away when the first student joins, and the projector must not.
  const [projecting, setProjecting] = useState(false);
  const project = () => setProjecting(true);
  // Dates apply to the two results tabs. The student list and the Math page are always about today.
  const [picked, setRange] = useDateRange();
  const dated = tab === "overview" || tab === "trades";
  const range = dated ? picked : null;
  const openTab = (next: string) => {
    const query = new URLSearchParams(params);
    if (next === "overview") query.delete("tab"); else query.set("tab", next);
    router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const analytics = useResource(`analytics:${section.id}:${section.studentCount}:${section.endsOn}:${range?.from}:${range?.to}`, () => api.sectionAnalytics(section.id, range), { refreshMs: 15_000, keepPrevious: true });

  return (
    <>
      <PageHeader
        beside title={section.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {section.period && <span>Period {section.period}</span>}
            <span>{plural(section.studentCount, "student")}</span>
            <span>Code <b className="font-num font-semibold text-ink">{section.joinCode}</b></span>
            {!section.tradingOpen && <Badge tone="warning">Trading paused</Badge>}
            {!section.joinOpen && <Badge>Joining is off</Badge>}
            {section.archived && <Badge>Archived</Badge>}
            {section.endsOn && <span>Final results, {dateShort(section.endsOn)}</span>}
          </span>
        }
        actions={<Button variant="secondary" icon={<UserPlus size={18} aria-hidden />} onClick={() => setInviting(true)}>Show join code</Button>}
      />
      <Tabs tabs={TABS} value={tab} onChange={openTab} />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className="pt-6">
        {tab === "settings" ? <SectionSettings key={section.id} section={section} />
          : section.studentCount === 0 ? (
            <section aria-labelledby="empty" className="on-board rounded-card p-card shadow-card [border:var(--card-border)] sm:p-8">
              <h2 id="empty" className="mb-1 font-display text-2xl font-semibold text-ink">No students yet</h2>
              <p className="mb-6 text-ink-2">Put this code on the board. Students show up here as they join.</p>
              <JoinPanel section={section} onProject={project} />
            </section>
          ) : (
            <ResourceView resource={analytics} what="this section's results" skeleton={<PageSkeleton />}>
              {(data) => dated ? (
                <>
                  <DatePicker covered={data.range} value={range} onChange={setRange} />
                  <div aria-busy={analytics.switching} className={cx("transition-opacity", analytics.switching && "opacity-50")}>
                    {tab === "trades" ? <TradesAndHoldings data={data} /> : <AnalyticsPanels data={data} />}
                  </div>
                </>
              ) : data.range.custom ? <PageSkeleton /> // still the last tab's dates
                : tab === "students" ? <StudentsPanel section={section} students={data.students} onChanged={analytics.reload} />
                : <MathLab data={data} section={section} />}
            </ResourceView>
          )}
      </div>
      <Dialog open={inviting} onClose={() => setInviting(false)} title={`Join ${section.name}`}><JoinPanel section={section} onProject={project} /></Dialog>
      {projecting && <ProjectView section={section} onClose={() => setProjecting(false)} />}
    </>
  );
}

const HELD_AT_FIRST = 7;
type TopHolding = Analytics["topHoldings"][number];

function TradesAndHoldings({ data }: { data: Analytics }) {
  const router = useRouter();
  const { label, hidden } = useStudentLabel();
  const holdings: Column<TopHolding>[] = [
    { key: "name", header: "Investment", sortValue: plainName, render: (h) => <span className="flex min-w-0 items-center gap-3"><TickerMark symbol={h.symbol} assetClass={h.assetClass} size="sm" className="max-[22rem]:hidden" /><span className="min-w-0"><span className="block font-medium text-ink">{plainName(h)}</span><span className="flex items-center gap-1 text-sm text-ink-2"><AssetBadge assetClass={h.assetClass} /><span className="@min-[28rem]:hidden">· {money(h.valueCents)}</span></span></span></span> },
    { key: "holders", header: "Students", align: "right", sortValue: (h) => h.holders, render: (h) => h.holders },
    { key: "value", header: "Total value", align: "right", hideBelow: "phone", sortValue: (h) => h.valueCents, render: (h) => money(h.valueCents) },
  ];
  const traders: Column<StudentRow>[] = [
    { key: "name", header: hidden ? "Nickname" : "Student", sortValue: label, render: (s) => <><span className="block font-medium text-ink">{label(s)}</span>{s.topHolding && <span className="block text-sm text-ink-2 @table-sm:hidden">{s.topHolding.symbol.replace(/-USD$/, "")}, {share(s.topHolding.weight)}</span>}</> },
    { key: "trades", header: "Trades", align: "right", sortValue: (s) => s.tradeCount, render: (s) => s.tradeCount },
    { key: "owns", header: "Owns", align: "right", hideBelow: "sm", sortValue: (s) => s.holdingsCount, render: (s) => s.holdingsCount },
    { key: "top", header: "Biggest holding", hideBelow: "sm", sortValue: (s) => s.topHolding?.weight ?? NaN, render: (s) => (s.topHolding ? `${s.topHolding.symbol.replace(/-USD$/, "")}, ${share(s.topHolding.weight)}` : "None") },
    { key: "return", header: "Return", align: "right", sortValue: (s) => s.gainPct, render: (s) => <Delta value={s.gainPct} /> },
  ];
  const [allHeld, setAllHeld] = useState(false);
  const printing = usePrinting();
  const held = [...data.topHoldings].sort((a, b) => b.holders - a.holders);
  const sectors = data.sectors.filter((s) => s.valueCents > 0);
  return (
    <div className="grid grid-cols-1 gap-gap">
      <TradesOverTime data={data} />
      <div className="grid gap-gap xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title="What the class owns" padded={false}>
          <Table columns={holdings} rows={allHeld || printing ? held : held.slice(0, HELD_AT_FIRST)} rowKey={(h) => h.symbol} caption="Most-held investments" initialSort={{ key: "holders", dir: "desc" }} empty="No one owns anything yet." />
          {held.length > HELD_AT_FIRST && <button type="button" onClick={() => setAllHeld((v) => !v)} className="mx-card my-2 min-h-10 text-accent underline">{allHeld ? "Show fewer" : `Show all ${held.length}`}</button>}
        </Card>
        <Card title="Parts of the economy">
          {sectors.length === 0 ? <p className="text-ink-2">Nothing to show until students own investments.</p> : (
            <>
              <Reading>The most money is in {sectorName(sectors.reduce((a, b) => (b.valueCents > a.valueCents ? b : a)).sector)}.</Reading>
              <BarList items={sectors.map((s) => ({ key: s.sector, label: sectorName(s.sector), sub: share(s.weight), value: s.valueCents }))} valueFormat={money} />
            </>
          )}
        </Card>
      </div>
      <Card title="Trading by student" description="Open a student to see each trade, and any reasons they wrote." padded={false}>
        <Table
          columns={traders} rows={data.students} rowKey={(s) => s.id} caption="Trading by student" initialSort={{ key: "trades", dir: "desc" }}
          onRowClick={(s) => router.push(`/teacher/students/${s.id}`)}
        />
      </Card>
    </div>
  );
}
