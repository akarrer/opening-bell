import { Badge, Delta } from "@/components/ui";
import type { LeaderboardRow } from "@/lib/types";
import { useLang } from "@/lib/hooks/lang";

export function RankList({ rows }: { rows: LeaderboardRow[] }) {
  const { t } = useLang();
  return (
    <ol className="divide-y divide-line">
      {rows.map((r) => (
        <li
          key={`${r.rank}-${r.alias}`} aria-current={r.isMe ? "true" : undefined}
          className={`flex min-h-row items-center gap-3 py-2 ${r.isMe ? "-mx-2 rounded-control bg-accent-soft px-2 font-semibold" : ""}`}
        >
          <span className="w-[2ch] shrink-0 text-right font-num text-ink-2"><span className="sr-only">{t("Place")} </span>{r.rank}</span>
          <span className="min-w-0 flex-1 text-ink">{r.alias}</span>
          {r.isMe && <Badge tone="accent">{t("You")}</Badge>}
          <Delta value={r.gainPct} />
        </li>
      ))}
    </ol>
  );
}
