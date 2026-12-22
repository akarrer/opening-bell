"use client";
import { useState } from "react";
import type { Stats } from "@/lib/types";
import { cx } from "../ui/cx";
import { ChartFrame, Tip, useWidth } from "./frame";
import { extent, ticks, tidy } from "./scale";

/** One row per group on a shared scale: thin line = lowest to highest, bar = middle half, tick = the middle one (median). */
export function RangeRows({ rows, valueFormat, marker, onSelect, className }: {
  rows: { key: string; label: string; stats: Stats | null }[]; valueFormat(n: number): string;
  marker?: { value: number; label: string }; onSelect?(key: string): void; className?: string;
}) {
  const [ref, width] = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const filled = rows.flatMap((r) => (r.stats ? [r.stats] : []));
  const scaleTicks = ticks(...extent([...filled.flatMap((s) => [s.min, s.max]), ...(marker ? [marker.value] : [])]), width > 560 ? 5 : 3);
  const scaleLabels = tidy(scaleTicks.map(valueFormat));
  const lo = scaleTicks[0], hi = scaleTicks[scaleTicks.length - 1];
  const at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const wide = width > 560;
  const grid = wide ? "grid-cols-[minmax(6rem,11rem)_1fr_5.5rem]" : "grid-cols-[1fr_auto]";
  const axisClass = cx("relative mx-3", wide ? "col-start-2" : "col-span-2");
  const ROW = 56;
  return (
    <ChartFrame label="Range of results for each group" height={rows.length * ROW + 60} empty={filled.length === 0} className={className}
      legend={[{ label: "Lowest to highest", color: "var(--line-strong)", kind: "line" }, { label: "Middle half", color: "var(--accent)", kind: "wash" }, ...(marker ? [{ label: marker.label, value: valueFormat(marker.value), color: "var(--ink-2)", kind: "dash" as const }] : [])]}
      table={{
        columns: ["Group", "Lowest", "Lower quarter", "Middle", "Upper quarter", "Highest"],
        rows: [...rows.map((r) => [r.label, ...(r.stats ? [r.stats.min, r.stats.q1, r.stats.median, r.stats.q3, r.stats.max].map(valueFormat) : ["—", "—", "—", "—", "—"])]), ...(marker ? [[marker.label, "—", "—", valueFormat(marker.value), "—", "—"]] : [])],
      }}>
      <div ref={ref}>
        {wide && <div className={cx("grid text-sm font-medium text-ink-2", grid)} aria-hidden="true"><span className="col-start-3 pl-2 text-right">Middle</span></div>}
        <ul>
          {rows.map((r) => {
            const s = r.stats;
            const text = s ? `Middle ${valueFormat(s.median)}. Middle half ${valueFormat(s.q1)} to ${valueFormat(s.q3)}. Lowest ${valueFormat(s.min)}, highest ${valueFormat(s.max)}.` : "No trades yet.";
            const body = (
              <>
                <span className="self-center truncate pr-2 text-left font-semibold">{r.label}</span>
                <span aria-hidden="true" className={cx(axisClass, "h-7", !wide && "order-last")}>
                  {scaleTicks.map((t) => <span key={t} className="absolute -inset-y-3.5 border-l" style={{ left: `${at(t)}%`, borderColor: "var(--chart-grid)" }} />)}
                  {s && <>
                    <span className="chart-mark absolute top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" style={{ left: `${at(s.min)}%`, width: `${at(s.max) - at(s.min)}%` }} />
                    <span className="chart-mark absolute top-1/2 h-4 min-w-1 -translate-y-1/2 rounded-[4px] bg-surface" style={{ left: `${at(s.q1)}%`, width: `${at(s.q3) - at(s.q1)}%` }}><span className="block size-full rounded-[4px] bg-accent opacity-35" /></span>
                    <span className="chart-mark absolute top-1/2 h-6 w-1 -translate-1/2 rounded-full bg-accent" style={{ left: `${at(s.median)}%` }} />
                  </>}
                  {marker && <span className="absolute -inset-y-3.5 border-l-[1.5px] border-dashed border-ink-2" style={{ left: `${at(marker.value)}%` }} />}
                </span>
                <span className="self-center pl-2 text-right font-num font-semibold whitespace-nowrap">{s ? valueFormat(s.median) : <span className="font-sans text-sm font-normal text-ink-2">No trades</span>}</span>
                <span className="sr-only">{text}</span>
              </>
            );
            const box = cx("grid w-full items-center overflow-hidden py-3.5", grid, hot === r.key && "bg-sunken");
            return (
              <li key={r.key} className="relative border-b border-line" onPointerEnter={() => setHot(r.key)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(r.key)} onBlur={() => setHot(null)}>
                {onSelect ? <button type="button" onClick={() => onSelect(r.key)} className={box}>{body}</button> : <div className={box}>{body}</div>}
                {hot === r.key && s && <div className="absolute inset-x-0 top-full"><Tip above={false} x={width * 0.4} y={2} width={width} title={r.label} rows={[{ label: "median", value: valueFormat(s.median) }, { label: "middle half", value: `${valueFormat(s.q1)} to ${valueFormat(s.q3)}` }, { label: "lowest", value: valueFormat(s.min) }, { label: "highest", value: valueFormat(s.max) }]} /></div>}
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
      </div>
    </ChartFrame>
  );
}
