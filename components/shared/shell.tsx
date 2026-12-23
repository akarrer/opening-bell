"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button, useToast } from "@/components/ui";
import { useSession } from "@/lib/hooks/session";
import { useLang } from "@/lib/hooks/lang";

const AnnounceContext = createContext<(message: string) => void>(() => {});
/** Reads a message aloud to screen readers without moving focus. */
export const useAnnounce = () => useContext(AnnounceContext);

export function Announcer({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState({ text: "", id: 0 });
  const announce = useCallback((text: string) => setMessage((m) => ({ text, id: m.id + 1 })), []);
  return (
    <AnnounceContext.Provider value={announce}>
      {children}
      <div className="sr-only" role="status" aria-live="polite"><span key={message.id}>{message.text}</span></div>
    </AnnounceContext.Provider>
  );
}

export function SkipLink() {
  const { t } = useLang();
  return (
    <a href="#main" className="sr-only rounded-control bg-accent px-4 py-3 font-medium text-on-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50">
      {t("Skip to main content")}
    </a>
  );
}

/** The page's main landmark. Takes focus after a route change, so keyboard users start at the new page. */
export function Main({ className = "", children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    ref.current?.focus({ preventScroll: true });
  }, [pathname]);
  return <main id="main" ref={ref} tabIndex={-1} className={`outline-none ${className}`}>{children}</main>;
}

/** `beside` keeps one short button on the title's row on a phone, instead of a row of its own. */
export function PageHeader({ title, description, actions, beside = false }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; beside?: boolean }) {
  if (beside) return (
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 max-[18rem]:grid-cols-1">
      <h1 className="font-display text-2xl leading-tight font-bold text-ink sm:text-3xl">{title}</h1>
      {/* With very large text on a phone, the button goes under the words. */}
      <div className="max-[18rem]:order-last max-[18rem]:mt-2 sm:row-span-2">{actions}</div>
      <div className="text-ink-2 min-[18rem]:max-sm:col-span-2">{description}</div>
    </header>
  );
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-display text-2xl leading-tight font-bold text-ink sm:text-3xl">{title}</h1>
        {description && <div className="mt-1 max-w-prose text-pretty text-ink-2">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SignOutButton({ className }: { className?: string }) {
  const { signOut } = useSession();
  const { t } = useLang();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary" className={className} loading={busy} icon={<LogOut size={18} aria-hidden />}
      onClick={async () => {
        setBusy(true);
        try {
          await signOut();
        } catch {
          setBusy(false);
          toast({ tone: "danger", title: t("You're still signed in"), body: t("We couldn't reach Opening Bell. Check your connection and sign out again.") });
        }
      }}
    >
      {t("Sign out")}
    </Button>
  );
}
