"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

interface Toast { tone?: "good" | "danger" | "info"; title: string; body?: string }
type Show = (t: Toast) => void;
const Context = createContext<Show | null>(null);
const ICON = { good: CircleCheck, danger: CircleAlert, info: Info } as const;
const INK = { good: "text-gain", danger: "text-loss", info: "text-accent" } as const;

function Item({ toast, onDone }: { toast: Toast; onDone(): void }) {
  const { t } = useLang();
  const [held, setHeld] = useState(false);
  const tone = toast.tone ?? "info";
  const Icon = ICON[tone];
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => done.current(), tone === "danger" ? 12_000 : 6_000);
    return () => clearTimeout(timer);
  }, [held, tone]);
  return (
    <div onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      className="flex items-start gap-3 rounded-card border border-line-strong bg-raised py-3 pr-1.5 pl-4 text-ink shadow-raised">
      <Icon className={cx("mt-0.5 size-5 shrink-0", INK[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{toast.title}</p>
        {toast.body && <p className="text-ink-2">{toast.body}</p>}
      </div>
      <button type="button" aria-label={t("Dismiss message")} onClick={onDone} className="-my-2 grid size-11 shrink-0 place-items-center rounded-control text-ink-2 hover:text-ink"><X className="size-4" aria-hidden="true" /></button>
    </div>
  );
}

/** Mounted once, in app/layout.tsx. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<(Toast & { id: number })[]>([]);
  const nextId = useRef(0);
  const stack = useRef<HTMLDivElement>(null);
  const show = useCallback<Show>((t) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { ...t, id }]);
  }, []);
  // A popover re-opened for each message sits above any dialog that is already open.
  useEffect(() => {
    const el = stack.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (items.length) el.showPopover();
  }, [items]);
  const latest = items[items.length - 1];
  const spoken = latest ? `${latest.title}. ${latest.body ?? ""}` : "";
  return (
    <Context value={show}>
      {children}
      <div role="status" className="sr-only">{latest?.tone === "danger" ? "" : spoken}</div>
      <div role="alert" className="sr-only">{latest?.tone === "danger" ? spoken : ""}</div>
      <div ref={stack} popover="manual" className="fixed inset-auto right-4 bottom-4 m-0 w-[min(24rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0">
        <div className="flex flex-col gap-2">
          {items.map((t) => <Item key={t.id} toast={t} onDone={() => setItems((list) => list.filter((x) => x.id !== t.id))} />)}
        </div>
      </div>
    </Context>
  );
}

export function useToast(): Show {
  const show = useContext(Context);
  if (!show) throw new Error("useToast needs a ToastProvider above it");
  return show;
}
