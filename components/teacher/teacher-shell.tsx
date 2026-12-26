"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Eye, EyeOff, LayoutDashboard, Menu, Plus, Settings } from "lucide-react";
import { Button, Dialog, Logo, Skeleton } from "@/components/ui";
import { useTheme } from "@/components/theme";
import type { Section } from "@/lib/types";
import { useTeacherSession } from "@/lib/hooks/session";
import { SectionsProvider, useSections } from "@/lib/hooks/teacher";
import { Announcer, Main, SignOutButton, SkipLink, useAnnounce } from "@/components/shared/shell";
import { CreateSectionDialog } from "./join-code";

export function TeacherShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const newSection = () => { setMenuOpen(false); setCreating(true); };
  return (
    <Announcer>
      <SectionsProvider>
        <div className="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <SkipLink />
          <aside className="sticky top-0 hidden on-board h-dvh flex-col border-r border-line p-4 lg:flex print:hidden">
            <Link href="/teacher" aria-label="Opening Bell, all sections" className="mb-6 px-2 pt-1"><Logo /></Link>
            <Nav onNew={newSection} tools={<HideNamesToggle className="mb-2 w-full" />} />
          </aside>
          <div className="min-w-0">
            <header className="sticky print:hidden low:static top-0 z-20 flex h-14 items-center on-board gap-2 border-b border-line px-4 md:px-6 lg:hidden">
              <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" className="flex min-h-11 items-center gap-2 rounded-control pr-3 font-medium hover:bg-sunken">
                <Menu size={20} aria-hidden /> Menu
              </button>
              <Link href="/teacher" aria-label="Opening Bell, all sections" className="flex items-center max-sm:hidden"><Logo /></Link>
              <div className="ml-auto"><HideNamesToggle /></div>
            </header>
            <Main className="mx-auto w-full max-w-[100rem] px-4 pb-16 pt-6 md:px-6 lg:px-8 lg:pt-8">{children}</Main>
          </div>
        </div>
        <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu" size="sm">
          <Nav onNew={newSection} onNavigate={() => setMenuOpen(false)} />
        </Dialog>
        <CreateSectionDialog open={creating} onClose={() => setCreating(false)} />
      </SectionsProvider>
    </Announcer>
  );
}

function HideNamesToggle({ className }: { className?: string }) {
  const { preferences, setPreferences } = useTheme();
  const announce = useAnnounce();
  const hidden = preferences.hideNames;
  return (
    <Button
      size="sm" className={className} variant={hidden ? "primary" : "secondary"} aria-pressed={hidden}
      icon={hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
      onClick={() => {
        setPreferences({ hideNames: !hidden });
        announce(hidden ? "Student names are showing." : "Student names are hidden. Nicknames are showing.");
      }}
    >
      {hidden ? "Names hidden" : "Hide names"}
    </Button>
  );
}

function Nav({ onNew, onNavigate, tools }: { onNew: () => void; onNavigate?: () => void; tools?: ReactNode }) {
  const pathname = usePathname();
  const sections = useSections();
  const session = useTeacherSession();
  const live = sections.data?.filter((s) => !s.archived) ?? [];
  const archived = sections.data?.filter((s) => s.archived) ?? [];
  const item = (href: string, children: ReactNode) => (
    <Link
      href={href} onClick={onNavigate} aria-current={pathname === href ? "page" : undefined}
      className={`flex min-h-10 items-center gap-2.5 rounded-control px-2.5 py-1.5 ${pathname === href ? "bg-accent-soft font-semibold text-ink" : "text-ink-2 hover:bg-sunken hover:text-ink"}`}
    >
      {children}
    </Link>
  );
  const sectionItem = (s: Section) => (
    <li key={s.id}>
      {item(`/teacher/sections/${s.id}`, (
        <>
          <span className="min-w-0 flex-1 truncate">{s.name}</span>
          <span className="font-num text-sm text-ink-2">{s.studentCount}<span className="sr-only"> students</span></span>
        </>
      ))}
    </li>
  );
  return (
    <>
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto">
        {item("/teacher", <><LayoutDashboard size={18} aria-hidden /> All sections</>)}
        <h2 className="mb-1 mt-6 px-2.5 text-sm font-semibold text-ink-2">Your sections</h2>
        {sections.loading && <div className="grid gap-2 px-2.5"><Skeleton className="h-8" /><Skeleton className="h-8" /></div>}
        {sections.error && !sections.data && (
          <p className="px-2.5 text-sm text-ink-2">Sections didn&apos;t load. <button type="button" className="text-accent underline" onClick={sections.reload}>Try again</button></p>
        )}
        <ul className="grid gap-0.5">{live.map(sectionItem)}</ul>
        <button type="button" onClick={onNew} className="mt-1 flex min-h-10 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-accent hover:bg-sunken">
          <Plus size={18} aria-hidden /> New section
        </button>
        {archived.length > 0 && (
          <details className="mt-4">
            <summary className="min-h-10 cursor-pointer px-2.5 py-2 text-sm text-ink-2">Archived ({archived.length})</summary>
            <ul className="grid gap-0.5">{archived.map(sectionItem)}</ul>
          </details>
        )}
      </nav>
      <div className="mt-4 border-t border-line pt-3">
        {tools}
        {item("/teacher/settings", <><Settings size={18} aria-hidden /> Settings</>)}
        <p className="truncate px-2.5 py-2 text-sm text-ink-2">Signed in as {session.name}</p>
        <SignOutButton className="w-full" />
      </div>
    </>
  );
}
