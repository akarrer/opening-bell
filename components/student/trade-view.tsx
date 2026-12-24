"use client";

import { useRef, useState } from "react";
import { Card, KindIcon } from "@/components/ui";
import { api } from "@/lib/api";
import type { AssetClass } from "@/lib/types";
import { ASSET_LABEL } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { useStudentSession } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { MarketLine } from "@/components/shared/market-time";
import { AssetSearch } from "./asset-search";
import { MoversList } from "./quote-list";
import { WaysToInvest } from "./ways-to-invest";

export const WHAT_IS: Record<AssetClass, Phrase> = {
  stock: "A small piece of one company. Its price goes up and down with what people will pay for that company.",
  etf: "A basket of many investments you buy as one. It trades all day, like a stock.",
  fund: "A basket of many investments, like an ETF. It has one price a day, so orders wait for that price.",
  crypto: "Digital money, like Bitcoin. It trades day and night, and its price can change a lot in a short time.",
};

const STARTERS: { kind: AssetClass; terms: string[] }[] = [
  { kind: "stock", terms: ["Nike", "Apple", "Netflix"] },
  { kind: "etf", terms: ["S&P 500 ETF", "World stock"] },
  { kind: "fund", terms: ["Vanguard 500", "Fidelity index"] },
  { kind: "crypto", terms: ["Bitcoin", "Ethereum"] },
];
/** One row once there's room, however many types the class can trade. */
const COLUMNS: Record<number, string> = { 1: "@min-[36rem]:!grid-cols-1", 3: "@min-[60rem]:!grid-cols-3", 4: "@min-[68rem]:!grid-cols-4" };

export function TradeView() {
  const { t, tm } = useLang();
  const { section } = useStudentSession();
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLDivElement>(null);
  const movers = useResource("movers", api.movers, { refreshMs: 60_000 });
  const allowed = section.allowedAssets;

  const searchFor = (term: string) => {
    setQuery(term);
    searchBox.current?.querySelector("input")?.focus();
  };

  return (
    <>
      <PageHeader beside title={t("Trade")} description={<MarketLine crypto={allowed.includes("crypto")} />} />
      <div ref={searchBox} className="max-w-3xl"><AssetSearch allowed={allowed} query={query} onQuery={setQuery} showFilter /></div>
      <section aria-labelledby="what-is" className="@container mt-8">
        <h2 id="what-is" className="font-display text-lg leading-tight font-semibold text-ink">{t("What can I trade?")}</h2>
        <ul className={`mt-4 grid grid-cols-1 gap-gap @min-[36rem]:grid-cols-2 ${COLUMNS[allowed.length] ?? ""}`}>
          {STARTERS.filter((s) => allowed.includes(s.kind)).map((s) => (
            <li key={s.kind} className="flex flex-col rounded-card bg-surface p-card shadow-card [border:var(--card-border)]">
              <h3 className="flex items-center gap-2 font-semibold text-ink"><KindIcon assetClass={s.kind} className="size-5" />{t(ASSET_LABEL[s.kind])}</h3>
              <p className="mt-1.5 mb-4 text-ink-2">{t(WHAT_IS[s.kind])}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                {s.terms.map((term) => (
                  <button key={term} type="button" onClick={() => searchFor(term)} className="min-h-11 rounded-full border border-edge bg-surface px-3.5 text-sm text-ink hover:border-line-strong hover:bg-sunken">
                    {tm(term)}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ink-2">{t("These are only examples to search for. They aren't tips on what to buy.")}</p>
      </section>
      <div className="mt-8">
        <Card title={t("In the market")}>
          <ResourceView resource={movers} what={t("today's market")}>{(data) => <MoversList movers={data} allowed={allowed} limit={8} wide />}</ResourceView>
        </Card>
      </div>
      <WaysToInvest allowed={allowed} className="mt-8" />
    </>
  );
}
