import type { Metadata } from "next";
import { Guide } from "./guide";

export const metadata: Metadata = { title: "Style guide" };
export default function Page() {
  return <Guide />;
}
