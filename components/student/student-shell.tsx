"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeftRight, ChartScatter, House, ListChecks, Trophy } from "lucide-react";
import { Alert, BellMark, Dialog, Logo, Skeleton } from "@/components/ui";
import { AppearancePicker } from "@/components/theme";
import { Announcer, Main, SignOutButton, SkipLink } from "@/components/shared/shell";
import { useStudentSession } from "@/lib/hooks/session";
import { PortfolioProvider, usePortfolio } from "@/lib/hooks/student";
import { dateShort, money } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { LanguageButton, LanguagePicker } from "@/components/shared/language";

const NAV: { href: string; label: Phrase; icon: typeof House }[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/trade", label: "Trade", icon: ArrowLeftRight },
  { href: "/activity", label: "Activity", icon: ListChecks },
  { href: "/math", label: "Math|menu", icon: ChartScatter },
  { href: "/ranks", label: "Ranks", icon: Trophy },
];
const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function StudentShell({ children }: { children: ReactNode }) {
  return (
    <Announcer>
      <PortfolioProvider>
        <div className="min-h-dvh bg-canvas text-ink">
          <SkipLink />
          <Header />
          <Main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-5 md:px-6 md:pt-8 md:pb-12">
            <PausedNotice />
            {children}
          </Main>
          <BottomNav />
        </div>
      </PortfolioProvider>
    </Announcer>
  );
}

function PausedNotice() {
  const { lang, t } = useLang();
  const { section } = useStudentSession();
  if (section.tradingOpen) return null;
  return (
    <div className="mb-6">
      {section.endedOn
        ? <Alert tone="info">{t("This class ended on {date}. Your final results are saved here.", { date: dateShort(section.endedOn, lang) })}</Alert>
        : <Alert tone="warning" title={t("Trading is paused")}>{t("Your teacher has paused trading for {section}. You can still look around.", { section: section.name })}</Alert>}
    </div>
  );
}

function Header() {
  const { t } = useLang();
  const pathname = usePathname();
  return (
    <header className="sticky print:hidden low:static top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 max-[13rem]:gap-1 max-[13rem]:px-2 md:px-6 xl:gap-6">
        <Link href="/home" aria-label={t("Opening Bell home")} className="shrink-0"><BellMark className="size-9 sm:hidden" /><Logo className="max-sm:hidden" /></Link>
        <nav aria-label={t("Main")} className="hidden h-full min-w-0 md:block">
          <ul className="flex h-full xl:gap-1">
            {NAV.map(({ href, label }) => {
              const current = isCurrent(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href} aria-current={current ? "page" : undefined}
                    className={`flex h-full items-center border-b-2 px-2 font-medium xl:px-3 ${current ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
                  >
                    {t(label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3 xl:gap-4">
          <LanguageButton className="max-lg:hidden" />
          <BuyingPower />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

function BuyingPower() {
  const { t } = useLang();
  const { data, error } = usePortfolio();
  return (
    <div className="text-right leading-tight">
      <div className="text-xs text-ink-2">{t("Cash to spend")}</div>
      <div className="font-num font-semibold text-ink">
        {data ? money(data.buyingPowerCents) : error ? t("Not loaded") : <Skeleton className="mt-1 h-4 w-20" />}
      </div>
    </div>
  );
}

function AccountMenu() {
  const session = useStudentSession();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("Your account, language and colors, {alias}", { alias: session.alias })}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control text-ink hover:bg-sunken xl:px-2"
      >
        <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent" aria-hidden>{session.alias.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
        <span className="hidden max-w-36 truncate text-sm font-medium xl:inline">{session.alias}</span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("Your account")} size="md" footer={<SignOutButton />}>
        <dl className="mb-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-ink-2">{t("Name")}</dt><dd className="text-ink">{session.name}</dd>
          <dt className="text-ink-2">{t("Nickname")}</dt><dd className="text-ink">{session.alias}</dd>
          <dt className="text-ink-2">{t("Class")}</dt><dd className="text-ink">{session.section.name}</dd>
        </dl>
        <p className="mb-6 text-sm text-ink-2">
          {t("Only you and your teacher can see your name. Classmates see your nickname.")}{" "}
          <Link href="/privacy" className="text-accent underline">{t("How your information is kept private")}</Link>
        </p>
        <h3 className="mb-3 font-semibold text-ink">{t("Language")}</h3>
        <div className="mb-6"><LanguagePicker /></div>
        <h3 className="mb-3 font-semibold text-ink">{t("Colors and spacing")}</h3>
        <AppearancePicker />
      </Dialog>
    </>
  );
}

function BottomNav() {
  const { t } = useLang();
  const pathname = usePathname();
  return (
    <nav aria-label={t("Main")} className="fixed print:hidden inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      {/* Longer words get wider places, so none of them touch the edge. With text at double size, the words stop growing so all five still fit. */}
      <ul className="flex">
        {NAV.map(({ href, label, icon: Icon }) => {
          const current = isCurrent(pathname, href);
          return (
            <li key={href} className="flex-auto">
              <Link
                href={href} aria-current={current ? "page" : undefined}
                className={`flex min-h-16 border-t-2 pb-0.5 flex-col items-center justify-center gap-1 low:min-h-11 low:min-[30rem]:flex-row low:min-[30rem]:gap-2 text-xs max-[13rem]:text-[16px] font-medium ${current ? "border-accent text-accent" : "border-transparent text-ink-2"}`}
              >
                <Icon size={22} aria-hidden />{t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
