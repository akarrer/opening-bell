"use client";
import { useState } from "react";
import type { Stats } from "@/lib/types";
import { cx } from "../ui/cx";
import { ChartFrame, Tip, useWidth } from "./frame";
import { extent, ticks, tidy, trimmed } from "./scale";

/** One row per group on a shared scale: thin line = lowest to highest, bar = middle half, tick = the middle one (median). */
export function RangeRows({ rows, valueFormat, marker, markLabel, onSelect, className }: {
  rows: { key: string; label: string; /** A second line under the name. */ sub?: string; stats: Stats | null; /** This row's own marker, when they differ. */ mark?: number | null }[]; markLabel?: string; valueFormat(n: number): string;
  marker?: { value: number; label: string }; onSelect?(key: string): void; className?: string;
}) {
  const [ref, width] = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const filled = rows.flatMap((r) => (r.stats ? [r.stats] : []));
  const marks = [...(marker ? [marker.value] : []), ...rows.flatMap((r) => (r.mark == null ? [] : [r.mark]))];
  const all = extent([...filled.flatMap((s) => [s.min, s.max]), ...marks]);
  // One huge winner would squash every bar, so a line that runs off the scale ends in an arrow, and the note below says how far it goes.
  const inner = filled.length ? trimmed(all, [Math.min(...filled.map((s) => s.q1)), Math.max(...filled.map((s) => s.q3))], [...filled.flatMap((s) => [s.min, s.q1, s.q3, s.max]), ...marks]) : null;
  const scaleTicks = ticks(...(inner ?? all), width > 560 ? 5 : 3);
  const scaleLabels = tidy(scaleTicks.map(valueFormat));
  const lo = scaleTicks[0], hi = scaleTicks[scaleTicks.length - 1];
  const at = (v: number) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
  const off = rows.filter((r) => r.stats && (r.stats.max > hi || r.stats.min < lo));
  const wide = width > 560;
  const grid = wide ? "grid-cols-[minmax(6rem,11rem)_1fr_5.5rem]" : "grid-cols-[1fr_auto]";
  // On a phone the name sits above the bars, so the lines start below it.
  const axisClass = cx("relative mx-3", wide ? "col-start-2" : "col-span-2");
  const ROW = 56;
  return (
    <ChartFrame label="Range of results for each group" height={rows.length * ROW + 60} empty={filled.length === 0} className={className}
      legend={[{ label: "Lowest to highest", color: "var(--line-strong)", kind: "line" }, { label: "Middle half", color: "var(--accent)", kind: "wash" }, ...(marker ? [{ label: marker.label, value: valueFormat(marker.value), color: "var(--ink-2)", kind: "dash" as const }] : []), ...(markLabel ? [{ label: markLabel, color: "var(--ink-2)", kind: "dash" as const }] : [])]}
      table={{
        columns: ["Group", "Lowest", "Lower quarter", "Middle", "Upper quarter", "Highest", ...(markLabel ? [markLabel] : [])],
        rows: [...rows.map((r) => [r.sub ? `${r.label}, ${r.sub}` : r.label, ...(r.stats ? [r.stats.min, r.stats.q1, r.stats.median, r.stats.q3, r.stats.max].map(valueFormat) : ["—", "—", "—", "—", "—"]), ...(markLabel ? [r.mark == null ? "—" : valueFormat(r.mark)] : [])]), ...(marker ? [[marker.label, "—", "—", valueFormat(marker.value), "—", "—"]] : [])],
      }}>
      <div ref={ref}>
        {wide && <div className={cx("grid text-sm font-medium text-ink-2", grid)} aria-hidden="true"><span className="col-start-3 pl-2 text-right">Middle</span></div>}
        <ul>
          {rows.map((r) => {
            const s = r.stats;
            const text = s ? `Middle ${valueFormat(s.median)}. Middle half ${valueFormat(s.q1)} to ${valueFormat(s.q3)}. Lowest ${valueFormat(s.min)}, highest ${valueFormat(s.max)}.` : "No trades yet.";
            const body = (
              <>
                <span className="self-center truncate pr-2 text-left font-semibold">{r.label}{r.sub && <span className="block truncate text-sm font-normal text-ink-2">{r.sub}</span>}</span>
                <span aria-hidden="true" className={cx(axisClass, "h-7", !wide && "order-last")}>
                  {scaleTicks.map((t) => <span key={t} className={cx("absolute -bottom-3.5 border-l", wide ? "-top-3.5" : "top-0")} style={{ left: `${at(t)}%`, borderColor: "var(--chart-grid)" }} />)}
                  {s && <>
                    <span className="chart-mark absolute top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" style={{ left: `${at(s.min)}%`, width: `${at(s.max) - at(s.min)}%` }} />
                    {s.max > hi && <svg className="absolute top-1/2 right-0 -translate-y-1/2" width="9" height="12"><path d="M0 0l9 6l-9 6z" fill="var(--line-strong)" /></svg>}
                    {s.min < lo && <svg className="absolute top-1/2 left-0 -translate-y-1/2" width="9" height="12"><path d="M9 0l-9 6l9 6z" fill="var(--line-strong)" /></svg>}
                    <span className="chart-mark absolute top-1/2 h-4 min-w-1 -translate-y-1/2 rounded-[4px] bg-surface" style={{ left: `${at(s.q1)}%`, width: `${at(s.q3) - at(s.q1)}%` }}><span className="block size-full rounded-[4px] bg-accent opacity-35" /></span>
                    <span className="chart-mark absolute top-1/2 h-6 w-1 -translate-1/2 rounded-full bg-accent" style={{ left: `${at(s.median)}%` }} />
                  </>}
                  {r.mark != null && <span className={cx("absolute border-l-[2.5px] border-dashed border-ink-2", wide ? "-inset-y-1" : "inset-y-0")} style={{ left: `${at(r.mark)}%` }} />}
                  {marker && <span className={cx("absolute -bottom-3.5 border-l-[1.5px] border-dashed border-ink-2", wide ? "-top-3.5" : "top-0")} style={{ left: `${at(marker.value)}%` }} />}
                </span>
                <span className="self-center pl-2 text-right font-num font-semibold whitespace-nowrap">{s ? valueFormat(s.median) : <span className="font-sans text-sm font-normal text-ink-2">No trades</span>}</span>
                <span className="sr-only">{text}</span>
              </>
            );
            const box = cx("grid w-full items-center overflow-hidden py-3.5", grid, hot === r.key && "bg-sunken");
            return (
              <li key={r.key} className="relative border-b border-line" onPointerEnter={() => setHot(r.key)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(r.key)} onBlur={() => setHot(null)}>
                {onSelect ? <button type="button" onClick={() => onSelect(r.key)} className={box}>{body}</button> : <div className={box}>{body}</div>}
                {hot === r.key && s && <div className="absolute inset-x-0 top-full"><Tip x={width * 0.4} y={2} width={width} title={r.label} rows={[{ label: "median", value: valueFormat(s.median) }, { label: "middle half", value: `${valueFormat(s.q1)} to ${valueFormat(s.q3)}` }, { label: "lowest", value: valueFormat(s.min) }, { label: "highest", value: valueFormat(s.max) }]} /></div>}
              </li>
            );
          })}
        </ul>
        <div className={cx("grid h-6 pt-1 text-xs text-ink-2", grid)} aria-hidden="true">
          <span className={cx(axisClass, "font-num")}>
            {/* With no label column beside the axis, the end labels turn inward to stay within the margins. */}
            {scaleTicks.map((t, i) => <span key={t} className={cx("absolute whitespace-nowrap", wide || (i > 0 && i < scaleTicks.length - 1) ? "-translate-x-1/2" : i ? "-translate-x-[calc(100%-0.625rem)]" : "-translate-x-2.5")} style={{ left: `${at(t)}%` }}>{scaleLabels[i]}</span>)}
          </span>
        </div>
        {off.length > 0 && <p className="mt-2 text-sm text-pretty text-ink-2">Arrows go past the edge. {off.slice(0, 3).map((r) => `${r.label}${r.sub ? ` (${r.sub})` : ""} ${[r.stats!.max > hi && `goes up to ${valueFormat(r.stats!.max)}`, r.stats!.min < lo && `goes down to ${valueFormat(r.stats!.min)}`].filter(Boolean).join(" and ")}.`).join(" ")}{off.length > 3 && " The table has the rest."}</p>}
      </div>
    </ChartFrame>
  );
}
