"use client";

import Link from "next/link";
import { useState } from "react";
import { AssetBadge, Delta, Segmented, TickerMark } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import type { AssetClass, Movers, PastYear, Quote } from "@/lib/types";
import { dateShort, price } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { assetHref, plainName } from "@/components/shared/text";

/** `wide` makes two columns once there's room, so names and prices stay close together. */
export function QuoteList({ quotes, wide = false, years }: { quotes: Quote[]; wide?: boolean; years?: PastYear[] }) {
  return (
    <ul className={wide ? "grid grid-cols-1 md:grid-cols-2 md:gap-x-10 lg:gap-x-12 [&>li]:border-t [&>li]:border-line [&>li:first-child]:border-t-0 md:[&>li:nth-child(2)]:border-t-0" : "divide-y divide-line"}>
      {quotes.map((q) => (
        <li key={q.symbol} className={years && "@container"}>
          <Link href={assetHref(q.symbol)} className="-mx-2 flex @max-sm:flex-wrap min-h-row items-center gap-3 rounded-control px-2 py-2 hover:bg-sunken">
            <TickerMark symbol={q.symbol} assetClass={q.assetClass} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 leading-5 font-medium text-ink">{plainName(q)}</span>
              <AssetBadge assetClass={q.assetClass} className="flex" />
            </span>
            {years && <YearLine year={years.find((y) => y.symbol === q.symbol)} />}
            <span className={`flex flex-col items-end ${years ? "@sm:w-24" : ""}`}>
              <span className="font-num text-ink">{price(q.price)}</span>
              <Delta value={q.changePct} size="sm" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Beside the price, or on its own line under the name when there isn't room. */
function YearLine({ year }: { year?: PastYear }) {
  const { lang, t } = useLang();
  if (!year) return null;
  return (
    <span className="flex items-center gap-x-3 @max-sm:order-last @max-sm:-mt-1 @max-sm:basis-full @max-sm:justify-between @max-sm:pl-15 @max-[18rem]:justify-end @sm:w-32 @sm:flex-col @sm:items-end">
      <Sparkline points={year.points} width={72} height={22} className="@max-[18rem]:hidden" />
      <span className="flex items-baseline gap-1.5 text-sm whitespace-nowrap text-ink-2">{year.since ? t("Since {date}", { date: dateShort(year.since, lang) }) : t("Past year")} <Delta value={year.changePct} size="sm" /></span>
    </span>
  );
}

type MoverList = keyof Movers;
const LISTS: { value: MoverList; label: Phrase }[] = [
  { value: "active", label: "Most traded" },
  { value: "gainers", label: "Up most" },
  { value: "losers", label: "Down most" },
];

export function MoversList({ movers, allowed, limit = 5, wide }: { movers: Movers; allowed: AssetClass[]; limit?: number; wide?: boolean }) {
  const { t } = useLang();
  const [list, setList] = useState<MoverList>("active");
  const quotes = movers[list].filter((q) => allowed.includes(q.assetClass)).slice(0, limit);
  return (
    <>
      <div className="mb-3 overflow-x-auto">
        <Segmented<MoverList> size="sm" className="max-sm:w-full max-sm:flex-nowrap" label={t("Which list to show")} options={LISTS.map((l) => ({ value: l.value, label: t(l.label) }))} value={list} onChange={setList} />
      </div>
      {quotes.length > 0
        ? <QuoteList quotes={quotes} wide={wide} />
        : <p className="py-4 text-ink-2">{t("Nothing here that your class can trade right now. Try another list.")}</p>}
      <p className="mt-3 text-sm text-ink-2">{t("These are moves from the latest trading day. They don't show what happens next.")}</p>
    </>
  );
}
