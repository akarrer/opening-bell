"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Delta, EmptyState, LinkButton, Segmented, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import { toApiError, useSession } from "@/lib/hooks/session";
import { usePortfolio } from "@/lib/hooks/student";
import { useResource } from "@/lib/hooks/use-resource";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { ResourceView } from "@/components/shared/feedback";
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
  const { lang, t, tx } = useLang();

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
      <ResourceView resource={orders} what={t("your orders")}>
        {(all) => {
          if (!all.length) {
            return <EmptyState title={t("No orders yet")} body={t("When you buy or sell something, it shows up here with your reason.")} action={<LinkButton href="/trade">{t("Find something to trade")}</LinkButton>} />;
          }
          const sells = all.filter((o) => o.status === "filled" && o.realizedCents !== null);
          const realized = sells.reduce((sum, o) => sum + (o.realizedCents ?? 0), 0);
          const count = (f: Filter) => all.filter((o) => matches(o, f)).length;
          const list = all.filter((o) => matches(o, filter));
          return (
            <div className="max-w-4xl">
              {sells.length > 0 && (
                <p className="mb-5 text-ink-2">
                  {tx(sells.length === 1 ? "From {n} sale, your gain or loss adds up to {total}" : "From {n} sales, your gain or loss adds up to {total}",
                    { n: sells.length, total: <Delta value={realized} format="cents" /> })}
                </p>
              )}
              <div className="mb-4 overflow-x-auto">
                <Segmented<Filter>
                  label={t("Which orders to show")} className={lang === "es" ? "max-sm:grid max-sm:grid-cols-2" : undefined} value={filter} onChange={setFilter}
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
          );
        }}
      </ResourceView>
    </>
  );
}
