"use client";

import type { ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { Card, Delta, EmptyState, Facts, LinkButton } from "@/components/ui";
import { api } from "@/lib/api";
import type { LeaderboardRow } from "@/lib/types";
import { useStudentSession } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { useLang } from "@/lib/hooks/lang";
import { ListSkeleton, ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { ordinal } from "@/components/shared/text";
import { RankList } from "./rank-list";

/** Half the class is above this and half is below. Rows arrive in order. */
function middle(rows: LeaderboardRow[]) {
  const half = Math.floor(rows.length / 2);
  return rows.length % 2 ? rows[half].gainPct : (rows[half - 1].gainPct + rows[half].gainPct) / 2;
}

export function RanksView() {
  const { lang, t, tx } = useLang();
  const { section, alias } = useStudentSession();
  const ranks = useResource(section.showLeaderboard ? "leaderboard" : null, api.leaderboard, { refreshMs: 60_000 });

  if (!section.showLeaderboard) {
    return (
      <>
        <PageHeader title={t("Ranks")} />
        <EmptyState
          icon={<EyeOff aria-hidden />} title={t("Your teacher has ranks turned off")}
          body={t("You can still see how your own account is doing next to the S&P 500.")}
          action={<LinkButton href="/home">{t("See my account")}</LinkButton>}
        />
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("Ranks")} description={t("{section}, in order of total gain. Everyone shows up by nickname. Yours is {alias}.", { section: section.name, alias })} />
      <ResourceView resource={ranks} what={t("the ranks")} skeleton={<ListSkeleton />}>
        {(rows) => {
          const me = rows.find((r) => r.isMe);
          if (!rows.length) return <EmptyState title={t("No one is ranked yet")} body={t("Ranks show up when the class starts trading.")} action={<LinkButton href="/trade">{t("Find something to trade")}</LinkButton>} />;
          return (
            <div className="grid gap-gap lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
              <section aria-label={t("Your place")} className="on-board rounded-card p-card shadow-card [border:var(--card-border)] lg:sticky lg:top-20 lg:order-last">
                {me && <p className="font-display text-2xl leading-snug text-ink">{tx(rows.filter((r) => r.rank === me.rank).length > 1 ? "You're tied for {place} of {total}." : "You're {place} of {total}.",
                { place: <b className="font-semibold">{lang === "en" ? ordinal(me.rank) : me.rank}</b>, total: rows.length })}</p>}
                <Facts className="mt-4 sm:gap-x-8" items={[
                  ...(me ? [[t("Your total gain"), <Delta key="me" value={me.gainPct} size="inherit" />] as [string, ReactNode]] : []),
                  [t("Middle of the class"), <Delta key="mid" value={middle(rows)} size="inherit" />],
                ]} />
                <p className="mt-4 border-t border-line pt-4 text-sm text-ink-2">{t("A short time at the top can be luck. Good reasons for your trades matter more than your place.")}</p>
              </section>
              <Card><RankList rows={rows} bars /></Card>
            </div>
          );
        }}
      </ResourceView>
    </>
  );
}
