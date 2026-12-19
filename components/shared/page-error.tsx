"use client";

import { Button, EmptyState } from "@/components/ui";

export function PageError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="py-8">
      <EmptyState title="This page stopped working" body="Your account is safe. Try loading the page again." action={<Button onClick={retry}>Try again</Button>} />
    </div>
  );
}
