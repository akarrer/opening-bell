"use client";

import { PageError } from "@/components/shared/page-error";

export default function GroupError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <PageError retry={retry} />;
}
