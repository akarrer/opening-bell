import { EmptyState, LinkButton } from "@/components/ui";
import { say } from "@/lib/i18n";
import { currentLang, titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("We can't find that page");

export default async function NotFound() {
  const lang = await currentLang();
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <EmptyState
        title={say(lang, "We can't find that page")} body={say(lang, "Check the address, or go back to the start.")}
        action={<LinkButton href="/">{say(lang, "Back to start")}</LinkButton>}
      />
    </main>
  );
}
