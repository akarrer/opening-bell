"use client";

import { Button, EmptyState } from "@/components/ui";
import { useLang } from "@/lib/hooks/lang";

export function PageError({ retry }: { retry: () => void }) {
  const { t } = useLang();
  return (
    <div role="alert" className="py-8">
      <EmptyState title={t("This page stopped working")} body={t("Your account is safe. Try loading the page again.")} action={<Button onClick={retry}>{t("Try again")}</Button>} />
    </div>
  );
}
