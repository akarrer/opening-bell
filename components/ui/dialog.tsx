"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

const WIDTH = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" } as const;

export function Dialog({ open, onClose, title, description, footer, size = "md", children, className }: { open: boolean; onClose(): void; title: string; description?: string; footer?: ReactNode; size?: keyof typeof WIDTH; children?: ReactNode; className?: string }) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}
      onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}
      // Covers the browser closing it without asking (a second Escape press in Chrome).
      onClose={(e) => { if (e.target === e.currentTarget && open) onClose(); }}
      // Only a press that starts and ends on the backdrop closes it, so dragging a text selection out is safe.
      onPointerDown={(e) => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && pressedBackdrop.current) onClose(); }}
      className={cx("m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-card border border-edge bg-raised p-0 text-ink shadow-raised backdrop:bg-black/50", WIDTH[size], className)}>
      {open && (
        // When zoomed in there is little height, so everything scrolls together instead of the middle only.
        <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col [@media(max-height:30rem)]:block [@media(max-height:30rem)]:overflow-y-auto">
          <header className="px-5 pt-4 pb-3">
            <div className="flex items-start justify-between gap-4">
              <h2 id={`${id}-t`} className="font-display text-xl leading-tight font-semibold">{title}</h2>
              {/* The X itself, not its larger touch area, lines up with the title and the margin. */}
              <button type="button" onClick={onClose} aria-label={t("Close")} className="-my-2.5 -mr-3 grid size-11 shrink-0 place-items-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink"><X className="size-5" aria-hidden="true" /></button>
            </div>
            {description && <p id={`${id}-d`} className="mt-1 text-ink-2">{description}</p>}
          </header>
          {children && <div className="min-h-0 overflow-y-auto px-5 pt-2 pb-4">{children}</div>}
          <footer className={cx("flex flex-wrap justify-end gap-2 px-5 max-sm:[&>*]:flex-auto", footer ? "py-4" : null, footer && children ? "border-t border-line" : null)}>{footer}</footer>
        </div>
      )}
    </dialog>
  );
}
