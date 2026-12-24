"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Link2, Presentation, X } from "lucide-react";
import { Alert, BellMark, Button, Dialog, Input } from "@/components/ui";
import { api } from "@/lib/api";
import type { Section } from "@/lib/types";
import { toApiError, useSession } from "@/lib/hooks/session";
import { useSections } from "@/lib/hooks/teacher";
import { useCopy } from "@/lib/hooks/use-copy";
import { plural } from "@/components/shared/text";

const joinLink = (code: string) => `${window.location.origin}/join?code=${encodeURIComponent(code)}`;

export function SectionForm({ onCreated, submitLabel = "Create section" }: { onCreated: (s: Section) => void; submitLabel?: string }) {
  const sections = useSections();
  const { expire } = useSession();
  const [name, setName] = useState("");
  const [period, setPeriod] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: "name" | "period" | "form"; message: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  const submit = async () => {
    if (!name.trim()) {
      setError({ field: "name", message: "Enter a name for the section." });
      nameInput.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const section = await api.createSection({ name: name.trim(), period: period.trim() || null });
      sections.setData((list) => [...list, section]);
      sections.reload();
      onCreated(section);
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      setError({ field: err.field === "name" || err.field === "period" ? err.field : "form", message: err.message });
      setBusy(false);
    }
  };

  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Input
        ref={nameInput} label="Section name" placeholder="Algebra 1, Period 3" value={name} maxLength={60} autoComplete="off"
        hint="Students see this when they join." onChange={(e) => setName(e.target.value)} error={error?.field === "name" ? error.message : undefined}
      />
      <Input
        label="Period (optional)" placeholder="3" value={period} maxLength={20} autoComplete="off"
        onChange={(e) => setPeriod(e.target.value)} error={error?.field === "period" ? error.message : undefined}
      />
      {error?.field === "form" && <Alert tone="danger">{error.message}</Alert>}
      <div><Button type="submit" loading={busy}>{submitLabel}</Button></div>
    </form>
  );
}

export function CreateSectionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [created, setCreated] = useState<Section | null>(null);
  const close = () => { setCreated(null); onClose(); };
  return (
    <Dialog
      open={open} onClose={close} size="md" title={created ? `${created.name} is ready` : "New section"}
      description={created ? "Give students this code to join." : "Each section has its own join code, students and settings."}
      footer={created ? <Button onClick={() => { const { id } = created; close(); router.push(`/teacher/sections/${id}`); }}>Go to section</Button> : undefined}
    >
      {created ? <JoinPanel section={created} /> : <SectionForm onCreated={setCreated} />}
    </Dialog>
  );
}

/** The join code, big enough to read across a desk, with the ways to share it. Pass `onProject` when this panel can go away
 *  while the code is on the projector, and show `ProjectView` from somewhere that stays. */
export function JoinPanel({ section, onProject }: { section: Section; onProject?: () => void }) {
  const copy = useCopy();
  const [projecting, setProjecting] = useState(false);
  return (
    <div>
      {!section.joinOpen && <div className="mb-4"><Alert tone="warning">Joining is turned off. New students can&apos;t use this code until you turn it on in Settings.</Alert></div>}
      <p className="text-ink-2">Join code</p>
      <p className="select-all break-all font-num text-6xl font-bold tracking-wider text-ink sm:text-7xl">{section.joinCode}</p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button className="max-sm:col-span-2" icon={<Presentation size={18} aria-hidden />} onClick={onProject ?? (() => setProjecting(true))}>Project this</Button>
        <Button variant="secondary" icon={<Copy size={18} aria-hidden />} onClick={() => copy(section.joinCode, "Join code")}>Copy code</Button>
        <Button variant="secondary" icon={<Link2 size={18} aria-hidden />} onClick={() => copy(joinLink(section.joinCode), "Join link")}>Copy link</Button>
      </div>
      {projecting && <ProjectView section={section} onClose={() => setProjecting(false)} />}
    </div>
  );
}

/** Fills the screen for a projector. The count updates as students join; no names appear. */
export function ProjectView({ section, onClose }: { section: Section; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sections = useSections();
  const { reload } = sections;
  const live = sections.data?.find((s) => s.id === section.id) ?? section;

  useEffect(() => {
    let active = true;
    const show = () => {
      const el = dialog.current;
      if (active && el && !el.open) el.showModal();
    };
    // A <dialog> can't be the fullscreen element, so the page goes full screen first and the dialog
    // opens on top. If the browser says no, it still fills the window.
    Promise.resolve(document.documentElement.requestFullscreen?.()).then(show, show);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") reload(); }, 8_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [reload]);

  return (
    <dialog
      ref={dialog} onClose={onClose} aria-labelledby="project-title"
      className="m-0 h-dvh max-h-none w-screen max-w-none on-board p-0 text-ink"
    >
      <div className="flex h-full flex-col p-[4vmin]">
        <div className="flex items-start justify-between gap-6">
          <h2 id="project-title" className="flex items-center gap-[0.5em] font-display text-[max(1.5rem,4.5vmin)] font-bold leading-tight"><BellMark className="size-[1.4em] shrink-0" />Join {live.name}</h2>
          <Button variant="secondary" icon={<X size={18} aria-hidden />} onClick={() => dialog.current?.close()}>Close</Button>
        </div>
        <div className="flex flex-1 flex-col justify-center">
          <p className="text-[max(1.25rem,5vmin)] text-ink-2">1. Go to <b className="font-semibold text-ink">{window.location.host}/join</b></p>
          <p className="mt-[2vmin] text-[max(1.25rem,5vmin)] text-ink-2">2. Enter this code</p>
          <p className="whitespace-nowrap font-num mt-[3vmin] text-[min(20vw,42vh)] font-bold leading-none tracking-wide text-ink">{live.joinCode}</p>
        </div>
        <p role="status" className="border-t border-line pt-[2.5vmin] font-num text-[max(1.25rem,4vmin)] text-ink">{plural(live.studentCount, "student")} joined</p>
      </div>
    </dialog>
  );
}
