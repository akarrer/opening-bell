"use client";

import type { AssetClass } from "@/lib/types";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { KindIcon } from "@/components/ui";

/** Four plans to research, each with its catch, so none of them reads as the right answer. */
type Part = { kind: AssetClass; /** How $10,000 might be split, in percent. */ shares: number[]; words: Phrase };
const WAYS: { name: Phrase; plan: Phrase; catch: Phrase; mix: Part[]; look: { term: string; needs: AssetClass }[] }[] = [
  {
    name: "Own what you know", plan: "Pick a few companies you use and understand.",
    mix: [{ kind: "stock", shares: [25, 25, 25, 25], words: "4 companies" }],
    catch: "If one company has a bad year, you feel it.",
    look: [{ term: "Nike", needs: "stock" }, { term: "Netflix", needs: "stock" }],
  },
  {
    name: "Own a bit of everything", plan: "Buy one basket that holds hundreds of companies.",
    mix: [{ kind: "etf", shares: [100], words: "1 basket" }],
    catch: "You move with the whole market, so you won't beat it by much.",
    look: [{ term: "S&P 500 ETF", needs: "etf" }, { term: "World stock", needs: "etf" }],
  },
  {
    name: "Back one big idea", plan: "Choose one part of the economy you think will grow.",
    mix: [{ kind: "etf", shares: [60], words: "1 basket" }, { kind: "stock", shares: [20, 20], words: "2 companies like it" }],
    catch: "If the idea is wrong, everything you own can drop together.",
    look: [{ term: "Technology ETF", needs: "etf" }, { term: "Clean energy", needs: "etf" }],
  },
  {
    name: "Mostly steady, a little bold", plan: "Put most of it in a basket and a small part in something risky.",
    mix: [{ kind: "etf", shares: [90], words: "Most in 1 basket" }, { kind: "crypto", shares: [10], words: "A little in something risky" }],
    catch: "The bold part can lose most of its value.",
    look: [{ term: "S&P 500 ETF", needs: "etf" }, { term: "Bitcoin", needs: "crypto" }],
  },
];

const CHART: Record<AssetClass, number> = { stock: 1, etf: 2, fund: 3, crypto: 7 };

/** One way to split the money, drawn in the product colors, so the four plans look as different as they are. */
function Mix({ parts, allowed }: { parts: Part[]; allowed: AssetClass[] }) {
  const { t } = useLang();
  // A class may not have every product: a basket can be a fund, and the risky part can be a stock.
  const swap = (k: AssetClass): AssetClass => allowed.includes(k) ? k : k === "etf" && allowed.includes("fund") ? "fund" : "stock";
  return (
    <div className="mt-3 mb-4">
      <div className="flex h-3.5 gap-0.5" aria-hidden="true">
        {parts.flatMap((p) => p.shares.map((s, i) => (
          <span key={`${p.kind}${i}`} className="rounded-[3px]" style={{ flex: `${s} 1 0`, background: `var(--chart-${CHART[swap(p.kind)]})` }} />
        )))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
        <span className="sr-only">{t("Example:")} </span>
        {parts.map((p) => <span key={p.kind} className="inline-flex items-center gap-1.5"><KindIcon assetClass={swap(p.kind)} />{t(p.words)}</span>)}
      </p>
    </div>
  );
}

/** Leave out `onLook` where the page already has examples to tap. */
export function WaysToInvest({ allowed, onLook, className }: { allowed: AssetClass[]; onLook?: (term: string) => void; className?: string }) {
  const { t, tm } = useLang();
  return (
    <section aria-labelledby="ways" className={`@container ${className ?? ""}`}>
      <h2 id="ways" className="font-display text-lg leading-tight font-semibold text-ink">{t("Ways people invest")}</h2>
      <p className="mt-1 text-ink-2">{t("Each one has a catch. Look into a few before you choose.")}</p>
      <ul className="mt-4 grid gap-gap @min-[36rem]:grid-cols-2">
        {WAYS.map((w) => {
          const look = onLook ? w.look.filter((l) => allowed.includes(l.needs)) : [];
          return (
            <li key={w.name} className="flex flex-col rounded-card bg-surface p-card shadow-card [border:var(--card-border)]">
              <h3 className="font-semibold text-ink">{t(w.name)}</h3>
              <p className="mt-1 text-ink-2">{t(w.plan)}</p>
              <Mix parts={w.mix} allowed={allowed} />
              <p className={` text-ink-2 ${look.length ? "mb-4" : ""}`}><b className="font-semibold text-ink">{t("The catch:")}</b> {t(w.catch)}</p>
              {look.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-2">
                  {look.map((l) => (
                    <button key={l.term} type="button" onClick={() => onLook?.(l.term)} className="min-h-11 rounded-full border border-edge bg-surface px-4 text-sm text-ink hover:border-line-strong hover:bg-sunken">{tm(l.term)}</button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {onLook && <p className="mt-3 text-sm text-ink-2">{t("These are only examples to search for. They aren't tips on what to buy.")}</p>}
    </section>
  );
}
