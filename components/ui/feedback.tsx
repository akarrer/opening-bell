"use client";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

export function Spinner({ className }: { className?: string }) {
  const { t } = useLang();
  return (
    <svg viewBox="0 0 24 24" className={cx("animate-spin", className ?? "size-6")} role="img" aria-label={t("Loading")} fill="none" stroke="currentColor" strokeWidth="3">
      <circle cx="12" cy="12" r="9" opacity=".25" />
      <path d="M12 3a9 9 0 0 1 9 9" strokeLinecap="round" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("animate-pulse rounded-control bg-sunken", className)} />;
}

export function EmptyState({ icon, title, body, action, className }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div data-empty className={cx("mx-auto flex max-w-lg flex-col items-center gap-4 py-8 text-center", className)}>
      {icon && <span className="grid size-12 place-items-center rounded-full bg-sunken text-ink-2" aria-hidden="true">{icon}</span>}
      <div>
        <p className="font-display text-lg font-semibold text-ink">{title}</p>
        {body && <p className="mt-1 text-ink-2">{body}</p>}
      </div>
      {action}
    </div>
  );
}

const TONE = {
  info: { box: "bg-accent-soft border-accent/30", ink: "text-accent", Icon: Info, word: "Note" },
  good: { box: "bg-gain-soft border-gain/30", ink: "text-gain", Icon: CircleCheck, word: "Done" },
  warning: { box: "bg-warn-soft border-warn/30", ink: "text-warn", Icon: TriangleAlert, word: "Heads up" },
  danger: { box: "bg-loss-soft border-loss/40", ink: "text-loss", Icon: CircleAlert, word: "Problem" },
} as const;

export function Alert({ tone, title, children, action, className }: { tone: keyof typeof TONE; title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const { t } = useLang();
  const { box, ink, word, Icon } = TONE[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex flex-wrap items-start gap-x-3 gap-y-2 rounded-card border px-4 py-3 text-ink", box, className)}>
      <Icon className={cx("mt-0.5 size-5 shrink-0", ink)} role="img" aria-label={t(word)} />
      <div className="min-w-0 flex-1 basis-48">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "text-ink-2" : undefined}>{children}</div>
      </div>
      {action}
    </div>
  );
}

const BADGE = {
  neutral: "bg-sunken text-ink-2", good: "bg-gain-soft text-gain", warning: "bg-warn-soft text-warn",
  danger: "bg-loss-soft text-loss", accent: "bg-accent-soft text-accent",
} as const;

export function Badge({ tone = "neutral", icon, children, className }: { tone?: keyof typeof BADGE; icon?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap [&_svg]:size-3.5 forced-colors:border", BADGE[tone], className)}>
      {icon}{children}
    </span>
  );
}
