import { RanksView } from "@/components/student/ranks-view";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Ranks");

export default function Page() {
  return <RanksView />;
}
