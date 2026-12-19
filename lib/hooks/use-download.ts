"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui";
import { useSession } from "./session";

/** Downloads an export and reports failures, instead of leaving the teacher on a page of raw JSON. */
export function useDownload() {
  const toast = useToast();
  const { expire } = useSession();
  const [busyUrl, setBusyUrl] = useState<string | null>(null);

  const download = useCallback(async (url: string, fallbackName: string) => {
    setBusyUrl(url);
    try {
      const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (res.status === 401) return expire();
      if (!res.ok) throw new Error();
      const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
      const href = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      toast({ tone: "good", title: "Export downloaded" });
    } catch {
      toast({ tone: "danger", title: "The export didn't download", body: "Check your connection and try again." });
    } finally {
      setBusyUrl(null);
    }
  }, [toast, expire]);

  return { download, busyUrl };
}
