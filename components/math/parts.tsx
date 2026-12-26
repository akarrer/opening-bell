"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { equation, type Line } from "@/lib/math-lab";

/** Questions under an activity. `answer` stays closed until someone asks for it. */
export function Ask({ board, questions, answer }: { board?: boolean; questions: Phrase[]; answer?: ReactNode }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div className="@container mt-6 border-t border-line pt-4">
      <h3 className="font-semibold text-ink">{t(board ? "Ask the class" : "Think about it")}</h3>
      {/* Numbered, so a class can say "question 2". Side by side where there is room: three stay in one row or one column, and four go two by two, so none sits alone. */}
      <ol className={`mt-2 grid list-decimal ${questions.length === 3 ? "@min-[56rem]:grid-cols-3" : questions.length === 4 ? "grid-cols-[repeat(auto-fit,minmax(min(24rem,100%),1fr))]" : "grid-cols-[repeat(auto-fit,minmax(min(17rem,100%),1fr))]"} gap-x-12 gap-y-2 pl-5 text-ink-2 marker:font-semibold marker:text-ink`}>{questions.map((q) => <li key={q} className="max-w-prose pl-1 text-pretty">{t(q)}</li>)}</ol>
      {answer && (
        <div className="mt-4">
          <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? "Hide the explanation" : "Check your thinking")}</Button>
          {open && <p className="mt-3 max-w-prose text-ink">{answer}</p>}
        </div>
      )}
    </div>
  );
}

export function Equation({ line, x, y }: { line: Line; x: string; y: string }) {
  const { tx } = useLang();
  return (
    <div className="mb-4 rounded-control bg-sunken ring-1 ring-(--well-edge) ring-inset px-4 py-3">
      <p className="font-num text-2xl font-semibold text-ink">{equation(line)}</p>
      <p className="mt-1 text-sm text-ink-2">{tx("{x} is {meaningX}. {y} is {meaningY}.", { x: <i>x</i>, meaningX: x, y: <i>y</i>, meaningY: y })}</p>
    </div>
  );
}

export function Slider({ label, value, min, max, text, onChange }: { label: string; value: number; min: number; max: number; text: string; onChange(n: number): void }) {
  const id = useId();
  return (
    <div className="mb-2">
      <div className="flex items-baseline justify-between gap-4"><label htmlFor={id} className="font-medium text-ink">{label}</label><span className="font-num text-ink-2">{text}</span></div>
      <input id={id} type="range" min={min} max={max} step={(max - min) / 200} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} className="block h-11 w-full cursor-pointer accent-accent" />
    </div>
  );
}

/** A small set of choices with its name beside it. */
export function Choice({ label, children }: { label: string; children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5"><span aria-hidden="true" className="font-semibold text-ink">{label}</span>{children}</div>;
}
