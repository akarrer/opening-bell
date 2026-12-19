import type { Metadata } from "next";
import { SettingsView } from "@/components/teacher/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <SettingsView />;
}
