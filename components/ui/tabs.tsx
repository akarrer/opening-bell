"use client";
import { useRef, type KeyboardEvent } from "react";
import { cx } from "./cx";

/** Each tab has id `tab-<id>`; give the panel role="tabpanel" and aria-labelledby to match. */
export function Tabs({ tabs, value, onChange, className }: { tabs: { id: string; label: string }[]; value: string; onChange(id: string): void; className?: string }) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined || !tabs[next]) return;
    e.preventDefault();
    onChange(tabs[next].id);
    list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  };
  return (
    <div className={cx("overflow-x-auto border-b border-line", className)}>
      <div ref={list} role="tablist" className="flex gap-6 pt-1 max-sm:justify-between max-sm:gap-2.5 max-sm:text-sm max-[360px]:gap-1 max-[360px]:text-[.8125rem]" onKeyDown={onKeyDown}>
        {tabs.map((t) => {
          const on = t.id === value;
          return (
            <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)}
              className={cx("min-h-11 border-b-2 font-semibold whitespace-nowrap max-[360px]:whitespace-normal max-[360px]:leading-tight focus-visible:!-outline-offset-3", on ? "border-accent text-ink" : "border-transparent text-ink-2 hover:border-line hover:text-ink")}>
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
