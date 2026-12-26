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

type LogRow = AuditEntry & { times: number };

/** The same thing done more than once in the same minute takes one row that says how many times. */
function groupLog(rows: AuditEntry[]): LogRow[] {
  const groups = new Map<string, LogRow>();
  for (const row of rows) {
    const key = `${row.at.slice(0, 16)}|${row.detail}`, group = groups.get(key);
    if (group) group.times++; else groups.set(key, { ...row, times: 1 });
  }
  return [...groups.values()];
}

const COLUMNS: Column<LogRow>[] = [
  { key: "at", header: "When", sortValue: (a) => Date.parse(a.at), render: (a) => <span className="whitespace-nowrap">{dateTime(a.at)}</span> },
  { key: "detail", header: "What happened", sortValue: (a) => a.detail, render: (a) => <><span className="text-ink">{a.detail}</span>{a.times > 1 && <span className="text-ink-2">, {a.times} times</span>}</> },
];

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
            label="Hide student names" description="Shows nicknames everywhere, so you can project your screen. Every page has a button for this too."
            checked={preferences.hideNames} onChange={(hideNames) => setPreferences({ hideNames })}
          />
        </Card>
        <Card title="Activity log" description="Each time you open, change, export with names or delete a student record." padded={false}>
          <ResourceView resource={audit} what="your activity log" skeleton={<div className="p-card text-ink-2">Loading</div>}>
            {(rows) => (
              <div className="max-h-128 overflow-y-auto" tabIndex={0} role="region" aria-label="Activity log">
                <Table columns={COLUMNS} rows={groupLog(rows)} rowKey={(a) => a.id} caption="Activity log" initialSort={{ key: "at", dir: "desc" }} empty="Nothing has been logged yet." />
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
