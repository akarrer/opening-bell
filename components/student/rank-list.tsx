import { Badge, Delta } from "@/components/ui";
import type { LeaderboardRow } from "@/lib/types";
import { useLang } from "@/lib/hooks/lang";

/** With `bars`, wide lists also draw each result out from one shared zero line, so close places look close. */
export function RankList({ rows, bars = false }: { rows: LeaderboardRow[]; bars?: boolean }) {
  const { t } = useLang();
  const low = Math.min(0, ...rows.map((r) => r.gainPct)), high = Math.max(0, ...rows.map((r) => r.gainPct));
  const span = high - low;
  const at = (gain: number) => ((gain - low) / span) * 100;
  return (
    <ol className="@container divide-y divide-line">
      {rows.map((r) => (
        <li
          key={`${r.rank}-${r.alias}`} aria-current={r.isMe ? "true" : undefined}
          className={`flex min-h-row items-center gap-3 py-2 ${r.isMe ? "-mx-2 rounded-control bg-accent-soft px-2 font-semibold" : ""}`}
        >
          <span className="w-[2ch] shrink-0 text-right font-num text-ink-2"><span className="sr-only">{t("Place")} </span>{r.rank}</span>
          <span className={`min-w-0 flex-1 text-ink ${bars ? "@min-[34rem]:flex-none @min-[34rem]:w-48" : ""}`}>{r.alias}</span>
          {/* Holds its place when everyone is at zero, so the results stay in their column. */}
          {bars && (
            <span aria-hidden="true" className="relative hidden h-3 min-w-0 flex-1 @min-[34rem]:block">
              {span > 0 && <><span className="absolute -inset-y-1.5 w-px bg-line-strong" style={{ left: `${at(0)}%` }} />
              <span className={`absolute inset-y-0 ${r.gainPct < 0 ? "rounded-l-[3px] bg-loss" : "rounded-r-[3px] bg-gain"}`}
                style={{ left: `${at(Math.min(0, r.gainPct))}%`, width: `${(Math.abs(r.gainPct) / span) * 100}%` }} /></>}
            </span>
          )}
          {bars ? <span className="shrink-0 @min-[34rem]:w-14 @min-[34rem]:text-right">{r.isMe && <Badge tone="accent">{t("You")}</Badge>}</span> : r.isMe && <Badge tone="accent">{t("You")}</Badge>}
          <Delta value={r.gainPct} className={bars ? "justify-end @min-[34rem]:w-20" : undefined} />
        </li>
      ))}
    </ol>
  );
}
