import type { ReactNode } from "react";
import { SessionProvider } from "@/lib/hooks/session";
import { StudentShell } from "@/components/student/student-shell";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <SessionProvider role="student"><StudentShell>{children}</StudentShell></SessionProvider>;
}
