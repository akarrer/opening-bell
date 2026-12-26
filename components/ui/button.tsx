"use client";
import Link from "next/link";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { cx } from "./cx";
import { Spinner } from "./feedback";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";
interface Look { variant?: Variant; size?: Size; icon?: ReactNode }

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-on-accent border-transparent hover:bg-[color-mix(in_oklab,var(--accent),var(--ink)_14%)]",
  secondary: "bg-surface text-ink border-edge hover:border-line-strong hover:bg-sunken",
  ghost: "bg-transparent text-ink border-transparent hover:bg-sunken",
  danger: "bg-loss text-surface border-transparent hover:bg-[color-mix(in_oklab,var(--loss),var(--ink)_14%)]",
};
const SIZE: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm gap-1.5",
  md: "min-h-11 px-4 text-base gap-2",
  lg: "min-h-12 px-5 py-2 text-base gap-2",
};
const look = (variant: Variant, size: Size, className?: string) =>
  cx(
    "inline-flex shrink-0 items-center justify-center rounded-control border font-semibold no-underline select-none print:hidden",
    "transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55",
    VARIANT[variant], SIZE[size], className,
  );

export function Button({ variant = "primary", size = "md", loading = false, icon, className, children, onClick, type = "button", ...rest }: Look & { loading?: boolean } & ComponentProps<"button">) {
  // Stays focusable while loading, so keyboard users do not lose their place.
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (loading) { e.preventDefault(); return; }
    onClick?.(e);
  };
  return (
    <button {...rest} type={type} className={look(variant, size, cx(loading && "cursor-progress", className))} aria-disabled={loading || undefined} aria-busy={loading || undefined} onClick={click}>
      {loading ? <Spinner className="size-[1.1em]" /> : icon}
      {children}
    </button>
  );
}

export function LinkButton({ variant = "primary", size = "md", icon, className, children, ...rest }: Look & ComponentProps<typeof Link>) {
  return <Link className={look(variant, size, className)} {...rest}>{icon}{children}</Link>;
}
