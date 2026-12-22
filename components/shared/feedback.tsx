"use client";

import type { ReactNode } from "react";
import { Alert, Button, EmptyState, Skeleton } from "@/components/ui";
import { CloudOff } from "lucide-react";
import type { Resource } from "@/lib/hooks/use-resource";
import { dateTime } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";

/** Loading, first-load error, stale and ready states for one resource. */
export function ResourceView<T>({ resource, what, skeleton, children }: {
  resource: Resource<T>;
  /** Finishes the sentence "We couldn't load ...", already in the reader's language. */
  what: string;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { t, tm } = useLang();
  const { data, error } = resource;
  if (data !== undefined) {
    return (
      <>
        <RefreshNote resource={resource} />
        {children(data)}
      </>
    );
  }
  if (error) {
    return (
      <div role="alert">
        <EmptyState
          icon={<CloudOff aria-hidden />}
          title={t("We couldn't load {what}", { what })}
          body={tm(error.message)}
          action={<Button variant="secondary" onClick={resource.reload}>{t("Try again")}</Button>}
        />
      </div>
    );
  }
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">{t("Loading {what}", { what })}</span>
      {skeleton ?? <RowsSkeleton />}
    </div>
  );
}

export function RefreshNote<T>({ resource }: { resource: Resource<T> }) {
  const { lang, t } = useLang();
  if (!resource.error || resource.data === undefined) return null;
  return (
    <div className="mb-4">
      <Alert tone="warning" action={<Button size="sm" variant="secondary" onClick={resource.reload}>{t("Update now")}</Button>}>
        {t("We couldn't update this. You're seeing numbers from {when}.", { when: dateTime(new Date(resource.updatedAt).toISOString(), lang) })}
      </Alert>
    </div>
  );
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="grid gap-gap">
      <Skeleton className="h-20 w-72 max-w-full" />
      <Skeleton className="h-72 w-full" />
      <div className="grid gap-gap lg:grid-cols-3">
        <Skeleton className="h-48 lg:col-span-2" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}

/** A long list beside a short summary, as on Activity and Ranks. On a phone the summary comes first. */
export function ListSkeleton() {
  return (
    <div className="grid gap-gap lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <Skeleton className="h-44 lg:order-last" />
      <Skeleton className="h-96" />
    </div>
  );
}
