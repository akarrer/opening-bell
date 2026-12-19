"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui";

/** Copies text and says so. If the browser blocks copying, shows the text so it can be copied by hand. */
export function useCopy() {
  const toast = useToast();
  return useCallback(async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ tone: "good", title: `${what} copied` });
    } catch {
      toast({ tone: "info", title: "Your browser blocked copying", body: `Copy this by hand: ${text}` });
    }
  }, [toast]);
}
