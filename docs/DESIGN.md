# Design

## The idea
At 9:30 a.m. a bell rings in New York and the market opens. A bell rings in school, too. Opening Bell sits where
those meet, so it borrows from two real objects: the **quote board** and the **school bell**.
- The logo is the bell that opens and closes the market: brass, on a wall bracket. `BellMark` is the full drawing; `app/icon.svg` is a simpler one for browser tabs and anything under 24px. **Never draw a clock face**, in art or icons: most of these students can't read one.
- Show time as digits in Mountain Time (`CLASS_TZ`), never the device's time zone ("Opens Monday at 7:30 AM"), using `lib/market-hours.ts`.
- **The board** (`on-board`) is the one dark panel on a page. It holds what the page is about: your total, your place, your
  trades so far, a new student's first step. On the start page it's the top; for teachers it's the side menu. Use one per page.
  Add `on-board` to the panel and everything inside switches color by itself. Buttons in it turn light, whatever the accent.
- The bell is brass (`--brass`). Brass is only for the bell and the step numbers on the board. It isn't a text color on light pages.
- Everything else is calm and quiet: white cards with a thin line and a faint shadow, thin rules between rows, and
  numbers that line up. Ticker plates and choice bars are filled, not outlined, except in the contrast theme. No heavy black rules, thick outlines or extra-bold type. They made the app look dated.

Numbers are the loudest thing on a screen. If two things compete, make the one that isn't a number quieter.

## Type
| Utility | Face | Use |
|---|---|---|
| `font-sans` (default) | Reddit Sans | All reading text and controls |
| `font-display` | Reddit Sans, semibold or bold | Page and card titles |
| `font-num` | Reddit Sans, tabular | Every amount, price, percent, count and ticker |

One family for everything. Its "l" has a tail, so I, l and 1 look different, and its digits are all the same width.
It covers Latin, Latin Extended and Vietnamese, and is served by our own server. If you change the font, measure its letters
again for `numberWidth` in `components/charts/scale.ts`, or chart labels get cut off. Body text is 16px. Nothing is under 12px
except long symbols inside a `TickerMark`.

## Tokens (Tailwind utilities)
- Surfaces: `canvas` (page), `surface` (cards), `raised` (dialogs, tooltips), `sunken` (wells, hover).
- Lines: `line` for dividers, `edge` for buttons and choices, `line-strong` for the edges of fields (at least 3:1).
- Text: `ink`, `ink-2` (supporting), `ink-3` (quiet). All pass AA on all four surfaces.
- `accent`, `on-accent`, `accent-soft`; `gain`, `loss`, `warn`, each with `-soft`.
- Shape: `rounded-card`, `rounded-control`, `shadow-card` (cards), `shadow-raised` (floating things only).
- Density: `p-card`, `h-row`, `gap-gap`. Use these for cards, rows and grids so the Spacing setting works.
- Charts: `var(--chart-1)` to `var(--chart-8)`, in that order. `var(--chart-benchmark)` is always the market.

## Themes
`data-theme`, `data-accent` and `data-density` sit on `<html>`, set before first paint. Any element may carry
`data-theme` to preview a theme. Themes change shape as well as color: light is cool white with a navy board, dark is a square-edged board,
midnight has no outlines, chalkboard has chalk outlines and double rules, sunrise is round and warm, contrast is
black and white with 2px borders and 7:1 text.

After any color change run `node components/theme/contrast-check.mjs`. It reads `globals.css` and checks all 30 theme and
accent pairs, the text on the board, plus gain against loss for color-blind readers.

## Rules
1. Never show gain or loss by color alone. Use `Delta`: arrow, sign and color.
2. One primary button per view. `danger` only for things that can't be undone.
3. Use `Badge` for a status that can change, not as decoration. Use `AssetBadge` for asset types.
   Each product type has one color and one symbol, everywhere: stock = blue building, ETF = orange bundle of four,
   mutual fund = teal pie, crypto = violet hexagon (`--kind-*` tokens, `KindIcon`). `TickerMark` plates take the
   type's tint. Never show the type by color alone: a plate sits next to an `AssetBadge` (symbol and word).
   Charts of money by type use the same hues (chart slots 1, 2, 3, 7) and `KindIcon` in their key.
4. Text never wears a chart color. Put a key beside it.
   `WaysToInvest` draws each plan as a split bar in those hues, with `KindIcon` and words under it.
5. One y-axis per chart. The market is dashed, so it reads without color. A starting line, like $10,000, is thin and solid, so only the market is dashed.
6. Use `md` or `lg` controls for students. `sm` is under 44px; keep it for dense teacher tools.
7. Pages never scroll sideways. `Table` scrolls inside itself; use `hideBelow` first. Columns hide by the table's own
   width, not the window's, so a cell that shows only when a column is hidden uses `@table-sm:hidden`, not `sm:hidden`.
8. Copy: plain words, short sentences, sentence case. Say what happened and what to do next.
9. Give a `Tabs` panel `role="tabpanel"` and `aria-labelledby="tab-<id>"`.

## Lining things up
- **A row of results** is `Facts`. Don't build one by hand: it keeps labels on one line and numbers on another, at one size.
  Inside it, or any larger number, use `<Delta size="inherit" />`.
- **Everything in a card starts and ends at the card's margins**: lists, links, charts, table columns. To highlight a row,
  let the color reach outside with `-mx-2 px-2`; don't indent the row.
- **Lists fill the page.** On a computer, a long list shares the row with a 20rem summary card (Ranks, Activity). On a phone the summary comes first.
- **Cards side by side** start and end together, so don't add `items-start` to a grid of cards.
- **The order form fits a Chromebook** (1366 by 620 once the browser bars take their share), button included. The `short:` variant
  tightens things for screens that wide and that short, and `check-layout` tests it.
- **Nothing covers anything else**, at any width. Side-by-side layouts switch only once both sides fit.
- **Tables** fit at every size. When a column is hidden on a phone, show what matters from it under the name.
- **Pop-ups:** use `Dialog`. Its title, body and close X share the margins, and its buttons fill the width on a phone. A button
  beside a field gets `sm:pt-7.5`, so it meets the field on a computer and sits close under it on a phone.
- **Notes** (`Define`, chart `Tip`) keep themselves on the screen.
- **The chosen option is never marked by color alone**: a tint or solid fill (`--picked`) in a row of choices, a line on the
  current page in both menus.
- **"View as table"** sits beside the chart's key, or under the chart when there is no key or on a phone. It is one button that moves.
- **Axis labels drop zeros they all share** (`tidy`): "$350", not "$350.00". Shares of a whole keep one decimal except 0% and 100%.
- **A time never splits** across lines ("7:30 AM").
- **Run `npm run check-layout`** after changing a shared part. It measures all of this on every screen and pop-up, at three
  sizes, in every theme and both spacings. It takes about three minutes and can't save anything. Pictures go in
  `.data/layout`. Look at them too. To check only some: `node scripts/check-layout.mjs http://localhost:3010 .data/layout popup`.
  Put `none` in place of the folder to measure without saving pictures, which is much faster.
  When you add a pop-up, add it to the list in the script.

## Languages
Everything a student sees is in English and Spanish. Teacher pages are in English.
- **To add text:** write the English inside `t("...")` (from `useLang()`), then add the Spanish to `lib/i18n/es.ts`. It won't
  compile without it. Use `tx` when a hole holds an element, and `say(await currentLang(), "...")` in server components.
- **Text the server sends** stays in English there. Show it with `tm(...)` and add it to `lib/i18n/es-server.ts`.
- Write whole sentences with `{holes}`. Don't glue pieces together: word order changes between languages.
- Spanish uses "tú" and plain Latin American words. It runs about 25% longer, so check phone screens.
- Amounts and clock times look the same in both languages. "25,50" is read as 25.50.
- Company names, nicknames and class names aren't translated.

`/styleguide` shows every component and chart in its states.
