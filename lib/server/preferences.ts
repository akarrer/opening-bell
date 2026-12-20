import { z } from "zod";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/types";
import { runtime } from "./runtime";

const widget = z.strictObject({
  id: z.enum(["value", "chart", "holdings", "allocation", "watchlist", "activity", "leaderboard", "movers"]),
  visible: z.boolean(),
  size: z.enum(["half", "full"]),
});
const fields = {
  theme: z.enum(["system", "light", "dark", "midnight", "chalkboard", "sunrise", "contrast"]),
  accent: z.enum(["blue", "violet", "teal", "orange", "pink"]),
  density: z.enum(["comfortable", "compact"]),
  language: z.enum(["en", "es"]),
  hideNames: z.boolean(),
  widgets: z.array(widget).max(8).refine((w) => new Set(w.map((x) => x.id)).size === w.length, "Each widget can appear once."),
};
export const preferencesInput = z.strictObject(fields).partial();

/** Saved choices over the defaults. Widgets added to the app later show up at the end. */
export function readPreferences(saved: unknown): Preferences {
  const stored = preferencesInput.safeParse(saved).data ?? {};
  const merged = { ...DEFAULT_PREFERENCES, ...stored };
  const known = new Set(merged.widgets.map((w) => w.id));
  return { ...merged, widgets: [...merged.widgets, ...DEFAULT_PREFERENCES.widgets.filter((w) => !known.has(w.id))] };
}

export async function savePreferences(who: { role: "teacher" | "student"; id: string }, changes: Partial<Preferences>): Promise<Preferences> {
  const { db } = await runtime();
  const table = who.role === "teacher" ? "teachers" : "students";
  const [row] = await db.query(`UPDATE ${table} SET preferences = preferences || $2::jsonb WHERE id = $1 RETURNING preferences`,
    [who.id, JSON.stringify(changes)]);
  return readPreferences(row?.preferences);
}
