import type { ReactNode } from "react";
import { SessionProvider } from "@/lib/hooks/session";
import { TeacherShell } from "@/components/teacher/teacher-shell";

export default function TeacherLayout({ children }: { children: ReactNode }) {
  return <SessionProvider role="teacher"><TeacherShell>{children}</TeacherShell></SessionProvider>;
}
