"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Card, EmptyState, Segmented, Select, Skeleton } from "@/components/ui";
import { ClassData } from "@/components/math/class-data";
import { Fit, percentOf, TwoWayTable } from "@/components/math/data";
import { Functions, optionOf, withFamiliar, type Choosable } from "@/components/math/functions";
import { Ask } from "@/components/math/parts";
import { ResourceView } from "@/components/shared/feedback";
import { PageHeader } from "@/components/shared/shell";
import { plainName } from "@/components/shared/text";
import { api } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { useLang } from "@/lib/hooks/lang";
import { usePortfolio } from "@/lib/hooks/student";
import { useResource } from "@/lib/hooks/use-resource";
import { dailyChanges, MIN_GROUP } from "@/lib/math-lab";
import type { AssetDetail, ClassMath, Portfolio } from "@/lib/types";

/** The student's own copy of the class Math tab. Nothing here is saved or sent anywhere. */
export function MathView() {
  const { t } = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  const portfolio = usePortfolio();
  const unit = query.get("unit") === "6" ? "6" : "5";
  const source = query.get("data") === "class" ? "class" : "market";
  const go = (search: string) => router.replace(`${pathname}${search}`, { scroll: false });
  return (
    <>
      <PageHeader title={t("Math")} description={t("Use real prices and your own account to explore functions and data. Nothing here changes your account.")} />
      <div className="grid grid-cols-1 gap-gap">
        <div className="flex flex-wrap gap-x-6 gap-y-gap">
        <Segmented label={t("Unit")} value={unit} onChange={(u) => go(u === "6" ? "?unit=6" : "")} className="w-full max-w-md lg:w-96"
          options={[{ value: "5", label: t("Unit 5: Functions") }, { value: "6", label: t("Unit 6: Data") }]} />
        {unit === "6" && <Segmented label={t("Data set")} value={source} onChange={(d) => go(d === "class" ? "?unit=6&data=class" : "?unit=6")} className="w-full max-w-md lg:w-96"
          options={[{ value: "market", label: t("Market days") }, { value: "class", label: t("My class") }]} />}
        </div>
        <ResourceView resource={portfolio} what={t("your account")} skeleton={<Skeleton className="h-96" />}>
          {(account) => unit === "5" ? <MyFunctions account={account} /> : source === "market" ? <MarketDays held={heldBy(account)} /> : <MyClass />}
        </ResourceView>
      </div>
    </>
  );
}

const heldBy = (account: Portfolio): Choosable[] => account.holdings.map((h) => ({ symbol: h.symbol, name: plainName(h) }));

function MyFunctions({ account }: { account: Portfolio }) {
  const owned = new Map(account.holdings.map((h) => [h.symbol, { shares: h.quantity, restCents: account.totalCents - h.valueCents }]));
  return <Functions held={heldBy(account)} owned={owned} />;
}

const MARKET = "SPY";

/** Public prices, so this works for every student with no class data at all. */
function MarketDays({ held }: { held: Choosable[] }) {
  const { t } = useLang();
  const choices = withFamiliar(held).filter((c) => c.symbol !== MARKET);
  const [picked, setPicked] = useState(choices[0].symbol);
  const { symbol, name } = choices.find((c) => c.symbol === picked) ?? choices[0];
  const both = useResource(`asset-pair:${symbol}`, (signal) => Promise.all([api.asset(MARKET, "3M", signal), api.asset(symbol, "3M", signal)]), { keepPrevious: true });
  return (
    <>
      <Select label={t("Investment")} className="max-w-sm" value={symbol} onChange={(e) => setPicked(e.target.value)} options={choices.map(optionOf)} />
      <ResourceView resource={both} what={t("these prices")} skeleton={<Skeleton className="h-96" />}>
        {([market, asset]) => <DayByDay key={asset.quote.symbol} market={market} asset={asset} name={choices.find((c) => c.symbol === asset.quote.symbol)?.name ?? name} />}
      </ResourceView>
    </>
  );
}

function DayByDay({ market, asset, name }: { market: AssetDetail; asset: AssetDetail; name: string }) {
  const { lang, t } = useLang();
  const days = useMemo(() => dailyChanges(market.points, asset.points), [market, asset]);
  const title = t("Scatter plot: does this predict that?");
  if (days.length < 5) return <Card title={title}><p className="text-ink-2">{t("There aren't enough days of prices yet. Pick another investment.")}</p></Card>;
  const change = (of: string) => t("{name}, % change", { name: of });
  return (
    <>
      <Card title={title} description={t("Each point is one day. It shows how much the S&P 500 and {name} changed that day.", { name })}>
        <Fit points={days.map((d) => ({ id: d.day, label: dateShort(d.day, lang), x: d.x, y: d.y }))}
          x={{ label: change("S&P 500"), inText: change("S&P 500"), one: t("1 more percentage point on the S&P 500"), many: t("percentage points"), format: percentOf }}
          y={{ label: change(name), inText: change(name), one: t("1 more percentage point on {name}", { name }), many: t("percentage points"), format: percentOf }} />
        <Ask questions={[
          "Pick one point. What happened that day?",
          "Is there an association? Is it positive or negative? Is it linear?",
          "Do you see any clusters or outliers? What could explain them?",
          "Does one cause the other to move, or do they just go together?",
        ]} />
      </Card>
      <TwoWayTable
        items={days} start={["market", "asset"]} heading={t("Days")} count={(n) => t(n === 1 ? "1 day" : "{count} days", { count: n })} extra="How many days are in each group? Would a few more days change your answer?"
        questions={{
          market: { label: t("{name} went up", { name: "S&P 500" }), yes: t("{name} went up", { name: "S&P 500" }), no: t("{name} didn't go up", { name: "S&P 500" }), test: (d) => d.x > 0 },
          asset: { label: t("{name} went up", { name }), yes: t("{name} went up", { name }), no: t("{name} didn't go up", { name }), test: (d) => d.y > 0 },
          bigMarket: { label: t("{name} moved 1% or more", { name: "S&P 500" }), yes: t("{name} moved 1% or more", { name: "S&P 500" }), no: t("{name} moved less than 1%", { name: "S&P 500" }), test: (d) => Math.abs(d.x) >= 1 },
          bigAsset: { label: t("{name} moved 1% or more", { name }), yes: t("{name} moved 1% or more", { name }), no: t("{name} moved less than 1%", { name }), test: (d) => Math.abs(d.y) >= 1 },
        }}
      />
    </>
  );
}

function MyClass() {
  const { t } = useLang();
  const [ready, setReady] = useState(false);
  // Checks again until the teacher opens it, then holds still, so points don't move while someone fits a line.
  const data = useResource<ClassMath>("class-math", async () => { const d = await api.classMath(); setReady(d.state === "ready"); return d; }, { refreshMs: ready ? undefined : 20_000 });
  return (
    <ResourceView resource={data} what={t("the class data")} skeleton={<Skeleton className="h-96" />}>
      {(d) => d.state === "ready" ? <ClassData points={d.points} me={d.me} /> : (
        <EmptyState
          title={t(d.state === "off" ? "Your teacher hasn't opened the class data" : "Not enough students have traded yet")}
          body={d.state === "off" ? t("It shows up here when they do. Until then, try “Market days”.") : t("The class data opens when {count} students have traded, so no one can tell whose point is whose.", { count: MIN_GROUP })}
        />
      )}
    </ResourceView>
  );
}
