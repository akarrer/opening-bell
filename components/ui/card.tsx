"use client";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { money, pct } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";

export function Card({ title, description, actions, padded = true, children, className }: { title?: string; description?: string; actions?: ReactNode; padded?: boolean; children?: ReactNode; className?: string }) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-card bg-surface text-ink shadow-card [border:var(--card-border)]", className)}>
      {(title || actions) && (
        <header className={cx("mx-card flex min-h-15 flex-wrap items-center justify-between gap-x-4 gap-y-2 max-sm:pt-3", description ? "pt-4 pb-3" : "pt-2.5 pb-1.5")}>
          <div className="min-w-0">
            {title && <h2 className="font-display text-lg leading-tight font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {/* A message about having nothing yet sits in the middle of whatever height the card has. */}
      <div className={cx("min-w-0 flex-1 has-[[data-empty]]:grid has-[[data-empty]]:items-center", padded && "px-card pb-card", padded && (title || actions ? "pt-0.5" : "pt-card"))}>{children}</div>
    </section>
  );
}

export function Delta({ value, format = "percent", size = "md", className }: { value: number; format?: "percent" | "cents"; size?: "sm" | "md" | "inherit"; className?: string }) {
  const { t } = useLang();
  const raw = format === "percent" ? pct(value) : money(value);
  const flat = !Number.isFinite(value) || !/[1-9]/.test(raw);
  const up = value > 0;
  const text = format === "cents" && up && !flat ? `+${raw}` : raw;
  return (
    <span className={cx("inline-flex items-center gap-1 font-num font-semibold whitespace-nowrap", size === "sm" ? "text-sm" : size === "md" && "text-base", flat ? "text-ink-2" : up ? "text-gain" : "text-loss", className)}>
      {/* No mark for zero: a dash there reads as a minus sign. */}
      {!flat && <svg viewBox="0 0 10 10" className="size-[.65em] shrink-0" aria-hidden="true" fill="currentColor">
        <path d={up ? "M5 .5 10 9.5H0z" : "M5 9.5 0 .5h10z"} />
      </svg>}
      {!flat && <span className="sr-only">{t(up ? "Up" : "Down")} </span>}
      {text}
    </span>
  );
}

/** A row of results. Labels share one line and numbers share another, at one size, whatever is in them. */
export function Facts({ items, className }: { items: [label: ReactNode, value: ReactNode][]; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-2 gap-x-6 gap-y-4 max-[18rem]:grid-cols-1 sm:flex sm:flex-wrap sm:gap-x-10", className)}>
      {items.map(([label, value], i) => (
        <div key={i} className="flex flex-col">
          <dt className="text-sm leading-5 text-ink-2">{label}</dt>
          {/* Pushed down, so a label on two lines doesn't move its number off the line. */}
          <dd className="mt-auto pt-0.5 font-num text-xl leading-7 font-semibold whitespace-nowrap text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stat({ label, value, delta, deltaLabel, hint, size = "md", className }: { label: string; value: ReactNode; delta?: number; deltaLabel?: string; hint?: string; size?: "md" | "hero"; className?: string }) {
  const hero = size === "hero";
  return (
    <div className={cx("min-w-0", className)}>
      <p className={cx("font-medium text-ink-2", !hero && "text-sm")}>{label}</p>
      <div className={cx("font-num font-semibold text-ink [overflow-wrap:anywhere]", hero ? "mt-1.5 text-4xl leading-none tracking-tight sm:text-5xl" : "text-2xl leading-tight")}>{value}</div>
      {(delta !== undefined || deltaLabel) && (
        <p className={cx("flex flex-wrap items-baseline gap-x-2", hero ? "mt-2" : "mt-0.5")}>
          {delta !== undefined && <Delta value={delta} size={hero ? "md" : "sm"} />}
          {deltaLabel && <span className="text-sm text-ink-3">{deltaLabel}</span>}
        </p>
      )}
      {hint && <p className="mt-1 text-sm text-ink-3">{hint}</p>}
    </div>
  );
}
