"use client";

import { useState } from "react";
import { Alert, Button, Dialog, Input, Select, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { StudentRow } from "@/lib/types";
import { toApiError, useSession } from "@/lib/hooks/session";
import { useSections, useStudentLabel } from "@/lib/hooks/teacher";

type Task = "pin" | "rename" | "move" | "remove";

function randomPin(): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return String(n % 1_000_000).padStart(6, "0");
}

/** Everything a teacher can change about one student. Render with key={student.id}. */
export function ManageStudentDialog({ student, onClose, onChanged, onRemoved }: {
  student: StudentRow; onClose: () => void; onChanged: () => void; onRemoved: () => void;
}) {
  const { hidden, label } = useStudentLabel();
  const { expire } = useSession();
  const sections = useSections();
  const toast = useToast();
  const [pin, setPin] = useState("");
  const [pinSaved, setPinSaved] = useState(false);
  const [name, setName] = useState(student.name);
  const [sectionId, setSectionId] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<Task | null>(null);
  const [error, setError] = useState<{ task: Task; message: string } | null>(null);
  const who = label(student);
  const others = sections.data?.filter((s) => s.id !== student.sectionId && !s.archived) ?? [];

  const run = async (task: Task, work: () => Promise<void>, done: () => void) => {
    setBusy(task);
    setError(null);
    try {
      await work();
      done();
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      setError({ task, message: err.message });
    } finally {
      setBusy(null);
    }
  };
  const errorFor = (task: Task) => (error?.task === task ? error.message : undefined);

  const savePin = () => {
    if (!/^\d{6}$/.test(pin)) return setError({ task: "pin", message: "Enter 6 numbers, or make a random PIN." });
    void run("pin", () => api.updateStudent(student.id, { pin }), () => setPinSaved(true));
  };
  const rename = () => {
    if (!name.trim()) return setError({ task: "rename", message: "Enter a name." });
    void run("rename", () => api.updateStudent(student.id, { name: name.trim() }), () => { toast({ tone: "good", title: "Name changed" }); onChanged(); });
  };
  const move = () => {
    const to = others.find((s) => s.id === sectionId);
    if (!to) return setError({ task: "move", message: "Choose a section." });
    void run("move", () => api.updateStudent(student.id, { sectionId: to.id }), () => { toast({ tone: "good", title: `Moved to ${to.name}` }); sections.reload(); onChanged(); onClose(); });
  };
  const remove = () => void run("remove", () => api.deleteStudent(student.id), () => { toast({ tone: "good", title: "Student removed" }); sections.reload(); onRemoved(); });

  return (
    <Dialog open onClose={onClose} title={`Manage ${who}`} size="md">
      <div className="divide-y divide-line [&>section]:py-5 [&>section:first-child]:pt-1">
        <section aria-labelledby="task-pin">
          <h3 id="task-pin" className="mb-3 font-display text-lg font-semibold text-ink">Reset PIN</h3>
          {pinSaved ? (
            <Alert tone="good" title="New PIN saved">
              Tell {who} the new PIN: <b className="font-num text-lg font-semibold text-ink">{pin}</b>. You won&apos;t be able to see it again.
            </Alert>
          ) : (
            <div className="flex flex-wrap items-start gap-3">
              <Input
                label="New 6-digit PIN" inputMode="numeric" autoComplete="off" value={pin} maxLength={6} className="w-48" error={errorFor("pin")}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div className="flex gap-2 sm:pt-7.5">
                <Button variant="secondary" onClick={() => setPin(randomPin())}>Make one</Button>
                <Button variant="secondary" loading={busy === "pin"} onClick={savePin}>Reset PIN</Button>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="task-rename">
          <h3 id="task-rename" className="mb-3 font-display text-lg font-semibold text-ink">Change name</h3>
          {hidden ? <p className="text-ink-2">Names are hidden right now. Show names at the top of the page to change this one.</p> : (
            <div className="flex flex-wrap items-start gap-3">
              <Input label="Name" hint="The student signs in with this name." value={name} maxLength={60} autoComplete="off" className="min-w-56 flex-1" error={errorFor("rename")} onChange={(e) => setName(e.target.value)} />
              <div className="sm:pt-7.5"><Button variant="secondary" loading={busy === "rename"} onClick={rename}>Change name</Button></div>
            </div>
          )}
        </section>

        <section aria-labelledby="task-move">
          <h3 id="task-move" className="mb-3 font-display text-lg font-semibold text-ink">Move to another section</h3>
          {others.length === 0 ? <p className="text-ink-2">You don&apos;t have another open section.</p> : (
            <>
              <div className="flex flex-wrap items-start gap-3">
                <Select
                  label="Section" hint="Their account and trades go with them. They'll sign in with the new section's code." className="min-w-56 flex-1" value={sectionId} onChange={(e) => setSectionId(e.target.value)}
                  options={[{ value: "", label: "Choose a section" }, ...others.map((s) => ({ value: s.id, label: s.name }))]}
                />
                <div className="sm:pt-7.5"><Button variant="secondary" loading={busy === "move"} onClick={move}>Move student</Button></div>
              </div>
              {errorFor("move") && <p role="alert" className="mt-2 text-sm text-loss">{errorFor("move")}</p>}
            </>
          )}
        </section>

        <section aria-labelledby="task-remove">
          <h3 id="task-remove" className="mb-1 font-display text-lg font-semibold text-ink">Remove student</h3>
          <p className="mb-3 text-ink-2">This erases the student&apos;s name, account and trades for good. Export the record first if you need to keep it.</p>
          <div className="flex flex-wrap items-start gap-3">
            <Input label={`Type ${student.alias} to confirm`} value={typed} autoComplete="off" className="min-w-56 flex-1" error={errorFor("remove")} onChange={(e) => setTyped(e.target.value)} />
            <div className="sm:pt-7.5"><Button variant="danger" loading={busy === "remove"} disabled={typed.trim().toLowerCase() !== student.alias.toLowerCase()} onClick={remove}>Remove student</Button></div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
