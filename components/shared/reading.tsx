import type { ReactNode } from "react";

/** The one-line, plain-language takeaway that sits above a chart. */
export function Reading({ children }: { children: ReactNode }) {
  return <p className="mb-4 max-w-prose text-base text-ink-2">{children}</p>;
}

export function Meter({ label, value, total }: { label: string; value: number; total: number }) {
  const width = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="font-num text-ink">{value} of {total}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <div className="h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
