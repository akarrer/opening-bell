"use client";

import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiRequestError } from "@/lib/api";
import type { Session } from "@/lib/types";
import { useTheme } from "@/components/theme";
import { forgetLang, pickedLang, pickedThisVisit, useLang } from "./lang";
import { Button, EmptyState, Spinner } from "@/components/ui";

type Role = Session["role"];
export type StudentSession = Extract<Session, { role: "student" }>;
export type TeacherSession = Extract<Session, { role: "teacher" }>;

interface SessionContextValue {
  session: Session;
  /** Ends the session and wipes everything held in memory. Throws if the server can't be reached. */
  signOut(): Promise<void>;
  /** Call when any request comes back 401. */
  expire(): void;
}

const SessionContext = createContext<SessionContextValue | null>(null);
const SESSION_REFRESH_MS = 60_000;
const signInPath = (role: Role) => (role === "teacher" ? "/login" : "/join");

/**
 * A full page load, not a client navigation: it drops React state and the router cache, so the
 * next person on a shared Chromebook can't reach the last person's data.
 */
export function leaveTo(path: string) {
  window.location.replace(path);
}

export function toApiError(e: unknown): ApiRequestError {
  return e instanceof ApiRequestError ? e : new ApiRequestError(0, "unknown", "Something went wrong. Try again.");
}

export function SessionProvider({ role, children }: { role: Role; children: ReactNode }) {
  const router = useRouter();
  const { hydrate, setPreferences } = useTheme();
  const { lang, show, t, tm } = useLang();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<ApiRequestError | null>(null);
  const [attempt, setAttempt] = useState(0);

  const expire = useCallback(() => leaveTo(`${signInPath(role)}?ended=1`), [role]);

  /** A choice made while signing in wins. After that the account's choice does, on any device. */
  const matchLanguage = (saved: "en" | "es" | null) => {
    const picked = pickedLang();
    if (picked && (pickedThisVisit() || !saved)) setPreferences({ language: picked });
    else if (saved && saved !== lang) show(saved);
  };
  const accept = useEffectEvent((next: Session, first: boolean) => {
    if (next.role !== role) {
      router.replace(next.role === "teacher" ? "/teacher" : "/home");
      return;
    }
    if (first) {
      hydrate(next.preferences);
      if (role === "student") matchLanguage(next.preferences.language);
    }
    setError(null);
    setSession(next);
  });

  useEffect(() => {
    let active = true;
    let loaded = false;
    const load = () => {
      api.me().then(
        (next) => {
          if (!active) return;
          accept(next, !loaded);
          loaded = true;
        },
        (e) => {
          if (!active) return;
          const err = toApiError(e);
          if (err.status === 401) leaveTo(loaded ? `${signInPath(role)}?ended=1` : signInPath(role));
          else if (!loaded) setError(err);
        },
      );
    };
    load();
    // Class settings (trading paused, allowed assets) can change during a lesson.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, SESSION_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [role, attempt]);

  useEffect(() => {
    // The back button can restore a signed-out page from memory. Load it fresh instead.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch (e) {
      if (toApiError(e).status !== 401) throw e;
    }
    setSession(null);
    forgetLang();
    leaveTo("/");
  }, []);

  const value = useMemo(() => (session ? { session, signOut, expire } : null), [session, signOut, expire]);

  if (value) return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-6">
      {error ? (
        <div role="alert">
          <EmptyState
            title={t("We couldn't load your account")}
            body={tm(error.message)}
            action={<Button onClick={() => { setError(null); setAttempt((n) => n + 1); }}>{t("Try again")}</Button>}
          />
        </div>
      ) : (
        <p role="status" className="flex items-center gap-3 text-ink-2"><Spinner /> {t("Loading your account")}</p>
      )}
    </main>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession needs a SessionProvider");
  return ctx;
}

export function useStudentSession(): StudentSession {
  const { session } = useSession();
  if (session.role !== "student") throw new Error("Student session expected");
  return session;
}

export function useTeacherSession(): TeacherSession {
  const { session } = useSession();
  if (session.role !== "teacher") throw new Error("Teacher session expected");
  return session;
}
