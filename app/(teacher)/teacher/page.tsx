import type { Metadata } from "next";
import { OverviewView } from "@/components/teacher/overview-view";

export const metadata: Metadata = { title: "All sections" };

export default function Page() {
  return <OverviewView />;
}
