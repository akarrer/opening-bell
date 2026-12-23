import { z } from "zod";
import type { DateRange } from "@/lib/types";
import { badInput } from "./errors";
import { check } from "./http";

// Teacher pages only, so its messages are in English only.
/** The days a report should cover, from ?from=2026-10-01&to=2026-10-31. Neither means all dates. */
export function rangeParam(url: URL): DateRange | undefined {
  const from = url.searchParams.get("from"), to = url.searchParams.get("to");
  if (from === null && to === null) return undefined;
  const day = z.iso.date("Pick a start date and an end date.");
  const range = check(z.object({ from: day, to: day }), { from, to });
  if (range.from > range.to) throw badInput("The start date has to come before the end date.", "from");
  return range;
}
