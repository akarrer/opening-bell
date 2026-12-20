import { TradeView } from "@/components/student/trade-view";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Trade");

export default function Page() {
  return <TradeView />;
}
