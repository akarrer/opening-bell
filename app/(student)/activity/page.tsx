import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityView } from "@/components/student/activity-view";

export const metadata: Metadata = { title: "Activity" };

export default function Page() {
  return <Suspense><ActivityView /></Suspense>;
}
