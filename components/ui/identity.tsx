"use client";
import type { AssetClass } from "@/lib/types";
import { ASSET_LABEL } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

// The plate's outline says what kind of thing it is, so it reads without color:
// stock = plain, ETF = double bottom rule, fund = heavy sides, crypto = round ends.
const SHAPE: Record<AssetClass, string> = {
  stock: "rounded-[3px] border",
  etf: "rounded-[3px] border border-b-[5px] [border-bottom-style:double]",
  fund: "border-y border-x-4",
  crypto: "rounded-full border",
};
const PLATE = { sm: "h-7 w-12", md: "h-9 w-15", lg: "h-13 w-22" } as const;
const TEXT = { sm: ["text-sm", "text-xs", "text-[.625rem]"], md: ["text-base", "text-sm", "text-[.7rem]"], lg: ["text-2xl", "text-xl", "text-base"] } as const;

export function TickerMark({ symbol, assetClass, size = "md", className }: { symbol: string; assetClass: AssetClass; size?: keyof typeof PLATE; className?: string }) {
  const short = assetClass === "crypto" ? symbol.replace(/[-/]?USD$/, "") || symbol : symbol;
  const text = TEXT[size][short.length <= 4 ? 0 : short.length <= 5 ? 1 : 2];
  return (
    <span title={symbol} className={cx("inline-grid shrink-0 place-items-center overflow-hidden border-line-strong bg-sunken font-num leading-none font-bold text-ink", SHAPE[assetClass], PLATE[size], text, className)}>
      {short.length > 8 ? `${short.slice(0, 7)}…` : short}
    </span>
  );
}

export function AssetBadge({ assetClass, className }: { assetClass: AssetClass; className?: string }) {
  const { t } = useLang();
  return <span className={cx("inline-block border-l-2 border-line-strong pl-1.5 text-sm whitespace-nowrap text-ink-2", className)}>{t(ASSET_LABEL[assetClass])}</span>;
}

/** A hand bell. Never a clock face: many students can't read one. */
export function BellMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="4.5" r="2.75" fill="currentColor" />
      <path d="M16 6c-5.6 0-9 4.1-9 9.6 0 4.6-1.2 6.6-3.2 8.2-.9.7-.4 2.2.8 2.2h22.8c1.2 0 1.7-1.5.8-2.2-2-1.6-3.2-3.6-3.2-8.2C25 10.1 21.6 6 16 6Z" fill="var(--accent)" />
      <path d="M12.4 27.8a3.7 3.7 0 0 0 7.2 0Z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-display text-xl leading-none font-extrabold tracking-tight whitespace-nowrap text-ink", className)}>
      <BellMark className="size-[1.5em]" />Opening Bell
    </span>
  );
}
