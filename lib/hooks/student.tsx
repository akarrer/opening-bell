"use client";

import { createContext, useContext, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { Portfolio } from "@/lib/types";
import { useResource, type Resource } from "./use-resource";

const PortfolioContext = createContext<Resource<Portfolio> | null>(null);

/** One portfolio for the whole student app, so the header and the page never disagree. */
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const portfolio = useResource("portfolio", api.portfolio, { refreshMs: 45_000 });
  return <PortfolioContext.Provider value={portfolio}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const ctx = useContext(PortfolioContext);
  if (!ctx) throw new Error("usePortfolio needs a PortfolioProvider");
  return ctx;
}
