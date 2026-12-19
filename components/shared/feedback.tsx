"use client";

import type { ReactNode } from "react";
import { Alert, Button, EmptyState, Skeleton } from "@/components/ui";
import { CloudOff } from "lucide-react";
import type { Resource } from "@/lib/hooks/use-resource";
import { dateTime } from "@/lib/format";

/** Loading, first-load error, stale and ready states for one resource. */
export function ResourceView<T>({ resource, what, skeleton, children }: {
  resource: Resource<T>;
  /** Finishes the sentence "We couldn't load ...". */
  what: string;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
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
          title={`We couldn't load ${what}`}
          body={error.message}
          action={<Button variant="secondary" onClick={resource.reload}>Try again</Button>}
        />
      </div>
    );
  }
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">Loading {what}</span>
      {skeleton ?? <RowsSkeleton />}
    </div>
  );
}

export function RefreshNote<T>({ resource }: { resource: Resource<T> }) {
  if (!resource.error || resource.data === undefined) return null;
  return (
    <div className="mb-4">
      <Alert tone="warning" action={<Button size="sm" variant="secondary" onClick={resource.reload}>Update now</Button>}>
        We couldn&apos;t update this. You&apos;re seeing numbers from {dateTime(new Date(resource.updatedAt).toISOString())}.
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
