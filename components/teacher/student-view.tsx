"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { Alert, Button, Card, Delta, EmptyState, LinkButton, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import type { StudentDetail } from "@/lib/types";
import { dateTime, money, share, timeAgo } from "@/lib/format";
import { useDownload } from "@/lib/hooks/use-download";
import { useResource } from "@/lib/hooks/use-resource";
import { useStudentLabel } from "@/lib/hooks/teacher";
import { PageSkeleton, ResourceView } from "@/components/shared/feedback";
import { AllocationSummary, HistoryChart, HoldingsTable, OrderList } from "@/components/shared/portfolio-parts";
import { PageHeader } from "@/components/shared/shell";
import { FlagBadges } from "./flags";
import { ManageStudentDialog } from "./manage-student";

const ORDERS_AT_FIRST = 20;

export function StudentView({ id }: { id: string }) {
  const detail = useResource(`student:${id}`, () => api.student(id), { refreshMs: 60_000 });
  if (detail.error?.status === 404) {
    return <EmptyState title="We can't find this student" body="They may have been removed." action={<LinkButton href="/teacher">See all sections</LinkButton>} />;
  }
  return (
    <ResourceView resource={detail} what="this student" skeleton={<PageSkeleton />}>
      {(data) => <StudentPage data={data} onChanged={detail.reload} />}
    </ResourceView>
  );
}

function StudentPage({ data, onChanged }: { data: StudentDetail; onChanged: () => void }) {
  const { student, portfolio, history, orders } = data;
  const router = useRouter();
  const { hidden, label } = useStudentLabel();
  const { download, busyUrl } = useDownload();
  const [managing, setManaging] = useState(false);
  const [allOrders, setAllOrders] = useState(false);
  const sectionHref = `/teacher/sections/${student.sectionId}?tab=students`;
  const exportUrl = api.exportStudentUrl(student.id);
  const reasons = orders.filter((o) => o.reason).length;

  return (
    <>
      <Link href={sectionHref} className="mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft size={16} aria-hidden /> {student.sectionName}</Link>
      <PageHeader
        title={label(student)}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {!hidden && <span>Nickname {student.alias}</span>}
            <span>{student.lastTradeAt ? `Last trade ${timeAgo(student.lastTradeAt)}` : "Hasn't traded yet"}</span>
            <FlagBadges flags={student.flags} />
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon={<Download size={18} aria-hidden />} loading={busyUrl === exportUrl} onClick={() => download(exportUrl, "student-record.json")}>Export record</Button>
            <Button variant="secondary" onClick={() => setManaging(true)}>Manage student</Button>
          </>
        }
      />
      {portfolio.pricesStale && <div className="mb-6"><Alert tone="warning">Prices may be out of date. These are from {dateTime(portfolio.pricesAsOf)}.</Alert></div>}

      <section aria-label="Account value" className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <Stat size="hero" label="Total value" value={money(portfolio.totalCents)} delta={portfolio.gainPct} deltaLabel="since starting with $10,000" />
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          <Fact label="Cash" value={`${money(portfolio.cashCents)} (${share(student.cashPct)})`} />
          <Fact label="Today" value={<Delta value={portfolio.dayChangeCents} format="cents" />} />
          <Fact label="Trades" value={student.tradeCount} />
          <Fact label="Spread-out score" value={student.holdingsCount ? `${Math.round(student.diversification)} of 100` : "None yet"} />
          <Fact label="Biggest drop from a high" value={student.maxDrawdown === null ? "Not ready" : share(Math.abs(student.maxDrawdown))} />
        </dl>
      </section>

      <div className="grid gap-gap">
        <div className="grid items-start gap-gap xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Card title="Account and the S&P 500"><HistoryChart history={history} who="student" /></Card>
          <Card title="Where the money is"><AllocationSummary portfolio={portfolio} /></Card>
        </div>
        <Card title="Holdings" padded={false}><HoldingsTable holdings={portfolio.holdings} empty="This student doesn't own anything right now." /></Card>
        <Card title="Trades and reasons" description={orders.length ? `${reasons} of ${orders.length} orders have a reason.` : undefined}>
          {orders.length === 0 ? <p className="text-ink-2">No orders yet.</p> : (
            <>
              <OrderList orders={allOrders ? orders : orders.slice(0, ORDERS_AT_FIRST)} />
              {orders.length > ORDERS_AT_FIRST && !allOrders && <button type="button" className="mt-4 min-h-10 text-accent underline" onClick={() => setAllOrders(true)}>Show all {orders.length} orders</button>}
            </>
          )}
        </Card>
      </div>
      {managing && (
        <ManageStudentDialog student={student} onClose={() => setManaging(false)} onChanged={onChanged} onRemoved={() => router.replace(sectionHref)} />
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-0.5 font-num text-lg font-medium text-ink">{value}</dd>
    </div>
  );
}
