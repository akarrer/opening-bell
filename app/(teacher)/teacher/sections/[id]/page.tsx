import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionView } from "@/components/teacher/section-view";

export const metadata: Metadata = { title: "Section" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><SectionView key={id} id={id} /></Suspense>;
}
