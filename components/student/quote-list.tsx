"use client";

import Link from "next/link";
import { useState } from "react";
import { Delta, Segmented, TickerMark } from "@/components/ui";
import type { AssetClass, Movers, Quote } from "@/lib/types";
import { ASSET_LABEL, price } from "@/lib/format";
import { assetHref, plainName } from "@/components/shared/text";

export function QuoteList({ quotes }: { quotes: Quote[] }) {
  return (
    <ul className="divide-y divide-line">
      {quotes.map((q) => (
        <li key={q.symbol}>
          <Link href={assetHref(q.symbol)} className="-mx-2 flex min-h-row items-center gap-3 rounded-control px-2 py-2 hover:bg-sunken">
            <TickerMark symbol={q.symbol} assetClass={q.assetClass} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-ink">{plainName(q)}</span>
              <span className="block text-sm text-ink-2">{q.symbol} · {ASSET_LABEL[q.assetClass]}</span>
            </span>
            <span className="flex flex-col items-end">
              <span className="font-num text-ink">{price(q.price)}</span>
              <Delta value={q.changePct} size="sm" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type MoverList = keyof Movers;
const LISTS: { value: MoverList; label: string }[] = [
  { value: "active", label: "Most traded" },
  { value: "gainers", label: "Up most" },
  { value: "losers", label: "Down most" },
];

export function MoversList({ movers, allowed, limit = 5 }: { movers: Movers; allowed: AssetClass[]; limit?: number }) {
  const [list, setList] = useState<MoverList>("active");
  const quotes = movers[list].filter((q) => allowed.includes(q.assetClass)).slice(0, limit);
  return (
    <>
      <div className="mb-3 overflow-x-auto">
        <Segmented<MoverList> size="sm" label="Which list to show" options={LISTS} value={list} onChange={setList} />
      </div>
      {quotes.length > 0
        ? <QuoteList quotes={quotes} />
        : <p className="py-4 text-ink-2">Nothing here that your class can trade right now. Try another list.</p>}
      <p className="mt-3 text-sm text-ink-2">These are moves from the latest trading day. They don&apos;t show what happens next.</p>
    </>
  );
}
