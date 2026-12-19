import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinForm } from "@/components/student/join-form";

export const metadata: Metadata = { title: "Join your class" };

export default function Page() {
  return <Suspense><JoinForm /></Suspense>;
}
