"use client";

import { useId, useState, type ReactNode } from "react";

/** A word with a plain-language meaning, shown on hover, focus or tap. Escape closes it. */
export function Define({ term, children }: { term: string; children: ReactNode }) {
  const id = useId();
  const [pinned, setPinned] = useState(false);
  const [near, setNear] = useState(false);
  const open = pinned || near;
  return (
    <span className="relative inline-block" onMouseEnter={() => setNear(true)} onMouseLeave={() => setNear(false)}>
      <button
        type="button" aria-expanded={open} aria-describedby={open ? id : undefined}
        className="-my-1 cursor-help py-1 text-left underline decoration-line-strong decoration-dotted underline-offset-4 hover:text-ink"
        onClick={() => setPinned((v) => !v)}
        onBlur={() => { setPinned(false); setNear(false); }}
        onKeyDown={(e) => { if (e.key === "Escape") { setPinned(false); setNear(false); } }}
      >
        {term}
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-0 top-full z-30 block w-60 max-w-[70vw] rounded-control border border-line bg-raised p-3 text-left text-sm font-normal normal-case text-ink shadow-raised">
          {children}
        </span>
      )}
    </span>
  );
}
