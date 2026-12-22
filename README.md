# Opening Bell

A classroom stock-market simulator. Each student gets a pretend $10,000 and trades real
stocks, ETFs, mutual funds and crypto at real prices, in English or Spanish. Teachers see each section and all sections together.

## Run it

```
npm install
npm run dev -- -p 3010
```

Or double-click `start-dev.cmd`, then open http://localhost:3010.

| Command | What it does |
|---|---|
| `npm run seed` | Fills an empty database with a made-up demo school. Stop the app first. Sign-in details go to `.data/demo-login.json`. |
| `npm test` | Trading, privacy and analytics tests |
| `npm run check-analytics` | Rebuilds every analysis number from raw orders and compares |
| `npm run smoke` | Checks a running local app end to end with throwaway accounts |
| `npm run ten-students` | Ten made-up students use a running local app in real browsers at once, each with their own habits, two of them in Spanish. Needs Chrome or Edge |
| `npm run check-names` | Checks that every well-known name in search still trades |
| `npm run check-feed` | Checks that live prices still load |

`.data/` holds the database **and the key that decrypts names**. Back both up together. Never share or commit them.

## Before real students use it

Read `docs/PRIVACY.md` and `docs/BACKEND.md`. The school must approve it, hosting needs a data agreement,
and the built-in price feed is unofficial, so a school rollout needs a licensed one.

The Math tab, the students' Math page and the lessons they go with: `docs/MATH_UNITS.md`.

More: `docs/CONTRACT.md` (how the pieces fit), `docs/DESIGN.md` (look and feel).
