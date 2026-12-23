"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { DateRange } from "@/lib/types";

const isDay = (s: string | null): s is string => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const at = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(s); // no February 31
};

export const rangeQuery = (range: DateRange | null) => (range ? `from=${range.from}&to=${range.to}` : "");

/** The days the teacher is looking at, kept in the address so they survive a reload and the Back button. Null is all dates. */
export function useDateRange(): [DateRange | null, (next: DateRange | null) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const from = params.get("from"), to = params.get("to");
  const range = isDay(from) && isDay(to) && from <= to ? { from, to } : null;
  const setRange = useCallback((next: DateRange | null) => {
    const query = new URLSearchParams(params);
    query.delete("from");
    query.delete("to");
    if (next) { query.set("from", next.from); query.set("to", next.to); }
    router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return [range, setRange];
}
