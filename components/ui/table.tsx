"use client";
import { useId, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

export interface Column<R> {
  key: string; header: string; align?: "left" | "right"; render(r: R): ReactNode;
  sortValue?(r: R): number | string; hideBelow?: "xs" | "phone" | "sm" | "md" | "lg";
  /** Only holds buttons, so it is left off a printed page. */ screenOnly?: boolean;
}
export interface TableProps<R> {
  columns: Column<R>[]; rows: R[]; rowKey(r: R): string; onRowClick?(r: R): void;
  initialSort?: { key: string; dir: "asc" | "desc" }; caption: string; empty?: ReactNode; className?: string;
}
// Columns go by the room the table has, not the size of the window: the same table sits in wide and narrow places.
const HIDE = { xs: "@max-[22rem]:hidden", phone: "@max-[28rem]:hidden", sm: "@max-table-sm:hidden", md: "@max-table-md:hidden", lg: "@max-table-lg:hidden" } as const;
// Whichever column is last at each size ends at the card's margin, even when the ones after it are hidden.
const END = { xs: "@max-[22rem]:pr-card", phone: "@max-[28rem]:pr-card", sm: "@max-table-sm:pr-card", md: "@max-table-md:pr-card", lg: "@max-table-lg:pr-card" } as const;
const WIDTHS = ["xs", "phone", "sm", "md", "lg"] as const;
function endsRow<R>(columns: Column<R>[], i: number): string | undefined {
  const after = columns.slice(i + 1).map((c) => WIDTHS.indexOf(c.hideBelow as "sm"));
  return after.length ? END[WIDTHS[Math.min(...after)]] : "pr-card";
}

/** Words right after a column of numbers sit against them, so they get more room. */
function afterRight<T>(columns: Column<T>[], i: number): string | false {
  return i > 0 && columns[i - 1].align === "right" && columns[i].align !== "right" && "@table-lg:pl-6";
}
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const isNaNValue = (v: number | string) => typeof v === "number" && Number.isNaN(v);

function compare(a: number | string, b: number | string, dir: 1 | -1): number {
  // Missing numbers (NaN) stay at the bottom whichever way the column is sorted.
  if (isNaNValue(a) || isNaNValue(b)) return Number(isNaNValue(a)) - Number(isNaNValue(b));
  if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -dir : dir;
  return dir * collator.compare(String(a), String(b));
}

export function Table<R>({ columns, rows, rowKey, onRowClick, initialSort, caption, empty, className }: TableProps<R>) {
  const { t } = useLang();
  const id = useId();
  const [sort, setSort] = useState(initialSort);
  const sorted = useMemo(() => {
    const value = columns.find((c) => c.key === sort?.key)?.sortValue;
    if (!value || !sort) return rows;
    return [...rows].sort((a, b) => compare(value(a), value(b), sort.dir === "asc" ? 1 : -1));
  }, [rows, columns, sort]);

  if (!rows.length) return <div className={cx("p-card text-ink-2", className)}>{empty ?? t("Nothing here yet.")}</div>;

  const toggle = (c: Column<R>) => setSort((s) => {
    if (s?.key === c.key) return { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" };
    return { key: c.key, dir: typeof c.sortValue?.(rows[0]) === "number" ? "desc" : "asc" };
  });
  const rowClick = (e: MouseEvent<HTMLElement>, r: R) => {
    if ((e.target as HTMLElement).closest("a,button,input,select,label") || window.getSelection()?.toString()) return;
    onRowClick?.(r);
  };

  return (
    <div className={cx("@container relative max-w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-ink-2">
            {columns.map((c, i) => {
              const active = sort?.key === c.key;
              const right = c.align === "right";
              const Icon = !active ? ChevronsUpDown : sort?.dir === "asc" ? ChevronUp : ChevronDown;
              return (
                <th key={c.key} scope="col" aria-sort={c.sortValue ? (active ? (sort?.dir === "asc" ? "ascending" : "descending") : "none") : undefined}
                  className={cx("pr-2.5 pl-2.5 font-medium whitespace-nowrap @max-[21rem]:whitespace-normal first:pl-card @max-table-sm:pl-0 @max-table-sm:first:pl-card", endsRow(columns, i), afterRight(columns, i), right && "text-right", c.hideBelow && HIDE[c.hideBelow], c.screenOnly && "print:hidden")}>
                  {c.sortValue ? (
                    <button type="button" onClick={() => toggle(c)} className={cx("group inline-flex min-h-11 items-center text-inherit gap-1 font-medium hover:text-ink", right && "flex-row-reverse text-right", active && "text-ink")}>
                      {c.header}<Icon className={cx("size-4 shrink-0", !active && "opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60")} aria-hidden="true" />
                    </button>
                  ) : <span className="inline-flex min-h-11 items-center">{c.header}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const key = rowKey(r);
            return (
              <tr key={key} onClick={onRowClick ? (e) => rowClick(e, r) : undefined} className={cx("border-b border-line last:border-b-0", onRowClick && "cursor-pointer hover:bg-sunken")}>
                {columns.map((c, i) => (
                  <td key={c.key} className={cx("relative h-row py-1.5 pr-2.5 pl-2.5 first:pl-card @max-table-sm:pl-0 @max-table-sm:first:pl-card", endsRow(columns, i), afterRight(columns, i), c.align === "right" && "text-right font-num whitespace-nowrap", c.hideBelow && HIDE[c.hideBelow], c.screenOnly && "print:hidden")}>
                    {i === 0 && onRowClick ? (
                      <>
                        <button type="button" className="row-open sr-only" aria-labelledby={`${id}-o ${id}-${key}`} onClick={() => onRowClick(r)} />
                        <div id={`${id}-${key}`}>{c.render(r)}</div>
                      </>
                    ) : c.render(r)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {onRowClick && <span id={`${id}-o`} hidden>{t("Open")}</span>}
    </div>
  );
}
