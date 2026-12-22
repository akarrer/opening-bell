import { MathView } from "@/components/student/math-view";
import { titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Math");

export default function Page() {
  return <MathView />;
}
