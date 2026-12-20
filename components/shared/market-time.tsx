"use client";

import { clockTime } from "@/lib/format";
import { atWord, dayWord, howLong, marketStatus, whenWords } from "@/lib/market-hours";
import { useLang } from "@/lib/hooks/lang";
import { useNow } from "@/lib/hooks/use-now";

/** The next bell, as big digits in the reader's own time zone. For the dark landing board. */
export function MarketBoard() {
  const { lang, t } = useLang();
  const now = useNow();
  const status = now === null ? null : marketStatus(now);
  const next = status && (status.open ? status.closes : status.opens);
  const [digits, half] = next ? clockTime(next).split(/\s/) : ["", ""];
  return (
    <div className="w-full max-w-sm shrink-0 rounded-card border-2 border-board-ink/60 p-6 text-board-ink lg:p-8">
      <p className="text-lg font-semibold">{t(status ? (status.open ? "The market is open" : "The market is closed") : "The stock market")}</p>
      <p className="mt-4">{status ? `${t(status.open ? "Closes {when}" : "Opens {when}", { when: dayWord(next!, now!, lang) })} ${atWord(next!, lang)}` : "\u00a0"}</p>
      <p className="mt-1 flex min-h-20 items-baseline gap-3 font-num leading-none font-extrabold">
        <span className="text-7xl lg:text-8xl">{digits}</span> <span className="text-3xl">{half}</span>
      </p>
      <p className="mt-3">{status ? t("That's in {time}.", { time: howLong(next! - now!, lang) }) : "\u00a0"}</p>
    </div>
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
