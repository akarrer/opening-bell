"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Delta, EmptyState, Facts, LinkButton, Segmented, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import { money } from "@/lib/format";
import { toApiError, useSession } from "@/lib/hooks/session";
import { usePortfolio } from "@/lib/hooks/student";
import { useResource } from "@/lib/hooks/use-resource";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { ListSkeleton, ResourceView } from "@/components/shared/feedback";
import { PageHeader, useAnnounce } from "@/components/shared/shell";
import { OrderList, orderTitle } from "@/components/shared/portfolio-parts";

type Filter = "all" | "pending" | "filled" | "cancelled";
const matches = (o: Order, f: Filter) => f === "all" || o.status === f || (f === "cancelled" && o.status === "rejected");
const NONE: Record<Filter, Phrase> = {
  all: "No orders yet", pending: "Nothing is waiting", filled: "No filled orders yet", cancelled: "No cancelled orders",
};

export function ActivityView() {
  const wanted = useSearchParams().get("show");
  const [filter, setFilter] = useState<Filter>(wanted === "pending" ? "pending" : "all");
  const orders = useResource("orders", api.orders, { refreshMs: 45_000 });
  const portfolio = usePortfolio();
  const { expire } = useSession();
  const announce = useAnnounce();
  const toast = useToast();
  const { lang, t } = useLang();

  const cancel = async (order: Order) => {
    try {
      const updated = await api.cancelOrder(order.id);
      orders.setData((list) => list.map((o) => (o.id === updated.id ? updated : o)));
      announce(`${t("Order cancelled")}.`);
      toast({ tone: "good", title: t("Order cancelled"), body: orderTitle(order, lang) });
      portfolio.reload();
    } catch (e) {
      const err = toApiError(e);
      if (err.status === 401) return expire();
      orders.reload(); // It may have filled while the dialog was open.
      throw err;
    }
  };

  return (
    <>
      <PageHeader title={t("Activity")} description={t("Every order you've placed, and why you placed it.")} />
      <ResourceView resource={orders} what={t("your orders")} skeleton={<ListSkeleton />}>
        {(all) => {
          if (!all.length) {
            return <Card><EmptyState title={t("No orders yet")} body={t("When you buy or sell something, it shows up here with your reason.")} action={<LinkButton href="/trade">{t("Find something to trade")}</LinkButton>} /></Card>;
          }
          const filled = all.filter((o) => o.status === "filled");
          const spent = (side: Order["side"]) => filled.reduce((sum, o) => sum + (o.side === side ? o.totalCents ?? 0 : 0), 0);
          const reasons = filled.filter((o) => o.reason).length;
          const sells = filled.filter((o) => o.realizedCents !== null);
          const realized = sells.reduce((sum, o) => sum + (o.realizedCents ?? 0), 0);
          const count = (f: Filter) => all.filter((o) => matches(o, f)).length;
          const list = all.filter((o) => matches(o, filter));
          return (
            <div className="grid gap-gap lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
              {filled.length > 0 && (
                <section aria-labelledby="so-far" className="on-board rounded-card p-card shadow-card [border:var(--card-border)] lg:sticky lg:top-20 lg:order-last">
                  <h2 id="so-far" className="font-display text-lg leading-tight font-semibold text-ink">{t("Your trades so far")}</h2>
                  <Facts className="mt-4 lg:!grid lg:grid-cols-2" items={[
                    [t("You bought"), money(spent("buy"))],
                    ...(sells.length ? [[t("You sold"), money(spent("sell"))] as [string, ReactNode]] : []),
                    [t("Trades"), filled.length],
                    ...(sells.length ? [[t("Gain or loss from sales"), <Delta key="r" value={realized} format="cents" size="inherit" />] as [string, ReactNode]] : []),
                  ]} />
                  <p className="mt-4 border-t border-line pt-4 text-sm text-ink-2">{t("You wrote a reason for {n} of {total}.", { n: reasons, total: filled.length })}</p>
                </section>
              )}
              <div className="min-w-0">
              <div className="mb-4 overflow-x-auto">
                <Segmented<Filter>
                  label={t("Which orders to show")} className="max-sm:grid max-sm:grid-cols-2" value={filter} onChange={setFilter}
                  options={[
                    { value: "all", label: t("All|orders") },
                    { value: "pending", label: t("Waiting ({n})", { n: count("pending") }) },
                    { value: "filled", label: t("Filled|many") },
                    { value: "cancelled", label: t("Cancelled|many") },
                  ]}
                />
              </div>
              <Card>{list.length ? <OrderList orders={list} onCancel={cancel} linkAssets /> : <EmptyState title={t(NONE[filter])} />}</Card>
              </div>
            </div>
          );
        }}
      </ResourceView>
    </>
  );
}
