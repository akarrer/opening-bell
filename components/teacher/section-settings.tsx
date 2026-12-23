"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Dialog, Input, KindIcon, Switch, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { ASSET_CLASSES, type AssetClass, type Section, type SectionInput } from "@/lib/types";
import { toApiError, useSession } from "@/lib/hooks/session";
import { useSections } from "@/lib/hooks/teacher";
import { plural } from "@/components/shared/text";
import { dateShort, marketDay } from "@/lib/format";

const ASSET_SWITCH: Record<AssetClass, { label: string; description: string }> = {
  stock: { label: "Stocks", description: "Single companies" },
  etf: { label: "ETFs", description: "Baskets that trade all day" },
  fund: { label: "Mutual funds", description: "Baskets with one price a day" },
  crypto: { label: "Crypto", description: "Trades all the time, with big swings" },
};

export function SectionSettings({ section }: { section: Section }) {
  const router = useRouter();
  const sections = useSections();
  const { expire } = useSession();
  const toast = useToast();
  const [name, setName] = useState(section.name);
  const [period, setPeriod] = useState(section.period ?? "");
  const [nameError, setNameError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<"code" | "delete" | "archive" | null>(null);
  const [typed, setTyped] = useState("");
  const firstDay = marketDay(section.createdAt), today = marketDay(new Date().toISOString());
  const [lastDay, setLastDay] = useState(section.endsOn ?? today);
  const dayError = !/^2\d{3}-/.test(lastDay) ? "Pick the last day." : lastDay > today ? "That day hasn't happened yet." : lastDay < firstDay ? `The section was made ${dateShort(firstDay)}.` : undefined;
  const [dialogError, setDialogError] = useState<string | null>(null);

  const replace = (next: Section) => sections.setData((list) => list.map((s) => (s.id === next.id ? next : s)));
  const closeDialog = () => { setAsking(null); setTyped(""); setDialogError(null); };

  const save = async (input: SectionInput, done: string) => {
    setSaving(true);
    try {
      replace(await api.updateSection(section.id, input));
      toast({ tone: "good", title: done });
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      if (err.field === "name") setNameError(err.message);
      else toast({ tone: "danger", title: "That change wasn't saved", body: err.message });
    } finally {
      setSaving(false);
    }
  };
  const runInDialog = async (work: () => Promise<void>) => {
    setSaving(true);
    setDialogError(null);
    try {
      await work();
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      setDialogError(err.message);
    } finally {
      setSaving(false);
    }
  };
  const toggleAsset = (asset: AssetClass, on: boolean) => {
    const next = ASSET_CLASSES.filter((a) => (a === asset ? on : section.allowedAssets.includes(a)));
    if (!next.length) return toast({ tone: "info", title: "Keep at least one on", body: "To stop all trading, turn off trading instead." });
    void save({ allowedAssets: next }, `${ASSET_SWITCH[asset].label} turned ${on ? "on" : "off"}`);
  };

  return (
    <div className="grid max-w-4xl gap-gap">
      <Card title="Name and period">
        <form noValidate className="grid grid-cols-[1fr_auto] items-start gap-4 sm:grid-cols-[1fr_7rem_auto]" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setNameError("Enter a name for the section.");
          setNameError(undefined);
          void save({ name: name.trim(), period: period.trim() || null }, "Section saved");
        }}>
          <Input label="Section name" value={name} maxLength={60} autoComplete="off" error={nameError} onChange={(e) => setName(e.target.value)} className="max-sm:col-span-2" />
          <Input label="Period" value={period} maxLength={20} autoComplete="off" onChange={(e) => setPeriod(e.target.value)} />
          <div className="pt-7.5"><Button type="submit" variant="secondary" loading={saving}>Save</Button></div>
        </form>
      </Card>

      <Card title="Trading" description="Changes here save right away.">
        <div className="divide-y divide-line">
          <Switch label="Trading is open" description="Turn this off to pause all new orders." checked={section.tradingOpen} disabled={saving} onChange={(v) => save({ tradingOpen: v }, v ? "Trading is open" : "Trading is paused")} />
          <Switch label="Require a reason for every trade" description="When this is off, students can still add one if they want to." checked={section.requireReason} disabled={saving} onChange={(v) => save({ requireReason: v }, v ? "Students must give a reason" : "Reasons are optional")} />
          <Switch label="Show class ranks" description="Students see everyone's gain by nickname, never by name." checked={section.showLeaderboard} disabled={saving} onChange={(v) => save({ showLeaderboard: v }, v ? "Ranks are showing" : "Ranks are hidden")} />
          <Switch label="Share class data on the Math page" description="Students see how classmates invest, as lettered points. No names, nicknames or returns." checked={section.shareMath} disabled={saving} onChange={(v) => save({ shareMath: v }, v ? "Class data is shared" : "Class data is hidden")} />
        </div>
        <h3 className="mb-1 mt-6 font-semibold text-ink">What students can buy</h3>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {ASSET_CLASSES.map((a) => <Switch key={a} {...ASSET_SWITCH[a]} icon={<KindIcon assetClass={a} />} checked={section.allowedAssets.includes(a)} disabled={saving} onChange={(v) => toggleAsset(a, v)} />)}
        </div>
      </Card>

      <Card title="Joining">
        <Switch label="New students can join" description="Students who already joined can always sign in." checked={section.joinOpen} disabled={saving} onChange={(v) => save({ joinOpen: v }, v ? "Joining is on" : "Joining is off")} />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <p className="text-ink-2">Current code <b className="font-num text-lg font-semibold text-ink">{section.joinCode}</b></p>
          <Button variant="secondary" onClick={() => setAsking("code")}>Get a new code</Button>
        </div>
      </Card>

      <Card title="Close this section">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md text-ink-2">{section.archived ? `This section is archived. Its results are final as of ${section.endsOn ? dateShort(section.endsOn) : "the day it closed"}.` : "Archive it when the unit ends. Its results stop changing, records are kept, and you can bring it back."}</p>
          <div className="flex flex-wrap gap-2">
            {section.archived && <Button variant="secondary" onClick={() => { setLastDay(section.endsOn ?? today); setAsking("archive"); }}>Change last day</Button>}
            <Button variant="secondary" loading={saving} onClick={() => (section.archived ? save({ archived: false }, "Section is back") : setAsking("archive"))}>{section.archived ? "Bring back section" : "Archive section"}</Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <p className="max-w-md text-ink-2">Delete it to erase the section and every student record in it. You can&apos;t undo this.</p>
          <Button variant="danger" onClick={() => setAsking("delete")}>Delete section</Button>
        </div>
      </Card>

      <Dialog
        open={asking === "code"} onClose={closeDialog} size="sm" title="Get a new join code?"
        description="The old code stops working right away. Students who are signed in stay signed in, but they'll need the new code next time."
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>Keep this code</Button>
            <Button loading={saving} onClick={() => runInDialog(async () => {
              const next = await api.rotateCode(section.id);
              replace(next);
              closeDialog();
              toast({ tone: "good", title: "New code is ready", body: next.joinCode });
            })}>Get new code</Button>
          </>
        }
      >
        {dialogError && <Alert tone="danger">{dialogError}</Alert>}
      </Dialog>

      <Dialog
        open={asking === "archive"} onClose={closeDialog} size="sm" title={section.archived ? "Change the last day?" : `Archive ${section.name}?`}
        description="Results stay as they were at the end of the last day. Trades after it don't count. Students can still sign in and look."
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>Cancel</Button>
            <Button loading={saving} disabled={dayError !== undefined} onClick={() => runInDialog(async () => {
              const next = await api.updateSection(section.id, { archived: true, endsOn: lastDay });
              replace(next);
              closeDialog();
              toast({ tone: "good", title: section.archived ? "Last day changed" : "Section archived" });
            })}>{section.archived ? "Save last day" : "Archive section"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Input type="date" label="Last day" className="w-44" min={firstDay} max={today} value={lastDay} error={dayError} onChange={(e) => setLastDay(e.target.value)} />
          {dialogError && <Alert tone="danger">{dialogError}</Alert>}
        </div>
      </Dialog>

      <Dialog
        open={asking === "delete"} onClose={closeDialog} size="sm" title={`Delete ${section.name}?`}
        description={`This erases ${plural(section.studentCount, "student record")}, with every account and trade. You can't undo this.`}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>Keep section</Button>
            <Button variant="danger" loading={saving} disabled={typed.trim() !== section.name.trim()} onClick={() => runInDialog(async () => {
              await api.deleteSection(section.id);
              router.replace("/teacher");
              sections.setData((list) => list.filter((s) => s.id !== section.id));
              toast({ tone: "good", title: "Section deleted" });
            })}>Delete section</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <p className="text-ink-2">Need to keep the results? Close this and use Export on the Students tab first.</p>
          <Input label={`Type "${section.name}" to confirm`} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          {dialogError && <Alert tone="danger">{dialogError}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}
