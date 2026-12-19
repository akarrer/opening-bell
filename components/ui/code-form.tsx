"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { CODE_LENGTH, CodeInput } from "./code-input";

/** Landing page entry. It is a plain GET form, so it still works before scripts load. */
export function CodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (code.length < CODE_LENGTH) {
      setError(code ? `A class code has ${CODE_LENGTH} letters and numbers. You have ${code.length} so far.` : "Type the class code from your teacher.");
      e.currentTarget.querySelector("input")?.focus();
      return;
    }
    router.push(`/join?code=${encodeURIComponent(code)}`);
  };
  return (
    <form action="/join" method="get" onSubmit={submit} noValidate className="flex flex-col items-start gap-5">
      <CodeInput label="Type your class code" hint="Your teacher will give it to you." value={code} error={error} onChange={(c) => { setCode(c); setError(undefined); }} />
      <button type="submit" className="inline-flex min-h-13 items-center gap-2.5 rounded-control border-2 border-board-ink bg-board-ink px-7 text-lg font-bold text-board hover:bg-transparent hover:text-board-ink focus-visible:outline-board-ink">
        Join class<ArrowRight className="size-5" aria-hidden="true" />
      </button>
    </form>
  );
}
