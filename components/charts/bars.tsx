"use client";
import { useState } from "react";
import type { AssetClass, Bucket } from "@/lib/types";
import { KindIcon } from "../ui/identity";
import { dateShort, share } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "../ui/cx";
import { ChartFrame, PlotArea, Tip, useWidth } from "./frame";
import { anchorFor, AXIS_TEXT, axisPicks, column, linear, numberWidth, plural, slot, ticks } from "./scale";

// Asset classes keep one color and one place everywhere. Cash is neutral and sits before crypto,
// which keeps look-alike hues apart for color-blind students.
const FIXED: Record<string, { order: number; color: string }> = {
  stock: { order: 0, color: slot(0) }, etf: { order: 1, color: slot(1) }, fund: { order: 2, color: slot(2) },
  cash: { order: 3, color: "var(--chart-benchmark)" }, crypto: { order: 4, color: slot(6) },
  other: { order: 5, color: "var(--line-strong)" },
};

const isKind = (k?: string): k is AssetClass => k === "stock" || k === "etf" || k === "fund" || k === "crypto";

/** Items can name their product type (`kind`): then they take that type's color and sit with the rest of their type. */
export function AllocationBar({ items, valueFormat, className }: { items: { key: string; label: string; value: number; kind?: AssetClass }[]; valueFormat(n: number): string; className?: string }) {
  const { t: text } = useLang();
  const [hot, setHot] = useState<string | null>(null);
  const positive = items.filter((i) => i.value > 0);
  const typeOf = (i: (typeof positive)[number]) => i.kind ?? (FIXED[i.key] ? i.key : undefined);
  const known = positive.every((i) => typeOf(i));
  let parts = known
    ? [...positive].sort((a, b) => FIXED[typeOf(a)!].order - FIXED[typeOf(b)!].order || b.value - a.value).map((i) => ({ ...i, type: typeOf(i), color: FIXED[typeOf(i)!].color }))
    : positive.map((i) => ({ ...i, type: undefined as string | undefined, color: i.key === "cash" ? FIXED.cash.color : slot(positive.filter((p) => p.key !== "cash").indexOf(i)) }));
  if (parts.length > 8) {
    const rest = parts.slice(7);
    parts = [...parts.slice(0, 7), { key: "__other", label: text("Other"), value: rest.reduce((t, i) => t + i.value, 0), type: undefined, color: "var(--chart-benchmark)" }];
  }
  const total = parts.reduce((t, i) => t + i.value, 0);
  if (!total) return <p className={cx("text-ink-2", className)}>{text("Nothing to show yet.")}</p>;
  return (
    <div className={className} onPointerLeave={() => setHot(null)}>
      <div className="flex h-7 gap-0.5" aria-hidden="true">
        {parts.map((p) => (
          <div key={p.key} title={`${p.label}: ${valueFormat(p.value)}`} onPointerEnter={() => setHot(p.key)}
            className={cx("chart-mark min-w-1 rounded-[4px] transition-opacity", hot && hot !== p.key && "opacity-40")} style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3">
        {parts.map((p) => (
          <li key={p.key} onPointerEnter={() => setHot(p.key)} className={cx("flex items-center gap-2.5 max-[18rem]:flex-wrap border-b border-line py-1.5 transition-opacity last:border-b-0", hot && hot !== p.key && "opacity-60")}>
            {isKind(p.type) ? <KindIcon assetClass={p.type} className="size-3.5" /> : <span aria-hidden="true" className="chart-mark mx-px size-3 shrink-0 rounded-[2px]" style={{ background: p.color }} />}
            <span className="min-w-0 flex-1 truncate max-[18rem]:basis-[70%]">{p.label}</span>
            <span className="font-num text-ink-2">{valueFormat(p.value)}</span>
            <span className="w-14 text-right font-num font-semibold">{share(p.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({ items, valueFormat, onSelect, className }: { items: { key: string; label: string; sub?: string; value: number; kind?: AssetClass }[]; valueFormat(n: number): string; onSelect?(key: string): void; className?: string }) {
  if (!items.length) return <p className={cx("text-ink-2", className)}>Nothing to show yet.</p>;
  const lo = Math.min(0, ...items.map((i) => i.value)), hi = Math.max(0, ...items.map((i) => i.value));
  const span = hi - lo || 1;
  return (
    <ul className={cx("-mx-2 flex flex-col", className)}>
      {items.map((i) => {
        const body = (
          <>
            <span className="flex w-full items-baseline gap-2">
              {i.kind && <KindIcon assetClass={i.kind} className="size-3.5 self-center" />}
              <span className="min-w-0 flex-1 truncate max-[22.4rem]:whitespace-normal"><span className="font-semibold">{i.label}</span>{i.sub && <span className="ml-2 text-sm text-ink-2">{i.sub}</span>}</span>
              <span className="font-num font-semibold">{valueFormat(i.value)}</span>
            </span>
            <span className="relative mt-1.5 block h-2 w-full" aria-hidden="true">
              <span className={cx("chart-mark absolute inset-y-0", i.value < 0 ? "rounded-l-[4px] bg-loss" : "rounded-r-[4px] bg-accent")}
                style={{ left: `${((Math.min(0, i.value) - lo) / span) * 100}%`, width: `${(Math.abs(i.value) / span) * 100}%`, minWidth: i.value ? 2 : 0 }} />
            </span>
          </>
        );
        const row = "flex w-full flex-col rounded-control px-2 py-2 text-left";
        return <li key={i.key}>{onSelect ? <button type="button" onClick={() => onSelect(i.key)} className={cx(row, "min-h-11 hover:bg-sunken")}>{body}</button> : <div className={row}>{body}</div>}</li>;
      })}
    </ul>
  );
}

const HEIGHT = 240;

/** Moves a label just far enough from the marker line to leave it readable. */
const clearOf = (line: number | null, x: number, gap: number) => (line === null || Math.abs(line - x) >= gap ? x : line + (x >= line ? gap : -gap));
const edgeName = (v: number) => `${v < 0 ? "\u2212" : ""}${Number((Math.abs(v) * 100).toFixed(2))}%`;

export function Histogram({ buckets, unit, marker, ariaLabel, className }: { buckets: Bucket[]; unit: string; marker?: { value: number; label: string }; ariaLabel: string; className?: string }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = buckets.length;
  const total = buckets.reduce((t, b) => t + b.count, 0);
  const current = active === null || active >= n ? null : active;
  const yTicks = ticks(0, Math.max(1, ...buckets.map((b) => b.count)), 4, true);
  const end = buckets[n - 1]?.to ?? null; // the last number is centered on the right edge, so it needs room past it
  const left = numberWidth(String(yTicks[yTicks.length - 1])) + 8, right = Math.max(left + 1, width - (end === null ? 0 : numberWidth(edgeName(end)) / 2));
  const band = (right - left) / Math.max(1, n);
  const barWidth = Math.max(1, band - 2);
  // The numbers sit where one bar ends and the next begins, like a number line. When they don't all fit, the ones kept count out from zero.
  const edges = buckets.flatMap((b, i) => [...(i === 0 && b.from !== null ? [{ at: 0, value: b.from }] : []), ...(b.to !== null ? [{ at: i + 1, value: b.to }] : [])]);
  const every = Math.max(1, Math.ceil(Math.max(0, ...edges.map((e) => numberWidth(edgeName(e.value)) + 10)) / band));
  const zero = edges.find((e) => e.value === 0)?.at ?? edges[0]?.at ?? 0;
  const top = marker ? 40 : 18, // room for the marker's name above the tallest bar's number
    bottom = HEIGHT - 26;
  const y = linear(0, yTicks[yTicks.length - 1], bottom, top);

  let markerX: number | null = null;
  if (marker) {
    // Open-ended first and last buckets have no width to place the marker in, so it sits at their middle.
    const i = buckets.findIndex((b) => (b.from === null || marker.value >= b.from) && (b.to === null || marker.value < b.to));
    const k = i < 0 && n && buckets[n - 1].to === marker.value ? n - 1 : i;
    if (k >= 0) {
      const { from, to } = buckets[k];
      markerX = left + band * (k + (from !== null && to !== null && to > from ? (marker.value - from) / (to - from) : 0.5));
    }
  }
  return (
    <ChartFrame label={ariaLabel} height={HEIGHT} empty={total === 0} className={className}
      table={{ columns: ["Range", unit.charAt(0).toUpperCase() + unit.slice(1)], rows: [...buckets.map((b) => [b.label, b.count]), ...(marker ? [[marker.label, "marked on chart"]] : [])] }}>
      <div ref={ref} style={{ height: HEIGHT }}>
        {width > 0 && (
          <PlotArea label={ariaLabel} height={HEIGHT} count={n} active={current} setActive={setActive} text={(i) => `${buckets[i].label}: ${plural(buckets[i].count, unit)}`}
            pick={(px) => Math.min(n - 1, Math.max(0, Math.floor((px - left) / band)))}>
            <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block" aria-hidden="true">
              {yTicks.map((t) => <g key={t}><line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke={t ? "var(--chart-grid)" : "var(--line-strong)"} /><text {...AXIS_TEXT} x={left - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
              {buckets.map((b, i) => {
                const cx0 = left + band * (i + 0.5);
                return b.count > 0 && <path key={b.label} d={column(cx0 - barWidth / 2, y(b.count), barWidth, bottom - y(b.count))} fill="var(--accent)" opacity={current === null || current === i ? 1 : 0.5} />;
              })}
              {edges.map((e) => {
                if ((e.at - zero) % every !== 0) return null;
                const x = left + band * e.at;
                return (
                  <g key={e.at}>
                    <line x1={x} x2={x} y1={bottom} y2={bottom + 5} stroke="var(--line-strong)" />
                    <text {...AXIS_TEXT} x={x} y={bottom + 19} textAnchor="middle">{edgeName(e.value)}</text>
                  </g>
                );
              })}
              {marker && markerX !== null && (
                <g>
                  <line x1={markerX} x2={markerX} y1={18} y2={bottom} stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="6 4" />
                  <text x={Math.min(right, Math.max(left, markerX))} y={12} fontSize="12" fontWeight="600" fill="var(--ink-2)" textAnchor={markerX > (left + right) / 2 ? "end" : "start"}>{marker.label}</text>
                </g>
              )}
              {/* Counts go on top, and step aside for the dashed line, so it never runs through a number. */}
              {n <= 12 && buckets.map((b, i) => b.count > 0 && (
                <text key={b.label} x={clearOf(markerX, left + band * (i + 0.5), numberWidth(String(b.count)) / 2 + 5)} y={y(b.count) - 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)" stroke="var(--chart-surface)" strokeWidth="4" paintOrder="stroke" className="font-num">{b.count}</text>
              ))}
            </svg>
            {current !== null && <Tip from={left} x={left + band * (current + 0.5)} y={top} width={width} title={buckets[current].label} rows={[{ label: plural(buckets[current].count, unit).replace(/^\d+ /, ""), value: String(buckets[current].count) }]} />}
          </PlotArea>
        )}
      </div>
    </ChartFrame>
  );
}

const asDate = (x: string) => (/^\d{4}-\d{2}-\d{2}/.test(x) ? dateShort(x) : x);

export function StackedColumns({ data, series, ariaLabel, className }: { data: { x: string; values: Record<string, number> }[]; series: { key: string; label: string }[]; ariaLabel: string; className?: string }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = data.length;
  const value = (i: number, key: string) => Math.max(0, data[i].values[key] ?? 0);
  const sums = data.map((_, i) => series.reduce((t, s) => t + value(i, s.key), 0));
  const current = active === null || active >= n ? null : active;
  const whole = data.every((d) => series.every((s) => Number.isInteger(d.values[s.key] ?? 0)));
  const yTicks = ticks(0, Math.max(whole ? 1 : 0, ...sums), 4, whole);
  const fmt = (v: number) => v.toLocaleString("en-US");
  const left = Math.max(...yTicks.map((t) => numberWidth(fmt(t)))) + 8, right = Math.max(left + 1, width);
  const band = (right - left) / Math.max(1, n);
  const barWidth = Math.max(1, Math.min(24, band > 6 ? band - 2 : band));
  const roomy = n === 1 || band > 52; // A date fits under its own bar, so the first and last ones don't need to lean inward.
  const top = 10, bottom = HEIGHT - 26;
  const y = linear(0, yTicks[yTicks.length - 1], bottom, top);
  const mid = (i: number) => left + band * (i + 0.5);
  const xLabels = data.map((d) => asDate(d.x));
  const xTicks = axisPicks(xLabels, right - left);
  return (
    <ChartFrame label={ariaLabel} height={HEIGHT} empty={!sums.some((s) => s > 0)} className={className}
      legend={series.length > 1 ? series.map((s, i) => ({ label: s.label, color: slot(i) })) : undefined}
      table={{ columns: ["Date", ...series.map((s) => s.label)], rows: data.map((d, i) => [asDate(d.x), ...series.map((s) => fmt(value(i, s.key)))]).reverse() }}>
      <div ref={ref} style={{ height: HEIGHT }}>
        {width > 0 && (
          <PlotArea label={ariaLabel} height={HEIGHT} count={n} active={current} setActive={setActive} text={(i) => `${asDate(data[i].x)}: ${series.map((s) => `${s.label} ${fmt(value(i, s.key))}`).join(", ")}`}
            pick={(px) => Math.min(n - 1, Math.max(0, Math.floor((px - left) / band)))}>
            <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block" aria-hidden="true">
              {yTicks.map((t) => <g key={t}><line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke={t ? "var(--chart-grid)" : "var(--line-strong)"} /><text {...AXIS_TEXT} x={left - 8} y={y(t) + 4} textAnchor="end">{fmt(t)}</text></g>)}
              {data.map((d, i) => {
                const shown = series.map((s, k) => ({ k, v: value(i, s.key) })).filter((s) => s.v > 0);
                return (
                  <g key={d.x} opacity={current === null || current === i ? 1 : 0.5}>
                    {shown.map((s, j) => {
                      const under = shown.slice(0, j).reduce((t, o) => t + o.v, 0);
                      const isTop = j === shown.length - 1;
                      const y1 = y(under + s.v) + (isTop ? 0 : 2);
                      const h = Math.max(1, y(under) - y1);
                      return <path key={s.k} d={column(mid(i) - barWidth / 2, y1, barWidth, h, isTop ? 4 : 0)} fill={slot(s.k)} />;
                    })}
                  </g>
                );
              })}
              {xTicks.map((i) => <text key={i} {...AXIS_TEXT} x={roomy ? mid(i) : i === 0 ? left : i === n - 1 ? right : mid(i)} y={HEIGHT - 6} textAnchor={roomy ? "middle" : anchorFor(i, n)}>{xLabels[i]}</text>)}
            </svg>
            {current !== null && <Tip from={left} x={mid(current)} y={top} width={width} title={asDate(data[current].x)} rows={series.map((s, i) => ({ label: s.label, value: fmt(value(current, s.key)), color: slot(i), kind: "box" as const }))} />}
          </PlotArea>
        )}
      </div>
    </ChartFrame>
  );
}
