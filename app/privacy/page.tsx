import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy" };

const WHO_SEES: { what: string; who: string }[] = [
  { what: "Your name", who: "You and your teacher" },
  { what: "Your nickname and total gain", who: "Your class, if your teacher turns on ranks" },
  { what: "What you own and your trades", who: "You and your teacher" },
  { what: "The reasons you write", who: "You and your teacher" },
  { what: "Your PIN", who: "No one. Your teacher can reset it but can't look it up." },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-6 text-ink sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-10 flex items-center justify-between gap-4">
          <Link href="/" aria-label="Opening Bell start page"><Logo /></Link>
          <Link href="/" className="inline-flex min-h-11 items-center text-ink-2 underline underline-offset-4">Back to start</Link>
        </header>
        <main className="grid gap-10">
          <div>
            <h1 className="font-display text-4xl font-semibold leading-tight">How we keep student information private</h1>
            <p className="mt-4 max-w-prose text-lg text-ink-2">Opening Bell asks students for a name and a PIN, and nothing else about them.</p>
          </div>

          <Section id="students" title="What we keep about a student">
            <List items={[
              "The name their teacher knows them by",
              "A 6-digit PIN, scrambled so no one can read it",
              "A made-up nickname",
              "Their pretend account: trades, reasons for trades, watchlist, and screen settings",
            ]} />
            <p className="mt-4">We don&apos;t ask students for an email, student ID, birth date, phone number or photo.</p>
          </Section>

          <Section id="who" title="Who can see it">
            <dl className="border-t border-line-strong">
              {WHO_SEES.map(({ what, who }) => (
                <div key={what} className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[1fr_1.2fr]">
                  <dt className="font-semibold">{what}</dt>
                  <dd className="text-ink-2">{who}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4">The school or person who runs this copy of Opening Bell manages its server and database. They&apos;re responsible for who can get into those systems.</p>
          </Section>

          <Section id="safe" title="How we protect it">
            <List items={[
              "Names are encrypted when they're stored. The database alone doesn't show who a student is.",
              "There are no ads and no tracking. The pages don't load code, fonts or pictures from other companies.",
              "Stock prices come through our server. Only symbols and search words go to the price service, never who asked.",
              "Signing out clears the account from the screen, which matters on a shared computer. This device remembers only colors and spacing.",
            ]} />
          </Section>

          <Section id="teachers" title="What teachers can do">
            <List items={[
              "Hide names and show nicknames while projecting",
              "Export a student's record, or a section without names",
              "Fix a student's name, reset a PIN, or move a student",
              "Delete a student, a section, or their whole account. This erases the records from the app.",
              "See a log of exports and changes to records",
            ]} />
            <p className="mt-4">For teachers, we keep a name, an email, a scrambled password and that log.</p>
          </Section>

          <Section id="school" title="The school's part">
            <p>
              In the United States, a law called FERPA protects student records. Opening Bell is built with that law in mind, but no app can follow it alone.
              The school decides whether to approve this app, watches over how it&apos;s used, and sets how long records are kept.
            </p>
          </Section>

          <Section id="ask" title="Want to see, fix or delete a record?">
            <p>Students and families can ask the teacher. The teacher can show the record, correct the name, export a copy or delete it.</p>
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
