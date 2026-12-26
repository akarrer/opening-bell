"use client";
import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, CircleAlert } from "lucide-react";
import { cx } from "./cx";

function Note({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error) return <p id={id} className="flex items-start gap-1.5 text-sm font-medium text-loss"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>;
  if (hint) return <p id={id} className="text-sm text-ink-3">{hint}</p>;
  return null;
}
const box = "flex min-h-11 items-center rounded-control border bg-surface text-ink focus-within:outline-3 focus-within:outline-offset-1 focus-within:outline-accent";

type InputProps = { label: string; hint?: string; error?: string; prefix?: ReactNode; suffix?: ReactNode } & Omit<ComponentProps<"input">, "prefix">;

export function Input({ label, hint, error, prefix, suffix, id, className, "aria-describedby": describedBy, ...rest }: InputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const noteId = `${inputId}-note`;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="font-semibold text-ink">{label}</label>
      <div className={cx(box, error ? "border-loss ring-1 ring-loss" : "border-line-strong", rest.disabled && "opacity-55")}>
        {prefix && <span className="pl-3 text-ink-3 [&_svg]:size-5">{prefix}</span>}
        <input id={inputId} aria-invalid={error ? true : undefined} aria-describedby={cx(describedBy, (error || hint) && noteId) || undefined}
          className="min-h-10 w-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-ink-3" {...rest} />
        {suffix && <span className="flex items-center pr-3 text-ink-3 [&_svg]:size-5">{suffix}</span>}
      </div>
      <Note id={noteId} error={error} hint={hint} />
    </div>
  );
}

type SelectProps = { label: string; hint?: string; options: { value: string; label: string }[] } & ComponentProps<"select">;

export function Select({ label, hint, options, id, className, ...rest }: SelectProps) {
  const auto = useId();
  const selectId = id ?? auto;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={selectId} className="font-semibold text-ink">{label}</label>
      <div className={cx(box, "relative border-line-strong", rest.disabled && "opacity-55")}>
        <select id={selectId} aria-describedby={hint ? `${selectId}-note` : undefined} className="min-h-10 w-full appearance-none rounded-control bg-surface pr-10 pl-3 text-base text-ink outline-none" {...rest}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 size-5 text-ink-3" aria-hidden="true" />
      </div>
      <Note id={`${selectId}-note`} hint={hint} />
    </div>
  );
}

export function Switch({ label, icon, description, checked, onChange, disabled, className }: { label: string; icon?: ReactNode; description?: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`} aria-describedby={description ? `${id}-d` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx("flex min-h-11 w-full items-center justify-between gap-4 py-1.5 text-left disabled:cursor-not-allowed disabled:opacity-55", className)}>
      <span>
        <span id={`${id}-l`} className="flex items-center gap-2 font-semibold text-ink">{icon}{label}</span>
        {description && <span id={`${id}-d`} className="block text-sm text-ink-2">{description}</span>}
      </span>
      <span aria-hidden="true" className={cx("relative h-7 w-12 shrink-0 rounded-full border-2 transition-colors", checked ? "on-mark border-accent bg-accent" : "border-line-strong bg-sunken")}>
        <span className={cx("chart-mark absolute top-0.5 size-5 rounded-full transition-[left]", checked ? "left-[1.375rem] bg-on-accent" : "left-0.5 bg-line-strong")} />
      </span>
    </button>
  );
}

export function Segmented<V extends string>({ label, options, value, onChange, size = "md", className }: { label: string; options: { value: V; label: string; icon?: ReactNode }[]; value: V; onChange(v: NoInfer<V>): void; size?: "sm" | "md"; className?: string }) {
  const name = useId();
  return (
    <fieldset className={cx("inline-flex max-w-full min-w-0 flex-wrap print:hidden gap-0.5 rounded-control bg-sunken p-1 ring-1 ring-(--well-edge) ring-inset", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.value} className={cx(
          "relative flex flex-1 items-center justify-center gap-1.5 rounded-[max(0px,calc(var(--r-control)-3px))] font-semibold whitespace-nowrap max-[18rem]:text-center max-[18rem]:whitespace-normal transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent [&_svg]:size-4",
          size === "sm" ? "min-h-10 px-3 text-sm max-[360px]:px-1.5" : "min-h-10 px-3.5 max-[360px]:px-1.5",
          value === o.value ? "on-mark bg-(--picked) text-(--picked-ink) shadow-card ring-1 ring-(--well-edge)" : "text-ink-2 hover:text-ink",
        )}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          {o.icon}{o.label}
        </label>
      ))}
    </fieldset>
  );
}
