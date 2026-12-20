import { Suspense } from "react";
import { JoinForm } from "@/components/student/join-form";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Join your class");

export default function Page() {
  return <Suspense><JoinForm /></Suspense>;
}
