"use client";

import { useRef, useState } from "react";
import { AssetBadge, Card, KindIcon } from "@/components/ui";
import { api } from "@/lib/api";
import type { AssetClass } from "@/lib/types";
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
  fund: "Also a basket of investments, called a mutual fund. It has one price a day, so orders wait for that price.",
  crypto: "Digital money, like Bitcoin. It trades day and night, and its price can change a lot in a short time.",
};

const STARTERS: { label: Phrase; needs: AssetClass; terms: string[] }[] = [
  { label: "Companies", needs: "stock", terms: ["Nike", "Apple", "Netflix", "Walmart", "Disney"] },
  { label: "ETFs|tab", needs: "etf", terms: ["S&P 500 ETF", "Clean energy", "Technology ETF", "World stock"] },
  { label: "Funds", needs: "fund", terms: ["Vanguard 500", "Fidelity index"] },
  { label: "Crypto", needs: "crypto", terms: ["Bitcoin", "Ethereum"] },
];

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
      <PageHeader title={t("Trade")} description={<MarketLine crypto={allowed.includes("crypto")} />} />
      <div className="mb-8 max-w-3xl">
        <div ref={searchBox}><AssetSearch allowed={allowed} query={query} onQuery={setQuery} showFilter /></div>
        <div className="mt-5 grid gap-2">
          {STARTERS.filter((s) => allowed.includes(s.needs)).map((s) => (
            <div key={s.label} className="flex flex-wrap items-center gap-2">
              <span className="flex w-full items-center gap-1.5 text-sm text-ink-2 sm:w-26"><KindIcon assetClass={s.needs} className="size-3.5" />{t(s.label)}</span>
              {s.terms.map((term) => (
                <button key={term} type="button" onClick={() => searchFor(term)} className="min-h-11 rounded-full border border-edge bg-surface px-4 text-sm text-ink hover:border-line-strong hover:bg-sunken">
                  {tm(term)}
                </button>
              ))}
            </div>
          ))}
          <p className="text-sm text-ink-2">{t("These are only examples to search for. They aren't tips on what to buy.")}</p>
        </div>
      </div>
      <div className="grid items-start gap-gap lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title={t("In the market")}>
          <ResourceView resource={movers} what={t("today's market")}>{(data) => <MoversList movers={data} allowed={allowed} limit={8} />}</ResourceView>
        </Card>
        <section aria-labelledby="what-is" className="lg:px-1">
          <h2 id="what-is" className="mt-px flex items-center font-display text-lg leading-tight font-semibold text-ink max-lg:mb-3 lg:min-h-16">{t("What can I trade?")}</h2>
          <dl className="grid gap-4 lg:pt-2">
            {allowed.map((a) => (
              <div key={a}>
                <dt><AssetBadge assetClass={a} className="text-base font-medium text-ink" /></dt>
                <dd className="mt-0.5 text-ink-2">{t(WHAT_IS[a])}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <WaysToInvest allowed={allowed} className="mt-8" />
    </>
  );
}
