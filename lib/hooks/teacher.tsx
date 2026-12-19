"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { Section } from "@/lib/types";
import { useTheme } from "@/components/theme";
import { useResource, type Resource } from "./use-resource";

const SectionsContext = createContext<Resource<Section[]> | null>(null);

export function SectionsProvider({ children }: { children: ReactNode }) {
  const sections = useResource("sections", api.sections, { refreshMs: 60_000 });
  return <SectionsContext.Provider value={sections}>{children}</SectionsContext.Provider>;
}

export function useSections() {
  const ctx = useContext(SectionsContext);
  if (!ctx) throw new Error("useSections needs a SectionsProvider");
  return ctx;
}

/** The one place that decides between a student's name and alias. Use it for every label, search and sort. */
export function useStudentLabel() {
  const { preferences } = useTheme();
  const hidden = preferences.hideNames;
  const label = useCallback((s: { name: string; alias: string }) => (hidden ? s.alias : s.name), [hidden]);
  return { hidden, label };
}
