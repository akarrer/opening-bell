import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/teacher/login-form";

export const metadata: Metadata = { title: "Teacher sign in" };

export default function Page() {
  return <Suspense><LoginForm /></Suspense>;
}
