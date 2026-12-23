# Back end

## Map
- `app/api/**/route.ts`: thin handlers. Each checks who is asking, checks the input, and calls one function.
- `lib/server/http.ts`: error shape, CSRF check, body limits. `inputs.ts`: every request schema.
- `lib/server/accounts.ts`: the core. Ledger, row lock, fills, and catching up with splits, dividends and waiting orders.
- `lib/server/orders.ts`: placing and cancelling. `valuation.ts`: current value and daily history. `analytics.ts`, `stats.ts`: class reports.
- `lib/server/market/`: `MarketProvider` (the feed), `MarketService` (cache, currency, market hours), `daily.ts` (split handling).
- `lib/server/db/`: PGlite or Postgres behind one small interface, and migrations that run on first use under a lock.

## How money works
- `ledger` is append-only and is the truth. `students.cash_cents` and `holdings` are its sums, changed in the same transaction.
- Cash is whole cents. Shares are whole millionths stored as integers. Buys round cost up, sells round proceeds down.
- Every change locks the student's row first. Prices are fetched before the lock is taken.
- **Waiting orders:** each stores `fill_from`, the earliest session start it may use. Stocks fill at the first session open at or after it.
  Funds ordered before the close use that day's closing price, and later orders use the next one. Sessions come from the feed, so holidays and half days need no calendar.
- Settling happens when someone opens a page. Each event has a unique key, so repeats do nothing. Orders that are already waiting still fill if trading is later paused.
- Dividends are paid on the ex-date, because the feed doesn't give pay dates.

## How reports count
- Returns, the histogram and the middle-student chart cover students who have traded. Counts, totals, allocation and flags cover everyone.
- Each student's benchmark is SPY, dividends included, from the close of the day they joined. Class benchmarks are the average of those.
- `medianHistory`, `volatility` (yearly) and `maxDrawdown` (positive) are fractions. Standard deviation treats the class as the whole group.
- "All classes" leaves out archived ones. `classResults` covers every class, each over its own days.
- An archived class has a last day (`sections.ends_on`). From the next day on, every page and export values what students held that day at that day's
  closing prices, so its results don't move. Trades after that day don't count. Bringing the class back clears the day.

## Environment
See `.env.example`. `DATA_KEY` is required in production. Back it up apart from the database: without it, names and reasons can't be read.

## Running it for real
- **One server:** `next build`, `next start` behind HTTPS. The built-in database is fine for one process with a disk that persists. Only one process may use the folder, and a lock file enforces that.
- **Vercel or several servers:** set `DATABASE_URL` to Postgres. Price caches are per process, so more processes mean more calls to the feed.
- HTTPS is required in production, because the session cookie is `Secure`.
- Put a proxy you trust in front. Address limits use the last `X-Forwarded-For` entry. If the host has more than one proxy, set `CLIENT_ADDRESS_HEADER` to the header it always overwrites with the visitor's address. Without a proxy, callers can fake it, and only the per-account lockouts protect sign-in.
- **Backups:** Postgres: your host's backups or `pg_dump`. Built-in: stop the app and copy the data folder. Deleted students stay in old backups until those expire, so keep backups for a short, written-down time.

## Price feed
The feed is Yahoo Finance's public web endpoints. They are **unofficial and undocumented, can change or block you at any time, and Yahoo's terms don't license them for an app like this**.
They are fine for a trial. For real use across a school, get a licensed feed (check that its terms cover showing prices to students), implement `MarketProvider`, and swap it in `runtime.ts`.
When the feed is down, pages show the last known price marked as old, and orders are refused.

**Companies that are bought or closed:** the feed drops them. When it no longer knows a symbol (or hasn't seen a trade in 14 days) and the last price is over 3 days old,
the holding is marked as gone and can be sold at that last price, but not bought. An outage never counts. `price_history` keeps a copy of daily prices, so old charts and final results still work.

**Splits:** stocks, ETFs and funds stay in whole shares. Any part of a share left over is paid out in cash at the first price after the split, in the same ledger row, and isn't a trade.

Not handled: spin-offs, ticker changes, and what a buyer really paid for a company (the last market price is used). Foreign dividend tax is ignored.

## Commands
- `npx vitest run`: tests, with no network.
- `TEST_POSTGRES_URL=postgres://user@127.0.0.1:5432/postgres npx vitest run`: the same tests on a local Postgres server. They make and drop databases named `obtest_...`.
- `GET /api/health`: 200 when the app and its database answer, 503 when they don't.
- `node scripts/check-feed.mjs`: checks the live feed.
- `node scripts/seed-demo.mjs`: demo data. Stop the dev server first, or use another `DATA_DIR` for both. Sign-in details go to `demo-login.json` in the data folder.
