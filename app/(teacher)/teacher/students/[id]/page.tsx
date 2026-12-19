import type { Metadata } from "next";
import { StudentView } from "@/components/teacher/student-view";

// The title stays generic: student names never go in tab titles or browser history.
export const metadata: Metadata = { title: "Student" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentView key={id} id={id} />;
}
