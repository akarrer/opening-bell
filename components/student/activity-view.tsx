"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Delta, EmptyState, LinkButton, Segmented, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import { toApiError, useSession } from "@/lib/hooks/session";
import { usePortfolio } from "@/lib/hooks/student";
import { useResource } from "@/lib/hooks/use-resource";
import { ResourceView } from "@/components/shared/feedback";
import { PageHeader, useAnnounce } from "@/components/shared/shell";
import { OrderList, orderTitle } from "@/components/shared/portfolio-parts";
import { plural } from "@/components/shared/text";

type Filter = "all" | "pending" | "filled" | "cancelled";
const matches = (o: Order, f: Filter) => f === "all" || o.status === f || (f === "cancelled" && o.status === "rejected");
const NONE: Record<Filter, string> = {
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

  const cancel = async (order: Order) => {
    try {
      const updated = await api.cancelOrder(order.id);
      orders.setData((list) => list.map((o) => (o.id === updated.id ? updated : o)));
      announce("Order cancelled.");
      toast({ tone: "good", title: "Order cancelled", body: orderTitle(order) });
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
      <PageHeader title="Activity" description="Every order you've placed, and why you placed it." />
      <ResourceView resource={orders} what="your orders">
        {(all) => {
          if (!all.length) {
            return <EmptyState title="No orders yet" body="When you buy or sell something, it shows up here with your reason." action={<LinkButton href="/trade">Find something to trade</LinkButton>} />;
          }
          const sells = all.filter((o) => o.status === "filled" && o.realizedCents !== null);
          const realized = sells.reduce((sum, o) => sum + (o.realizedCents ?? 0), 0);
          const count = (f: Filter) => all.filter((o) => matches(o, f)).length;
          const list = all.filter((o) => matches(o, filter));
          return (
            <div className="max-w-4xl">
              {sells.length > 0 && (
                <p className="mb-5 flex flex-wrap items-baseline gap-x-2 text-ink-2">
                  From {plural(sells.length, "sale")}, your gain or loss adds up to <Delta value={realized} format="cents" />
                </p>
              )}
              <div className="mb-4 overflow-x-auto">
                <Segmented<Filter>
                  label="Which orders to show" value={filter} onChange={setFilter}
                  options={[
                    { value: "all", label: "All" },
                    { value: "pending", label: `Waiting (${count("pending")})` },
                    { value: "filled", label: "Filled" },
                    { value: "cancelled", label: "Cancelled" },
                  ]}
                />
              </div>
              <Card>{list.length ? <OrderList orders={list} onCancel={cancel} linkAssets /> : <EmptyState title={NONE[filter]} />}</Card>
            </div>
          );
        }}
      </ResourceView>
    </>
  );
}
