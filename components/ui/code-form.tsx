"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useLang } from "@/lib/hooks/lang";
import { CODE_LENGTH, CodeInput } from "./code-input";

/** Landing page entry. It is a plain GET form, so it still works before scripts load. */
export function CodeForm() {
  const { t } = useLang();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pressed, setPressed] = useState(false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (code.length < CODE_LENGTH) {
      setPressed(true);
      e.currentTarget.querySelector("input")?.focus();
      return;
    }
    router.push(`/join?code=${encodeURIComponent(code)}`);
  };
  const error = !pressed ? undefined : code
    ? t("A class code has {length} letters and numbers. You have {n} so far.", { length: CODE_LENGTH, n: code.length })
    : t("Type the class code from your teacher.");
  return (
    <form action="/join" method="get" onSubmit={submit} noValidate className="flex max-w-sm flex-col gap-5">
      <CodeInput label={t("Type your class code")} hint={t("Your teacher will give it to you.")} value={code} error={error} onChange={(c) => { setCode(c); setPressed(false); }} />
      <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control border border-board-ink bg-board-ink px-6 font-semibold text-board hover:bg-transparent hover:text-board-ink focus-visible:outline-board-ink">
        {t("Join class")}<ArrowRight className="size-5" aria-hidden="true" />
      </button>
    </form>
  );
}
