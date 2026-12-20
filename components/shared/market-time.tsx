"use client";

import { clockTime } from "@/lib/format";
import { marketStatus, whenWords } from "@/lib/market-hours";
import { useLang } from "@/lib/hooks/lang";
import { useNow } from "@/lib/hooks/use-now";

/** Whether the market is open and what's next, for the dark part of the start page. */
export function MarketNote() {
  const { lang, t } = useLang();
  const now = useNow();
  const status = now === null ? null : marketStatus(now);
  return (
    <p className="flex min-h-6 flex-wrap items-center gap-x-2 text-sm text-board-ink">
      {status && (
        <>
          <span className={`size-2 rounded-full ${status.open ? "bg-board-ink" : "border border-board-ink"}`} aria-hidden />
          <b className="font-semibold">{t(status.open ? "Market open" : "Market closed")}</b>
          <span>{t(status.open ? "Closes {when}" : "Opens {when}", { when: whenWords(status.open ? status.closes : status.opens, now!, lang) })}</span>
        </>
      )}
    </p>
  );
}

/** "7:30 AM": when a normal trading day starts or ends, in the reader's time zone. */
export function BellTime({ at }: { at: "opens" | "closes" }) {
  const now = useNow();
  return <>{now === null ? "\u00a0" : clockTime(marketStatus(now)[at])}</>;
}

/** One line for the top of student pages. */
export function MarketLine({ crypto = false }: { crypto?: boolean }) {
  const { lang, t } = useLang();
  const now = useNow();
  if (now === null) return <p className="min-h-6" />;
  const { open, opens, closes } = marketStatus(now);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-2">
      <span className={`inline-block size-2.5 rounded-full ${open ? "bg-gain" : "border-2 border-line-strong"}`} aria-hidden />
      <b className="font-semibold text-ink">{t(open ? "Market open" : "Market closed")}</b>
      <span>{t(open ? "Closes {when}" : "Opens {when}", { when: whenWords(open ? closes : opens, now, lang) })}.{crypto && !open && ` ${t("You can still trade crypto now.")}`}</span>
    </p>
  );
}
