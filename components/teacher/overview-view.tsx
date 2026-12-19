"use client";

import { useState } from "react";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { api } from "@/lib/api";
import type { Section } from "@/lib/types";
import { useResource } from "@/lib/hooks/use-resource";
import { useSections } from "@/lib/hooks/teacher";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { AnalyticsPanels } from "./analytics-panels";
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
        if (!live.length) return <EmptyState title="All your sections are archived" body="Bring one back from its Settings tab, or make a new section." />;
        if (live.every((s) => s.studentCount === 0)) return <NoStudents sections={live} />;
        return <AllSections />;
      }}
    </ResourceView>
  );
}

function Welcome({ onCreated }: { onCreated: (s: Section) => void }) {
  return (
    <div className="grid max-w-5xl gap-10 py-4 lg:grid-cols-2">
      <div>
        <h1 className="font-display text-4xl font-semibold leading-tight text-ink">Set up your first section</h1>
        <p className="mt-4 max-w-prose text-ink-2">You&apos;ll get a join code. Students type it in, make a PIN, and each one starts with $10,000 in pretend money.</p>
        <ul className="mt-6 grid gap-3 text-ink-2">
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
    <div className="max-w-3xl py-4">
      <h1 className="font-display text-4xl font-semibold leading-tight text-ink">{section.name} is ready</h1>
      <p className="mb-8 mt-3 max-w-prose text-ink-2">Put this code on the board. Results show up here as students join and trade.</p>
      <JoinPanel section={section} />
      <div className="mt-10"><LinkButton variant="secondary" href={`/teacher/sections/${section.id}`}>Go to section</LinkButton></div>
    </div>
  );
}

function NoStudents({ sections }: { sections: Section[] }) {
  return (
    <>
      <PageHeader title="All sections" description="No one has joined yet. Share a section's code to get started." />
      <div className="grid max-w-5xl gap-x-12 gap-y-10 xl:grid-cols-2">
        {sections.map((s) => (
          <section key={s.id} aria-label={s.name}>
            <h2 className="mb-2 font-display text-xl font-semibold text-ink">{s.name}</h2>
            <JoinPanel section={s} />
          </section>
        ))}
      </div>
    </>
  );
}

function AllSections() {
  const analytics = useResource("analytics:all", api.overallAnalytics, { refreshMs: 60_000 });
  return (
    <>
      <PageHeader title="All sections" actions={<ExportButtons url={api.exportAllUrl} filename="all-sections" />} />
      <ResourceView resource={analytics} what="your results" skeleton={<PageSkeleton />}>
        {(data) => <AnalyticsPanels data={data} />}
      </ResourceView>
    </>
  );
}
