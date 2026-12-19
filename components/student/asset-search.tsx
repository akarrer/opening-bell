"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { AssetBadge, Input, Segmented, Spinner, TickerMark } from "@/components/ui";
import { api } from "@/lib/api";
import type { AssetClass, SearchResult } from "@/lib/types";
import { useResource } from "@/lib/hooks/use-resource";
import { useDebounced } from "@/lib/hooks/use-debounced";
import { assetHref, ASSET_PLURAL, plainName, plural } from "@/components/shared/text";

type Filter = AssetClass | "all";
const FILTER_LABEL: Record<AssetClass, string> = { stock: "Stocks", etf: "ETFs", fund: "Funds", crypto: "Crypto" };

/** Search box with a keyboard-friendly list. The parent owns the query so it can fill it in. */
export function AssetSearch({ allowed, query, onQuery, showFilter = false }: {
  allowed: AssetClass[]; query: string; onQuery: (q: string) => void; showFilter?: boolean;
}) {
  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [filter, setFilter] = useState<Filter>("all");
  const typed = query.trim();
  const settled = useDebounced(typed, 220);
  const search = useResource<SearchResult[]>(
    settled ? `search:${settled.toLowerCase()}` : null, (signal) => api.search(settled, signal), { keepPrevious: true },
  );

  const matches = typed && !search.error ? search.data ?? [] : [];
  const results = matches.filter((r) => allowed.includes(r.assetClass) && (filter === "all" || r.assetClass === filter)).slice(0, 12);
  const waiting = typed !== "" && (typed !== settled || search.loading || search.switching);
  const show = open && typed !== "";
  const activeId = show && active >= 0 && active < results.length ? `${listId}-${active}` : undefined;

  const go = (r: SearchResult) => {
    setOpen(false);
    router.push(assetHref(r.symbol));
  };
  const move = (step: 1 | -1) => {
    setOpen(true);
    setActive((i) => (i < 0 ? (step === 1 ? 0 : results.length - 1) : (i + step + results.length) % results.length));
  };

  return (
    <div>
      <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <Input
          label="Find something to trade" placeholder="Try a brand you know" type="text" inputMode="search" enterKeyHint="search"
          prefix={<Search size={20} aria-hidden />} suffix={waiting ? <Spinner /> : undefined}
          autoComplete="off" spellCheck={false} maxLength={60} value={query}
          role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={activeId}
          onFocus={() => setOpen(true)}
          onChange={(e) => { onQuery(e.target.value); setActive(-1); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { setOpen(false); setActive(-1); return; }
            if (!results.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
            else if (e.key === "Enter" && !waiting) { e.preventDefault(); go(results[active] ?? results[0]); }
          }}
        />
        <div
          className={`absolute inset-x-0 top-full z-30 mt-2 max-h-[min(26rem,60vh)] overflow-y-auto rounded-card border border-line bg-raised p-2 shadow-raised ${show ? "" : "hidden"}`}
          // Keep focus in the input while the list is clicked or scrolled.
          onMouseDown={(e) => e.preventDefault()}
        >
          <ul id={listId} role="listbox" aria-label="Search results">
            {results.map((r, i) => (
              <li
                key={r.symbol} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                ref={i === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                onMouseMove={() => { if (active !== i) setActive(i); }} onClick={() => go(r)}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-2 ${i === active ? "bg-accent-soft" : ""}`}
              >
                <TickerMark symbol={r.symbol} assetClass={r.assetClass} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{plainName(r)}</span>
                  <span className="block truncate text-sm text-ink-2">{r.note ? `${r.note} · ${r.symbol}` : `${r.symbol} · ${r.exchange}`}</span>
                </span>
                <AssetBadge assetClass={r.assetClass} />
              </li>
            ))}
          </ul>
          {results.length === 0 && (
            <p className="px-3 py-4 text-ink-2">
              {waiting ? "Searching"
                : search.error ? search.error.message
                : filter !== "all" ? `No ${ASSET_PLURAL[filter]} match "${typed}". Try another type.`
                : `Nothing your class can trade matches "${typed}". Check the spelling or try a shorter word.`}
            </p>
          )}
        </div>
        <p className="sr-only" role="status">{show && !waiting ? plural(results.length, "result") : ""}</p>
      </div>
      {showFilter && allowed.length > 1 && (
        <div className="mt-3 overflow-x-auto">
          <Segmented<Filter>
            size="sm" label="Type of investment" value={filter} onChange={(v) => { setFilter(v); setActive(-1); }}
            options={[{ value: "all", label: "All" }, ...allowed.map((a) => ({ value: a, label: FILTER_LABEL[a] }))]}
          />
        </div>
      )}
    </div>
  );
}
