"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card } from "@/components/ui";
import type { FlagId, StudentRow } from "@/lib/types";
import { useStudentLabel } from "@/lib/hooks/teacher";
import { Reading } from "@/components/shared/reading";
import { plural } from "@/components/shared/text";
import { usePrinting } from "@/lib/hooks/use-printing";

export const FLAG: Record<FlagId, { label: string; meaning: string; tone: "warning" | "neutral" }> = {
  big_loss: { label: "Down a lot", meaning: "These students have lost more than 15% since they started.", tone: "warning" },
  not_started: { label: "Hasn't traded", meaning: "These students joined but haven't placed an order.", tone: "warning" },
  inactive: { label: "Quiet lately", meaning: "These students haven't traded in 14 days and still have more than half their money in cash.", tone: "warning" },
  high_turnover: { label: "Trades a lot", meaning: "These students made more than 10 trades in the last 30 days, or average 3 or more a week.", tone: "neutral" },
  concentrated: { label: "One big holding", meaning: "These students have more than half their account in one stock or coin.", tone: "neutral" },
  mostly_cash: { label: "Mostly cash", meaning: "These students have more than 80% of their account in cash.", tone: "neutral" },
};
export const FLAG_IDS = Object.keys(FLAG) as FlagId[];

export function FlagBadges({ flags, className = "" }: { flags: FlagId[]; className?: string }) {
  if (!flags.length) return null;
  return <span className={`flex flex-wrap gap-1 ${className}`}>{flags.map((f) => <Badge key={f} tone={FLAG[f].tone}>{FLAG[f].label}</Badge>)}</span>;
}

/** Pressable filters with counts. `value` null means no filter. */
export function FlagFilter({ students, value, onChange }: { students: StudentRow[]; value: FlagId | null; onChange: (f: FlagId | null) => void }) {
  return (
    <div role="group" aria-label="Filter by what to check on" className="flex flex-wrap gap-2">
      {FLAG_IDS.map((f) => {
        const count = students.filter((s) => s.flags.includes(f)).length;
        if (!count && value !== f) return null;
        const on = value === f;
        return (
          <button
            key={f} type="button" aria-pressed={on} onClick={() => onChange(on ? null : f)}
            className={`flex min-h-10 items-center gap-2 rounded-full border pl-3.5 pr-2 text-sm ${on ? "border-accent bg-accent-soft font-semibold text-ink" : "border-edge bg-surface text-ink hover:bg-sunken"}`}
          >
            {FLAG[f].label} <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center font-num text-xs font-semibold text-ink ${on ? "bg-surface" : "bg-sunken"}`}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}

const SHOWN = 5;

export function CheckIns({ students, showSection, ended = false }: { students: StudentRow[]; showSection: boolean; /** The class is over, so there is no one left to check in with. */ ended?: boolean }) {
  const { label } = useStudentLabel();
  const [flag, setFlag] = useState<FlagId | null>(null);
  const [all, setAll] = useState(false);
  const printing = usePrinting();
  // The order of FLAG is the order of the list, and the smallest accounts lead, whatever dates are showing.
  const urgency = (s: StudentRow) => Math.min(...s.flags.map((f) => FLAG_IDS.indexOf(f)));
  const flagged = students.filter((s) => s.flags.length > 0).sort((a, b) => urgency(a) - urgency(b) || a.totalCents - b.totalCents);
  const matching = flag ? flagged.filter((s) => s.flags.includes(flag)) : flagged;
  const list = all || printing ? matching : matching.slice(0, SHOWN);

  return (
    <Card title={ended ? "Who stood out" : "Who may need a check-in"}>
      {flagged.length === 0 ? <p className="text-ink-2">{ended ? "No one stood out." : "No one stands out right now."}</p> : (
        <>
          <Reading>{flag ? FLAG[flag].meaning : `${plural(flagged.length, "student")} of ${students.length} ${ended ? "stood out for at least one thing when the class ended." : "stand out for at least one thing. It may be a fine choice, so ask first."}`}</Reading>
          <FlagFilter students={flagged} value={flag} onChange={(f) => { setFlag(f); setAll(false); }} />
          <ul className="mt-4 divide-y divide-line">
            {list.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-2">
                <span className="min-w-0 flex-1">
                  <Link href={`/teacher/students/${s.id}`} className="inline-flex min-h-8 items-center font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent">{label(s)}</Link>
                  {showSection && <span className="block text-sm text-ink-2">{s.sectionName}</span>}
                </span>
                <FlagBadges flags={s.flags} className="shrink-0 flex-col items-end" />
              </li>
            ))}
          </ul>
          {matching.length > SHOWN && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-10 text-accent underline">{all ? "Show fewer" : `Show all ${matching.length}`}</button>
          )}
        </>
      )}
    </Card>
  );
}
