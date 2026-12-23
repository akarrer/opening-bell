# Opening Bell: build contract

A classroom stock-market simulator. Each student gets a pretend $10,000 and trades real
tickers at real prices. Teachers run several class sections. Users: middle/high schoolers
(many multilingual, many below grade level in reading) on school Chromebooks (1366x768),
and teachers, often projecting. Plain words, short sentences, big targets.

**Stack:** Next.js 16 App Router (READ `AGENTS.md` and `node_modules/next/dist/docs` before using
an API), React 19, Tailwind 4, TypeScript strict, zod, lucide-react. Postgres dialect via raw SQL:
PGlite on disk in `.data/` when `DATABASE_URL` is unset, `pg` when it is set. No chart library,
no component library, no new dependencies.

Types: `lib/types.ts`. Client: `lib/api.ts` (all endpoints and paths). Both are frozen: if one
must change, report it at the end of your work rather than editing it.

## Who owns which files (never edit another owner's)
| Owner | Files |
|---|---|
| Design | `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/styleguide/`, `app/icon.svg`, `components/ui/**`, `components/charts/**`, `components/theme/**`, `lib/format.ts`, `docs/DESIGN.md` |
| Back end | `lib/server/**`, `app/api/**`, `tests/**`, `scripts/**`, `vitest.config.ts`, `.env.example`, `docs/PRIVACY.md`, `docs/BACKEND.md` |
| UI | `app/join/`, `app/login/`, `app/(student)/**`, `app/(teacher)/**`, `app/privacy/`, `components/student/**`, `components/teacher/**`, `components/shared/**`, `lib/hooks/**` |
Nobody but the lead edits package.json, next.config.ts, lib/types.ts, lib/api.ts, or runs git, `npm install`,
`next build` or the dev server. Use `npx tsc --noEmit` and filter to your files.

## Routes
- `/` landing: code entry is the hero; teacher sign-in secondary. Entering a code goes to `/join?code=ABC234`.
- `/join` student: new or returning (same three fields: class code, name, 6-digit PIN). `/login` teacher sign in / create account.
- Student: `/home` dashboard, `/trade` search + movers, `/trade/[symbol]` asset + order ticket, `/activity` orders, `/math` functions and data (`?unit=6`, `&data=class`), `/ranks` leaderboard.
  `GET /api/student/math` returns `ClassMath`: "off" unless the section's `shareMath` is on, "few" under 5 traders, else points with no id, alias or return.
- Teacher: `/teacher` all-sections overview, `/teacher/sections/[id]` (tabs: Overview, Students, Trades, Math, Settings),
  `/teacher/students/[id]`, `/teacher/settings` (appearance, audit log, delete account).
- `/privacy` plain-language privacy page.

## UI kit exports (Design builds, UI imports from exactly these paths)
All are client-safe, accept `className`, and use CSS tokens only.
`@/components/ui` (index barrel):
- `Button {variant?: "primary"|"secondary"|"ghost"|"danger"; size?: "sm"|"md"|"lg"; loading?: boolean; icon?: ReactNode} & button props`
- `LinkButton` same look, plus `href`
- `Input {label: string; hint?: string; error?: string; prefix?: ReactNode; suffix?: ReactNode} & input props` (forwards ref)
- `Select {label: string; hint?: string; options: {value: string; label: string}[]} & select props`
- `Switch {label: string; description?: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean}`
- `Segmented<V extends string> {label: string; options: {value: V; label: string; icon?: ReactNode}[]; value: V; onChange(v: V): void; size?: "sm"|"md"}` (radio-group semantics)
- `Tabs {tabs: {id: string; label: string}[]; value: string; onChange(id: string): void}`
- `Card {title?: string; description?: string; actions?: ReactNode; padded?: boolean; children}`
- `Stat {label: string; value: ReactNode; delta?: number (fraction); deltaLabel?: string; hint?: string; size?: "md"|"hero"}`
- `Delta {value: number; format?: "percent"|"cents"; size?: "sm"|"md"}` (arrow + sign + colour)
- `Badge {tone?: "neutral"|"good"|"warning"|"danger"|"accent"; icon?: ReactNode; children}`
- `Dialog {open: boolean; onClose(): void; title: string; description?: string; footer?: ReactNode; size?: "sm"|"md"|"lg"; children?}` (native dialog, focus handled)
- `EmptyState {icon?: ReactNode; title: string; body?: string; action?: ReactNode}`
- `Alert {tone: "info"|"good"|"warning"|"danger"; title?: string; children; action?: ReactNode}`
- `Skeleton {className}`; `Spinner`
- `Table<R> {columns: Column<R>[]; rows: R[]; rowKey(r: R): string; onRowClick?(r: R): void; initialSort?: {key: string; dir: "asc"|"desc"}; caption: string; empty?: ReactNode}` with
  `Column<R> {key: string; header: string; align?: "left"|"right"; render(r: R): ReactNode; sortValue?(r: R): number|string; hideBelow?: "sm"|"md"|"lg"}`
- `useToast(): (t: {tone?: "good"|"danger"|"info"; title: string; body?: string}) => void` and `ToastProvider`
- `TickerMark {symbol: string; assetClass: AssetClass; size?: "sm"|"md"|"lg"}`; `AssetBadge {assetClass}`; `Logo`
`@/components/theme`: `ThemeProvider` (mounted in layout by Design), `useTheme(): {preferences: Preferences; setPreferences(p: Partial<Preferences>, opts?: {persist?: boolean}): void; hydrate(p: Preferences): void}`
  (`language` is null until a student picks one; `lib/hooks/lang.tsx` shows it. localStorage for theme/accent/density so there is no flash; calls `api.savePreferences` when persist !== false and `hydrate` has run for a signed-in user), and `AppearancePicker` (theme, accent, density, with live previews).
`@/components/charts` (index barrel; responsive, hover + keyboard tooltip, "view as table" toggle, no data = built-in empty message):
- `LineChart {series: {id: string; label: string; color?: "accent"|"benchmark"|1..8; points: {x: string; y: number}[]}[]; yFormat(n: number): string; xFormat?(iso: string): string; height?: number; baseline?: number; band?: {label: string; points: {x: string; lo: number; hi: number}[]}; ariaLabel: string}`
- `Sparkline {points: number[]; width?: number; height?: number}`
- `AllocationBar {items: {key: string; label: string; value: number}[]; valueFormat(n: number): string}` (single stacked bar + legend list)
- `BarList {items: {key: string; label: string; sub?: string; value: number}[]; valueFormat(n: number): string; onSelect?(key: string): void}`
- `Histogram {buckets: Bucket[]; unit: string; marker?: {value: number; label: string}; ariaLabel: string}`
- `StackedColumns {data: {x: string; values: Record<string, number>}[]; series: {key: string; label: string}[]; ariaLabel: string}`
- `ScatterPlot {points: {id: string; label: string; x: number; y: number}[]; xLabel: string; yLabel: string; xFormat(n: number): string; yFormat(n: number): string; onSelect?(id: string): void; edges?: {above: string; below: string; note: string}; ariaLabel: string}` (`edges` puts far-out points at the edge as arrows)
- `RangeRows {rows: {key: string; label: string; sub?: string; stats: Stats | null; mark?: number | null}[]; markLabel?: string; valueFormat(n: number): string; marker?: {value: number; label: string}; onSelect?(key: string): void}` (box-style min/IQR/median per section)
`@/lib/format`: `money(cents)`, `moneyCompact(cents)`, `price(usd)`, `pct(fraction)` (signed), `share(fraction)` (unsigned %), `qty(n)`, `dateShort(iso)`, `dateTime(iso)`, `timeAgo(iso)`, `ASSET_LABEL: Record<AssetClass,string>`

## Trading rules
- Market orders only. Stocks, ETFs and funds trade in whole shares: a dollar amount buys as many whole shares as it covers and the change stays in cash. Crypto can be split. USD account; foreign listings convert at live FX (GBp = pence).
- Market open (crypto: always): fills now at the latest price. Market closed: order is `pending` and fills at the next
  session's open; mutual funds always pend and fill at the next NAV/close. Pending buys reserve cash, pending sells reserve shares.
- No cron is needed: pending orders, dividends and splits settle lazily on access, idempotently, from daily price history.
- No margin, shorting, options or futures. Cash and holdings can never go below zero, even with parallel requests.

## Privacy rules (FERPA-minded; every owner)
- Collect from a student: name as the teacher knows them, PIN. Nothing else: no email, student ID, birth date, or photo.
- Names are AES-256-GCM encrypted at rest. Only that student and their own teacher ever receive them. Classmates see the alias.
- No third-party scripts, fonts, analytics or images in the browser. Prices are fetched by our server; only ticker symbols go out.
- Names, PINs and order reasons never go in URLs, logs, localStorage or error messages.
- Teacher screens respect `preferences.hideNames` (alias instead of name) everywhere, for projecting.
