import { HomeView } from "@/components/student/home-view";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Your account");

export default function Page() {
  return <HomeView />;
}
