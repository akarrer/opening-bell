"use client";

import { useState } from "react";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { api } from "@/lib/api";
import type { Section } from "@/lib/types";
import { useResource } from "@/lib/hooks/use-resource";
import { useSections } from "@/lib/hooks/teacher";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { cx } from "@/components/ui/cx";
import { useDateRange } from "@/lib/hooks/date-range";
import { DatePicker } from "./date-picker";
import { AnalyticsPanels } from "./analytics-panels";
import { ClassYears } from "./class-years";
import { ExportButtons } from "./exports";
import { JoinPanel, SectionForm } from "./join-code";

export function OverviewView() {
  const sections = useSections();
  const [created, setCreated] = useState<Section | null>(null);
  return (
    <ResourceView resource={sections} what="your sections" skeleton={<PageSkeleton />}>
      {(list) => {
        if (created) return <FirstSection section={list.find((s) => s.id === created.id) ?? created} />;
        if (!list.length) return <Welcome onCreated={setCreated} />;
        const live = list.filter((s) => !s.archived);
        if (!live.length) return (
          <div className="grid grid-cols-1 gap-gap">
            <EmptyState title="All your sections are archived" body="Bring one back from its Settings tab, or make a new section." />
            <ClassYears />
          </div>
        );
        if (live.every((s) => s.studentCount === 0)) return <NoStudents sections={live} />;
        return <AllSections />;
      }}
    </ResourceView>
  );
}

function Welcome({ onCreated }: { onCreated: (s: Section) => void }) {
  return (
    <div className="grid items-center gap-8 on-board rounded-card p-card shadow-card [border:var(--card-border)] sm:p-8 lg:grid-cols-2 lg:gap-12">
      <div>
        <h1 className="font-display text-4xl font-semibold leading-tight text-ink">Set up your first section</h1>
        <p className="mt-4 max-w-prose text-ink-2">You&apos;ll get a join code. Students type it in, make a PIN, and each one starts with $10,000 in pretend money.</p>
        <ul className="mt-6 grid list-disc gap-2 pl-5 text-ink-2">
          <li>You choose what students can trade, and you can pause trading any time.</li>
          <li>You see names. Classmates see nicknames.</li>
          <li>Press &ldquo;Hide names&rdquo; before you project your screen.</li>
        </ul>
      </div>
      <Card><SectionForm onCreated={onCreated} submitLabel="Create section and get code" /></Card>
    </div>
  );
}

function FirstSection({ section }: { section: Section }) {
  return (
    <div className="grid gap-gap">
      <section className="on-board rounded-card p-card shadow-card [border:var(--card-border)] sm:p-8">
      <h1 className="font-display text-4xl font-semibold leading-tight text-ink">{section.name} is ready</h1>
      <p className="mb-8 mt-3 max-w-prose text-ink-2">Put this code on the board. Results show up here as students join and trade.</p>
      <JoinPanel section={section} />
      </section>
      <div><LinkButton variant="secondary" href={`/teacher/sections/${section.id}`}>Go to section</LinkButton></div>
    </div>
  );
}

function NoStudents({ sections }: { sections: Section[] }) {
  return (
    <>
      <PageHeader title="All sections" description="No one has joined yet. Share a section's code to get started." />
      <div className="grid gap-gap xl:grid-cols-2">
        {sections.map((s) => (
          <section key={s.id} aria-label={s.name} className="on-board rounded-card p-card shadow-card [border:var(--card-border)] sm:p-8">
            <h2 className="mb-2 font-display text-xl font-semibold text-ink">{s.name}</h2>
            <JoinPanel section={s} />
          </section>
        ))}
      </div>
    </>
  );
}

function AllSections() {
  const [range, setRange] = useDateRange();
  const analytics = useResource(`analytics:all:${range?.from}:${range?.to}`, () => api.overallAnalytics(range), { refreshMs: 60_000, keepPrevious: true });
  return (
    <>
      <PageHeader title="All sections" actions={<ExportButtons url={api.exportAllUrl} filename="all-sections" />} />
      <ResourceView resource={analytics} what="your results" skeleton={<PageSkeleton />}>
        {(data) => (
          <>
            <DatePicker covered={data.range} value={range} onChange={setRange} note="Exports always cover all dates." />
            <div aria-busy={analytics.switching} className={cx("transition-opacity", analytics.switching && "opacity-50")}><AnalyticsPanels data={data} /></div>
            <div className="mt-gap"><ClassYears /></div>
          </>
        )}
      </ResourceView>
    </>
  );
}
