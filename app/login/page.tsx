import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/teacher/login-form";
import { EnglishOnly } from "@/lib/hooks/lang";

export const metadata: Metadata = { title: "Teacher sign in" };

export default function Page() {
  return <EnglishOnly><Suspense><LoginForm /></Suspense></EnglishOnly>;
}
