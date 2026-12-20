"use client";

import { EyeOff } from "lucide-react";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { api } from "@/lib/api";
import { useStudentSession } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { useLang } from "@/lib/hooks/lang";
import { ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { ordinal } from "@/components/shared/text";
import { RankList } from "./rank-list";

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
      <ResourceView resource={ranks} what={t("the ranks")}>
        {(rows) => {
          const me = rows.find((r) => r.isMe);
          if (!rows.length) return <EmptyState title={t("No one is ranked yet")} body={t("Ranks show up when the class starts trading.")} action={<LinkButton href="/trade">{t("Find something to trade")}</LinkButton>} />;
          return (
            <div className="max-w-3xl">
              {me && <p className="mb-5 font-display text-2xl text-ink">{tx(rows.filter((r) => r.rank === me.rank).length > 1 ? "You're tied for {place} of {total}." : "You're {place} of {total}.",
                { place: <b className="font-semibold">{lang === "en" ? ordinal(me.rank) : me.rank}</b>, total: rows.length })}</p>}
              <Card><RankList rows={rows} /></Card>
              <p className="mt-4 text-sm text-ink-2">{t("A short time at the top can be luck. Good reasons for your trades matter more than your place.")}</p>
            </div>
          );
        }}
      </ResourceView>
    </>
  );
}
