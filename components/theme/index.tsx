"use client";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { Preferences } from "@/lib/types";
import { applyLook, getPreferences, getServerPreferences, hydrate, setPreferences, subscribe, syncFromStorage } from "./store";

export { AppearancePicker } from "./appearance-picker";

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyLook();
    const queries = [matchMedia("(prefers-color-scheme: dark)"), matchMedia("(prefers-contrast: more)")];
    queries.forEach((q) => q.addEventListener("change", applyLook));
    window.addEventListener("storage", syncFromStorage);
    return () => {
      queries.forEach((q) => q.removeEventListener("change", applyLook));
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);
  return children;
}

/** `setPreferences` and `hydrate` never change identity, so they are safe in effect dependencies. */
export function useTheme(): {
  preferences: Preferences;
  setPreferences(p: Partial<Preferences>, opts?: { persist?: boolean }): void;
  hydrate(p: Preferences): void;
} {
  const preferences = useSyncExternalStore(subscribe, getPreferences, getServerPreferences);
  return { preferences, setPreferences, hydrate };
}
