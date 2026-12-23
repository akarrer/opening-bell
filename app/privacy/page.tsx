import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageButton } from "@/components/shared/language";
import { Logo } from "@/components/ui";
import { say, type Phrase } from "@/lib/i18n";
import { currentLang, titled } from "@/lib/server/lang";

export const generateMetadata = () => titled("Privacy");

const WHO_SEES: { what: Phrase; who: Phrase }[] = [
  { what: "Your name", who: "You and your teacher" },
  { what: "Your nickname and total gain", who: "Your class, if your teacher turns on ranks" },
  { what: "How you invest, as an unnamed point on a graph", who: "Your class, if your teacher shares class data for math" },
  { what: "What you own and your trades", who: "You and your teacher" },
  { what: "The reasons you write", who: "You and your teacher" },
  { what: "Your PIN", who: "No one. Your teacher can reset it but can't look it up." },
];

export default async function PrivacyPage() {
  const lang = await currentLang();
  const t = (phrase: Phrase) => say(lang, phrase);
  const list = (items: Phrase[]) => <List items={items.map(t)} />;
  return (
    <div className="min-h-dvh bg-canvas px-4 py-6 text-ink sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href="/" aria-label={t("Opening Bell start page")}><Logo /></Link>
          <div className="flex flex-wrap items-center justify-end gap-x-5"><Link href="/" className="inline-flex min-h-11 items-center text-ink-2 underline max-sm:hidden underline-offset-4">{t("Back to start")}</Link><LanguageButton /></div>
        </header>
        <main className="grid gap-10">
          <div>
            <h1 className="font-display text-4xl font-semibold leading-tight">{t("How we keep student information private")}</h1>
            <p className="mt-4 max-w-prose text-lg text-ink-2">{t("Opening Bell asks students for a name and a PIN, and nothing else about them.")}</p>
          </div>

          <Section id="students" title={t("What we keep about a student")}>
            {list([
              "The name their teacher knows them by",
              "A 6-digit PIN, scrambled so no one can read it",
              "A made-up nickname",
              "Their pretend account: trades, reasons for trades, watchlist, and screen settings",
            ])}
            <p className="mt-4">{t("We don't ask students for an email, student ID, birth date, phone number or photo.")}</p>
          </Section>

          <Section id="who" title={t("Who can see it")}>
            <dl className="border-t border-line">
              {WHO_SEES.map(({ what, who }) => (
                <div key={what} className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[1fr_1.2fr]">
                  <dt className="font-semibold">{t(what)}</dt>
                  <dd className="text-ink-2">{t(who)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4">{t("The school or person who runs this copy of Opening Bell manages its server and database. They're responsible for who can get into those systems.")}</p>
          </Section>

          <Section id="safe" title={t("How we protect it")}>
            {list([
              "Names are encrypted when they're stored. The database alone doesn't show who a student is.",
              "There are no ads and no tracking. The pages don't load code, fonts or pictures from other companies.",
              "Stock prices come through our server. Only symbols and search words go to the price service, never who asked.",
              "Signing out clears the account from the screen, which matters on a shared computer. This device remembers only colors, spacing and language. Signing out clears the language too.",
            ])}
          </Section>

          <Section id="teachers" title={t("What teachers can do")}>
            {list([
              "Hide names and show nicknames while projecting",
              "Export a student's record, or a section without names",
              "Fix a student's name, reset a PIN, or move a student",
              "Delete a student, a section, or their whole account. This erases the records from the app.",
              "See a log of exports and changes to records",
            ])}
            <p className="mt-4">{t("For teachers, we keep a name, an email, a scrambled password and that log.")}</p>
          </Section>

          <Section id="school" title={t("The school's part")}>
            <p>{t("In the United States, a law called FERPA protects student records. Opening Bell is built with that law in mind, but no app can follow it alone. The school decides whether to approve this app, watches over how it's used, and sets how long records are kept.")}</p>
          </Section>

          <Section id="ask" title={t("Want to see, fix or delete a record?")}>
            <p>{t("Students and families can ask the teacher. The teacher can show the record, correct the name, export a copy or delete it.")}</p>
          </Section>
        </main>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 font-display text-2xl font-semibold">{title}</h2>
      <div className="max-w-prose">{children}</div>
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return <ul className="grid list-disc gap-2 pl-5 marker:text-ink-3">{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}
