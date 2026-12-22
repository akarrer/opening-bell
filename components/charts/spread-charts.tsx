"use client";
import { useId, useMemo, useState } from "react";
import type { Stats } from "@/lib/types";
import { cx } from "../ui/cx";
import { ChartFrame, PlotArea, Tip, useWidth } from "./frame";
import { AXIS_TEXT, extent, linear, numberWidth, ticks } from "./scale";

export interface PlotLine { label: string; slope: number; intercept: number; color: string; dash?: boolean }

/** `lines` are drawn right across the plot. The chosen point also shows how far it is from the first one. */
export function ScatterPlot({ points, xLabel, yLabel, xFormat, yFormat, onSelect, lines = [], yRange, height: HEIGHT = 320, ariaLabel, className }: {
  points: { id: string; label: string; x: number; y: number }[]; xLabel: string; yLabel: string;
  xFormat(n: number): string; yFormat(n: number): string; onSelect?(id: string): void; lines?: PlotLine[]; /** Keeps the same scale while the data changes. */ yRange?: [number, number]; height?: number; ariaLabel: string; className?: string;
}) {
  const clip = useId();
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  // Left to right, so arrow keys move the way the eye does.
  const dots = useMemo(() => points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x || a.y - b.y), [points]);
  const n = dots.length;
  const current = active === null || active >= n ? null : active;
  const xTicks = ticks(...extent(dots.map((p) => p.x)), Math.max(2, Math.floor(width / 130)));
  const yTicks = ticks(...extent([...dots.map((p) => p.y), ...(yRange ?? [])]), 5);
  const top = 30, bottom = HEIGHT - 48;
  const left = Math.ceil(Math.max(...yTicks.map((t) => numberWidth(yFormat(t))))) + 8;
  // Half of the last label hangs past the end of the axis, and a dot at the start needs room beside the labels.
  const right = Math.max(left + 11, width - Math.max(11, Math.ceil(numberWidth(xFormat(xTicks[xTicks.length - 1])) / 2) + 1));
  const x = linear(xTicks[0], xTicks[xTicks.length - 1], left + 10, right);
  const y = linear(yTicks[0], yTicks[yTicks.length - 1], bottom, top);
  const on = current === null ? null : dots[current];
  const says = on && lines[0] ? lines[0].slope * on.x + lines[0].intercept : null;
  // Points in the same place would hide each other, so they share one bigger dot with a count.
  const spots = new Map<string, { p: (typeof dots)[number]; count: number }>();
  for (const p of dots) { const k = `${p.x}|${p.y}`; spots.set(k, { p, count: (spots.get(k)?.count ?? 0) + 1 }); }
  const sharing = on ? (spots.get(`${on.x}|${on.y}`)?.count ?? 1) - 1 : 0;
  return (
    <ChartFrame label={ariaLabel} height={HEIGHT} empty={n === 0} className={className}
      legend={lines.length ? lines.map((l) => ({ label: l.label, color: l.color, kind: l.dash ? "dash" : "line" })) : undefined}
      table={{ columns: ["Name", xLabel, yLabel], rows: dots.map((p) => [onSelect ? <button key="b" type="button" onClick={() => onSelect(p.id)} className="min-h-9 text-left font-medium text-accent underline underline-offset-4">{p.label}</button> : p.label, xFormat(p.x), yFormat(p.y)]) }}>
      <div ref={ref} style={{ height: HEIGHT }}>
        {width > 0 && (
          <PlotArea label={ariaLabel} height={HEIGHT} count={n} active={current} setActive={setActive} onActivate={onSelect && ((i) => onSelect(dots[i].id))}
            text={(i) => `${dots[i].label}: ${xLabel} ${xFormat(dots[i].x)}, ${yLabel} ${yFormat(dots[i].y)}${onSelect ? ". Press Enter to open." : ""}`}
            pick={(px, py) => {
              let best: number | null = null, reach = 28 ** 2;
              dots.forEach((p, i) => { const d = (x(p.x) - px) ** 2 + (y(p.y) - py) ** 2; if (d < reach) { reach = d; best = i; } });
              return best;
            }}>
            <svg width={width} height={HEIGHT} className="block" aria-hidden="true">
              {yTicks.map((t) => <g key={t}><line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--line-strong)" : "var(--chart-grid)"} strokeWidth={t === 0 ? 1.5 : 1} /><text {...AXIS_TEXT} x={left - 8} y={y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>)}
              {xTicks.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={bottom} y2={bottom + 5} stroke="var(--line-strong)" /><text {...AXIS_TEXT} x={x(t)} y={bottom + 21} textAnchor="middle">{xFormat(t)}</text></g>)}
              <text x={0} y={14} fontSize="13" fontWeight="600" fill="var(--ink-2)">{yLabel}</text>
              <text x={right} y={HEIGHT - 8} fontSize="13" fontWeight="600" fill="var(--ink-2)" textAnchor="end">{xLabel}</text>
              <clipPath id={clip}><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath>
              <g clipPath={`url(#${clip})`}>
                {lines.map((l) => <line key={l.label} x1={left + 10} x2={right} y1={y(l.slope * xTicks[0] + l.intercept)} y2={y(l.slope * xTicks[xTicks.length - 1] + l.intercept)} stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash ? "7 5" : undefined} />)}
                {on && says !== null && <line x1={x(on.x)} x2={x(on.x)} y1={y(on.y)} y2={y(says)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 3" />}
              </g>
              {/* All the outlines go down first, so near neighbors join up instead of slicing into each other. */}
              {[...spots.values()].map(({ p, count }) => <circle key={p.id} cx={x(p.x)} cy={y(p.y)} r={count > 1 ? 10 : 6} fill="var(--chart-surface)" />)}
              {[...spots.values()].map(({ p, count }) => (
                <g key={p.id} opacity={on ? 0.5 : 1}>
                  <circle cx={x(p.x)} cy={y(p.y)} r={count > 1 ? 9 : 5} fill="var(--accent)" />
                  {count > 1 && <text x={x(p.x)} y={y(p.y) + 4} fontSize="12" fontWeight="700" fill="var(--on-accent)" textAnchor="middle" className="font-num">{count}</text>}
                </g>
              ))}
              {on && <circle cx={x(on.x)} cy={y(on.y)} r="7.5" fill="var(--accent)" stroke="var(--ink)" strokeWidth="2" />}
            </svg>
            {on && <Tip x={x(on.x)} y={Math.min(y(on.y) - 20, HEIGHT - 110)} width={width} title={sharing ? `${on.label} and ${sharing} more here` : on.label} rows={[{ label: xLabel, value: xFormat(on.x) }, { label: yLabel, value: yFormat(on.y) }, ...(says !== null ? [{ label: lines[0].label, value: yFormat(says) }] : [])]} />}
          </PlotArea>
        )}
      </div>
    </ChartFrame>
  );
}

/** One row per group on a shared scale: thin line = lowest to highest, bar = middle half, tick = the middle one (median). */
export function RangeRows({ rows, valueFormat, marker, onSelect, className }: {
  rows: { key: string; label: string; stats: Stats | null }[]; valueFormat(n: number): string;
  marker?: { value: number; label: string }; onSelect?(key: string): void; className?: string;
}) {
  const [ref, width] = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const filled = rows.flatMap((r) => (r.stats ? [r.stats] : []));
  const scaleTicks = ticks(...extent([...filled.flatMap((s) => [s.min, s.max]), ...(marker ? [marker.value] : [])]), width > 560 ? 5 : 3);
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
            {scaleTicks.map((t, i) => <span key={t} className={cx("absolute whitespace-nowrap", wide || (i > 0 && i < scaleTicks.length - 1) ? "-translate-x-1/2" : i ? "-translate-x-[calc(100%-0.625rem)]" : "-translate-x-2.5")} style={{ left: `${at(t)}%` }}>{valueFormat(t)}</span>)}
          </span>
        </div>
      </div>
    </ChartFrame>
  );
}
