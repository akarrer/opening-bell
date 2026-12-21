"use client";

import type { AssetClass } from "@/lib/types";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";

/** Four plans to research, each with its catch, so none of them reads as the right answer. */
const WAYS: { name: Phrase; plan: Phrase; catch: Phrase; look: { term: string; needs: AssetClass }[] }[] = [
  {
    name: "Own what you know", plan: "Pick a few companies you use and understand.",
    catch: "If one company has a bad year, you feel it.",
    look: [{ term: "Nike", needs: "stock" }, { term: "Netflix", needs: "stock" }],
  },
  {
    name: "Own a bit of everything", plan: "Buy one basket that holds hundreds of companies.",
    catch: "You move with the whole market, so you won't beat it by much.",
    look: [{ term: "S&P 500 ETF", needs: "etf" }, { term: "World stock", needs: "etf" }],
  },
  {
    name: "Back one big idea", plan: "Choose one part of the economy you think will grow.",
    catch: "If the idea is wrong, everything you own can drop together.",
    look: [{ term: "Technology ETF", needs: "etf" }, { term: "Clean energy", needs: "etf" }],
  },
  {
    name: "Mostly steady, a little bold", plan: "Put most of it in a basket and a small part in something risky.",
    catch: "The bold part can lose most of its value.",
    look: [{ term: "S&P 500 ETF", needs: "etf" }, { term: "Bitcoin", needs: "crypto" }],
  },
];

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
              <p className={`mt-2 text-ink-2 ${look.length ? "mb-4" : ""}`}><b className="font-semibold text-ink">{t("The catch:")}</b> {t(w.catch)}</p>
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
