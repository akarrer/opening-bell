import type { ReactNode } from "react";

/** The one-line, plain-language takeaway that sits above a chart. */
export function Reading({ children }: { children: ReactNode }) {
  return <p className="mb-4 max-w-prose text-base text-ink-2">{children}</p>;
}
