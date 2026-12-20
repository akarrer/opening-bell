import type { ReactNode } from "react";
import { EnglishOnly } from "@/lib/hooks/lang";
import { SessionProvider } from "@/lib/hooks/session";
import { TeacherShell } from "@/components/teacher/teacher-shell";

export default function TeacherLayout({ children }: { children: ReactNode }) {
  return <EnglishOnly><SessionProvider role="teacher"><TeacherShell>{children}</TeacherShell></SessionProvider></EnglishOnly>;
}
