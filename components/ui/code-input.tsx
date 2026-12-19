"use client";
import { useId, useState, type SyntheticEvent } from "react";
import { CircleAlert } from "lucide-react";
import { cx } from "./cx";

export const CODE_LENGTH = 6;
/** Accepts pasted text such as "abc-234 " and returns "ABC234". */
export const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);

/** One real text field drawn as six flaps of a quote board. Made for `bg-board`. */
export function CodeInput({ value, onChange, label, hint, error, name = "code", className }: {
  value: string; onChange(code: string): void; label: string; hint?: string; error?: string; name?: string; className?: string;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  // The caret is drawn on the next empty flap, so keep the real one at the end to match.
  const caretToEnd = (e: SyntheticEvent<HTMLInputElement>) => {
    const el = e.currentTarget, end = el.value.length;
    if (el.selectionStart === el.selectionEnd && el.selectionEnd !== end) el.setSelectionRange(end, end);
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-3 block text-lg font-semibold text-board-ink">{label}</label>
      <div className={cx("relative w-fit max-w-full rounded-control", focused && "outline-3 outline-offset-6 outline-board-ink")}>
        <div className="flex gap-1.5 sm:gap-2" aria-hidden="true">
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const char = value[i];
            const next = focused && i === Math.min(value.length, CODE_LENGTH - 1);
            return (
              <span key={i} className={cx(
                "relative grid h-16 w-[min(3.5rem,calc((100vw-5rem)/6))] place-items-center rounded-control border-2 font-num text-5xl leading-none font-extrabold sm:h-21 sm:w-17 sm:text-6xl",
                "after:absolute after:inset-x-0 after:top-1/2 after:h-0.5 after:-translate-y-1/2 after:bg-board",
                char ? "border-board-ink bg-board-ink text-board" : "border-board-ink/60 bg-board-ink/10",
              )}>
                {char ?? (next ? <span className="h-9 w-1 animate-pulse bg-board-ink" /> : null)}
              </span>
            );
          })}
        </div>
        <input id={id} name={name} value={value} required autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go"
          aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined}
          onChange={(e) => onChange(cleanCode(e.target.value))} onSelect={caretToEnd} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent forced-colors:opacity-0" />
      </div>
      {(error || hint) && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={cx("mt-3 flex items-center gap-2 text-board-ink", error ? "font-semibold" : "opacity-85")}>
          {error && <CircleAlert className="size-5 shrink-0" aria-hidden="true" />}{error ?? hint}
        </p>
      )}
    </div>
  );
}
