import { Suspense } from "react";
import { ActivityView } from "@/components/student/activity-view";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Activity");

export default function Page() {
  return <Suspense><ActivityView /></Suspense>;
}
