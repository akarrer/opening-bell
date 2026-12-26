"use client";
import { useId, useMemo, useState } from "react";
import { useLang } from "@/lib/hooks/lang";
import { ChartFrame, PlotArea, Tip, useWidth } from "./frame";
import { quantile } from "@/lib/quantile";
import { AXIS_TEXT, extent, linear, numberWidth, textWidth, ticks, tidy, trimmed } from "./scale";

export interface PlotLine { label: string; slope: number; intercept: number; color: string; dash?: boolean }

const arrow = (x: number, y: number, up: number) => `M${x} ${y - 7 * up}l7 ${12 * up}h-14z`;

/** `lines` are drawn right across the plot. The chosen point also shows how far it is from the first one. */
export function ScatterPlot({ points, xLabel, yLabel, xFormat, yFormat, onSelect, mine, lines = [], yRange, edges, height: HEIGHT = 320, ariaLabel, className }: {
  points: { id: string; label: string; x: number; y: number }[]; xLabel: string; yLabel: string;
  xFormat(n: number): string; yFormat(n: number): string; onSelect?(id: string): void; /** The point that belongs to the person looking. */ mine?: string; lines?: PlotLine[]; /** Keeps the same scale while the data changes. */ yRange?: [number, number]; /** Names for the strips past the top and bottom, where far-out points go as arrows. Without them, every point is on the scale. */ edges?: { above: string; below: string; note: string }; height?: number; ariaLabel: string; className?: string;
}) {
  const { t } = useLang();
  const clip = useId();
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  // Left to right, so arrow keys move the way the eye does.
  const dots = useMemo(() => points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x || a.y - b.y), [points]);
  const n = dots.length;
  const current = active === null || active >= n ? null : active;
  const xTicks = ticks(...extent(dots.map((p) => p.x)), Math.max(2, Math.floor(width / 130)));
  const ys = dots.map((p) => p.y), sorted = [...ys].sort((a, b) => a - b);
  const inner = edges && n >= 8 ? trimmed(extent(ys), [quantile(sorted, 0.25), quantile(sorted, 0.75)], ys) : null;
  const yTicks = ticks(...(inner ?? extent([...ys, ...(yRange ?? [])])), 5);
  const side = (p: { y: number }) => (!inner ? 0 : p.y > yTicks[yTicks.length - 1] ? 1 : p.y < yTicks[0] ? -1 : 0);
  const over = dots.some((p) => side(p) > 0), under = dots.some((p) => side(p) < 0);
  const yLabels = tidy(yTicks.map(yFormat));
  const top = over ? 62 : 30, bottom = HEIGHT - (under ? 80 : 48), floor = HEIGHT - 48;
  const left = Math.ceil(Math.max(...yLabels.map(numberWidth), over ? textWidth(edges!.above) : 0, under ? textWidth(edges!.below) : 0)) + 8;
  // Half of the last label hangs past the end of the axis, and a dot at the start needs room beside the labels.
  const right = Math.max(left + 11, width - Math.max(15, Math.ceil(numberWidth(xFormat(xTicks[xTicks.length - 1])) / 2) + 1));
  const x = linear(xTicks[0], xTicks[xTicks.length - 1], left + 10, right);
  const onScale = linear(yTicks[0], yTicks[yTicks.length - 1], bottom, top);
  const at = (p: { y: number }) => (side(p) > 0 ? top - 22 : side(p) < 0 ? bottom + 20 : onScale(p.y));
  const y = onScale;
  const on = current === null ? null : dots[current];
  const says = on && lines[0] ? lines[0].slope * on.x + lines[0].intercept : null;
  // Points in the same place would hide each other, so they share one bigger dot with a count.
  const spot = (p: { x: number; y: number }) => `${p.x}|${side(p) || p.y}`;
  const spots = new Map<string, { p: (typeof dots)[number]; count: number }>();
  for (const p of dots) { const k = spot(p); spots.set(k, { p, count: (spots.get(k)?.count ?? 0) + 1 }); }
  const me = dots.find((p) => p.id === mine);
  const sharing = on ? (spots.get(spot(on))?.count ?? 1) - 1 : 0;
  return (
    <ChartFrame label={ariaLabel} height={HEIGHT} empty={n === 0} className={className}
      legend={lines.length > 1 || me || (lines.length && lines[0].label !== yLabel) ? [...lines.map((l) => ({ label: l.label, color: l.color, kind: l.dash ? "dash" as const : "line" as const })), ...(me ? [{ label: t("You"), color: "var(--chart-3)" }] : [])] : undefined}
      table={{ columns: [onSelect ? "Name" : t("Point"), xLabel, yLabel], rows: dots.map((p) => [onSelect ? <button key="b" type="button" onClick={() => onSelect(p.id)} className="min-h-9 text-left font-medium text-accent underline underline-offset-4">{p.label}</button> : p.label, xFormat(p.x), yFormat(p.y)]) }}>
      <div ref={ref} style={{ height: HEIGHT }}>
        {width > 0 && (
          <PlotArea label={ariaLabel} height={HEIGHT} count={n} active={current} setActive={setActive} onActivate={onSelect && ((i) => onSelect(dots[i].id))}
            text={(i) => `${dots[i].label}: ${xLabel} ${xFormat(dots[i].x)}, ${yLabel} ${yFormat(dots[i].y)}${onSelect ? ". Press Enter to open." : ""}`}
            pick={(px, py) => {
              let best: number | null = null, reach = 28 ** 2;
              dots.forEach((p, i) => { const d = (x(p.x) - px) ** 2 + (at(p) - py) ** 2; if (d < reach) { reach = d; best = i; } });
              return best;
            }}>
            <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block" aria-hidden="true">
              {yTicks.map((v, i) => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--line-strong)" : "var(--chart-grid)"} strokeWidth={v === 0 ? 1.5 : 1} /><text {...AXIS_TEXT} x={left - 8} y={y(v) + 4} textAnchor="end">{yLabels[i]}</text></g>)}
              {over && <text {...AXIS_TEXT} x={left - 8} y={top - 18} textAnchor="end">{edges!.above}</text>}
              {under && <text {...AXIS_TEXT} x={left - 8} y={bottom + 24} textAnchor="end">{edges!.below}</text>}
              {xTicks.map((v) => <g key={v}><line x1={x(v)} x2={x(v)} y1={floor} y2={floor + 5} stroke="var(--line-strong)" /><text {...AXIS_TEXT} x={x(v)} y={floor + 21} textAnchor="middle">{xFormat(v)}</text></g>)}
              <text x={0} y={14} fontSize="13" fontWeight="600" fill="var(--ink-2)">{yLabel}</text>
              <text x={right} y={HEIGHT - 8} fontSize="13" fontWeight="600" fill="var(--ink-2)" textAnchor="end">{xLabel}</text>
              <clipPath id={clip}><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath>
              <g clipPath={`url(#${clip})`}>
                {lines.map((l) => <line key={l.label} x1={left + 10} x2={right} y1={y(l.slope * xTicks[0] + l.intercept)} y2={y(l.slope * xTicks[xTicks.length - 1] + l.intercept)} stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash ? "7 5" : undefined} />)}
                {on && says !== null && <line x1={x(on.x)} x2={x(on.x)} y1={y(on.y)} y2={y(says)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 3" />}
              </g>
              {/* All the outlines go down first, so near neighbors join up instead of slicing into each other. Counts go on top, so none is covered. */}
              {[...spots.values()].map(({ p, count }) => side(p) && count === 1 ? null : <circle key={p.id} cx={x(p.x)} cy={at(p)} r={count > 1 ? 10 : 6} fill="var(--chart-surface)" />)}
              {[...spots.values()].sort((a, b) => a.count - b.count).map(({ p, count }) => (
                <g key={p.id} opacity={on ? 0.5 : 1}>
                  {side(p) && count === 1 ? <path d={arrow(x(p.x), at(p), side(p))} fill="var(--accent)" stroke="var(--chart-surface)" /> : <circle cx={x(p.x)} cy={at(p)} r={count > 1 ? 9 : 5} fill="var(--accent)" />}
                  {count > 1 && <text x={x(p.x)} y={at(p) + 4} fontSize="12" fontWeight="700" fill="var(--on-accent)" textAnchor="middle" className="font-num">{count}</text>}
                </g>
              ))}
              {me && <circle cx={x(me.x)} cy={at(me)} r={spots.get(spot(me))!.count > 1 ? 12 : 8} fill={spots.get(spot(me))!.count > 1 ? "none" : "var(--chart-3)"} stroke="var(--chart-3)" strokeWidth="3" />}
              {on && <circle cx={x(on.x)} cy={at(on)} r="7.5" fill="var(--accent)" stroke="var(--ink)" strokeWidth="2" />}
            </svg>
            {on && <Tip from={left} dodge={HEIGHT / 2 - 20} x={x(on.x)} y={Math.min(at(on) - 20, HEIGHT - 110)} width={width} title={sharing ? t("{point} and {count} more here", { point: on.label, count: sharing }) : on.label} rows={[{ label: xLabel, value: xFormat(on.x) }, { label: yLabel, value: yFormat(on.y) }, ...(says !== null ? [{ label: lines[0].label, value: yFormat(says) }] : [])]} />}
          </PlotArea>
        )}
      </div>
      {(over || under) && <p className="mt-2 text-sm text-ink-2">{edges!.note}</p>}
    </ChartFrame>
  );
}
