"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Button, Segmented, Switch, useToast } from "@/components/ui";
import { useTheme } from "@/components/theme";
import { DEFAULT_PREFERENCES, type DashboardWidget, type WidgetId } from "@/lib/types";
import { PageHeader, useAnnounce } from "@/components/shared/shell";

export const WIDGET_INFO: Record<WidgetId, { title: string; about: string }> = {
  value: { title: "Total value", about: "What your account is worth, your gain and your cash" },
  chart: { title: "Your account and the S&P 500", about: "How your account has changed next to the whole market" },
  holdings: { title: "What you own", about: "Every investment, its value and its gain or loss" },
  allocation: { title: "Where your money is", about: "How your money is split up" },
  watchlist: { title: "Watchlist", about: "Prices you're following" },
  leaderboard: { title: "Class ranks", about: "Top of the class and your place" },
  movers: { title: "In the market today", about: "What's trading the most, rising and dropping" },
  activity: { title: "Recent orders", about: "Your last five orders" },
};

function moveItem(list: DashboardWidget[], from: number, to: number): DashboardWidget[] {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Cards keep their real widths here, so the page you arrange is the page you get. */
export function LayoutEditor({ usable, onDone }: { usable: (w: DashboardWidget) => boolean; onDone: () => void }) {
  const { preferences, setPreferences } = useTheme();
  const [draft, setDraft] = useState(preferences.widgets);
  const [dragging, setDragging] = useState<WidgetId | null>(null);
  const announce = useAnnounce();
  const toast = useToast();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.focus(); }, []);

  const shown = draft.filter(usable);
  const update = (id: WidgetId, change: Partial<DashboardWidget>) => setDraft((d) => d.map((w) => (w.id === id ? { ...w, ...change } : w)));
  /** Moves past the neighbor the student can see, skipping any card their class has turned off. */
  const move = (id: WidgetId, step: 1 | -1) => {
    const place = shown.findIndex((w) => w.id === id);
    const neighbor = shown[place + step];
    if (!neighbor) return;
    setDraft((d) => moveItem(d, d.findIndex((w) => w.id === id), d.findIndex((w) => w.id === neighbor.id)));
    announce(`${WIDGET_INFO[id].title} moved to place ${place + step + 1} of ${shown.length}`);
  };
  const dragOver = (over: WidgetId) => {
    if (!dragging || dragging === over) return;
    setDraft((d) => moveItem(d, d.findIndex((w) => w.id === dragging), d.findIndex((w) => w.id === over)));
  };

  return (
    <div ref={top} tabIndex={-1} className="outline-none" aria-label="Edit layout">
      <PageHeader
        title="Edit layout"
        description="Drag a card by its handle, or use the arrow buttons. Turn off anything you don't want to see."
        actions={
          <>
            <Button variant="ghost" onClick={() => { setDraft(DEFAULT_PREFERENCES.widgets); announce("Layout is back to the original. Save to keep it."); }}>Use the original layout</Button>
            <Button variant="secondary" onClick={onDone}>Cancel</Button>
            <Button onClick={() => { setPreferences({ widgets: draft }); toast({ tone: "good", title: "Layout saved" }); onDone(); }}>Save layout</Button>
          </>
        }
      />
      <ol className="grid grid-cols-1 gap-gap lg:grid-cols-2">
        {shown.map((w, i) => {
          const { title, about } = WIDGET_INFO[w.id];
          return (
            <li
              key={w.id}
              onDragOver={(e) => { if (dragging) { e.preventDefault(); dragOver(w.id); } }}
              onDrop={(e) => e.preventDefault()}
              className={`rounded-card border bg-surface p-card ${w.size === "full" ? "lg:col-span-2" : ""} ${dragging === w.id ? "border-accent" : "border-line-strong"}`}
            >
              <div className="flex items-start gap-3">
                <span
                  draggable aria-hidden title="Drag to move"
                  onDragStart={(e) => { setDragging(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); }}
                  onDragEnd={() => setDragging(null)}
                  className="-ml-2 grid size-11 shrink-0 cursor-grab place-items-center text-ink-3 active:cursor-grabbing max-sm:hidden"
                >
                  <GripVertical size={20} />
                </span>
                <div className={`min-w-0 flex-1 ${w.visible ? "" : "opacity-60"}`}>
                  <h2 className="font-semibold text-ink">{title}</h2>
                  <p className="text-sm text-ink-2">{about}</p>
                </div>
                <div className="flex gap-1">
                  <MoveButton label={`Move ${title} earlier`} disabled={i === 0} onClick={() => move(w.id, -1)}><ArrowUp size={18} aria-hidden /></MoveButton>
                  <MoveButton label={`Move ${title} later`} disabled={i === shown.length - 1} onClick={() => move(w.id, 1)}><ArrowDown size={18} aria-hidden /></MoveButton>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-3">
                <div className="w-44"><Switch label={w.visible ? "Showing" : "Hidden"} checked={w.visible} onChange={(visible) => update(w.id, { visible })} /></div>
                <div className="max-lg:hidden">
                  <Segmented<DashboardWidget["size"]>
                    size="sm" label={`Width of ${title}`} value={w.size} onChange={(size) => update(w.id, { size })}
                    options={[{ value: "half", label: "Half width" }, { value: "full", label: "Full width" }]}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// aria-disabled, not disabled: a card that reaches the end keeps its focused button.
function MoveButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button" aria-label={label} aria-disabled={disabled} onClick={() => { if (!disabled) onClick(); }}
      className={`grid size-11 place-items-center rounded-control border border-line text-ink ${disabled ? "cursor-not-allowed opacity-40" : "hover:bg-sunken"}`}
    >
      {children}
    </button>
  );
}
