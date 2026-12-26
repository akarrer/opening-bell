"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { Button, Card, Delta, Input, Table, type Column } from "@/components/ui";
import { api } from "@/lib/api";
import type { FlagId, Section, StudentRow } from "@/lib/types";
import { money, share, timeAgo } from "@/lib/format";
import { useStudentLabel } from "@/lib/hooks/teacher";
import { plural } from "@/components/shared/text";
import { ExportButtons } from "./exports";
import { FLAG, FlagBadges, FlagFilter } from "./flags";
import { ManageStudentDialog } from "./manage-student";

export function StudentsPanel({ section, students, onChanged }: { section: Section; students: StudentRow[]; onChanged: () => void }) {
  const router = useRouter();
  const { hidden, label } = useStudentLabel();
  const [query, setQuery] = useState("");
  const [flag, setFlag] = useState<FlagId | null>(null);
  const [managingId, setManagingId] = useState<string | null>(null);
  const managing = students.find((s) => s.id === managingId);

  const needle = query.trim().toLowerCase();
  // With names hidden, a search can't match them either, or the results would give a name away.
  const found = students.filter((s) =>
    (!flag || s.flags.includes(flag)) && (!needle || label(s).toLowerCase().includes(needle) || s.alias.toLowerCase().includes(needle)));

  const columns: Column<StudentRow>[] = [
    {
      key: "name", header: hidden ? "Nickname" : "Student", sortValue: label,
      render: (s) => <span className="block"><span className="block font-medium sm:whitespace-nowrap text-ink">{label(s)}</span>{!hidden && <span className="block text-sm text-ink-2">{s.alias}</span>}</span>,
    },
    { key: "value", header: "Value", align: "right", hideBelow: "sm", sortValue: (s) => s.totalCents, render: (s) => money(s.totalCents) },
    { key: "return", header: "Return", align: "right", sortValue: (s) => s.gainPct, render: (s) => <Delta value={s.gainPct} /> },
    { key: "cash", header: "Cash", align: "right", hideBelow: "lg", sortValue: (s) => s.cashPct, render: (s) => share(s.cashPct) },
    { key: "trades", header: "Trades", align: "right", hideBelow: "sm", sortValue: (s) => s.tradeCount, render: (s) => s.tradeCount },
    { key: "spread", header: "Spread-out score", align: "right", hideBelow: "lg", sortValue: (s) => (s.holdingsCount ? s.diversification : NaN), render: (s) => (s.holdingsCount ? Math.round(s.diversification) : "None") },
    { key: "last", header: "Last trade", hideBelow: "lg", sortValue: (s) => (s.lastTradeAt ? Date.parse(s.lastTradeAt) : NaN), render: (s) => <span className="whitespace-nowrap text-ink-2">{s.lastTradeAt ? timeAgo(s.lastTradeAt) : "Never"}</span> },
    { key: "flags", header: "Check on", hideBelow: "md", sortValue: (s) => s.flags.length, render: (s) => <FlagBadges flags={s.flags} /> },
    { key: "manage", header: "Manage", align: "right", screenOnly: true, render: (s) => <Button size="sm" variant="secondary" className="@max-table-sm:px-1.5" onClick={() => setManagingId(s.id)} aria-label={`Manage ${label(s)}`}>Manage</Button> },
  ];

  return (
    <>
      <div className="mb-4 flex print:hidden flex-wrap items-end justify-between gap-4">
        <Input
          label={hidden ? "Search nicknames" : "Search students"} type="search" autoComplete="off" prefix={<Search size={18} aria-hidden />}
          value={query} onChange={(e) => setQuery(e.target.value)} className="w-full sm:w-72"
        />
        <div className="flex flex-wrap gap-2"><ExportButtons url={(named) => api.exportSectionUrl(section.id, named)} filename="section" /></div>
      </div>
      <div className="mb-4"><FlagFilter students={students} value={flag} onChange={setFlag} /></div>
      <p role="status" className="mb-3 text-ink-2">
        {found.length === students.length ? plural(students.length, "student") : `Showing ${found.length} of ${plural(students.length, "student")}`}.
        {flag && ` ${FLAG[flag].meaning}`}
      </p>
      <Card padded={false}>
        <Table
          key={hidden ? "alias" : "name"} columns={columns} rows={found} rowKey={(s) => s.id} caption={`Students in ${section.name}`}
          initialSort={{ key: "name", dir: "asc" }} onRowClick={(s) => router.push(`/teacher/students/${s.id}`)}
          empty={<>No students match. <button type="button" className="text-accent underline" onClick={() => { setQuery(""); setFlag(null); }}>Show everyone</button></>}
        />
      </Card>
      {managing && (
        <ManageStudentDialog
          key={managing.id} student={managing} onClose={() => setManagingId(null)} onChanged={onChanged}
          onRemoved={() => { setManagingId(null); onChanged(); }}
        />
      )}
    </>
  );
}
