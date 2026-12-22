"use client";
import { Fragment, useCallback, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "../ui/cx";

/** Width of the element, or 0 before it is measured. The caller reserves the height, so nothing shifts. */
export function useWidth() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export interface LegendItem { label: string; color: string; kind?: "line" | "dash" | "box" | "wash"; value?: string }
export interface ChartTable { columns: string[]; rows: ReactNode[][] }

export function Key({ color, kind = "box" }: { color: string; kind?: LegendItem["kind"] }) {
  if (kind === "line" || kind === "dash")
    return <svg width="18" height="8" className="shrink-0" aria-hidden="true"><path d="M1 4h16" stroke={color} strokeWidth="2.5" strokeLinecap={kind === "dash" ? "butt" : "round"} strokeDasharray={kind === "dash" ? "5 3" : undefined} /></svg>;
  return <span aria-hidden="true" className="chart-mark inline-block size-3 shrink-0 rounded-[2px]" style={{ background: color, opacity: kind === "wash" ? 0.25 : 1 }} />;
}

/** Legend, "view as table" toggle, and the built-in message for charts with no data. */
export function ChartFrame({ label, height, legend, table, empty, emptyText: given, className, children }: {
  label: string; height: number; legend?: LegendItem[]; table: ChartTable; empty: boolean; emptyText?: string; className?: string; children: ReactNode;
}) {
  const { t } = useLang();
  const emptyText = given ?? t("No data to show yet.");
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const toggle = (
    <button type="button" aria-expanded={asTable} aria-controls={id} onClick={() => setAsTable(!asTable)} className={cx("col-start-1 row-start-3 -mb-2 min-h-11 justify-self-end rounded-control text-sm font-medium text-accent underline-offset-4 hover:underline", legend && "sm:col-start-2 sm:row-start-1 sm:mb-3")}>
      {t(asTable ? "View as chart" : "View as table")}
    </button>
  );
  if (empty) {
    return <div role="img" aria-label={`${label}. ${emptyText}`} className={cx("grid place-items-center border-y border-line px-4 text-center text-ink-2", className)} style={{ height: Math.min(height, 180) }}>{emptyText}</div>;
  }
  return (
    <div className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-x-4", legend && "sm:grid-cols-[minmax(0,1fr)_auto]", className)}>
      {legend && (
        <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2 sm:mb-3">
            {legend.map((l) => (
              <li key={l.label} className="inline-flex items-center gap-1.5"><Key {...l} />{l.label}{l.value && <strong className="font-num font-semibold text-ink">{l.value}</strong>}</li>
            ))}
          </ul>
      )}
      <div id={id} className={cx("col-start-1 row-start-2 min-w-0", legend && "sm:col-span-2")} style={{ minHeight: height }}>
        {asTable ? (
          <div className="overflow-auto" style={{ maxHeight: Math.max(height, 240) }} tabIndex={0} role="region" aria-label={t("{label}, table", { label })}>
            <table className="w-full text-sm">
              <caption className="sr-only">{label}</caption>
              <thead className="sticky top-0 bg-surface text-ink-2">
                <tr>{table.columns.map((c, i) => <th key={c} scope="col" className={cx("border-b border-line px-2 py-2 font-semibold first:pl-0 last:pr-0", i ? "text-right" : "text-left")}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-b border-line">
                    {r.map((cell, j) => j === 0
                      ? <th key={j} scope="row" className="py-1.5 pr-2 text-left font-normal">{cell}</th>
                      : <td key={j} className="px-2 py-1.5 text-right font-num last:pr-0">{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : children}
      </div>
      {/* Beside the key when there is one. Under the chart when there is none, or on a phone, where the key fills the row. */}
      {toggle}
    </div>
  );
}

export interface TipRow { color?: string; kind?: LegendItem["kind"]; label: string; value: string }
/** Beside the point on a wide chart. On a phone there's no room beside it, so it goes above the chart, clear of the finger. */
export function Tip({ x, y, width, title, rows, above = true }: { x: number; y: number; width: number; title: string; rows: TipRow[]; above?: boolean }) {
  const left = x > width / 2;
  const narrow = width < 480;
  const side = narrow ? (left ? { right: 0 } : { left: 0 }) : left ? { right: Math.max(0, width - x + 12) } : { left: Math.max(0, x + 12) };
  const keyed = rows.some((r) => r.color);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute z-10 w-max rounded-control border border-edge bg-raised px-3 py-2 text-sm text-ink shadow-raised"
      style={{ ...(narrow && above ? { bottom: "100%" } : { top: Math.max(0, y) }), maxWidth: narrow ? width : Math.min(340, (left ? x : width - x) - 12), ...side }}>
      <p className="text-ink-2">{title}</p>
      <div className={cx("grid items-baseline gap-x-2", keyed ? "grid-cols-[auto_auto_1fr]" : "grid-cols-[auto_1fr]")}>
        {rows.map((r) => (
          <Fragment key={r.label}>
            {keyed && <span className="flex h-5 items-center self-start">{r.color && <Key color={r.color} kind={r.kind ?? "line"} />}</span>}
            <strong className="font-num font-bold whitespace-nowrap">{r.value}</strong><span className="text-ink-2">{r.label}</span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/**
 * One tab stop per chart. Arrow keys step through the data and the value is read aloud,
 * which is the keyboard twin of hovering. It is a slider to assistive tech: pick a point, hear its value.
 */
export function PlotArea({ label, height, count, active, setActive, text, pick, onActivate, children }: {
  label: string; height: number; count: number; active: number | null; setActive(i: number | null): void;
  text(i: number): string; pick(x: number, y: number): number | null; onActivate?(i: number): void; children: ReactNode;
}) {
  const pointerFocus = useRef(false);
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return pick(e.clientX - r.left, e.clientY - r.top);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const i = active ?? count - 1;
    const step = Math.max(1, Math.round(count / 10));
    const to = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, PageUp: i + step, PageDown: i - step, Home: 0, End: count - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      setActive(Math.min(count - 1, Math.max(0, to)));
    } else if (e.key === "Escape" && active !== null) {
      setActive(null);
    } else if ((e.key === "Enter" || e.key === " ") && onActivate && active !== null) {
      e.preventDefault();
      onActivate(active);
    }
  };
  const now = active ?? count - 1;
  return (
    <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={count} aria-valuenow={now + 1} aria-valuetext={text(now)}
      className={cx("relative touch-pan-y rounded-control", onActivate && active !== null && "cursor-pointer")} style={{ height }}
      onKeyDown={onKeyDown}
      onFocus={() => { if (!pointerFocus.current && active === null) setActive(count - 1); }}
      onBlur={() => setActive(null)}
      onPointerDown={(e) => { pointerFocus.current = true; setActive(at(e)); }}
      onPointerUp={() => { pointerFocus.current = false; }}
      onPointerCancel={() => { pointerFocus.current = false; }}
      onPointerMove={(e) => setActive(at(e))}
      onPointerLeave={(e) => { pointerFocus.current = false; if (e.pointerType === "mouse") setActive(null); }}
      onClick={() => { if (onActivate && active !== null) onActivate(active); }}>
      {children}
    </div>
  );
}
