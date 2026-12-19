import type { Metadata } from "next";
import { TradeView } from "@/components/student/trade-view";

export const metadata: Metadata = { title: "Trade" };

export default function Page() {
  return <TradeView />;
}
