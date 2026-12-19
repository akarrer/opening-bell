"use client";
import { useState, type ReactNode } from "react";
import { Inbox, Plus, Search, Trash2 } from "lucide-react";
import { AllocationBar, BarList, Histogram, LineChart, RangeRows, ScatterPlot, Sparkline, StackedColumns } from "@/components/charts";
import { AppearancePicker } from "@/components/theme";
import { Alert, AssetBadge, Badge, Button, Card, CodeInput, Delta, Dialog, EmptyState, Input, LinkButton, Logo, Segmented, Select, Skeleton, Spinner, Stat, Switch, Table, Tabs, TickerMark, useToast, type Column } from "@/components/ui";
import { money, moneyCompact, pct, price, qty, share } from "@/lib/format";
import { ASSET_CLASSES, type AssetClass, type Stats } from "@/lib/types";

// All data on this page is made up, and the same on every load.
const day = (i: number) => new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
const wave = (i: number, seed: number) => Math.sin(i / 5 + seed) * 1.4 + Math.sin(i / 2.3 + seed * 3) * 0.7;
const N = 80;
const value = (i: number, seed: number, drift: number) => Math.round(1_000_000 * (1 + (drift * i + wave(i, seed) - wave(0, seed)) / 100));
const mine = Array.from({ length: N }, (_, i) => ({ x: day(i), y: value(i, 1, 0.09) }));
const market = Array.from({ length: N }, (_, i) => ({ x: day(i), y: value(i, 4, 0.05) }));
const band = mine.map((p, i) => ({ x: p.x, lo: p.y - 8000 - i * 500, hi: p.y + 8000 + i * 600 }));

interface Row { symbol: string; assetClass: AssetClass; qty: number; price: number; gain: number }
const ROWS: Row[] = [
  { symbol: "AAPL", assetClass: "stock", qty: 4.25, price: 212.4, gain: 0.0832 },
  { symbol: "SPY", assetClass: "etf", qty: 2, price: 601.15, gain: 0 },
  { symbol: "VFIAX", assetClass: "fund", qty: 1.5, price: 540.02, gain: -0.0121 },
  { symbol: "SHIB-USD", assetClass: "crypto", qty: 1_250_000, price: 0.00001234, gain: -0.3307 },
];
const COLUMNS: Column<Row>[] = [
  { key: "symbol", header: "Name", render: (r) => <span className="flex items-center gap-3"><TickerMark symbol={r.symbol} assetClass={r.assetClass} size="sm" />{r.symbol}</span>, sortValue: (r) => r.symbol },
  { key: "type", header: "Type", hideBelow: "sm", render: (r) => <AssetBadge assetClass={r.assetClass} /> },
  { key: "qty", header: "Shares", align: "right", hideBelow: "md", render: (r) => qty(r.qty), sortValue: (r) => r.qty },
  { key: "price", header: "Price", align: "right", render: (r) => price(r.price), sortValue: (r) => r.price },
  { key: "gain", header: "Gain", align: "right", render: (r) => <Delta value={r.gain} />, sortValue: (r) => r.gain },
];
const stats = (median: number, spread: number): Stats => ({ mean: median, median, q1: median - spread, q3: median + spread * 1.2, min: median - spread * 3, max: median + spread * 3.4, stdDev: spread });
const BUCKETS = ["Below −10%", "−10% to −5%", "−5% to 0%", "0% to 5%", "5% to 10%", "Above 10%"].map((label, i) => ({ label, from: i === 0 ? null : -0.1 + (i - 1) * 0.05, to: i === 5 ? null : -0.1 + i * 0.05, count: [1, 3, 8, 11, 5, 2][i] }));
const SWATCHES = ["canvas", "surface", "raised", "sunken", "line", "line-strong", "ink", "ink-2", "ink-3", "accent", "accent-soft", "gain", "gain-soft", "loss", "loss-soft", "warn", "warn-soft", "board", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="flex flex-col gap-gap"><h2 className="border-b-2 border-ink pb-1 font-display text-2xl font-bold">{title}</h2>{children}</section>;
}
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;
const Two = ({ children }: { children: ReactNode }) => <div className="grid gap-gap lg:grid-cols-2">{children}</div>;

export function Guide() {
  const toast = useToast();
  const [on, setOn] = useState(true);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [range, setRange] = useState("1M");
  const [tab, setTab] = useState("overview");
  const [dialog, setDialog] = useState<"sm" | "md" | "lg" | null>(null);
  const [code, setCode] = useState("ABC");
  const [picked, setPicked] = useState("nothing yet");
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><Logo className="text-3xl" /><h1 className="mt-3 text-ink-2">Style guide. All numbers here are made up.</h1></div></header>

      <Section title="Appearance"><Card title="Make it yours" description="Changes the whole app."><AppearancePicker /></Card></Section>

      <Section title="Color tokens">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 text-sm">
          {SWATCHES.map((s) => <li key={s}><span className="chart-mark block h-12 border border-line-strong" style={{ background: `var(--${s})` }} />{s}</li>)}
        </ul>
      </Section>

      <Section title="Type and numbers">
        <p className="font-display text-5xl font-extrabold">Opening bell 9:30</p>
        <p className="max-w-prose">Body text. Compañía, Nguyễn Thị Ánh, Łukasz, Zoë. Short sentences and plain words.</p>
        <p className="font-num text-2xl font-bold">0123456789<br />1111111111</p>
        <p className="font-num">{[money(1_000_000), money(-0), money(-12345), moneyCompact(998_000), moneyCompact(123_456_789), price(0.5432), price(0.00001234), pct(0.05), pct(-0.05), pct(-0.000001), share(0.254), share(0.0004), qty(1.234567)].join("   ")}</p>
      </Section>

      <Section title="Buttons">
        {(["sm", "md", "lg"] as const).map((s) => <Row key={s}><Button size={s}>Buy</Button><Button size={s} variant="secondary" icon={<Plus className="size-5" />}>Add</Button><Button size={s} variant="ghost">Cancel</Button><Button size={s} variant="danger" icon={<Trash2 className="size-5" />}>Delete</Button><Button size={s} loading>Saving</Button><Button size={s} disabled>Closed</Button></Row>)}
        <Row><LinkButton href="/styleguide">A link</LinkButton><Spinner /></Row>
      </Section>

      <Section title="Forms">
        <Two>
          <Card title="Fields"><div className="flex flex-col gap-4">
            <Input label="Find a company" prefix={<Search />} placeholder="Apple or AAPL" />
            <Input label="Amount" prefix="$" suffix="USD" hint="You have $4,210.00 to spend." inputMode="decimal" />
            <Input label="PIN" error="Use 6 numbers." defaultValue="12" />
            <Input label="Closed field" disabled defaultValue="Can't edit this" />
            <Select label="Class" options={[{ value: "1", label: "Period 1" }, { value: "2", label: "Period 2" }]} hint="Pick one." />
          </div></Card>
          <Card title="Choices"><div className="flex flex-col items-start gap-4">
            <Switch label="Let students trade" description="Turn this off during a test." checked={on} onChange={setOn} />
            <Switch label="Locked switch" checked={false} onChange={setOn} disabled />
            <Segmented label="Buy or sell" options={[{ value: "buy", label: "Buy" }, { value: "sell", label: "Sell" }]} value={side} onChange={setSide} />
            <Segmented label="Time range" size="sm" options={["1D", "1W", "1M", "3M", "1Y", "5Y"].map((v) => ({ value: v, label: v }))} value={range} onChange={setRange} />
            <div className="w-full"><Tabs tabs={[{ id: "overview", label: "Overview" }, { id: "students", label: "Students" }, { id: "trades", label: "Trades & holdings" }, { id: "settings", label: "Settings" }]} value={tab} onChange={setTab} />
              <div role="tabpanel" aria-labelledby={`tab-${tab}`} className="pt-3">Panel: {tab}</div></div>
          </div></Card>
        </Two>
        <div className="rounded-card bg-board p-6"><CodeInput label="Class code" hint="Paste works too." value={code} onChange={setCode} error={code.length === 6 ? "That code did not work. Check it with your teacher." : undefined} /></div>
      </Section>

      <Section title="Numbers">
        <Card title="Your account"><div className="grid gap-gap sm:grid-cols-[2fr_1fr_1fr]">
          <Stat size="hero" label="Total value" value={money(1_042_317)} delta={0.0423} deltaLabel="since you started" />
          <Stat label="Cash" value={money(421_000)} hint="Ready to spend" /><Stat label="Today" value={money(-3_120)} delta={-0.003} deltaLabel="today" />
        </div></Card>
        <Row><Delta value={0.1234} /><Delta value={-0.0456} /><Delta value={0} /><Delta value={12345} format="cents" size="sm" /><Delta value={-9999} format="cents" size="sm" /></Row>
        {(["sm", "md", "lg"] as const).map((s) => <Row key={s}>{ASSET_CLASSES.map((c, i) => <TickerMark key={c} size={s} assetClass={c} symbol={["F", "VTI", "VFIAX", "DOGE-USD"][i]} />)}<TickerMark size={s} assetClass="stock" symbol="0700.HK" /></Row>)}
      </Section>

      <Section title="Messages">
        <Alert tone="info" title="The market is closed">Your order will wait until 9:30 a.m. New York time.</Alert>
        <Alert tone="good">You bought 2 shares of SPY.</Alert>
        <Alert tone="warning" title="This is most of your money" action={<Button size="sm" variant="secondary">Change it</Button>}>One stock would be 80% of your account.</Alert>
        <Alert tone="danger" title="Order not placed">You do not have enough cash.</Alert>
        <Row><Badge>Waiting</Badge><Badge tone="good">Filled</Badge><Badge tone="warning">Mostly cash</Badge><Badge tone="danger">Rejected</Badge><Badge tone="accent" icon={<Plus />}>New</Badge></Row>
        <Row>
          <Button variant="secondary" onClick={() => toast({ tone: "good", title: "Order filled", body: "You bought 2 shares of SPY." })}>Good message</Button>
          <Button variant="secondary" onClick={() => toast({ tone: "danger", title: "Can't reach Opening Bell", body: "Check your connection." })}>Problem message</Button>
          <Button variant="secondary" onClick={() => toast({ title: "Code copied" })}>Plain message</Button>
          {(["sm", "md", "lg"] as const).map((s) => <Button key={s} variant="secondary" onClick={() => setDialog(s)}>Dialog {s}</Button>)}
        </Row>
        <Dialog open={dialog !== null} onClose={() => setDialog(null)} size={dialog ?? "md"} title="Buy 2 shares of SPY?" description="Check your order." footer={<><Button variant="secondary" onClick={() => setDialog(null)}>Go back</Button><Button onClick={() => { setDialog(null); toast({ tone: "good", title: "Order filled" }); }}>Buy</Button></>}>
          <Input label="Why are you buying it?" hint="Your teacher can read this." />
        </Dialog>
        <Two><Card title="Nothing here"><EmptyState icon={<Inbox className="size-7" />} title="No trades yet" body="Find a company you know and buy a small piece of it." action={<Button>Find something</Button>} /></Card>
          <Card title="Loading"><div className="flex flex-col gap-3"><Skeleton className="h-10 w-40" /><Skeleton className="h-4" /><Skeleton className="h-4 w-3/4" /></div></Card></Two>
      </Section>

      <Section title="Tables">
        <Card title="Holdings" description={`You opened: ${picked}`} padded={false}><Table caption="Holdings" columns={COLUMNS} rows={ROWS} rowKey={(r) => r.symbol} onRowClick={(r) => setPicked(r.symbol)} initialSort={{ key: "gain", dir: "desc" }} /></Card>
        <Card title="Empty table" padded={false}><Table caption="Nothing" columns={COLUMNS} rows={[]} rowKey={(r) => r.symbol} empty="You do not own anything yet." /></Card>
      </Section>

      <Section title="Charts">
        <Card title="Your account and the market"><LineChart ariaLabel="Your account and the market" yFormat={moneyCompact} baseline={1_000_000} series={[{ id: "me", label: "You", color: "accent", points: mine }, { id: "spy", label: "The market (SPY)", color: "benchmark", points: market }]} /></Card>
        <Card title="Class median and middle half"><LineChart ariaLabel="Class median" yFormat={moneyCompact} band={{ label: "Middle half", points: band }} series={[{ id: "m", label: "Median", color: "accent", points: mine }]} /></Card>
        <Card title="Four series"><LineChart ariaLabel="Four series" yFormat={moneyCompact} series={[1, 2, 3, 4].map((s) => ({ id: String(s), label: `Period ${s}`, points: Array.from({ length: N }, (_, i) => ({ x: day(i), y: value(i, s * 2, s * 0.03) })) }))} /></Card>
        <Two>
          <Card title="No points"><LineChart ariaLabel="No points" yFormat={moneyCompact} series={[{ id: "a", label: "A", points: [] }]} /></Card>
          <Card title="One point"><LineChart height={180} ariaLabel="One point" yFormat={moneyCompact} series={[{ id: "a", label: "A", color: "accent", points: mine.slice(0, 1) }]} /></Card>
          <Card title="Flat line"><LineChart height={180} ariaLabel="Flat line" yFormat={money} series={[{ id: "a", label: "A", color: "accent", points: mine.slice(0, 20).map((p) => ({ ...p, y: 1_000_000 })) }]} /></Card>
          <Card title="Small lines"><Row><Sparkline points={mine.map((p) => p.y)} /><Sparkline points={[1, 1, 1]} /><Sparkline points={[5]} /><Sparkline points={[]} /></Row></Card>
          <Card title="What you own"><AllocationBar valueFormat={money} items={[{ key: "cash", label: "Cash", value: 210_000 }, { key: "stock", label: "Stocks", value: 480_000 }, { key: "etf", label: "ETFs", value: 220_000 }, { key: "fund", label: "Mutual funds", value: 90_000 }, { key: "crypto", label: "Crypto", value: 42_000 }]} /></Card>
          <Card title="Ten parts fold into Other"><AllocationBar valueFormat={money} items={Array.from({ length: 10 }, (_, i) => ({ key: `s${i}`, label: `Sector ${i + 1}`, value: (12 - i) * 10_000 }))} /></Card>
          <Card title="Most held"><BarList valueFormat={(n) => `${n} students`} onSelect={setPicked} items={[{ key: "AAPL", label: "AAPL", sub: "Apple Inc.", value: 14 }, { key: "SPY", label: "SPY", sub: "SPDR S&P 500 ETF Trust with a very long name", value: 9 }, { key: "BTC", label: "BTC", value: 1 }]} /></Card>
          <Card title="Bars above and below zero"><BarList valueFormat={pct} items={[{ key: "a", label: "Tech", value: 0.08 }, { key: "b", label: "Energy", value: -0.05 }, { key: "c", label: "Cash", value: 0 }]} /></Card>
          <Card title="How the class did"><Histogram ariaLabel="Students by return" unit="students" buckets={BUCKETS} marker={{ value: 0.032, label: "The market +3.20%" }} /></Card>
          <Card title="Trades each day"><StackedColumns ariaLabel="Trades each day" series={[{ key: "buys", label: "Buys" }, { key: "sells", label: "Sells" }]} data={Array.from({ length: 24 }, (_, i) => ({ x: day(i), values: { buys: Math.round(6 + wave(i, 2) * 2), sells: i % 4 ? Math.round(3 + wave(i, 5)) : 0 } }))} /></Card>
        </Two>
        <Card title="Spreading out and results" description={`You opened: ${picked}`}><ScatterPlot ariaLabel="Spread of holdings and return for each student" xLabel="Diversification score" yLabel="Return" xFormat={(n) => String(Math.round(n))} yFormat={pct} onSelect={setPicked} points={Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, label: `Quiet Falcon ${i + 1}`, x: (i * 37) % 97, y: wave(i, 3) / 25 }))} /></Card>
        <Card title="Each class"><RangeRows valueFormat={pct} onSelect={setPicked} marker={{ value: 0.032, label: "The market" }} rows={[{ key: "1", label: "Period 1", stats: stats(0.021, 0.02) }, { key: "2", label: "Period 2", stats: stats(-0.012, 0.015) }, { key: "3", label: "Period 5 Honors Algebra with a long name", stats: stats(0.04, 0.03) }, { key: "4", label: "Period 7", stats: null }]} /></Card>
      </Section>
    </main>
  );
}
