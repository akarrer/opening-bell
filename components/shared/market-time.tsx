"use client";

import { clockTime } from "@/lib/format";
import { atTime, closesEarly, isToday, marketStatus, usualClose, whenWords } from "@/lib/market-hours";
import { useLang } from "@/lib/hooks/lang";
import { useNow } from "@/lib/hooks/use-now";

/** What comes next, and a warning when the day before a holiday ends early. Without it, the time looks like the usual one. */
function useNext(now: number | null): string {
  const { lang, t } = useLang();
  if (now === null) return "";
  const s = marketStatus(now), early = closesEarly(s);
  if (s.open) return `${t(early ? "Closes early {when}" : "Closes {when}", { when: whenWords(s.closes, now, lang) })}.`;
  return `${t("Opens {when}", { when: whenWords(s.opens, now, lang) })}.${early ? ` ${t(isToday(s.opens, now) ? "It closes early, {when}." : "It closes early that day, {when}.", { when: atTime(s.closes, lang) })}` : ""}`;
}

/** Whether the market is open and what's next, for the dark part of the start page. */
export function MarketNote() {
  const { t } = useLang();
  const now = useNow();
  const next = useNext(now);
  const status = now === null ? null : marketStatus(now);
  return (
    <p className="flex min-h-6 flex-wrap items-center gap-x-2 text-sm text-board-ink">
      {status && (
        <>
          <span className={`size-2 rounded-full ${status.open ? "bg-gain" : "border border-board-ink"}`} aria-hidden />
          <b className="font-semibold">{t(status.open ? "Market open" : "Market closed")}</b>
          <span>{next}</span>
        </>
      )}
    </p>
  );
}

/** "7:30 AM": when a normal trading day starts or ends, in Mountain Time. */
export function BellTime({ at }: { at: "opens" | "closes" }) {
  const now = useNow();
  if (now === null) return <>{"\u00a0"}</>;
  const session = marketStatus(now);
  return <>{clockTime(at === "opens" ? session.opens : usualClose(session))}</>;
}

/** One line for the top of student pages. */
export function MarketLine({ crypto = false }: { crypto?: boolean }) {
  const { t } = useLang();
  const now = useNow();
  const next = useNext(now);
  if (now === null) return <p className="min-h-6" />;
  const { open } = marketStatus(now);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-2">
      <span className={`inline-block size-2.5 rounded-full ${open ? "bg-gain" : "border-2 border-line-strong"}`} aria-hidden />
      <b className="font-semibold text-ink">{t(open ? "Market open" : "Market closed")}</b>
      <span>{next}{crypto && !open && ` ${t("You can still trade crypto now.")}`}</span>
    </p>
  );
}
