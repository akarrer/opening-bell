"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Alert, Button, Input, Logo, Segmented } from "@/components/ui";
import { api } from "@/lib/api";
import { toApiError } from "@/lib/hooks/session";

type Mode = "signin" | "create";
type Field = "name" | "email" | "password" | "inviteCode";
const FIELDS: Field[] = ["name", "email", "password", "inviteCode"];
const MIN_PASSWORD = 10;

export function LoginForm() {
  const router = useRouter();
  const ended = useSearchParams().get("ended") === "1";
  const [mode, setMode] = useState<Mode>("signin");
  const [values, setValues] = useState<Record<Field, string>>({ name: "", email: "", password: "", inviteCode: "" });
  const [errors, setErrors] = useState<Partial<Record<Field | "form", string>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const creating = mode === "create";

  const bind = (field: Field) => ({
    id: `login-${field}`, name: field, value: values[field], error: errors[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [field]: e.target.value }));
      setErrors((x) => ({ ...x, [field]: undefined }));
    },
  });
  const fail = (next: typeof errors) => {
    setErrors(next);
    const first = FIELDS.find((f) => next[f]);
    if (first) form.current?.querySelector<HTMLInputElement>(`#login-${first}`)?.focus();
  };

  const submit = async () => {
    const email = values.email.trim();
    const next: typeof errors = {};
    if (creating && !values.name.trim()) next.name = "Enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Enter an email address, like name@school.org.";
    if (!values.password) next.password = "Enter your password.";
    else if (creating && values.password.length < MIN_PASSWORD) next.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (Object.keys(next).length) return fail(next);
    setErrors({});
    setBusy(true);
    try {
      if (creating) {
        await api.teacherSignup({ name: values.name.trim(), email, password: values.password, inviteCode: values.inviteCode.trim() || undefined });
      } else {
        await api.teacherLogin({ email, password: values.password });
      }
      router.replace("/teacher");
    } catch (e) {
      const err = toApiError(e);
      fail({ [FIELDS.find((f) => f === err.field) ?? "form"]: err.message });
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas px-4 py-6 text-ink sm:py-10">
      <div className="mx-auto w-full max-w-md">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href="/" aria-label="Opening Bell start page"><Logo /></Link>
          <Link href="/join" className="inline-flex min-h-11 items-center text-ink-2 underline">I&apos;m a student</Link>
        </header>
        <main className="rounded-card bg-surface p-5 shadow-card [border:var(--card-border)] sm:p-8">
          <h1 className="mb-6 font-display text-2xl font-semibold tracking-tight text-ink">{creating ? "Create your teacher account" : "Teacher sign in"}</h1>
          {ended && <div className="mb-5"><Alert tone="info">You were signed out. Sign in again to keep going.</Alert></div>}
          <Segmented<Mode>
            className="w-full" label="Sign in or create an account" value={mode} onChange={(m) => { setMode(m); setErrors({}); }}
            options={[{ value: "signin", label: "Sign in" }, { value: "create", label: "Create account" }]}
          />
          <form ref={form} noValidate className="mt-6 grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            {creating && <Input label="Your name" autoComplete="name" maxLength={60} {...bind("name")} />}
            <Input label="School email" type="email" autoComplete="username" spellCheck={false} {...bind("email")} />
            <Input
              label="Password" type={showPassword ? "text" : "password"} autoComplete={creating ? "new-password" : "current-password"}
              hint={creating ? `At least ${MIN_PASSWORD} characters. A short sentence works well.` : undefined} {...bind("password")}
              suffix={<button type="button" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword} className="min-h-9 px-1 font-medium text-accent">{showPassword ? "Hide" : "Show"}<span className="sr-only"> password</span></button>}
            />
            {creating && <Input label="Invite code (if your school gave you one)" autoComplete="off" spellCheck={false} {...bind("inviteCode")} />}
            {errors.form && <Alert tone="danger">{errors.form}</Alert>}
            <Button type="submit" size="lg" loading={busy}>{creating ? "Create account" : "Sign in"}</Button>
          </form>
          {creating && (
            <p className="mt-6 text-sm text-ink-2">
              Check with your school before you use this with students. <Link href="/privacy" className="text-accent underline">What we store and who can see it</Link>
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
