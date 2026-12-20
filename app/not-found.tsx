import Link from "next/link";
import { EmptyState, LinkButton, Logo } from "@/components/ui";
import { say } from "@/lib/i18n";
import { currentLang, titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("We can't find that page");

export default async function NotFound() {
  const lang = await currentLang();
  return (
    <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
      <header><Link href="/" aria-label={say(lang, "Opening Bell start page")} className="inline-flex min-h-11 items-center"><Logo /></Link></header>
      <main className="py-16">
      <EmptyState
        title={say(lang, "We can't find that page")} body={say(lang, "Check the address, or go back to the start.")}
        action={<LinkButton href="/">{say(lang, "Back to start")}</LinkButton>}
      />
      </main>
    </div>
  );
}
