"use client";
import { useMemo, useState } from "react";
import { dateShort } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { ChartFrame, NARROW, PlotArea, Tip, useWidth, type LegendItem, type TipRow } from "./frame";
import { anchorFor, AXIS_TEXT, axisPicks, extent, linear, numberWidth, slot, textWidth, ticks, tidy } from "./scale";

export interface LineSeries { id: string; label: string; color?: "accent" | "benchmark" | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; points: { x: string; y: number }[] }
export interface LineChartProps {
  series: LineSeries[]; yFormat(n: number): string; xFormat?(iso: string): string; height?: number; baseline?: number;
  band?: { label: string; points: { x: string; lo: number; hi: number }[] }; ariaLabel: string; className?: string;
  /** Grows to the height of the card it is in, so a taller neighbor leaves no gap. Needs a flex column around it. */ fill?: boolean;
  /** Also writes each line's name at its end, so nobody has to match colors. */ nameLines?: boolean;
}
const colorOf = (s: LineSeries, i: number) =>
  s.color === "accent" ? "var(--accent)" : s.color === "benchmark" ? "var(--chart-benchmark)" : slot((s.color ?? i + 1) - 1);

export function LineChart({ series, yFormat, xFormat: given, height: least = 280, fill = false, baseline, band, ariaLabel, className, nameLines = false }: LineChartProps) {
  const { lang, t } = useLang();
  const xFormat = given ?? ((iso: string) => dateShort(iso, lang));
  const [ref, width, room] = useWidth();
  const height = fill ? Math.max(least, room) : least;
  const [active, setActive] = useState<number | null>(null);

  const data = useMemo(() => {
    const clean = series.map((s, i) => ({ ...s, stroke: colorOf(s, i), points: s.points.filter((p) => Number.isFinite(p.y)) }));
    const bandPoints = (band?.points ?? []).filter((p) => Number.isFinite(p.lo) && Number.isFinite(p.hi));
    const time = new Map<string, number>();
    for (const p of [...clean.flatMap((s) => s.points), ...bandPoints]) if (!time.has(p.x)) time.set(p.x, Date.parse(p.x));
    // Points sit side by side in order, so nights and weekends leave no gap.
    const xs = [...time.keys()].sort((a, b) => (time.get(a) ?? 0) - (time.get(b) ?? 0));
    const index = new Map(xs.map((x, i) => [x, i]));
    const values = [...clean.flatMap((s) => s.points.map((p) => p.y)), ...bandPoints.flatMap((p) => [p.lo, p.hi])];
    if (baseline !== undefined) values.push(baseline);
    return {
      xs, range: extent(values),
      lines: clean.map((s) => ({ ...s, points: s.points.map((p) => ({ i: index.get(p.x) ?? 0, y: p.y })).sort((a, b) => a.i - b.i), at: new Map(s.points.map((p) => [index.get(p.x) ?? 0, p.y])) })),
      band: bandPoints.map((p) => ({ i: index.get(p.x) ?? 0, lo: p.lo, hi: p.hi })).sort((a, b) => a.i - b.i),
    };
  }, [series, band, baseline]);

  const { xs, lines } = data;
  const n = xs.length;
  const bandAt = new Map(data.band.map((p) => [p.i, p]));
  const current = active === null || active >= n ? null : active;

  const yTicks = ticks(data.range[0], data.range[1], Math.max(2, Math.round(height / 60)));
  const labels = tidy(yTicks.map((n) => yFormat(n)));
  const top = 10, bottom = height - 26;
  const left = Math.ceil(Math.max(...labels.map(numberWidth))) + 8;
  const fits = Math.floor((width * 0.28) / textWidth("m")); // a long name is cut short rather than squeezing the lines
  const names = nameLines ? lines.map((l) => (l.label.length > fits ? `${l.label.slice(0, Math.max(1, fits - 1)).trimEnd()}…` : l.label)) : [];
  const right = Math.max(left + 1, width - 6 - (names.length ? Math.max(...names.map(textWidth)) + 14 : 0));
  const y = linear(yTicks[0], yTicks[yTicks.length - 1], bottom, top);
  const x = (i: number) => (n === 1 ? (left + right) / 2 : left + (i / (n - 1)) * (right - left));

  // Names sit beside the end of their line, pushed apart where lines end close together.
  const nameAt = names.map((name, i) => ({ name, line: lines[i], end: lines[i].points.at(-1) })).flatMap((l) => (l.end ? [{ ...l, end: l.end, y: y(l.end.y) }] : [])).sort((a, b) => a.y - b.y);
  for (let i = 1; i < nameAt.length; i++) nameAt[i].y = Math.max(nameAt[i].y, nameAt[i - 1].y + 16);
  for (let i = nameAt.length - 1, floor = bottom; i >= 0; i--, floor -= 16) nameAt[i].y = Math.min(nameAt[i].y, floor);

  const rowsAt = (i: number): TipRow[] => {
    const rows: TipRow[] = lines.flatMap((l) => {
      const v = l.at.get(i);
      return v === undefined ? [] : [{ label: l.label, value: yFormat(v), color: l.stroke, kind: l.color === "benchmark" ? "dash" as const : "line" as const }];
    });
    const b = bandAt.get(i);
    if (b && band) rows.push({ label: band.label, value: `${yFormat(b.lo)} to ${yFormat(b.hi)}`, color: "var(--accent)", kind: "wash" });
    return rows;
  };
  // One line on its own gets a soft wash below it. With two lines, or a starting line, the wash would hide one.
  const washed = lines.length === 1 && baseline === undefined && !data.band.length && lines[0].points.length > 1 ? lines[0] : null;
  const legend: LegendItem[] = lines.map((l) => {
    const last = l.points[l.points.length - 1];
    return { label: l.label, color: l.stroke, kind: l.color === "benchmark" ? "dash" : "line", value: last && yFormat(last.y) };
  });
  if (band && data.band.length) legend.push({ label: band.label, color: "var(--accent)", kind: "wash" });

  const xLabels = xs.map((iso) => xFormat(iso));
  const xTicks = axisPicks(xLabels, right - left);
  const table = {
    columns: [t("Date"), ...lines.map((l) => l.label), ...(band ? [`${band.label}, low`, `${band.label}, high`] : [])],
    // Newest first: it is the row people look for.
    rows: xs.map((_, i) => {
      const b = bandAt.get(i);
      return [xLabels[i], ...lines.map((l) => { const v = l.at.get(i); return v === undefined ? "—" : yFormat(v); }), ...(band ? [b ? yFormat(b.lo) : "—", b ? yFormat(b.hi) : "—"] : [])];
    }).reverse(),
  };

  return (
    <ChartFrame label={ariaLabel} height={least} fill={fill} legend={lines.length > 1 || data.band.length ? legend : undefined} table={table} empty={n === 0} className={className}
      readingLines={lines.length + (data.band.length ? 1 : 0)} reading={current === null ? null : { title: xFormat(xs[current]), rows: rowsAt(current) }}>
      <div ref={ref} className={fill ? "relative h-full" : undefined} style={fill ? { minHeight: least } : { height }}>
        {width > 0 && (
          /* Lifted out of the flow when it fills, so the chart never holds its own card open. */
          <div className={fill ? "absolute inset-x-0 top-0" : undefined}>
          <PlotArea label={ariaLabel} height={height} count={n} active={current} setActive={setActive}
            text={(i) => `${xFormat(xs[i])}: ${rowsAt(i).map((r) => `${r.label} ${r.value}`).join(", ")}`}
            pick={(px) => Math.min(n - 1, Math.max(0, Math.round(((px - left) / (right - left)) * (n - 1))))}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block" aria-hidden="true">
              {yTicks.map((tick, i) => (
                <g key={tick}>
                  <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--chart-grid)" />
                  {labels[i] !== labels[i - 1] && <text {...AXIS_TEXT} x={left - 8} y={y(tick) + 4} textAnchor="end">{labels[i]}</text>}
                </g>
              ))}
              {xTicks.map((i) => (
                <text key={i} {...AXIS_TEXT} x={x(i)} y={height - 6} textAnchor={anchorFor(i, n)}>{xLabels[i]}</text>
              ))}
              {washed && (
                <path d={`M${x(washed.points[0].i)} ${bottom}L${washed.points.map((p) => `${x(p.i).toFixed(1)} ${y(p.y).toFixed(1)}`).join("L")}L${x(washed.points[washed.points.length - 1].i)} ${bottom}Z`} fill={washed.stroke} opacity=".1" />
              )}
              {data.band.length > 1 && (
                <path d={`M${data.band.map((p) => `${x(p.i)} ${y(p.hi)}`).join("L")}L${[...data.band].reverse().map((p) => `${x(p.i)} ${y(p.lo)}`).join("L")}Z`} fill="var(--accent)" opacity=".16" />
              )}
              {data.band.length === 1 && <line x1={x(data.band[0].i)} x2={x(data.band[0].i)} y1={y(data.band[0].lo)} y2={y(data.band[0].hi)} stroke="var(--accent)" strokeWidth="12" opacity=".16" />}
              {/* Solid and thin: only the market is dashed, so the two are never mixed up. */}
              {baseline !== undefined && <line x1={left} x2={right} y1={y(baseline)} y2={y(baseline)} stroke="var(--ink-2)" opacity=".55" />}
              {current !== null && <line x1={x(current)} x2={x(current)} y1={top} y2={bottom} stroke="var(--ink-2)" />}
              {/* First series is drawn last, so the student's own line is never covered. */}
              {[...lines].reverse().map((l) => {
                const end = l.points[l.points.length - 1];
                return (
                  <g key={l.id}>
                    {l.points.length > 1 && <path d={`M${l.points.map((p) => `${x(p.i).toFixed(1)} ${y(p.y).toFixed(1)}`).join("L")}`} fill="none" stroke={l.stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.color === "benchmark" ? "5 4" : undefined} />}
                    {end && current === null && <circle cx={x(end.i)} cy={y(end.y)} r="4.5" fill={l.stroke} stroke="var(--chart-surface)" strokeWidth="2" />}
                  </g>
                );
              })}
              {nameAt.map((l) => (
                <g key={l.line.id}>
                  <path d={`M${x(l.end.i) + 6} ${y(l.end.y)}L${right + 12} ${l.y}`} stroke={l.line.stroke} strokeWidth="1" opacity=".6" />
                  <text x={right + 15} y={l.y + 4} fontSize="12" fontWeight="600" fill="var(--ink)">{l.name}</text>
                </g>
              ))}
              {baseline !== undefined && !yTicks.includes(baseline) && (
                <text x={left + 4} y={y(baseline) - top > 18 ? y(baseline) - 5 : y(baseline) + 14} fontSize="12" fontWeight="600" fill="var(--ink-2)" stroke="var(--chart-surface)" strokeWidth="4" paintOrder="stroke" className="font-num">{yFormat(baseline)}</text>
              )}
              {current !== null && lines.map((l) => {
                const v = l.at.get(current);
                return v === undefined ? null : <circle key={l.id} cx={x(current)} cy={y(v)} r="5" fill={l.stroke} stroke="var(--chart-surface)" strokeWidth="2" />;
              })}
            </svg>
            {current !== null && width >= NARROW && <Tip x={x(current)} y={top} width={width} title={xFormat(xs[current])} rows={rowsAt(current)} />}
          </PlotArea>
          </div>
        )}
      </div>
    </ChartFrame>
  );
}

/** Decoration beside a number that already says the value, so it is hidden from screen readers. */
export function Sparkline({ points, width = 96, height = 28, className }: { points: number[]; width?: number; height?: number; className?: string }) {
  const values = points.filter(Number.isFinite);
  const [lo, hi] = extent(values);
  const y = linear(lo, hi, height - 4, 4);
  const x = linear(0, values.length - 1, 2, width - 5);
  const last = values.length - 1;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden="true">
      {values.length > 1 && <path d={`M${values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}`} fill="none" stroke="var(--ink-3)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />}
      {values.length > 0 && <circle cx={values.length > 1 ? x(last) : width / 2} cy={y(values[last])} r="3" fill="var(--accent)" />}
    </svg>
  );
}
