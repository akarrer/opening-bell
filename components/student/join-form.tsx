"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Alert, Button, Input, LinkButton, Logo, Segmented, Spinner } from "@/components/ui";
import { api, ApiRequestError } from "@/lib/api";
import type { Session } from "@/lib/types";
import { toApiError } from "@/lib/hooks/session";

type Mode = "new" | "returning";
type Field = "code" | "name" | "pin" | "confirm";
type CodeCheck =
  | { code: string; state: "found"; sectionName: string; joinOpen: boolean }
  | { code: string; state: "missing" | "failed"; message: string };

const CODE_LENGTH = 6;
const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
const cleanPin = (v: string) => v.replace(/\D/g, "").slice(0, 6);

export function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const ended = params.get("ended") === "1";
  const [mode, setMode] = useState<Mode>(ended ? "returning" : "new");
  const [code, setCode] = useState(() => cleanCode(params.get("code") ?? ""));
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [check, setCheck] = useState<CodeCheck | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field | "form", string>>>({});
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState<Extract<Session, { role: "student" }> | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const welcome = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (code.length !== CODE_LENGTH) return;
    let active = true;
    api.checkCode(code).then(
      (r) => { if (active) setCheck({ code, state: "found", ...r }); },
      (e: ApiRequestError) => {
        if (!active) return;
        setCheck(e.status === 404
          ? { code, state: "missing", message: "No class has this code. Check it with your teacher." }
          : { code, state: "failed", message: toApiError(e).message });
      },
    );
    return () => { active = false; };
  }, [code]);
  useEffect(() => { if (joined) welcome.current?.focus(); }, [joined]);

  const current = code.length === CODE_LENGTH && check?.code === code ? check : null;
  const checking = code.length === CODE_LENGTH && !current;
  const closed = mode === "new" && current?.state === "found" && !current.joinOpen;

  const fail = (next: typeof errors) => {
    setErrors(next);
    const first = (["code", "name", "pin", "confirm"] as Field[]).find((f) => next[f]);
    if (first) form.current?.querySelector<HTMLInputElement>(`#join-${first}`)?.focus();
  };

  const submit = async () => {
    const next: typeof errors = {};
    if (code.length !== CODE_LENGTH) next.code = "Enter the 6 letters and numbers your teacher gave you.";
    if (!name.trim()) next.name = "Enter your name.";
    if (pin.length !== 6) next.pin = "Your PIN needs 6 numbers.";
    else if (mode === "new" && confirm !== pin) next.confirm = "The two PINs don't match. Type it again.";
    if (Object.keys(next).length) return fail(next);
    setErrors({});
    setBusy(true);
    try {
      const body = { code, name: name.trim(), pin };
      const session = await (mode === "new" ? api.studentJoin(body) : api.studentLogin(body));
      setPin("");
      setConfirm("");
      if (mode === "new" && session.role === "student") setJoined(session);
      else router.replace("/home");
    } catch (e) {
      const err = toApiError(e);
      setTaken(err.code === "name_taken");
      const field = (["code", "name", "pin"] as Field[]).find((f) => f === err.field);
      fail({ [field ?? "form"]: err.message });
    }
    setBusy(false);
  };

  if (joined) {
    return (
      <Frame>
        <h1 ref={welcome} tabIndex={-1} className="font-display text-3xl font-semibold text-ink outline-none">You&apos;re in {joined.section.name}</h1>
        <p className="mt-6 text-ink-2">Classmates will see you as</p>
        <p className="font-display text-2xl font-semibold text-ink">{joined.alias}</p>
        <p className="mt-6 text-ink-2">You start with</p>
        <p className="font-num text-5xl font-semibold text-ink">$10,000</p>
        <p className="mt-2 text-ink-2">It&apos;s pretend money, but the prices are real.</p>
        <div className="mt-8 grid gap-2">
          <LinkButton href="/trade" size="lg">Find your first investment</LinkButton>
          <p className="mt-2 text-sm text-ink-2">Next time, choose &ldquo;I&apos;ve been here before&rdquo; and use the same name and PIN.</p>
        </div>
      </Frame>
    );
  }

  const pinProps = {
    type: "text", inputMode: "numeric" as const, autoComplete: "off", maxLength: 6,
    // Masked text, not a password field, so shared Chromebooks don't offer to save it.
    className: showPin ? "" : "[&_input]:[-webkit-text-security:disc]",
  };
  return (
    <Frame>
      <h1 className="mb-6 font-display text-3xl font-semibold text-ink">{mode === "new" ? "Join your class" : "Welcome back"}</h1>
      {ended && <div className="mb-5"><Alert tone="info">You were signed out. Sign in again to keep going.</Alert></div>}
      <Segmented<Mode>
        label="Have you been here before?" value={mode} onChange={(m) => { setMode(m); setErrors({}); }}
        options={[{ value: "new", label: "I'm new" }, { value: "returning", label: "I've been here before" }]}
      />
      <form ref={form} noValidate className="mt-6 grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div>
          <Input
            id="join-code" label="Class code" value={code} onChange={(e) => { setCode(cleanCode(e.target.value)); setErrors((x) => ({ ...x, code: undefined })); }}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" autoFocus={!code}
            className="[&_input]:font-num [&_input]:text-xl [&_input]:tracking-widest"
            suffix={checking ? <Spinner /> : current?.state === "found" ? <Check className="text-gain" aria-hidden /> : undefined}
            error={errors.code ?? (current && current.state !== "found" ? current.message : undefined)}
          />
          <p role="status" className="mt-1.5 min-h-6 text-ink">
            {current?.state === "found" && <>This is <b className="font-semibold">{current.sectionName}</b>.</>}
          </p>
          {closed && (
            <Alert tone="warning" title="This class isn't taking new students right now">
              Ask your teacher to open it. If you joined before, choose &ldquo;I&apos;ve been here before.&rdquo;
            </Alert>
          )}
        </div>
        <Input
          id="join-name" label="Your name" value={name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: undefined })); }}
          autoComplete="off" spellCheck={false} maxLength={60} error={errors.name}
          hint={mode === "new" ? "Use the name your teacher knows. Only you and your teacher can see it. Classmates see a nickname we make for you." : "Type it the same way you did when you joined."}
        />
        {taken && errors.name && mode === "new" && (
          <Button variant="secondary" onClick={() => { setMode("returning"); setErrors({}); setPin(""); setConfirm(""); form.current?.querySelector<HTMLInputElement>("#join-pin")?.focus(); }}>
            That&apos;s me. Sign me in
          </Button>
        )}
        <Input
          id="join-pin" label={mode === "new" ? "Make a 6-digit PIN" : "Your 6-digit PIN"} value={pin}
          onChange={(e) => { setPin(cleanPin(e.target.value)); setErrors((x) => ({ ...x, pin: undefined })); }} error={errors.pin} {...pinProps}
          hint={mode === "new" ? "Pick one you'll remember. Don't use your birthday or lunch number." : "Forgot it? Your teacher can give you a new one."}
          suffix={<button type="button" onClick={() => setShowPin((v) => !v)} className="min-h-10 px-1 font-medium text-accent" aria-pressed={showPin}>{showPin ? "Hide" : "Show"}<span className="sr-only"> PIN</span></button>}
        />
        {mode === "new" && (
          <Input
            id="join-confirm" label="Type your PIN again" value={confirm}
            onChange={(e) => { setConfirm(cleanPin(e.target.value)); setErrors((x) => ({ ...x, confirm: undefined })); }} error={errors.confirm} {...pinProps}
          />
        )}
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <Button type="submit" size="lg" loading={busy} disabled={closed}>{mode === "new" ? "Join class" : "Sign in"}</Button>
      </form>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-6 text-ink sm:py-10">
      <div className="mx-auto w-full max-w-md">
        <header className="mb-8 flex items-center justify-between gap-4">
          <Link href="/" aria-label="Opening Bell start page"><Logo /></Link>
          <Link href="/login" className="text-sm text-ink-2 underline">I&apos;m a teacher</Link>
        </header>
        <main>{children}</main>
        <footer className="mt-10 text-sm"><Link href="/privacy" className="text-ink-2 underline">How we keep your information private</Link></footer>
      </div>
    </div>
  );
}
