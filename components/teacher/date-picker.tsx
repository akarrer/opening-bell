"use client";

import { useState } from "react";
import { Input, Select } from "@/components/ui";
import { dateShort } from "@/lib/format";
import type { Analytics, DateRange } from "@/lib/types";

const back = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const PRESETS = [{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }];

/** "from Oct 1 to Oct 31", or "on Oct 1". */
export const rangeWords = ({ from, to }: DateRange) => (from === to ? `on ${dateShort(from)}` : `from ${dateShort(from)} to ${dateShort(to)}`);

export function DatePicker({ covered, value, onChange, note }: { covered: Analytics["range"]; value: DateRange | null; onChange(next: DateRange | null): void; note?: string }) {
  const { first, today } = covered;
  const preset = (days: string) => ({ from: back(today, Number(days) - 1), to: today });
  const [choosing, setChoosing] = useState(false);
  const matching = value && PRESETS.find((p) => { const r = preset(p.value); return r.from === value.from && r.to === value.to; });
  const picked = choosing ? "choose" : !value ? "all" : matching?.value ?? "choose";

  return (
    <section aria-label="Dates" className="mb-6">
      <div className="flex flex-wrap items-start gap-3">
        <Select
          label="Dates" className="w-44 max-sm:w-full" value={picked}
          options={[{ value: "all", label: "All dates" }, ...PRESETS, { value: "choose", label: "Choose dates" }]}
          onChange={(e) => {
            const next = e.target.value;
            setChoosing(next === "choose");
            if (next !== "choose") onChange(next === "all" ? null : preset(next));
          }}
        />
        {picked === "choose" && <TwoDays start={value ?? { from: first, to: today }} first={first} today={today} ended={covered.ended} onPick={onChange} />}
      </div>
      {covered.custom && (
        <p role="status" className="mt-3 max-w-4xl text-sm text-pretty text-ink-2">
          Showing results {rangeWords(covered)}.{(covered.to < today || covered.ended) && ` What students own, and who may need a check-in, is as of ${dateShort(covered.to)}.`}{note && ` ${note}`}
        </p>
      )}
    </section>
  );
}

const BOX = "w-44 max-sm:w-auto max-sm:min-w-36 max-sm:flex-1"; // side by side on a phone, unless the text is very large

function TwoDays({ start, first, today, ended, onPick }: { start: DateRange; first: string; today: string; ended: boolean; onPick(next: DateRange): void }) {
  const [draft, setDraft] = useState(start);
  // Follow dates changed from outside, such as with the Back button, without rebuilding the box someone is typing in.
  const [seen, setSeen] = useState(start);
  if (start.from !== seen.from || start.to !== seen.to) { setSeen(start); setDraft(start); }
  // A date is only half typed until its year makes sense, so nothing loads and nothing complains before then.
  const typed = (day: string) => day >= "2000-01-01";
  const outside = (day: string) => (!typed(day) ? undefined : day < first ? `The first student joined ${dateShort(first)}.` : day > today ? (ended ? `The last day was ${dateShort(today)}.` : "That day hasn't happened yet.") : undefined);
  const fromError = outside(draft.from), toError = outside(draft.to) ?? (typed(draft.from) && typed(draft.to) && draft.to < draft.from ? "This has to be after the start date." : undefined);
  const change = (next: DateRange) => {
    setDraft(next);
    if (typed(next.from) && typed(next.to) && !outside(next.from) && !outside(next.to) && next.from <= next.to) onPick(next);
  };
  return (
    <>
      <Input type="date" label="From" className={BOX} min={first} max={today} value={draft.from} error={fromError} onChange={(e) => change({ ...draft, from: e.target.value })} />
      <Input type="date" label="To" className={BOX} min={first} max={today} value={draft.to} error={toError} onChange={(e) => change({ ...draft, to: e.target.value })} />
    </>
  );
}
