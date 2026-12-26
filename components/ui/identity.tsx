"use client";
import type { AssetClass } from "@/lib/types";
import { ASSET_LABEL } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { cx } from "./cx";

// One plate shape for everything, tinted by product type. The type's symbol and name are always written
// nearby too, so the tint is a quick hint and never the only way to tell.
const PLATE = { sm: "h-7 w-12", md: "h-9 w-15", lg: "h-13 w-22" } as const;
const TEXT = { sm: ["text-sm", "text-xs", "text-[.625rem]"], md: ["text-base", "text-sm", "text-[.7rem]"], lg: ["text-2xl", "text-xl", "text-base"] } as const;

export function TickerMark({ symbol, assetClass, size = "md", className }: { symbol: string; assetClass: AssetClass; size?: keyof typeof PLATE; className?: string }) {
  // "BTCC-B.TO" is BTCC-B in Toronto. The exchange is written beside it, so the ending would only crowd the tile.
  const short = assetClass === "crypto" ? symbol.replace(/[-/]?USD$/, "") || symbol : symbol.replace(/\.[A-Z]{1,4}$/, "");
  const text = TEXT[size][short.length <= 4 ? 0 : short.length <= 5 ? 1 : 2];
  return (
    <span title={symbol} data-kind={assetClass} style={{ background: `var(--kind-${assetClass}-soft)`, color: `var(--kind-${assetClass})`, boxShadow: "inset 0 0 0 1px var(--plate-edge)" }}
      className={cx("inline-grid shrink-0 place-items-center overflow-hidden rounded-[6px] font-num leading-none font-semibold", PLATE[size], text, className)}>
      {short.length > 8 ? `${short.slice(0, 7)}…` : short}
    </span>
  );
}

/** One symbol per product type, each a different outline so they differ without color:
 *  stock = one building (one company), ETF = a bundle of four, mutual fund = a pie, crypto = a coin-like hexagon. */
const KIND_PATH: Record<AssetClass, string> = {
  stock: "M4.5 1.5h7a1 1 0 0 1 1 1v12h-9v-12a1 1 0 0 1 1-1ZM6 4v1.6h1.5V4Zm2.5 0v1.6H10V4ZM6 7v1.6h1.5V7Zm2.5 0v1.6H10V7ZM7 11v3.5h2V11Z",
  etf: "M2.7 1.5h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H2.7a1.2 1.2 0 0 1-1.2-1.2V2.7a1.2 1.2 0 0 1 1.2-1.2Zm7 0h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H9.7a1.2 1.2 0 0 1-1.2-1.2V2.7a1.2 1.2 0 0 1 1.2-1.2Zm-7 7h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H2.7a1.2 1.2 0 0 1-1.2-1.2V9.7a1.2 1.2 0 0 1 1.2-1.2Zm7 0h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H9.7a1.2 1.2 0 0 1-1.2-1.2V9.7a1.2 1.2 0 0 1 1.2-1.2Z",
  fund: "M7 2.6A6 6 0 1 0 13.4 9H7ZM8.6 1v6.4H15A6.4 6.4 0 0 0 8.6 1Z",
  crypto: "M8 1l6 3.5v7L8 15l-6-3.5v-7Zm0 4L5 6.75v3.5L8 12l3-1.75v-3.5Z",
};

export function KindIcon({ assetClass, className }: { assetClass: AssetClass; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cx("size-4 shrink-0", className)} style={{ color: `var(--kind-${assetClass})` }}>
      <path d={KIND_PATH[assetClass]} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export function AssetBadge({ assetClass, className }: { assetClass: AssetClass; className?: string }) {
  const { t } = useLang();
  return <span className={cx("inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-ink-2", className)}><KindIcon assetClass={assetClass} className="size-[1em]" />{t(ASSET_LABEL[assetClass])}</span>;
}

/** The bell that opens and closes the market: brass, on a wall bracket. Below about 24px use the drawing in app/icon.svg. Never a clock face: many students can't read one. */
export function BellMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="1" y="1" width="3.6" height="16.4" rx="1.8" fill="currentColor" />
      <path d="M3 4.4h13.8a2.2 2.2 0 0 1 2.2 2.2V10" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.6 13.32C12.8 9.79 15.03 8.2 19 8.2S25.2 9.79 25.4 13.32C25.7 16.74 26.48 18.69 28.5 20.4H9.5C11.52 18.69 12.3 16.74 12.6 13.32Z" fill="var(--brass)" />
      <rect x="7" y="22.2" width="24" height="3.6" rx="1.8" fill="var(--brass)" />
      <path d="M15.9 27.6a3.1 3.1 0 0 0 6.2 0Z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-display text-xl leading-none font-bold tracking-tight whitespace-nowrap text-ink", className)}>
      <BellMark className="size-[1.6em]" />Opening Bell
    </span>
  );
}
