"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Card, Dialog, Input, Switch, Table, type Column } from "@/components/ui";
import { AppearancePicker, useTheme } from "@/components/theme";
import { api } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";
import { dateTime } from "@/lib/format";
import { leaveTo, toApiError } from "@/lib/hooks/session";
import { useResource } from "@/lib/hooks/use-resource";
import { ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";

const COLUMNS: Column<AuditEntry>[] = [
  { key: "at", header: "When", sortValue: (a) => Date.parse(a.at), render: (a) => <span className="whitespace-nowrap">{dateTime(a.at)}</span> },
  { key: "action", header: "What happened", sortValue: (a) => a.action, render: (a) => <><span className="block font-medium text-ink">{words(a.action)}</span><span className="block text-sm text-ink-2 @table-sm:hidden">{a.detail}</span></> },
  { key: "detail", header: "Details", hideBelow: "sm", render: (a) => <span className="text-ink-2">{a.detail}</span> },
];
const ACTIONS: Record<string, string> = {
  "student.view": "Opened a student record", "student.rename": "Changed a student's name", "student.pin_reset": "Reset a PIN", "student.move": "Moved a student",
  "student.delete": "Deleted a student", "student.export": "Downloaded a student record", "section.delete": "Deleted a section", "export.identified": "Downloaded names",
};
function words(action: string): string {
  if (ACTIONS[action]) return ACTIONS[action];
  const text = action.replace(/[._-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function SettingsView() {
  const { preferences, setPreferences } = useTheme();
  const audit = useResource("audit", api.audit);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-5xl gap-gap">
        <Card title="Appearance"><AppearancePicker /></Card>
        <Card title="Projecting">
          <Switch
            label="Hide student names" description="Shows nicknames everywhere, so you can project your screen. There's a button for this at the top of every page."
            checked={preferences.hideNames} onChange={(hideNames) => setPreferences({ hideNames })}
          />
        </Card>
        <Card title="Activity log" description="Each time you open, change, export with names or delete a student record." padded={false}>
          <ResourceView resource={audit} what="your activity log" skeleton={<div className="p-card text-ink-2">Loading</div>}>
            {(rows) => (
              <div className="max-h-128 overflow-y-auto" tabIndex={0} role="region" aria-label="Activity log">
                <Table columns={COLUMNS} rows={rows} rowKey={(a) => a.id} caption="Activity log" initialSort={{ key: "at", dir: "desc" }} empty="Nothing has been logged yet." />
              </div>
            )}
          </ResourceView>
        </Card>
        <DeleteAccount />
      </div>
    </>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const close = () => { setOpen(false); setPassword(""); setError(undefined); };
  const remove = async () => {
    if (!password) return setError("Enter your password.");
    setBusy(true);
    setError(undefined);
    try {
      await api.deleteTeacherAccount(password);
      leaveTo("/");
    } catch (e) {
      setError(toApiError(e).message);
      setBusy(false);
    }
  };
  return (
    <Card title="Delete your account">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-ink-2">
          This erases your account, every section and every student record. Export anything you need to keep first. <Link href="/privacy" className="text-accent underline">What we store</Link>
        </p>
        <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
      </div>
      <Dialog
        open={open} onClose={close} size="sm" title="Delete your account?" description="All your sections and student records are erased. You can't undo this."
        footer={<><Button variant="secondary" onClick={close}>Keep account</Button><Button variant="danger" loading={busy} onClick={remove}>Delete account</Button></>}
      >
        <form onSubmit={(e) => { e.preventDefault(); void remove(); }} className="grid gap-4">
          <Input label="Your password" type="password" autoComplete="current-password" value={password} error={error} onChange={(e) => setPassword(e.target.value)} />
          <Alert tone="warning">Students will lose their accounts too.</Alert>
        </form>
      </Dialog>
    </Card>
  );
}
