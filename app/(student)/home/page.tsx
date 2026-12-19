import type { Metadata } from "next";
import { HomeView } from "@/components/student/home-view";

export const metadata: Metadata = { title: "Your account" };

export default function Page() {
  return <HomeView />;
}
