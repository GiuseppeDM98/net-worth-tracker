# AI Agent Guidelines — Net Worth Tracker

Conventions and recurring pitfalls. **Rules only**: how each one was learned lives in `git log`, and what each feature
*is* lives in CLAUDE.md — this file says only what an agent can get wrong.

Companion documents — do not duplicate their content into this file:

| File | Owns |
| --- | --- |
| `CLAUDE.md` | Architecture snapshot, feature index, **Known Issues** (open debt) |
| `DESIGN.md` | The aesthetic spec (normative frontmatter + narrative). Never regenerate it |
| `PRODUCT.md` | Users, positioning, accessibility posture |
| `SETUP.md` | Env vars, Firebase, emulators, Playwright, local-verification troubleshooting |
| `WORKFLOW.md` | Standing session rules + the verification every change goes through (portable across repos) |
| `doc/guide/*.md` | One file per domain — a page, a tab, an integration, a subsystem: the full rules for that area. Read the one you are about to touch |
| `COMMENTS.md` · `DEVELOPMENT_GUIDELINES.md` | How to write code and comments here |

---

## 0. How this file is organised

**This file is the core every session loads: every rule that holds repo-wide** — conventions, data/state patterns,
UI patterns, testing, workflow. **A rule about one area's behaviour lives in `doc/guide/<tema>.md`**, one file per
page, tab, integration or subsystem, read only by whoever touches that area: the pages (`panoramica`, `patrimonio`,
`cashflow*`, `rendimenti`, …), the cross-cutting subsystems since 2026-09-06 (`stati`, `dialog`, `temi`,
`account-condiviso-demo`, Settings inside `impostazioni`), the test harness since 2026-09-20 (`e2e-emulatori`; its Playwright half since 2026-11-11, `e2e-playwright`, and the whole run since 2026-11-17, `e2e-suite`; the verification's why and history since 2026-11-18, `collaudo`), the
shell and the persisted cache since 2026-09-30 (`shell`, `cache-persistita`), the first-screen census since 2026-10-10
(`prima-schermata`; its record — baselines, fixture table — since 2026-10-17, `prima-schermata-misure`; the register of widened entries since 2026-12-24, `prima-schermata-registro`), and since 2026-10-10 the charts (`grafici`) and the server layer (`server`), which left this file
whole, the two-step dialogs and the form reset joining `dialog` the same day, the Assistente's Registra mode out of
`assistente` since 2026-11-16 (`assistente-registra`), the hierarchy and accessibility rules since 2026-11-24
(`gerarchia`, `accessibilita`), and since 2026-11-06 the motion (`motion`:
Framer, scenes, count-up, collapsibles — the React Compiler and `react-hooks` rules stayed here, § React Compiler and
the hooks rules, because they hold for every component). **How to use them**: section 3 is the index — for each guide the 3–4 things to know BEFORE opening it, then the
pointer; the three subsystem guides born from sections 2 and 4 keep their stub under the heading the code cites
(§ Server Layer and API Authorization, § Dialog Form Reset, § Two-Step Create Dialogs, § Recharts, § Hierarchy,
Density and Disclosure, § Accessibility). A stub that grows
past 3–4 points is a guide leaking back (2026-09-20: ten had, up to 2700 characters each; 2026-09-30: four more, up to
2970). **Sizes** (owner, 2026-10-10): this file ~1000 lines, a guide ~500 — past that a guide splits by sub-topic in a
session of its own, never trimmed at a session's close (`prima-schermata.md` left `velocita.md` at 514 lines). Each
guide opens with a scope line, lists its files and the suites to run after a change there (§ *Files*), and ends with
its *Per-page blind spots* — behaviours that look like bugs and are not. A session-closing lesson about a domain goes
in that domain's guide, never here. **Here a lesson is RULE + DATE + WHERE IT IS PINNED** (the test or the file that
holds it): how it was learned is `git log`'s.

## 1. Conventions

### Italian Localization
- UI text Italian, code comments English. `formatCurrency()`, `formatDate()` (`DD/MM/YYYY`), `Sottocategoria` (no
  hyphen), `Buongiorno Paolo` (no comma). English on purpose: `Hall of Fame`, `FIRE e Simulazioni`, `Cashflow`,
  `Assistente AI` and the standard metric names; `Current Yield` → `Rendimento Corrente`.
- **`formatPercentage` exists TWICE and the two disagree**: `lib/utils/formatters`' is `toFixed` (`40.71%`), the it-IT
  one is `Intl('it-IT')` (`40,71%`) — `formatPercentageIt`/`formatNumberIt` in `lib/utils/formatters.ts`, to which
  `chartService` DELEGATES (2026-08-31); `formatNumberIt` takes `decimals` and pins the width, `formatNumber` does not.
  Import from the module the surrounding component uses, or one surface prints both separators. **A narrative module
  the server reads imports from `formatters`, never from `chartService`** (which top-level-imports the client Firebase
  SDK): `cashflowNarrative`, `patrimonioNarrative`, `expenseSplitNarrative` and `budgetNarrative` (2026-12-16, read by
  the Assistente's store through the budget review) are verified SDK-free; a pure module
  feeding a screen through `chartService` still mocks the Firebase chain in its tests.
- **Curly apostrophes break `.tsx`** (`TS1127`): delimit with double quotes. **JSX eats the space next to an inline tag
  or wrapped expression** once Prettier breaks the line: `{' '}` on both sides of `<strong>`/`{expr}`. **An
  `inline-flex` chip drops the leading space of a text-node child** («69,7%verso FI»): give the words their own `<span>`
  and let `gap-1` space them.
- **Italian `Intl` breaks naive matching**: four-digit amounts print ungrouped (`1821,01 €` but `29.800,00 €`) and the
  `€` carries a non-breaking space — anchor as `/^821,01[\s ]*€$/`, never concatenate `amount + ' €'`. **And in the DOM
  the space is gone** (2026-10-10, owner): `NarrativeSegments` draws a figure's unit («€», «pt», «pp») as its own span at
  `ml-[0.2em]` (`splitFigureUnit`, `components/ui/narrative-text.tsx`; the span carries `data-figure-unit`, which is how
  the first-screen census still counts the pair as ONE figure — doc/guide/prima-schermata.md), because in Geist Mono the
  no-break space is a whole cell. The segment's TEXT keeps it (`narrativeToText`, accessible names, identity tests),
  `textContent` does not: a spec reading a verdict, a reading or a strip cell anchors `[\s ]*€`, never `' €'`
  (ten rewritten that day); figures printed outside `NarrativeSegments` (`RecordRows`, the heroes, the tables) still
  carry the space.

### Firebase Dates and Timezone
- `toDate()` to convert; `getItalyMonth()`/`getItalyYear()`/`getItalyMonthYear()` for domain grouping, never
  `Date.getMonth()`/`getFullYear()`. Server "today" window (cron): `getItalyDayBoundsUtc()`.
- **A reader typed `Expense[]` may still hand out raw Timestamps — convert in the service** (2026-09-18:
  `getExpensesForCostCenter` did, `getAllExpenses` converted, and `ExpenseDialog` threw «Invalid time value» on a row
  from the other reader).
- Inclusive month upper bound: `endOfMonthBound(year, month)` — the 1st at midnight drops the whole closing month.
  `<input type="date">` defaults take `getItalyDateIso()`: `toISOString()` proposes yesterday from 22:00.
- **A date saved from `<input type="date">` is the UTC midnight of its day: «today or later» compares Italian DAYS,
  never instants** (2026-11-15: the provisional-coupon banner dropped a coupon on its own payment day;
  `isPendingProvisionalCoupon`, `__tests__/couponUtils.test.ts`).
- **A key or a window built from a stored date takes its ITALIAN day, never the UTC or process-zone one**
  (2026-11-24: the cron stored a coupon at Italian midnight, the asset form at UTC midnight, and the duplicate check
  and the deterministic id read two different days — the same coupon twice; `getItalyDateIso` / `getItalyDayBoundsUtc`
  in `lib/services/dividendService.ts`, `__tests__/dividendServiceItalyDay.test.ts`).

### Tailwind Breakpoints and Responsive Layout
- `desktop:` = 1440px, never `lg:`. Dialog-internal layouts use `sm:`; portrait wrappers `max-desktop:portrait:pb-20`.
  **`min-width` is inclusive**: `h-11 desktop:h-9` measures 36px at exactly 1440, the Playwright desktop width (2026-09-21).
- **NEVER mix arbitrary `min-[px]:` with named breakpoints on the same property** — named ones compile to rem and v4
  emits them last (`sm:grid-cols-2 min-[960px]:grid-cols-3` is 2 columns everywhere ≥ 640px). Between `tablet:` (768)
  and `desktop:` (1440) use a container query (`@container` + `@[640px]:`, all px). **Container queries when one
  component renders at several widths**: column count = container query, drawer-vs-inline = viewport; per-cell
  `@container` scales a monetary value to the CELL width. **Tailwind 4 emits `@container` AFTER `@media`** (2026-10-16):
  a container query on a property that also has a `desktop:` class (columns, spans, grid rows, `display`) carries
  `max-desktop:` — the landscape stage's `max-desktop:@[880px]:contents` on a grid that is `desktop:grid-cols-12` —, or it
  wins at 1440 (the cascade, not the width, decides); one inside a tile that holds at every width on purpose
  (`@[760px]:table-cell`) does not. **The landscape stage**, the closed rows that answer in its index and the row tiles that lay out by their container (2026-10-16): doc/guide/shell.md § The landscape stage — read it before touching a composed page's grid, a row tile or a `tablet-landscape:` class.
- **A grid item stretches to the row height, a normal-flow child does not inherit it without its own `h-full`**: both
  the grid-item wrapper and the card `div`.
- **`sticky`, three rules**: it travels only inside its containing block — on the box whose PARENT is tall, proved by
  scrolling `main` (2026-09-22, `e2e/settings.mobile.spec.ts`); on a grid item it needs `self-start`; its offset counts
  from the scroller's CONTENT edge, padding excluded (2026-09-14, Strumenti: `right-0`, the edge rule drawn only while
  `scrollWidth > clientWidth`).
- **Horizontal page scroll on mobile**: explicit `grid-cols-1` and `min-w-0` on flex/grid children; center one flex
  child with `self-center`. **`main` is the horizontal scroll container, not the document** (its `overflow-y-auto`
  makes `overflow-x` `auto`): assert `main.scrollWidth === main.clientWidth` and **measure the elements**: walk `main *`
  for `rect.right > main.getBoundingClientRect().left + main.clientWidth`, `.sr-only` descendants excluded (2026-09-20,
  `e2e/history.mobile.spec.ts`). Reference guard: `e2e/fire.mobile.spec.ts`.
- **One scroll container per region**: a nested scrollable captures the wheel, `overflow-x-hidden` on an ancestor CLIPS
  a descendant's `overflow-x:auto`. **An overflow INSIDE a tile never reaches `main`** (2026-09-14): measure a list
  against its own `section` (`e2e/cashflow.tracciamento.spec.ts`). **`max-w` on a `td` does not bind an auto-layout
  table** (2026-09-14): constrain the BLOCK inside the cell.

### shadcn Card and Dialog Surface
- **`CardHeader` is `flex flex-col`**: a `flex justify-between` row inside it makes a `flex-1` grandchild act vertically
  (`truncate` dies, `shrink-0` siblings get pushed off-screen) — use a plain `<div className="px-4 py-3 flex items-start
  gap-2">`.
- **`ResponsiveModal` is the ONE modal** (2026-08-31): every surface with a form, a list or a report goes through it;
  the only plain primitives are `LogoutDialog` (an `AlertDialog` because it interrupts, `role="alertdialog"`, focus on
  «Annulla») and the popovers (doc/guide/dialog.md). **`DialogDescription`/`DrawerDescription` is required** in every
  `DialogContent`/`DrawerContent` (`sr-only` if it should not show), never silenced with `aria-describedby={undefined}`:
  `ResponsiveModal` makes the `reading` the Description through `asChild`, or renders `description` `sr-only`.
- **A shadcn wrapper's own classes ride through `asChild` and win the merge** (2026-09-14, `ModalStatusLine`):
  `DialogDescription` hands `text-sm text-muted-foreground` down, a child running `cn(own…, className)` lets
  `tailwind-merge` keep the wrapper's, and a font-size utility also drops a `leading-*` — put the incoming `className`
  BEFORE the classes that must win, and read the result with `getComputedStyle`.
- **A guided path renders `PathCard`** (`components/ui/path-card.tsx`, since 2026-11-20; every path outside
  the Consulente): the 720px card, «Passo n di N · tema», one primary button, «Ricomincia» armed; its fields are
  `components/ui/path-fields.tsx` — an amount of euro is `MoneyField` (text, read by `lib/utils/italianAmount.ts`: a
  `type="number"` field takes the thousands dot for the decimal mark, 2026-12-04), `NumberField` for the rest; a
  two-line label inside `Label` (`flex items-center`) wants `items-start` —, its browser draft `lib/utils/pathDraftStorage.ts`. The Consulente keeps its own card
  (the rail, the slide) and imports only the class constants. Every guided path's way out is `PathBackLink`
  (`components/ui/path-back-link.tsx`) in the header at EVERY width — never hidden below `desktop:` (owner,
  2026-12-27, `e2e/paths.back.mobile.spec.ts`).

### Layout and Color Tokens
- Never hardcode structural colors in shell components — `bg-background`, `text-foreground`, `border-border`.
- **`NarrativeText` renders its own `<p>`**: its host is a `<div>`, never a `<p>` (a `<p>` in a `<p>` is a hydration
  error; 2026-11-18, «Questo mese»; held by `__tests__/narrativeTextNesting.test.ts`, a scan of `components/`).
- **Sign colors are tokens: `text-positive`/`text-destructive`**, chips `bg-positive/10`, resolved via
  `getMetricValueColor()` — no `dark:` variants; neutral for the `currency` format by design, signed currency uses
  `signChipClass`/`signTextClass`; no legacy `text-emerald-*` left (2026-08-22, 2026-09-14; `ExpenseTable`,
  `budgetProgressStyle`). **An expense type has ONE colour map** (`lib/constants/expenseTypeColors.ts`, 2026-09-14):
  `income` is the sign token `positive`, each outflow and every SERIES a chart slot. **Sign tokens mean gain and loss,
  nothing else**: a neutral delta stays `text-muted-foreground`. **A figure that PRINTS as zero takes no sign and no sign
  token** (2026-10-10; the tiles since 2026-10-12; DESIGN.md → The Lifted-Figure Rule): decide the «−» on the formatted
  text — `withTypographicMinus`, `formatEuroMinus`, `isPrintedZero`, `printedSign`, `formatSignedPercentIt`,
  `formatSignedPoints`, `formatSignedEuro` (`lib/utils/formatters.ts`, `__tests__/formatters.test.ts`; TWR, G/P and
  Storico's chips 2026-10-14/2026-10-15, `__tests__/evoluzioneTileChips.test.ts`), never on `value < 0`. The uncomposed
  sites (rest of Rendimenti and Storico, email, PDF) read the raw value on purpose: count them with
  `grep -rnE "< 0 \? ['\"]−" lib components app`, never quote a number.
- **`--warning` is near-white in light mode**: text on a `bg-warning` fill MUST be `text-warning-foreground`; a caution
  reading and the verdict's dot use `text-warning-foreground` too.
- **A chart slot is not a text colour** — `--chart-1..8` target ~3:1 on a plot area (audited 2026-08-30; ON A CARD two
  slots measured below on 2026-09-18 — re-measure, doc/guide/temi.md § Per-page blind spots). The semantic amber is
  `--warning-foreground`; only `ExpenseTable`'s chips are exempt. **A chart slot used as TEXT is held to 4,5:1** on
  `--card` and on the chip's `color-mix` fill, all sixteen blocks (`__tests__/actionColorContrast.test.ts`).
- **A computed custom property comes back as `lab()`, never the `oklch()` you authored**: a token READER parses `lab()`
  and `#hex` through `lib/utils/colorParse.ts`, the ONE parser since 2026-10-08, never asserting `/^oklch\(/`
  (`useActionColors` was dead code until 2026-09-21, `useChartColors` until 2026-10-08,
  `__tests__/chartColorsContext.test.ts`; worked example `lib/utils/actionColor.ts`).
- **Sidebar tokens**: `--sidebar-accent` is a background, `--sidebar-accent-foreground` text ON it; hover on inactive
  items `hover:text-sidebar-foreground`. **Inline `style` blocks Tailwind hover variants**: migrate to classes first.
- **CSS custom properties never reach emails or the PDF** (both render outside the DOM): the sign hexes there are
  permanently out of sync (doc/guide/email-pdf.md § Per-page blind spots).

---

## 2. Data and State Patterns

### React Query and Derived State
- **Query + invalidation, never realtime — and Firestore is not the limit** (measured 2026-09-26, the speed dossier:
  with the emulator answering in ~1 ms Cashflow still took 2,1 s and Storico 2,3 s to show a figure — browser CPU and
  the boot chain, not the database; in production a round trip is 50–150 ms, so what counts is round trips IN SERIES).
  No `onSnapshot`, no migration — asked twice, answered twice. On 2026-09-26 for Postgres/Supabase/Convex; on
  2026-11-23 for Turso (SQLite), counted on the code of that day: the browser writes 17 of the 26 collections of
  `firestore.rules` directly and reads 25 (the 25 client services that import `firebase/firestore` export 167
  functions), so leaving Firestore turns each into a server route (16–22 new route files), moves ~70 production
  modules, ~100 unit files with Firestore-shaped fakes and the 108 E2E specs with their nine seed scripts and the
  mirror, and the core (assets, expenses, the ledger, dividends, settings) moves in ONE cut,
  because its transactions cross those collections. What SQL would give — no 500-write batch, no `in` of 30, foreign
  keys, a file database instead of the JVM emulator — touches none of the measured causes, and the pages compute in
  memory on whole lists (no query aggregates on the database). Firebase Auth is a separate decision, not taken. The
  two Firestore levers are the function region (SETUP.md § Function region) and the materialized per-page summaries
  (§ Caching).
- **A page or a component never calls a read service: it reads a HOOK** (2026-09-29). One key per collection in
  `lib/query/queryKeys.ts`, one hook apiece in `lib/hooks/`: `useAssets`, `useSnapshots`, `useExpenses` (and its windows),
  `useExpenseCategories`, `useSettings` (the ONE `['settings', ownerId]`), `usePensionContributions`,
  `useAssetTransactions`, `useCostCenters`, `useGoalData`, `useDividendReceipts`, `useHallOfFame`, `useMonthNotes`,
  `useMortgageInstalments`, `useDashboardOverview`, `useBudgetConfigQuery`. **A service that computes from collections takes them as an
  argument** (2026-10-04, `getAllPerformanceData(userId, forceRefresh, inputs?)`). An imperative read (a refresh, a
  dialog reading once after a write) goes through the hook's exported
  `…QueryOptions(ownerId)` with `queryClient.fetchQuery` — same key, same reader, the global staleTime; `staleTime: 0`
  where the CURRENT document is the point («Annulla» on Impostazioni, the pre-read of its «Salva»). **A write that starts from a LIST calls the service with
  `answeredOnly`, past the query** (2026-12-29: the import's commit, the path of accumulation): a list's query hands back what it holds when nobody answers.
  **A form seeded from a document OBSERVES its hook and settles the seed during render** (Impostazioni since
  2026-10-08): the owner's first document seeds the draft, a fresher read re-seeds only while nothing is dirty, «Annulla»
  is a RE-READ (`readSettingsNow`) then a reset — never a copy kept in memory (doc/guide/impostazioni.md).
  The closing grep of a session: `grep -rn "getSettings(\|getAllAssets(\|getUserSnapshots(\|getAllExpenses(\|getAllCategories(" app components`
  — hooks and services only. Every writer invalidates the key its readers read (`queryKeys.settings.all` from the
  seven places of doc/guide/impostazioni.md § Settings — the FIVE places, `goals.all` from Obiettivi AND the assistant's
  goal card); the Budget tab's autosave SETS `queryKeys.budgetConfig.byOwner` with what it wrote instead
  (2026-12-16, doc/guide/cashflow-budget.md).
- **The expenses are read by WINDOW, and `lib/utils/expenseWindows.ts` is the ONE source of the windows** (2026-09-30):
  Tracciamento and Divisione (`trackingWindow`), Budget (`budgetWindow`, `budgetSuggestionWindow`) and FIRE
  (`fireWindows`) read `useExpensesInRange(ownerId, window)`, one key per window UNDER `expenses.all`; Storico, Analisi
  (owner's decision: a window left out only 48 rows of 1547), the cost centres and Compravendita read the whole list. **A window is the
  UNION of what its page reads** — a new reader widens it in the same commit and joins
  `__tests__/expenseWindows.test.ts`; the bounds are calendar days in both calendars, never UTC; never `placeholderData`
  on a window (doc/guide/cashflow.md § Expenses by window).
- **A page over several keys composes ONE read state** (`composeReadState`, `lib/utils/readState.ts`): `loading` while
  any query reads, `loadFailed` when any failed — then `resolveSurfaceState`. Storico reads six keys this way. A read
  only a LATER step needs may stay out of the gate if the surface carries a «ready» flag and holds what reads it
  (Compravendita's expenses, 2026-12-27, `__tests__/compravenditaClient.test.tsx`); its failure is still the notice.
- Invalidate all related caches after a mutation; **asset mutations need a dual invalidation** (`queryKeys.assets.all`
  + `queryKeys.dashboard.overview`: the Patrimonio hero reads the overview).
- `useMemo` for derived state, never `useEffect + setState`. **`forceMount` tabs deriving from a sibling's data MUST use
  React Query** (a mount-time loader runs once and the tab goes stale until reload); invalidate unconditionally on
  expense save/delete. **`initialData` on a query with a global `staleTime` silently disables its fetch** (5min +
  `refetchOnWindowFocus: false`): use `placeholderData`. Lazy-gate expensive panels with `enabled: !!userId && isOpen`
  and read **`isLoading`, not `isPending`**, on a disabled query (`isPending` stays true forever). Where a paused «Riprova» must keep waiting, read `isPending` AND the condition that enables the query (`isLoading` is false while paused), never `isPending` alone where the query can be off while the surface is on screen.
- **An async view must gate on EVERY query it reads** (queries defaulting to `[]` short-circuit into "nothing tracked
  yet" on a cold load; an additive reading with its own fallback is not part of the gate, doc/guide/stati.md) and **a failed fetch is not an empty set**: route `isError` to a `role="alert"` notice first.
- **State belonging to a subject must be stored WITH its subject**, not reset by an effect (banned by
  `react-hooks/set-state-in-effect`): `useState<{ scopeKey, value } | null>` and derive, so a stale key falls back to
  the default with no effect and no extra render.

### Dialog Form Reset
- The reset `useEffect` takes `open` in its deps, starts with `if (!open) return` and holds ONLY the react-hook-form
  calls (`reset`, `setValue`, `replaceTiers`); the dialog's own `useState` (step, status, toggles, a selected id) is
  settled during render keyed on `(open, record)` (2026-09-06, `react-hooks/set-state-in-effect`). The new-record branch
  enumerates every field and calls `replaceTiers([])`; `useWatch()` for render, `getValues()` for handlers, never `watch()`.
- Il resto — the fields the new-record branch must enumerate and `replaceTiers([])` — in doc/guide/dialog.md § Dialog Form Reset.

### Two-Step Create Dialogs (`AssetDialog`, `ExpenseDialog`)
- A form whose fields depend on a discriminant is a two-step dialog (`AssetDialog`, `ExpenseDialog`, kept in step):
  create opens on step 1, edit skips to step 2, and `setStep(record ? 2 : 1)` is settled during render, never in
  `useState`'s initializer, even where the host mounts the dialog only while open (Patrimonio since 2026-10-07; guard
  `e2e/assets.rows.spec.ts` «Nuovo after Modifica opens on step 1»).
- A marker on a label is a claim the validation honours: `*` / `(opzionale)`, the zod schema and any `onSubmit` guard
  agree (2026-08-30, Sottocategoria).
- Il resto — when a discriminant earns a step, the optional back-link callback as the `Select`'s switch, the module-level picker with `Icon` as a component, step 1 re-pointing the category — in doc/guide/dialog.md § Two-Step Create Dialogs

### Firestore Writes
- `updateDoc` only touches fields present in the object and `removeUndefinedDeep` strips `undefined`, so clearing an
  optional field needs `deleteField()` — **not allowed with `setDoc()` without `merge:true`**; `removeUndefinedDeep`
  must stay deep, preserving `Date`/`Timestamp`/`FieldValue`. **The clear-guard depends on whether partial callers
  exist**: `averageCost`/`taxRate`/`displayTicker` are written only by `AssetDialog` with a complete form, so `===
  undefined → deleteField()` is safe; `leverageRatio` also rides on plain `updateAsset` and needs the `'leverageRatio'
  in updates` guard, or a price refresh wipes it.
- **`runTransaction`: ALL `tx.get()` before ANY write** — a `get→update` loop breaks on the second doc and is invisible
  when the function is mocked; aggregate deltas per docId first (template
  `__tests__/balanceMoves.test.ts`), success toasts AFTER it returns. **The client runs a transaction AGAIN when its
  answer is lost**, even if it had landed (2026-12-30): a sum decided outside is added twice unless a repetition looks for
  its own document first (`isWritten`, `lib/services/balanceMoves.ts`), one worked out from the rows read inside is not. **A decision read
  outside a transaction is re-checked inside it** (2026-11-12; `assetTransactionsRoutes.test.ts` M1, D1, E1). Firestore rejects
  `undefined` inside an array element: `assetAllocationService.ts` builds `docData` by hand, so its array fields need a
  whitelisting serializer with conditional spreads.
- **A bare `.set()` on a server-owned doc DELETES every field its object omits, and the daily cron re-runs them all.**
  A value that disappears "sometimes" is a periodic write over a window, never a TTL (2026-09-07: the snapshot cron
  rewrites only the CURRENT month). Keep the replace and carry the hand-written fields across it
  (`preserveUserAuthoredSnapshotFields`, pinned by `__tests__/apiAuthRoutes.test.ts` → *keeps the Storico note of the
  snapshot it overwrites*); `merge: true` is the wrong fix whenever the doc holds a MAP the pipeline recomputes. A day
  inside a map document is written with `mergeFields` on its own path (`days.DD`, 2026-11-23, `dailySnapshotStore.ts`).

### Firestore Queries and the Rules
- **A `list` must carry the constraint the rule needs, or it is refused entirely**: every collection guarded by `allow
  read: if canAccess(resource.data.userId)` rejects a query that does not already filter on `userId` —
  `permission-denied` at ANY result size, and a batch built from the empty result silently does nothing
  (`deleteExpensesByImportBatch` is the correct shape). **Unit suites cannot see this**: only an emulator exercise driving
  the CLIENT SDK evaluates the rules. A `getDoc` of a document that does not exist is `permission-denied` too: in a write that
  alone means «gone», any other failure stops the save (2026-12-04, `expenseRetypeService.test.ts`). **Max 3 `.where()` calls** on a chain that will be unit-tested; a 4th breaks the
  mock chain.

- **A list is read through `readList`, never `getDocs`** (2026-12-29, `lib/services/readList.ts`, held by `__tests__/readList.test.ts`): unanswered, the SDK hands back
  the browser's own copy, empty or a part of the list, and nothing in the rows says so. `readInParts: true` where some page reads the collection by
  window or by account, and before a write or a count (`answeredOnly` on `getAllAssets` and `getAllCategories`); a hook wraps its read in `keepHeldList` (doc/guide/stati.md, cache-persistita.md).
- **The delete of a document already gone is refused, and its whole batch with it; so is a query on `documentId()` that names one** (the rule reads `resource.data`): what
  gives a balance back — a deletion, an edit, a contribution's reversal — reads the rows first (`readRowsStillThere`), never a row off the screen or a pointer, and an
   edit or a deletion writes rows and balances in ONE transaction that reads them again (2026-12-29, `expenseEditService.ts`, `expenseDeleteService.ts`).

### Caching
- **A per-user pre-computed cache keys EVERY determining input** (`performance-cache/{userId}`: a hash of the whole
  snapshot series, the base signature, the risk-free reference (`riskFreeSignature`), the dividend category; a 6h TTL covers what the key cannot;
  reads/writes `try/catch` fire-and-forget; `Date` ↔ `Timestamp` field-by-field, never JSON). **A figure whose inputs
  the key does not cover stays OUT of the document** (2026-10-04, Rendimenti's dividend yields —
  doc/guide/rendimenti.md). **A changed FORMULA is the one input no signature sees — bump `CACHE_MATH_VERSION`** (`v9`);
  verifying by hand, press **Aggiorna** (`forceRefresh`) first; a new optional field needs no bump if paired with
  `?force=true`; wire «Aggiorna» to `refresh()`, never to a bare `refetch()`.
- **`isAuthenticated()` means registered** (2026-12-25): the custom claim `registered`, which only the server writes; a user of Firebase Auth
  without it reads and writes nothing (doc/guide/accesso-registrazione.md, `e2e/registration.rules.spec.ts`).
- **Global shared cache** (benchmark, FX, ECB): natural key as doc id, no `userId`, `read: isAuthenticated(); write:
  false`; client `staleTime` = server TTL minus headroom. **A shared per-ticker cache the client NEVER reads**
  (`instrument-profile-cache`, 2026-09-28): rules `if false`, Admin SDK only, ONLY the external source's answers
  (`mergeFields` per module) — doc/guide/allocazione.md § Esposizione.
- **A page summary: a server-owned document per page and owner, fresh only while every write to an input invalidates it**
  (`PAGE_SUMMARY_KINDS`: `dashboardOverviewSummaries` 2026-10-03, `storicoSummaries` and `analisiSummaries` 2026-12-29; Admin only, no rules
  block): a new writer owes its invalidation in the same commit, and ONE call marks every kind stale; fresh = no
  `invalidatedAt`, same `sourceVersion` (bumped with the payload's shape AND with a word of a verdict or a strip it stores), same Italian day, ≤ 6 h; rebuilt in `after()` under a precondition
  (`lib/server/materializedSummary.ts`). A writer of several batches invalidates in a `finally` after ALL have ended
  (`settleAll`). A new summary = a kind, a pure first-screen module the page and the server both call, a service, an
  owner-scoped route, the mirror's list — doc/guide/panoramica.md § The materialized summary, storico.md and cashflow-analisi.md § The summary stage.
- **A control that edits or deletes a ROW of a persisted list reads `useRowActionsHeld()`** (2026-11-26,
  `components/ui/row-actions-hold.tsx`): it waits while the list on screen is a restored copy being reread, under the
  `RowActionsHold` its area mounts on the queries — `doc/guide/cache-persistita.md` § Every load rereads what it restored.
- **The React Query cache is persisted to IndexedDB** (2026-09-29) → `doc/guide/cache-persistita.md`: only the
  `PERSISTED_QUERY_PREFIXES` keys (`lib/constants/persistCache.ts`), only successful reads, never the demo uid; `gcTime`
  per prefix (`applyPersistedQueryDefaults`); seven days, for the record and for each copy in it (2026-12-30, `__tests__/persistRetention.test.ts`). **Bump `PERSIST_CACHE_VERSION` when a persisted payload's field is
  renamed, removed or retyped.** Three traps: a surface outside `ProtectedRoute` gates on `useIsRestoring()`; the cache
  is forgotten at sign-out by the provider (`SignOutCacheGuard`); the persister's first write is immediate
  (`e2e/freshness.spec.ts`). Rollback `NEXT_PUBLIC_PERSIST_QUERIES=false`.

### Server Layer and API Authorization → `doc/guide/server.md`
- Route = auth → validate → fetch → ownership check → delegate → return, with no Firestore queries or business logic in the handler. The Admin SDK bypasses Firestore rules, so ownership is checked after the doc loads. **Owner-scoped routes call `assertCanAccessAccount(decodedToken, ownerUserId)`** and never fall back to `decodedToken.uid`.
- **A route handler authenticates with the Bearer token, never with the session cookie** (2026-12-30, `__Host-nwt-session`, which tells a server PAGE who is signed in): a cookie travels with any site's request. A route that one day read it would owe the origin test (`isSameOriginRequest`), the revocation check and a test of its own. Held by `__tests__/sessionRoute.test.ts` (a scan of `app/api` and `lib`) and `apiAuthRoutes.test.ts`; doc/guide/server.md § The session cookie.
- **A page with the user's figures in its HTML** (2026-12-30, the Panoramica alone): the session's uid equals the viewer the browser names in a cookie of its own; the owner passes `canAccessAccount` at every render; the answer is `private, no-store`. It is dynamic, so it takes a `loading.tsx` of its own, in a route group; held by `__tests__/panoramicaSeedServer.test.ts` and `e2e/overview.seeded.spec.ts`; doc/guide/panoramica.md § The figures in the HTML.
- **A date in a request is a STRING first** (2026-10-04): every request date goes through `isoDateSchema` + `parseOr400` in `lib/server/validation.ts`, never an `as { … }` cast. On its own, `z.coerce.date()` turns `null` into 1970-01-01, which gives a 200 instead of a 400. Pinned by `__tests__/performanceYieldsRoute.test.ts` and `serverValidation.test.ts`.
- **A Vercel Function never `require()`s an ESM-only package, on any Node version** (2026-10-08, PR #436): `package.json` `overrides` → `jwks-rsa ^3.2.2` and `engines.node` `"24.x"`, held by `__tests__/vercelConfig.test.ts`. Grep a new server dependency's `require(` calls. The emulators cannot see this; only a real token on a deploy shows it.
- **`tsc` does not protect a `server-only` module** (2026-09-06): importing one from a client page type-checks and only fails in the browser. Client pages read through a client reader (`lib/services/dividendReceiptsService.ts`), and tests mock it with `vi.mock('server-only', () => ({}))`.
- Il resto — the cron routes and `CRON_SECRET` (`/api/portfolio/snapshot` keeps `cronSecret`), the `Server-Timing` header (`lib/server/serverTiming.ts`, its stages, the recorder, counts beside the body), `REGISTRATION_WHITELIST` without `NEXT_PUBLIC_`, the files and the suites — in `doc/guide/server.md`.

### Dynamic Imports and Module Hygiene
- **Components must be at module level** — one defined in a render body is a new type every render (remount,
  `AnimatePresence` enter never plays, `useEffect([])` re-fires, the React Compiler throws).
  **`react-hooks/static-components` flags ANY component obtained from a call during render, `useMemo(() => lazy(…))`
  included** (2026-09-06): only a property read of a module constant passes — `LAZY_CATEGORY_ICONS`
  (`IconPickerPopover`), one chunk per icon since 2026-09-30 via `components/expenses/categoryIconLoaders.ts`, never
  `import('lucide-react')` by name nor `lucide-react/dynamicIconImports` (+49 KB gz); a new name needs its loader
  (`__tests__/categoryIcons.test.ts`) — doc/guide/cashflow.md.
- **A library several pages use goes behind ONE module of real code** (2026-09-30): recharts only from
  `components/ui/charts/recharts.ts`, which binds `export const X = RechartsX` — Turbopack batches a library by where it
  is ENTERED (four identical 350 KB copies, one per page) and a barrel of bare re-exports is transparent to it;
  `perf:budget`'s `libraryCopies` is red at two copies.
- **A chart is a `lazyComponent` at MODULE level** (`components/ui/lazy-component.tsx`; 2026-09-30 for what is closed by
  default, first screens too since 2026-12-26) with a `fallback` of the chart's OWN height (`layout-shift` 0), or sits
  inside a module that is one (a lazy tab, a Dettaglio's body): no page, layout or template reaches recharts statically,
  held by `__tests__/rechartsOnDemand.test.ts`. **Not
  `next/dynamic`**: React.lazy + Suspense suspends on every first render and React 19 holds a committed fallback
  ~300 ms. Preload with `usePreloadWhenIdle(ARRAY, enabled)` — a module-level array, `enabled` = the page's data is in
  (an «idle» browser waiting on Firestore is not idle: +130 ms on Analisi) and, where only one width draws the chart,
  that width (Patrimonio's sparkline, phone only, 2026-10-07). **A chart the FIRST SCREEN draws is preloaded at mount**
  (`usePreloadWhenIdle(ARRAY)`, no `enabled`: its code must be there when the data lands): the plot is a component of its own
  that fills the box the tile keeps, `fallback={<PlotPlaceholder />}` (Storico, FIRE: `lazyHistoryPlots.tsx`,
  `lazyFirePlots.tsx`). **Every chart on demand takes `ChartFailure` as `lazyComponent`'s second argument, a group of tiles or a
  whole tile `SectionFailure`, a whole TAB `TabFailure` (Impostazioni: `failureOf`, the notice inside the tab's panel)** (owner, 2026-12-27; `components/ui/{chunk-failure,tab-failure}.tsx`, doc/guide/stati.md): a download that failed
  says so, with «Riprova»; held by the scan in `__tests__/chunkFailure.test.tsx`, which names the one exception
  (`AssetRow`'s sparkline). Lazy the PLOT, never the section that owns the trigger;
  decide an empty series outside the lazy module (a Dettaglio's body decides its own); import types only from it. **A lazy TAB's fallback is the tab's own
  loading state, control rows included** (2026-10-06, `components/cashflow/CashflowTabSkeletons.tsx`,
  `e2e/lazyTabLanding.ts`). Worked examples: `PerformanceDettaglio`, `ConfrontoAnnualeSection`, `FlussoTile`, the four
  lazy FIRE tabs, Cashflow's four non-default tabs, `AssetRow`'s sparkline. **Impostazioni's five non-default tabs are the written exception** (2026-12-26): their fallback is the page's own skeleton inside the tab's panel (they draw from the page's draft and have no loading state of their own). **A lazy tab that stays mounted asks for its code again at every press** (`preload()` in the tab's handler): a failed download would otherwise wait for «Riprova» (Cashflow and Impostazioni, `e2e/bundle.lazy.spec.ts`, `e2e/settings.lazy-tabs.spec.ts`; a tab rendered only while active remounts and needs nothing). **Next prefetches every shell link's route,
  client chunks included, once the page has been quiet for a second** (`ShellPrefetchGate`; before, a link prefetches
  only on pointer, touch or focus): only a chunk reached solely by an `import()` stays unfetched (`doc/guide/velocita.md`, «Il
  prefetch dei link della shell»).
- **A dialog on demand** (2026-12-25): a dialog's code is not part of a page's first load. A `lazy<Area>Dialogs.tsx`
  module exports each through `lazyComponent`; the page renders it only while it is needed, with `fallback={null}`,
  and preloads the module's array with `usePreloadWhenIdle(ARRAY, <the page's data is in>)`; nothing but types is
  imported from the dialog's own file. **The page's dialogs sit behind ONE `import()` target** (an `export … from`
  module: the files it pulls arrive together): one `import()` per dialog cut the shared modules into more files and
  added 0,8–2,8 KB gz to four other routes. **Measure every route before choosing**: for Impostazioni's five tabs (2026-12-26) it was the other way round, one target put two routes over their ceiling (doc/guide/impostazioni.md § The tabs on demand); Storico's PDF dialog has a target of its own for the same reason (`/dashboard/primi-passi`). **While the code is on its way nothing covers the page**, so the latest press wins, a switch of tab drops
  what is still waiting and a delete drops that record's own (at the confirm and again once done), and a dialog without `returnFocusTo` of its own gets the opener from the page. A dialog that was mounted closed (Cashflow's, 2026-12-26) is rendered behind `useOpenedOnce` and stays mounted after its first opening: every press that opens it calls `preload()` again, or a failed download leaves that button dead, and «dropping» one sets it closed, never unmounts it. Held by
  `__tests__/lazyDialogs.test.ts`, `e2e/bundle.lazy.spec.ts` and the route's ceiling; worked example:
  `components/assets/lazyAssetDialogs.tsx` (doc/guide/patrimonio.md).
- **A surface shown only part of the year, or behind a gate, keeps its weight out of the page's first load**
  (2026-12-17): the gate reads a module that imports nothing heavy, the read and the drawing are a `lazyComponent`
  mounted only when the gate opens. Turbopack keeps every module a page `import`s, whichever function it uses: the
  budget review's invite, imported statically, put 9,3 KB gz on every Assistente visit (pinned by
  `__tests__/budgetReviewInvite.test.ts` § module hygiene; doc/guide/revisione-budget.md § Gli inviti).
- Pure `lib/utils` modules reach `calculateAssetValue` **injected** as a `valueOf` param (`allocationUtils`,
  `pensionFire`) or **imported directly** with the test mocking `@/lib/firebase/config` + `firebase/firestore` +
  `authFetch` + `dashboardOverviewInvalidation` — check the precedent. **Functions that call `new Date()` internally are
  untestable**: pass `now: Date`. **shadcn vendored surface policy**: `components/ui/**` is knip-ignored and standard
  shadcn API stays even at zero references; only custom additions made in this repo get deleted.
- **`firebase/firestore` never on the static graph of the root layout, the public pages, the dashboard's shell or the
  Panoramica** (2026-12-25, `__tests__/firestoreOffTheRoot.test.ts`, on the walker `__tests__/staticImportGraph.ts`):
  `lib/firebase/auth.ts` for Auth, `lib/firebase/config.ts` for `db`, and a module-level `const loadX = () => import(…)`
  called in an effect or a handler for a service the root needs. A write behind such a loader says what happens when the
  file does not arrive. A test mocks `@/lib/firebase/config`, never
  `@/lib/firebase/auth` (`__tests__/firebaseAuthSetup.ts` hands over its `auth`); without that mock it hangs to its timeout.
- **CSS custom property liveness — the 5-check sweep.** A token is live if ANY holds: `var(--name` in `.ts/.tsx/.css`;
  if mapped via `@theme`, the **generated utility name** appears (grep `bg-X`, not the variable); `getPropertyValue`; an
  internal chain; the vendored-surface contract. A confirmed-dead token leaves **every** theme block in one commit.
- **A page never reads `searchParams` for a UI-only parameter** (2026-11-21): it turns a prerendered route
  dynamic (○ → ƒ) and perf:budget reads none of its chunks, unless `perf/budget.json` lists it in `served`. Read it in the client with `useSyncExternalStore` on
  `window.location.search`, on EVERY render — never once at mount: a client navigation mounts the page before the URL
  changes (`components/allocation/piano/PianoClient.tsx`, `__tests__/pianoClient.test.tsx`, «Rivedi dal modello» in `e2e/accumulo.piano.spec.ts`).

### Shared Constants and Fixed Hooks
- **Rule of Three**: a map used in 3+ files lives in `lib/constants/<domain>.ts`. The canonical symptom of a duplicated
  `Record<Type, string>` is one copy missing its `dark:` variants — illegible in dark mode with a clean `tsc`.
- **A savings rate goes through `readSavings` (`lib/utils/savingsRate.ts`)**: below −100% (`SAVINGS_RATE_FLOOR`) or
  without income the app speaks in euros («Finora hai messo da parte −497 €: le spese superano le entrate»), never «il
  −16567%»; an income BELOW ZERO (a bond's accrued interest paid) is a deficit that holds it, never «nessuna entrata»
  (owner, 2026-12-27): a sentence tests `isIncomeBelowZero` / `hasNoFlow`, never `income <= 0` alone; `meaningfulSavingsRate` is the number-or-null door, `weightedSavingsRate` the average of a window (Σ
  saved / Σ income, never a mean of rates). A negative rate keeps the typographic minus (`withTypographicMinus`).
  2026-11-12; pinned by `__tests__/savingsRate.test.ts` and by the grep
  `grep -rnE "/ ?\(?[A-Za-z_.]*([Ii]ncome|[Ii]nflows?)\)? ?\* ?100" lib components app`, which prints only
  `savingsRate.ts`, `savingsRateBadge.ts` (last month ≥ 30%, positive by construction), `landingSampleData.ts`, the
  income variation of `dashboardOverviewService.ts` and `whatIfSummary.ts` (a share of income lost, not a rate).
- **A phone's closed verdict is `lib/utils/closedVerdict.ts`** (2026-12-23): the PAGE applies `composeClosedVerdict(verdict,
  strip)` — never the builder, never on an empty state's instruction —, the builder's test asserts
  `closedVerdictViolations` empty, and a new `export function build<Page>Verdict` joins `CONTRACT_CHECKED` or, with its
  reason, `CONTRACT_EXEMPT` in `__tests__/closedVerdictRegistry.test.ts`, or the suite is red. The same test scans the pages: whoever
  draws a `VerdictStrip` passes `closedVerdict`, or the call itself, to the element that draws it (2026-12-24); one whose first screen a pure module composes is named in `COMPOSED_BY` (2026-12-29). A builder whose strip may send the first sentence
  away names the button in both outcomes: `restLabel` for the rest, `titleOnlyRestLabel` (`restLabelOf`, the first sentence named first) for the
  strip that sends the whole sentence behind it. With no strip the builder cuts, and
  passes its model through `cutOnlyWhenLong` (whole up to 160 characters; Storico too, without a last year); `staysWhole` keeps a one-line sentence in view beside a strip (2026-12-24); a page that
  cuts on a phone only passes `restOnPhoneOnly` to `useMobileSections`. The rule: DESIGN.md → The Binding-Clause Rule.
- **Declare N fixed hook instances with `enabled: false` for the inactive ones — never loop over hooks.**
- **Yahoo module asymmetry** — funds `topHoldings` → `sectorWeightings`, stocks `assetProfile` → `sector`, the two
  maps in `lib/constants/exposureSectors.ts`, two MODULES of one per-ticker document since 2026-09-28:
  doc/guide/allocazione.md § Esposizione — the per-ticker cache and Yahoo's two modules.

---

## 3. Domain guides

The per-area rules live in `doc/guide/`. Each entry below is the **stub** — the 3–4 things to
know before opening the guide — then the pointer. In code comments and the other docs,
`doc/guide/<f>.md § <name>` resolves to a `##` heading kept verbatim from the section name this
file used to carry.

### Panoramica → `doc/guide/panoramica.md`
- Overview data flows through `GET /api/dashboard/overview` + `useDashboardOverview()` only — no page-level fan-out, no full-history expense queries; `dashboardOverviewSummaries/{userId}` is server-owned, fresh for the Italian day, and every write to an input invalidates it, with every other page summary — a new writer owes its invalidation (§ The materialized summary). Both endpoints owner-scoped.
- `topMovers`/`marketEffect` are MARKET return, never the user's flows: `[]` when the previous snapshot has no `byAsset`, `null` when not attributable (≠ measured 0).
- Every sentence comes from `overviewNarrative.ts`; a falling month blames the market only when `marketEffect < 0`. The month's and the year's change stand on the LIVE total, never on the stored snapshot, and the residual is named part by part (`residualParts`, 2026-12-16). `resolveDeclineCause` (`lib/utils/periodSales.ts`) is the ONE decision for Panoramica, Patrimonio and the email (the tax in the headline, 2026-09-13), `resolveTaxedGrowth` its twin for a month that did NOT fall (2026-09-19).
- A driver subject missing from `CLASS_SUBJECTS` drops the clause, never prints itself; the page has no «Dettaglio» of its own.
- Il resto — the mobile composition (§ Composizione mobile), `salesNarrative.ts` (the shared words), the tax headlines, the month's split and `monthFlows` (pension paid in, principal repaid), the first steps' flags and tile (`primiPassi.ts`; absent = unknown), the trade-aware market, the lived savings rate, the category deep link, the hero (daily 3M, step-down), the superseded-pattern rule, the Italian-copy trap — in `doc/guide/panoramica.md`.

### Primi passi → `doc/guide/primi-passi.md`
- `/dashboard/primi-passi` walks the three steps of `resolvePrimiPassi` (`lib/utils/primiPassi.ts`), one screen each; each screen opens the dialog that already writes its answer or saves the snapshot — the path writes and remembers nothing: every close refreshes what the steps read.
- The instrument's door waits on the ledger's meta (`useEnsureAssetLedger`, shared with Patrimonio); the snapshot waits on the instrument; every sentence in `primiPassiNarrative.ts`; no phone layout.
- The Panoramica's tile: the owner's steps, the viewer's «Nascondi» (`userPreferences/{user.uid}`); the static page reads `primiPassiRow.ts`.
- Il resto — the doors, the snapshot line's clock, the done card's 60/40 line, the tile, the blind spots — in `doc/guide/primi-passi.md`.

### Patrimonio · Asset Pricing, FX and Assets → `doc/guide/patrimonio.md`
- "Does this asset have a market price?" is ONE rule in `assetPricing.ts` (`hasMarketPrice`/`requiresManualPricing`); a new hand-valued type goes in `MANUALLY_VALUED_TYPES` and nowhere else.
- **A debt is a `loan` ASSET worth minus its principal** (2026-10-10, `LOAN_ASSET_TYPE`, the sign in `calculateAssetValue`): the property stays GROSS, the loan sits in the class of what it finances (`realestate` when `financedAssetId`, else `cash` = negative liquidity), out of every Rendimenti base, out of FIRE with the primary residence it finances. **In the Allocazione a loan FOLLOWS what it finances** (2026-10-17, `resolveAllocationRoleWithin`): a mortgage takes its property's role (excluded home → nets the excluded figure; a property in the allocation → nets Immobili in the base), a personal loan nets Liquidità in the base; never a plan's leg, its stored `allocationRole` inert. **Its «Intestatari» follow the property's quotas too** (`resolveAssetOwnership`, lib/utils/assetOwnership.ts; an asset is divisible by QUOTA since 2026-10-17 — `Asset.ownerShares` in units or percent + `ownerMemberId` as the rest, the ONE slice primitive `lib/utils/assetSlice.ts` shared with the goals' quotas, units past the quantity declared «quote da riassegnare», never rescaled; since 2026-10-18 every group measured on the VALUE and on the PRICE OF CARRY — `costOf` = `costBasisOf` of `patrimonioSummary.ts` injected beside `valueOf`, the tile's «Valore | Carico» `AsideToggle` —, an asset with no PMC at its value, a quoted one declared, never left out). Where the debt lives on the document is `debtBalanceField`'s alone (a loan's `quantity`, a legacy property's `outstandingDebt`, read-only since the one-shot migration `loanMigration.ts`).
- GBp (pence) ≠ GBP — normalize `price / 100` before any FX; never call Frankfurter from the browser; `quantity = 0` marks a sold asset — or one created empty for a plan (`Asset.createdEmpty`).
- A Borsa Italiana bond quote is `% of par`, always, and `lib/utils/bondPricing.ts` is the ONE conversion (`quote / 100 × nominal × coefficient`, nominal **1 €** by default). Never re-implement nor guard it on `nominal > 1` (#340).
- Every G/P, tax estimate, YOC and PMC cell stands EUR against EUR through `lib/utils/costBasisEur.ts`: `costBasisPerUnitEur` (the fee-free PMC) for every G/P, YOC and PMC cell, `fiscalCostPerUnitEur` (purchase fees included) for every tax estimate (2026-11-12); `undefined` without a EUR PMC — print nothing, never dollars against euros.
- Two tabs (Posizioni · Andamento, `?tab=`), only the active one mounted; a Δ is a UNIT-PRICE variation, not P&L; `isHeld` gates every count/share/sum; the page owns every dialog.
- Il resto — the mobile composition, the «Mutuo» tile (one per LOAN), the loan migration, BTP€i, `hasCostBasis`, `MIN_ANNUALIZABLE_DAYS`, the instrument driver, `suggestIsLiquid`, the cash-account picker, the article helpers, the failed-overview branch, the `averageCostEur` backfill, `useEnsureAssetLedger` (ledger meta), `patrimonioSummary.ts` — in `doc/guide/patrimonio.md`; **Strumenti** (sold out WITH operations → a closed group; never deleted over them, 409) in `doc/guide/patrimonio-strumenti.md`.

### Patrimonio › Strumenti → `doc/guide/patrimonio-strumenti.md`
- Quantity 0 AND a row in the Registro → the instrument leaves the table for ONE closed group (`ArchivedInstruments`, under the table and the phone rows; `isArchivedInstrument`, `lib/utils/instrumentArchive.ts`): «venduto il», «Movimenti», «Compra», no edit, no trash; «Mai comprato» and a zero with no row stay in the list; every instrument in the group → `ALL_ARCHIVED_SENTENCE` in place of the table.
- An instrument with an operation of the owner's in the ledger (the migration's opening position aside) is NEVER deleted: `DELETE /api/assets/[assetId]` reads the trades first and answers 409 `has-ledger-operations` with the count (`AssetDeleteRefusedError`), the trash toasts `describeDeleteRefusal` and does not arm; an opening position alone goes with its instrument. A sale whose asset is gone reads `DELETED_INSTRUMENT_NAME`.

### Patrimonio › Andamento → `doc/guide/patrimonio-andamento.md`
- Each instrument × the twelve months from monthly snapshots (`buildInstrumentMatrix`, `lib/utils/andamentoMatrix.ts`, pure): «Prezzo %» the UNIT price (`snapshotUnitPrice`) on the shared heat scale, «Valore €» net of the month's trades — a purchase is not a gain; «Storico» (`?anno=storico`); `hasNoMarketPrice` (fund, account, loan, property) is a sentence, a fund net of its contributions; «Classi»: weights in points, never coloured; the line is daily from `MIN_DAILY_POINTS` days on the current year, months and then days elsewhere.
- No snapshot · not held · held with no base are three cells; a month is never bridged; the tab is a `lazyComponent`, its panel the only one mounted; a scrolling table is a focusable, named `role="region"`.

### Patrimonio › Compravendita → `doc/guide/compravendita.md`
- A guided path (the Consulente's card) that records ONE event of a house's purchase or sale — preliminare, then rogito — the day it happens or AHEAD of it (2026-12-04: the net worth does not move before the day — every transfer and expense is a row in calendar, what is no row waits on the property's `scheduledEffects` and lands with `applyDueAssetEffects` in the snapshot route, the loans born at zero with `startsOnIso`; a series can fall on the last day of each month, `recurringDay` 31); `buildRealEstatePlan` (`lib/utils/realEstateOperationPlan.ts`, pure) turns the answers into steps of the app's own pieces, `executeRealEstatePlan` runs them through the services that own each write, NOT atomically: the first failure stops and the page names what landed.
- Costs are SPENDING, never the property's value; a purchase creates the property at zero and the transfers raise it, the mortgage's principal lands on the value when the loan opens (`adjustProperty`; beyond the residual, `disburseMortgage` credits the excess to the account, no row); a sale first brings the value to what the buyer still pays (the «Rivaluta» line, up or down), closes each loan WITH THE PRICE (`payOffWithSale`: debt and value fall together, no row — a `debt` payoff row would count as spending everywhere while the price is a transfer), transfers the net out and stops the series of the house after the rogito. A premium paid by a loan is no spending row: its instalments are.
- «Legata all'immobile» (`Expense.propertyAssetId`, 2026-10-21): the house a row belongs to — the form, «Collega la serie a un immobile…», the purchase path; a row repaying a loan that finances a house belongs to THAT house first (`houseOfRow`, `lib/utils/propertyLink.ts`). A sale proposes only the house's series (`isProposedToStop`), never by word or type.
- Every cost row's category: the default of Impostazioni › Spese (`realEstateCostCategories`, a LIST so `merge: true` replaces it whole) else `suggestCategory` (specific words first, broad words on the shortest category name), of an allowed type (`REAL_ESTATE_COST_TYPES`).
- Il resto — the screens and the prefill, the policies, the executor's refs, the plain transfer out of a property, the blind spots — in `doc/guide/compravendita.md`.

### Asset Trade Ledger → `doc/guide/registro-operazioni.md`
- ALL trade money-math (replay, PMC, realized P&L, XIRR, invested capital) lives in `assetTransactionUtils.ts`, pure; the service/route layer is a thin atomic writer. A new `AssetTransactionType` updates the replay switch, the zod schema AND `TransactionDialog`.
- Writes are Admin-API-only, all reads before any writes, derived fields written in-tx (never via `updateAsset`); ledger-type edits go through `updateAssetMetadata`. A settlement moves CENTS (`lib/utils/cents.ts`), and a sell credits proceeds − fees − `withheldTaxEur` (2026-09-20); realized P&L and XIRR stay gross of the tax.
- The migration baseline (`isBaseline` BUY) NEVER stamps `holdingStartDate`; a replay returning `holdingStartDate: undefined` means leave the doc untouched (never `deleteField()`).
- A trade date's ONE floor is the asset's OWN baseline (`BASELINE_NOT_FIRST`), its ceiling the future (2026-09-13); the meta's `baselineDate` is NOT a floor.
- Per-transaction derived data comes from `replayTransactionsWithEffects` (one pass), never a replay per prefix.
- The PMC is fee-free, every tax reads `fiscalCostPerUnitEur`; a trade's fee row and a bond's rateo rows are written in its transaction (`tradeFeeExpense.ts`, `accruedInterest.ts`).
- A foreign trade (2026-11-23): price and fee in its currency, an optional euro total; `resolveTradeFx` (`lib/utils/tradeFx.ts`) stores the rate it implies, or the ECB day's.
- Il resto — settlement timing, `averageCostEur` backfill, `resolveBondPrice`, `totalReturnAssets`, static copy, FX, the Assistente's trade card (2026-11-30) — in the guide.

### Cashflow — expense mechanics → `doc/guide/cashflow.md`
- Category names are NOT unique: group by `getCategoryKey`/`getSubCategoryKey`, display via `resolveDisplayLabels`.
- Income positive, expenses negative, `net = sum(income) + sum(expenses)`; classification ALWAYS by `type`, never by the sign of `amount`. Crossing the transfer boundary flips the sign and the BATCH paths refuse it; a `transfer` IS its two accounts (the schema refuses it otherwise).
- A recurring expense is N real future-dated rows sharing `recurringParentId`, not a rule; `canTypeRecur` = `fixed`/`variable`/`debt` only; `MAX_RECURRENCE_OCCURRENCES` keeps the batch under 500; a monthly `recurringDay` of 31 is «the last day of the month» (`LAST_DAY_OF_MONTH`, the clamp does it — no field).
- A linked row moves its account ON ITS OWN DATE (`lib/utils/cashSettlement.ts`, 2026-09-19): `balancePending` until `settleDueBalances` runs in `/api/portfolio/snapshot`; the flag ABSENT means applied; edits and deletes move only what was applied.
- CSV import: MANDATORY preview, undo by `importBatchId`, category identity is (name, type). ONE drill destination (`handleEntitySelect`); Sankey ids are built from ids.
- **A row's fee is a row of its own, on ANY row and on every occurrence of a series** (2026-10-10, `lib/utils/expenseFee.ts`; a transfer's alone until then — the stored field names `transferFeeExpenseId`/`feeOfTransferId` keep their birth name): created in the same batch as its parent, edited from it, deleted with it — a SERIES delete gives the fees' balances back too (`getFeesOf`), from the tab AND the table. A `debt` row repays a LOAN (`debtAssetId`); «Estinzione anticipata» (`isDebtPayoff`) is all principal. A transfer may land on a property priced 1 (a deposit), and start from one (a sale, 2026-10-21, `lib/utils/propertyTransfer.ts`: never above its value, no fee, a property on one end only).
- Il resto — le sei regole per esteso, `linkedCashAssetId` su ogni occorrenza, «Collega la serie», lo schema del transfer e la sua spec, la commissione come riga propria (`expenseFee.ts`), la rata che riduce il debito per la QUOTA CAPITALE (`mortgageRepayment.ts`), l'estinzione, il trasferimento su un immobile — in `doc/guide/cashflow.md`.

### Cashflow › Tracciamento → `doc/guide/cashflow-tracciamento.md`
- ONE period axis, two slices: `expenses` feeds the verdict and every tile; `filteredExpenses` feeds ONLY the Movimenti list. Never route a tile through `filteredExpenses`; the phone bar's picker is a second HANDLE on the same `period`, never a second axis.
- A period is its WHOLE calendar span; what has not happened is DECLARED (chip «In calendario», sign colour dropped). `isScheduledRow` = after today by Italian calendar DAY (`isItalyDayAfter`), shared with `budgetUtils` and `costCenterSummary`.
- The verdict judges what has HAPPENED (`settleTotals`, 2026-09-14), then says where the calendar takes it. The month in progress is compared with the SAME DAYS of the previous month (`currentComparisonWindow`/`previousComparisonWindow`); a previous period is honest or absent.
- «Da inizio anno» (`Period.kind = 'ytd'`) and «Anno corrente» (`'current'`, full-year delta since 2026-08-30) are different windows, never one.
- Every number from `tracciamentoSummary.ts`, every sentence from `cashflowNarrative.ts`.
- Il resto — the mobile composition (§ Composizione mobile; the five tabs' shared contract — `forceMount`, prefixed ids, a memory per tab, `active` — in `doc/guide/cashflow.md` § The tabs load their code on demand), the verdict's two sentences, `previousPeriod`, the two windows anchored to today, the month-end projection, the feed, the mobile filters, the Movimenti reading, «Intestatario» (`lib/utils/movementsOwnerFilter.ts`, `memberNames`) — in `doc/guide/cashflow-tracciamento.md`.

### Analisi — a verdict over tiles → `doc/guide/cashflow-analisi.md`
- FOUR axis modes (`Da inizio anno | Anno corrente | Anno | Storico`); `ytd` and `current` are not the same window.
- A running year is NOT clipped (`periodExpenses` takes the whole calendar year); the pacing compares year vs year−1 on the period's own span (`resolveComparisonScope`), the running MONTH on the same days of its baseline (`throughDay`, rows through `dayOf`), plus the shared `scheduledSentence`. The history CLOSES on the current year (`availableYears`, the Storico slice, the two charts' `BucketCeiling`): a plan's rows in 2043 are a calendar, not years.
- The Scheda is a tile of the grid; every entry point lands through `handleEntitySelect`; URL focus is three FLAT params (`?focusType&focusCat&focusSub`); closing it returns the focus to its opener. Its pace divides the LIVED total by the months lived (`computeEntityRunRate`: `livedTotal`/`livedMonths`), the projection takes the calendar as a FLOOR under the pace, and its period carries the page's `throughMonth` cut.
- Every number has one source (`analisiSummary.ts`, `comparisonDeltas.ts`); every sentence from `analisiNarrative.ts`/`cashflowNarrative.ts`, never a component.
- Il resto — the mobile composition (§ Composizione mobile; THE tile «Dove vanno i soldi», 2026-11-12), «Cosa è cambiato» and the anomalies as its sentence, the Periodo pacing, the Flusso inside «Dettaglio», lazy (2026-11-12), `EntityDossier`, the Sankey rules, the optional Flusso by 50/30/20 role (`spendingRoles.ts`), the Flusso's drawing below 640px (a share bar and rows, a legibility threshold of the chart), Playwright — in `doc/guide/cashflow-analisi.md`.

### Cashflow › Budget → `doc/guide/cashflow-budget.md`
- Opt-in (`reconcileBudgetItems` never auto-creates); NO period axis (always the current Italian month; annual budgets are year-to-date on their own Off-Axis tile).
- ONE projection rule, the app's: `buildSpendingForecast` over the month's spending SPLIT at today (`spendingProjection.ts`, shared with Panoramica/Tracciamento); a FIXED category never follows the pace; `MIN_FORECAST_DAYS` (4).
- Risk vs fact: «Categorie a rischio» = projection over amount AND not over yet; a budget already over is a fact for «Avvisi». No row in two tiles. A threshold is a fact of what is BOOKED (`BudgetAlert.spent` = up to today), read against the calendar of its own window (`calendarPct`, `aheadOfCalendar`): the amber is for the rows ahead of it only. «Speso» is `spentToDate`; the scheduled rows are their own clause in every sentence (2026-09-14).
- The ceiling IS historicised by the cron (phase 8, one doc per month, `budgetHistory/{uid}/months/{YYYY-MM}`, `allow write: if false`). The crossing day is a fact of the EXPENSE DATES, never a cron's memory.
- Il resto — the mobile composition (§ Composizione mobile), `summarizeCeiling`, the two-face KPIs on `exceeded`, `BudgetTrack`, the `cashflow:add-budget` event — in `doc/guide/cashflow-budget.md`.

### Revisione annuale dei budget → `doc/guide/revisione-budget.md`
- Pure, no reader yet (2026-12-15): `buildBudgetReview` (`lib/utils/budgetReview.ts`) measures the last closed Italian year with Budget's own `getMonthlyActualsForItem` (the ONE gate `countsTowardBudget`) MINUS the loan payoffs, never with `spendingReview.ts`'s totals (they keep the rows «Fuori dal budget»).
- A monthly amount is the coverage amount (75% of the counted months, step 10 €), an annual one the total up to 50 €; proposed only past BOTH thresholds (20 € AND 15% · 100 € AND 15%); a cut never under what the year before asked; under six counted months nothing.
- `applyBudgetReviewProposal` (`budgetReviewApply.ts`) applies ONE proposal to a configuration read just now: `gone`, `changed`, `exists`, `invalid-before`; the ceiling moves only as a consequence of a raise. Every sentence in `budgetNarrative.ts` § «Revisione annuale», which imports the review's types only.

### Centri di Costo → `doc/guide/centri-di-costo.md`
- NO period axis, by decision (2026-08-23): a project's cost is its whole cost; every figure is lifetime («in totale») unless the tile names its window.
- `summarizeCenter` splits rows at today: booked ones are the cost; scheduled ones get an «in calendario» chip, feed a window's end and a ceiling's `spent`, and are NEVER summed into the total.
- A CENTER HAS NO PACE (2026-09-18): a window's end is booked + calendar (`ytd + yearScheduled`), never `projectWindowEndWithScheduled`. Budget keeps its pace — do not unify; a monthly ceiling reads Budget's `summarizeCeiling` but re-derives `exceeded`.
- The open center lives in the URL (`?tab=cost-centers&center=<id>`); a new center opens on `firstFreeColorKey`, and existing documents are never re-coloured.
- Every number from `costCenterSummary.ts`, every sentence from `costCenterNarrative.ts`. Any count next to a destructive action comes from the same read the mutation runs (the rows are grouped in memory from the expenses key since 2026-09-29).
- Il resto — the mobile composition (§ Composizione mobile), risk vs fact (`exceeded`/`atRisk`) and the detail's ranking, the retired picker, the backdated row, how the detail lands and refocuses (`data-center-row`), `CenterStackBars`, «Collega spese…», session-only lenses — in `doc/guide/centri-di-costo.md`.

### Cashflow › Divisione → `doc/guide/cashflow-divisione.md`
- Opt-in, on Tracciamento's period axis. ONE field carries the feature: `Expense.personalMemberId`; absent (or `null`) MEANS «in comune» (so no migration). Members are Previdenza's `FamilyMember`s, never a second list. Writing it is a FOUR-place fan-out.
- The share is NEVER invented: `resolveSplitBasis` returns `unavailable` (with `missingNames`) below two people or when one person has no income attributed in the period; every split figure is then `null`. The base is the PERIOD's attributed income, WHATEVER its category (owner's decision, 2026-09-27; labor-only from 2026-08-31 until then) — do not «stabilise» it silently.
- Income left «in comune» pays the pool FIRST (2026-09-27): the shares divide `CommonSpending.toSplit = max(0, total − income)`, a `surplus` is declared and never distributed. A residual is of money that has MOVED (2026-09-21): the page prints and colours `remainingBooked`; `remaining` is the whole period's.
- `allocateByShare` charges the rounding residual to the LARGEST share and re-rounds — untestable on two shares (they cancel), test on three.
- Il resto — the mobile composition (§ Composizione mobile), `unattributedIncome`, the booked pool net of the income received and the «Da dividere» row, the calendar as a separate clause, `laborIncomeCategoryIds` no longer read, the readers outside the tab (`movementsOwnerFilter.ts`), the deleted-member bucket, the dialog control, `effectiveTab`, the one-cell people row, the verdict-explains/tile-instructs split, «Attribuisci spese» — in `doc/guide/cashflow-divisione.md`.

### Cashflow › Dividendi · Dividends and Coupons → `doc/guide/cashflow-dividendi.md`
- RECEIVED AND ANNOUNCED ARE NEVER ONE FIGURE — kept apart everywhere; `summarizePayments` returns two halves, no sum.
- ONE period axis (`resolvePeriodBounds`, upper bound = end of the period's unit, NOT today), the announced money ON it; filters narrow only the list. TWO POPULATIONS, NAMED: verdict and inventory read the REGISTRY (sold included); Affidabilità and Chi paga di più the HELD portfolio (`heldAssetIds`).
- A PENDING RECORD FOLLOWS THE LEDGER (`dividendEntitlement.ts`): an auto record not cashed nor paid is owed on the quantity held before its ex-date (a coupon by value date; the final premium on the units bought at issue, `bondPremium.ts`), reconciled after every trade and on its payment day.
- A coupon's expense is created only by the cron on payment date (idempotent via `expenseId`), crediting the instrument's account, else the default, ONLY when not an arrear (`dividendAccount.ts`) — one transaction.
- A FOREIGN ISSUER (ISIN not `IT`) IS WITHHELD TWICE (`dividendFx.ts`): `foreignTaxAmount` beside `taxAmount`, still the TOTAL; non-EUR at the PAYMENT day's rate (25% guard), re-converted before cashing.
- Two inflation mechanisms, ONE field (`resolveInflationIndexation`): BTP Italia ADDS the FOI rate, a BTP€i MULTIPLIES by the coefficient. A new `DividendType` fans out (the list: `types/dividend.ts`). `CouponFrequency 'maturity'`: ONE coupon with the redemption, `getPeriodsPerYear` 0, every divider asks `isSingleCouponAtMaturity` first, COMPOUNDED.
- Il resto — mobile composition, Rendimento off the axis, ONE request (`useDividendRegistry`; `stats: null` keeps the list), `dividendAnalytics.ts`, the scrape's ONE floor (`dividendEligibility.ts`), zero coupon, calendar, form, armed delete, yields, provisional coupons, `couponUtils` — in `doc/guide/cashflow-dividendi.md`.

### Storico · History and Snapshot Baselines → `doc/guide/storico.md`
- The snapshot cron runs DAILY (the name lies) and both writers REPLACE the document: a new `MonthlySnapshot` field no pipeline recomputes goes in `SNAPSHOT_USER_AUTHORED_FIELDS` or the cron erases it (§ *Firestore Writes*).
- Reuse `byAsset.totalValue` for per-instrument history, never recompute; `byAsset.price` is RAW NATIVE currency (EUR unit value = `totalValue / quantity`).
- The page's CAGR is WEALTH growth (`(endNW/startNW)^(12/months)−1`, «versamenti inclusi»), never Rendimenti's return; ONE linear pace (`summarizeGrowthPace`), do not compound it.
- The Driver is SIX parts (`lib/utils/growthDrivers.ts`, 2026-09-19), its market MEASURED per instrument (`marketEffect.ts`) — never «Δ − risparmio»; Lavoro takes the Driver's windows AND parts. «Mutuo» reads the LOAN rows as a total since 2026-10-10 (a loan's `byAsset.totalValue` is minus its principal), the legacy property pairing beside it: the two cross the migration month without a jump.
- The parts are a LEDGER (`buildDriverLedger`, 2026-09-20) that closes TO THE EURO (`reconcileRemainder`); a flow is signed and uncoloured (`isFlowDominated`).
- Il resto — the mobile composition (§ Composizione mobile), baselines, attribution (`buildMonthAssetBreakdown`), each Driver part, `summarizeLaborMetrics`/`laborWindowsOf`, the manual-snapshot cross-validation, Recharts in a flex tile, the container-query table, the two-column grid — in `doc/guide/storico.md`.

### La nota del mese → `doc/guide/nota-ai.md`
- The cron `month-notes` writes it (2026-12-20) into `monthNotes/{uid}/months/{yyyy-mm}` (the server writes, the account reads), shown on Hall of Fame and Storico; by hand `npm run month-note`, on a development server alone. The model's text and its source are stored only through the checks of `monthNoteText.ts`.
- Read through `useMonthNotes` and `toMonthNoteView` (`monthNoteView.ts`), changed only through `/api/month-notes/[period]` (2026-12-21): the headline and the figures are the code's, a person rewrites the body; a removal is soft.
- Pure: `detectMonthShocks` (`lib/utils/monthShock.ts`) finds a closed month's jolts (market, spending, income, property, unexplained), `monthNoteNarrative.ts` says them.
- The identity `Δ = savings + market − taxes + pension + debtPrincipal + properties + unexplained` holds in every month; a property not sold counts its GROSS value, a debt corrected by hand stays unexplained (owner, 2026-12-19).
- The photo rules over the date for savings, properties and the unexplained part: a row typed after the photo of its month counts where the next photo holds it. Spending and income are told by the row's own date.

### Hall of Fame — a verdict over tiles → `doc/guide/hall-of-fame.md`
- The page has NO axis and re-derives nothing: `hall-of-fame/{userId}` holds the rankings; "today" is a PARAMETER, never `new Date()` inside the module.
- `hallOfFameRecords.ts` is the ONE definition of a record AND a ranking — both writers and the periodic email call `buildHallOfFameRankings`; never re-implement a ranking.
- A stale document heals only from the page's «Aggiorna» button when the account has no assets (the cron gates on `snapshotResult.success`); disabled in demo. Never document a field as "the cron will fill it in".
- A savings record needs income (`totalIncome > 0` guard); `stats` and the two savings rankings are OPTIONAL on pre-2026-08-25 documents — `getBoard` returns `null` (≠ empty board), never `?? []`. Same for `rankingsUpdatedAt`, `stats.sinceWorstMonth` and `YearlyRecord.monthsCovered` (2026-09-24): stored by `updateHallOfFame`, never derived, their clause dropped when absent.
- Il resto — the mobile composition (§ Composizione mobile), the podium-vs-chronology split, the tile-never-repeats-the-verdict rule, `NoteTrigger` and the prefilled note, the section-key fan-out, the Playwright locators — in `doc/guide/hall-of-fame.md`.

### Rendimenti → `doc/guide/rendimenti.md`
- The base is resolved ONCE by `resolvePerformanceBase` for its THREE call sites (service, page, PDF). An exclusion read from `byAsset` MUST be backfilled across the pre-`byAsset` months (constant `E₀`) or it becomes a phantom crash.
- The pension toggle WINS over a fund's `allocationRole`. A contribution is a flow iff it crosses the base's boundary; flows ride their own channels (`externalFlowOf`), `netCashFlow` stays the cashflow's savings.
- **The flows follow the base** (2026-09-07): with anything out of it, the months with `byAsset` on both snapshots neutralise the MEASURED boundary flows (`lib/utils/portfolioFlows.ts`); the ledger speaks for an instrument only once the base has SEEN it (2026-09-13).
- The first snapshot of a period is the starting valuation, never a measured month; the page must NEVER re-derive the window from `new Date()` (`metrics.nominalPeriodStart`).
- No silent filters inside a metric (`null` with a reason); the attribution (`performanceAttribution.ts`) is EURO and reconciled to the TWR numerator.
- Il resto — the mobile composition (§ Composizione mobile), `buildCacheKey`, the flow channels and the entry month, `performanceExcludesCash`, the hero below a YEAR and `resolveCompanionReturnChip`, Contributi's ONE answer (`summarizeCapitalEntered`; a migration baseline is never a purchase), the heatmap read by keyboard and tap, the residual guard (`RESIDUAL_ALERT_SHARE`), EUR benchmarks, drawdown, IRR signs, the verdict-over-tiles rules, daily risk, the risk-free rate of a period (the ten-year BTP's average over the measured months, or the account's fixed value; a new reader of Sharpe takes a `RiskFreeReference`, never a bare settings field) — in `doc/guide/rendimenti.md`.

### Allocazione → `doc/guide/allocazione.md`
- `Asset.allocationRole` is ONE field, THREE values: `tradable` (default), `frozen` (in the denominator, never in the plans), `excluded` (out of the page entirely); no role is ever inferred at read time — save a LOAN's, which is DERIVED from the asset it finances (`resolveAllocationRoleWithin`, 2026-10-17; a personal loan is in the base) so every class and group sums NET of its debts, a class below zero declared, never clamped. THE RULE: partition upstream of `compareAllocations`, never downstream (filtering the output breaks `targetValue = target% × totalValue` and the Σ(current − target) = 0 invariant), and do NOT push the filter into `calculateCurrentAllocation` (it also serves `/api/portfolio/snapshot`).
- Every euro lands in a bucket: the subcategory is OPTIONAL (`NO_SUBCATEGORY_LABEL`), the orphaned target is the trap (`findOrphanedTargets`/`stripOrphanedSubTargets`), and `ASSET_CLASS_SEQUENCE` is the ONE enumeration of the union — a hand-listed class drops its EUROS, not just its label.
- "Versa" and "Preleva" are ONE tree with the sign flipped, and Ribilancia descends to the INSTRUMENT through those same splits (`RebalanceDescent`, 2026-09-21) — never a second algorithm. «Prelevare 1000 €» means 1000 € IN HAND: `solveWithdrawalGross` is a FIXED POINT, never a division by (1 − rate), and a plan that sells prices the withholding (`estimatePlanSaleTax`), `null` WITH a reason when a leg has no EUR basis or rate.
- With leverage the instrument engine plans (`needsLeverageEngine`, 2026-12-03): its money is what it sells or is given, it buys a never-bought leveraged fund, trades only classes the targets NAME (a withdrawal any); a gap between two sub-categories is no trade. The same engine plans, with no leverage wording and inside the band, when a HELD fund records two legs or more (`planEngineFor` → `'composite'`, 2026-12-07): a plan never names one leg of a fund.
- Esposizione (2026-09-28): the engine runs in the BROWSER on the page's assets; the route answers only Yahoo's profiles from ONE cache per ticker, owner-scoped (`assertCanAccessAccount`), and nothing of the user's goes in a profile. Every euro of the Allocazione base has ONE of four destinies and the list adds up to 100 on screen.
- Il resto — the mobile composition (§ Composizione mobile), THE ASYMMETRY of the two plans and the band-independent score, the dormant class (`isDormantClass`, `activeClassGaps` and never the raw `summarizeClassGaps`), `collapseRepeatedLevels` and the node's own `isInstrument`, the leverage engine and its tree, what Titoli, Settori and Emittenti weigh (`hasMarketPrice` + a ticker), the per-ticker cache and Yahoo's two modules, the Bull's formula, the six label maps, the action colours' measured lightness band and the `lab()` trap that made the old clamp dead code, the verdict-over-tiles rules — in `doc/guide/allocazione.md`.

### Allocazione › Accumulo → `doc/guide/accumulo.md`
- A plan splits a monthly inflow over instruments by target weight and PROPOSES purchases, never writing a transaction on its own («Registra» prefills `TransactionDialog` and links it). ONE draft-or-active plan per account (the lock `accumulationPlanLocks/{ownerUid}`, written in the plan's transaction) in `accumulationPlans/{id}`; both Firestore rules are published by hand. The reserve is the allocation's cash quota kept on the real accounts (`isPlanSourceAccount`), refilled by the sales and the inflows before anything is bought (`computeUsableLiquidity.refillMonths`). The tab is a `lazyComponent`; the Piano's note reads the slim path (`useAccumulationPlans`, `usePacMonth`), both importing their modules on demand, never the editor.
- A sale counts from its month (`PlanDisposal.monthIndex`, absent = 1): `computeUsableLiquidity` takes the first index and returns `dueProceedsEur` and `monthShares`, which `scheduleInstallments` spreads from the sale's month; a later sale refills the reserve first, so `L` does not depend on the months.
- Sentences and figures live in `accumulationNarrative.ts` / `accumuloSummary.ts`; every write invalidates `queryKeys.accumulationPlans.all`, which the Piano's note reads too.
- The Consulente's plan (2026-11-20) arrives ACTIVE from «Applica»: `createAndActivatePlan` validates on the given assets, writes (or replaces the open draft whole — `updateDraftPlan` clears what the draft lacks), activates, then writes the model; no editor on this path, its corrections in `advisorNotes` («Questo mese» › «Dal Consulente»).
- A swap (2026-11-20): a sale with `reinvestAssetId` buys that instrument with its WHOLE proceeds in its own month, outside the reserve, `L` and the rates (`computeUsableLiquidity.swaps`, lines `swap: true`); every reading of «a month that buys» goes through `isRegularLine` (`accumuloMonth.ts`), never `lines.length`.
- A plan is created by the guided path at `/dashboard/allocation/piano` (2026-11-20: eight screens, ONE «Conferma» that activates, the answers on the browser; a draft in Accumulo is continued there) and revised by the same path (2026-11-21: the closed instalments kept, `revisePlan` with `expectedFirstIndex`); no editor.
- Il resto — the mobile composition, «Riattiva», the ledger matching, a bond's lot (`lotRuleOf`, `bondLot.ts`) — in `doc/guide/accumulo.md`.

### Allocazione › Portafoglio modello e ottimizzatore → `doc/guide/ottimizzatore.md`
- The criteria («Criteri del modello», `idealAllocation` in the settings doc) drive a pure optimizer (`weightOptimizer.ts`, exact active-set QP, run on the click only) that proposes the weights of a saved portfolio model (`modelPortfolios/{ownerUid}`, rule published by hand); the PAC never sells, so «Raggiungibile» never goes below what is held. The base is Bilanciamento's (the accounts ONE candidate «Liquidità», a property net of its loans; the amount to invest comes FROM the accounts, never on top); the model carries a fingerprint of the stored targets, the criteria and the non-tradable roles, and reads «superato» when they move (a price never stales it).
- Sentences live in `weightOptimizerNarrative.ts` / `settingsNarrative.ts`; saving the model invalidates `queryKeys.modelPortfolio.byOwner`.

### Allocazione › Consulente → `doc/guide/consulente.md`
- A guided path (one question per screen, the draft on the browser), then an interview of up to three rounds of questions that writes nothing until the diagnosis (2026-11; `questionSet.ts` is the one question schema, shared with the Assistente); the strategy and the interview read the YTD bundle AND the cashflow block (`lib/utils/cashflowBlock.ts`), the OBBLIGAZIONI block (`lib/utils/allocationAdviceBonds.ts`: maturities, never a duration, 2026-11-20), the ULTIMI 30 GIORNI block (2026-11-30), the PIANO DI ACCUMULO block (the strategy, the interview, the review and the revision, 2026-11-12: `lib/server/allocationAdvice/accumulationPlan.ts`, a failed read never fails the run) and the previous paths (`allocationAdvice/{uid}/history`, the replaced document archived when it has a report, Admin only, the last six; 2026-11-08); the answers and the whole portfolio go to the model calls in series — the strategy on Opus 5.6 in THREE requests since 2026-12-08 (`diagnosis` in prose, `strategy` the numbers alone, `explanation` their text: an answer that decides AND writes does not fit a request), the instruments on Sonnet 5.6 with web search in two, the review on Opus 5.6, the supervisor on Fable 5.2 in two (2026-12-22), the operating plan on Opus 5.6 since 2026-11-19 — persisted after every stage in `allocationAdvice/{uid}` (Admin writes only, `rules: write false`); ONE request per stage (`runAllocationAdviceStage`, `maxDuration = 300`: Vercel Hobby's ceiling; a whole run is nine requests and about 14 minutes at effort `medium`, twelve and about 18 when the supervisor corrects — doc/guide/consulente.md § The measures, 2026-12-22, an invented account; a stage too long for its request is SPLIT, never trimmed), chained by the client, a failed stage retried from itself; every write names its path (`pathCreatedAt`, a transaction), a request sent again on a landed stage calls no model and WRITES NOTHING (it never moves the document back) and one on a stage still going is refused (2026-12-08); the report is read as a book of up to eleven pages, the model's text split by section onto the page of its tile, the rail its index from `desktop:` (2026-11); a fifth stage writes the operating plan (2026-11-19, below).
- STRUCTURE IS NEVER PARSED FROM PROSE (the book's split of the markdown by its headings decides only where the text is shown, 2026-11): the strategy and the review answer as a structured output, `{ markdown, proposal }` (`allocationAdviceAnswerSchema`, 2026-10-23 — the API guarantees the shape, not the sums: classes without a fixed amount sum to 100, sleeves sum to 100 or are empty, names copied EXACTLY from the STRUMENTI block, all checked by `parseAllocationAnswer`; a goal's mix travels as `{ assetClass, percentage }` pairs, because the API writes an object's keys in schema order and a mix written out of order fell short of 100); a strategy that breaks them fails the run, a review that does keeps the strategy's proposal. The instrument search keeps ONE fenced ```instrument-candidates block: web search answers with citations, which structured outputs refuse (400).
- «Applica» shows its plans before writing, one checkbox each (`allocationAdviceApply.ts`): the targets through `setSettings`, a role through `updateAssetAllocationRole` (the ONE field; the other asset writers delete absent fields), the goals as a whole document through `saveGoalData` with over-100% quotas reduced and SAID; the «applied» route records it; the review date lives in the document and reaches the Allocazione header through `describeReviewBy`.
- «Chiedi una modifica» on the report is a `revise` request (`runRevise`, `buildRevisionPrompt`): the review again with the previous report and every request so far, `document.revisions` appended, the status back to `ready`; never a new strategy or search.
- A probe never runs the Consulente's model (2026-11-01): the E2E specs fake `/api/allocation-advice/run` with `page.route` (one handler per spec: `e2e/consulenteInterview.ts` scripts the interview's rounds and records the diagnosis and revise bodies — a diagnosis answers with an error, a revise completes —, the run spec scripts its stages, the retry, the supervisor and the plan; the book's specs plant their documents through `e2e/consulenteReport.ts` and keep `installFakeRun` armed) — the `.env.local` key only enables the controls on :3100 (doc/guide/e2e-playwright.md § Browser-Driven E2E); the real run is made once, on the mirror.
- Il resto — the reducer and its sub-screens, the stale run, the demo gate, the prompts' contract — in `doc/guide/consulente.md`.

### Allocazione › Consulente, il libro del report → `doc/guide/consulente-libro.md`
- A finished report is read as a book (`lib/utils/allocationAdviceBook.ts`, pure): the model's text split by section onto the page of its tile, the reader deciding only where prose is shown, never a figure; a page is an address (`?pagina=`, written with `replaceState`); the printer gets every page but the two that act.

### Allocazione › Consulente, il piano operativo → `doc/guide/consulente-piano.md`
- Five stages (2026-11-19): after the review, «Piano» (Opus 5.6) writes ONE structured object on `document.operatingPlan` — inflow, months, one row per instrument addressed by a KEY the app printed (S held, N new, M money-market fund), sales with month, a review month — checked by ONE pure `reconcileOperatingPlan` whose every correction is a sentence. It never changes the document's `status`, `stage`, `error` or `updatedAt` (`keepUpdatedAt`) and never fails the run; «Scrivi il piano operativo» reruns it alone.
- ONE «Applica» creates the plan of accumulation (2026-11-20): a fourth tick built by the pure `buildAdvicePlan` on today's portfolio as the click leaves it (roles applied, the targets `resolveEffectiveTargets` gives), `executeAdvicePlan` after targets, roles and goals. Only `ConsulentePlanTick.tsx` (a `lazyComponent`) may import the plan's builder and utils on the route, the executor only through `import()` (a test reads the sources).
- Il resto — «Applica»'s writes, the click's states, a bond's lot and premium, the page — in the guide.

### Allocazione › Consulente, il supervisore → `doc/guide/consulente-supervisore.md`
- A second reader on ANOTHER model (Fable 5.2, 2026-12-08) rereads the finished report against the path's data — never the diagnosis, the strategy's text nor the operating plan — and writes points (what, why, verify; `lieve` · `medio` · `grave`) on `document.supervisor`, in two requests since 2026-12-22 (`supervisor` the sums and the facts, `supervisor2` the goals and the choices; no correction on half a reading). One that is not `lieve` asks ONE correction per path — two requests on Opus 5.6, like the strategy: `remedies` (the points verified on the data and what changes, in prose) then `correction` (the report rewritten on them, with «Le correzioni del supervisore») — and one second reading that says fixed or open; after a user's revision, on a corrected path or on an applied report a reading only flags.
- The TAIL (`supervisor → supervisor2 → remedies → correction → recheck → plan`) never fails the run and never writes `status`, `stage`, `error` or `updatedAt`; the client asks the next request from the document read back (`nextTailStage`, pure), from the run and from the report's page alike. While a step runs — here or in another request — «Applica», the revision and the plan's row wait, and the server refuses a revision or a plan beside it; a step claims itself in a transaction (`claimStep`), so two tabs never pay the same one.
- Il resto — the page «Il supervisore» as data (`buildSupervisorPage`), «Chiedi questa modifica», the cut step, the blind spots — in the guide.

### Allocazione › Consulente, gli strumenti scelti → `doc/guide/consulente-strumenti.md`
- What the user pins on a LEAF of the targets (`instrument`, a specific asset) is never rewritten by a model nor by «Applica»: `buildTargetsFromProposal` takes the CURRENT targets, the pins travel in the user content (the systems stay identical), a guard restores a pinned sub-target after the review. `assetAllocationService` imports `instrumentCodes.ts` only, never `targetInstruments.ts` (every page's weight).
- The proposal is MONEY, the targets are EXPOSURE (2026-12-03): «Applica» writes `buildAppliedTargets`, never `buildTargetsFromProposal` alone; a portfolio bought as proposed must read no gap on Allocazione (`proposalExposure.test.ts`). A named one is matched by `matchNamedInstrument` only. A held fund's leg with no sub-category is NAMED in Patrimonio by «Applica» (the fund's ticker, `fundLegName`), legs before targets (2026-12-07).

### Previdenza · Fondo Pensione → `doc/guide/previdenza.md`
- `pensionFund` is an `AssetType`, never an `AssetClass`, never a ledger type; its value is statement-driven, held in `quantity` at price 1 (`assertFundValueLivesInQuantity`).
- «Aggiorna valore» (`updatePensionFundValue`, 2026-09-13) overwrites the asset only, never a contribution; the value's age is ONE rule, `isPensionValueStale` — never re-derive it in a component.
- Contributions run on the CLIENT SDK; `taxYear` groups every roll-up, never `date.getFullYear()`; contributions never touch spending or savings.
- Three causes of growth, three numbers — never one blended percentage. A contribution belongs to the month its VALUE MOVED (`valueEffectMonth`); `MonthlySnapshot.pension` is FROZEN at write time.
- A return is a measure only through `isPensionReturnMeasurable`; `resolveReturnState` reads the contradiction BEFORE the suspicion.
- Il resto — the mobile composition (§ Composizione mobile), the return's formulas and window (`resolvePensionReturnStart`), the `isFirstEmploymentPost2007` trap, the two coverage guards, `indexPensionSnapshots` and what is deliberately not bounded, the two tax mechanisms, `overlayLivePensionValue`, the per-contributor return, the verdict-over-tiles rules — in `doc/guide/previdenza.md`.

### FIRE, What If and Goals → `doc/guide/fire.md`
- `respectPensionLockInFire` governs the WHOLE FIRE page: each tab subtracts the locked total AND passes the inflows (subtraction alone reintroduces "sottratto per sempre"). Pension unlock is ONE rule in `pensionUnlock.ts` (explicit `now`); the bridge model reuses the Coast walk, never a second formula.
- **The requirement is ONE rule, `resolveFireRequirement`** (2026-09-24): the walk's `*FireNumber` rows ARE it, the fan's targets are those rows, What If and Coast read the same inputs. **Year 0 is a year in both walks** (2026-09-22): a target already cleared today is `yearsToFIRE = 0`, rendered as a word («già raggiunto»), never «tra 1 anno».
- Calcolatore, Coast, What If and Monte Carlo read ONE set of assets (Obiettivi reads them all), `filterFireEligibleAssets(assets, includePrimaryResidenceInFIRE)`: capital, tax profile and, since 2026-12-24, Monte Carlo's plan and the mix of returns (`lib/services/fireMarketMix.ts`, Ventaglio included); a locked pension fund leaves all of them (`lockedFundIds`), and the basis reaches the engines through `resolveWithdrawalTax` (the instruments' share, a debt never moves it).
- The Ventaglio engine mirrors the deterministic walk BY CONSTRUCTION — at zero volatility every path collapses onto the base scenario (the coherence test pins that WITHOUT inflows) — and **the fan is seeded** (2026-09-24, `createSeededRandom`: every lever comparison runs on the same shocks). What If = perturbation + diff, no new projection math; `resolveFireMarketMix` is the ONE door to the 4-class mix.
- Goal math the server needs lives in `goalMath.ts` (imports `calculateAssetValue` directly); `serializeGoalForFirestore` IS the persistence allowlist (`serializeAssignmentForFirestore` the quotas'); the goal document is rewritten WHOLE, never patched. **A quota is a percent OR units of its asset** (2026-10-17, `GoalAssetAssignment` union): every formula reads it through `assignmentFraction` (lib/utils/assetSlice.ts), never `.percentage` directly. **A property is worth to a goal its value NET of the loans that finance it, a loan nothing** (2026-10-20, `lib/utils/goalAssetValue.ts` → `goalMath.goalAssetValueOf`): every goal reader takes that value, never `calculateAssetValue` alone.
- Il resto — the mobile composition (§ Composizione mobile), what the requirement takes off and grosses up (the Coast pensions by the saved age, the tax of `lib/utils/withdrawalTax.ts` and its `null` without any PMC, the fund at its unlock), the fan's second ledger (`retirements`, which never touches `paths`), the Distribuzione's nearest-rank percentiles (`fireYears`, `fireDistribution.ts`, never the fan's `floor`), the category-agnostic pure layer, each tab computing nothing (numbers from `*Summary`, words from `*Narrative`), config-first collapse, the five verdict-over-tiles sections, Playwright locators — in `doc/guide/fire.md` (pagina e Calcolatore), `fire-coast.md`, `fire-what-if.md`, `fire-monte-carlo.md`, `fire-obiettivi.md`.

### Assistant · Assistente → `doc/guide/assistente.md` (Registra → `assistente-registra.md`, the answer's form → `assistente-risposta.md`, the tools → `assistente-strumenti.md`, the context → `assistente-contesto.md`)
- Opus 5.6 at effort `medium` (Opus since 2026-11-25, 5.6 since 2026-12-22). The context service runs server-side (`adminDb`); every mode maps to its own builder in `stream/route.ts` (a missing branch falls through to monthly); `buildAssistantPeriodRangeContext` is the FIFTH.
- ONE aggregator (`buildCashflowBreakdown`) per bundle builder; a new required bundle field means updating ALL 5 builders; the CASHFLOW 12 MESI block (`lib/utils/cashflowBlock.ts`, 2026-11) is its own read beside the bundle, in the `userContent` of every surface that asks a model but the budget review, under one note (2026-11-07). `system` is byte-identical per mode — never interpolate per-request data; `cache_control` deliberately NOT used.
- A silent cap in a context builder becomes a hallucinated "N/D": a cap either does not exist or is stated in the text the model reads. `ASSISTANT_SYSTEM_CORE` is shared with Registra and `buildEmailAiPrompt`: the ONE form of an answer, its ```assistant-followups tail (cut by the server, stored as `followUps`) and the one-question rule live in `ANSWER_CONTRACT`, never in the core (2026-11-25).
- A free question with NO context still gets the portfolio of today (`buildAssistantTodayContext`, 2026-10-20): a period bundle never substitutes for it.
- THE PROPOSAL PROTOCOL: the AI never writes (one exception: the month's note, unasked, into its own labelled store, `doc/guide/nota-ai.md`) — it emits fenced blocks that a card turns into a write on the user's Conferma: ONE ```goal-proposal (`POST`/`PATCH /api/goals`, `goalProposal.ts`, quotas by instrument NAME); in Registra five ```expense-proposal (`createExpenseSettledOnDate`), three ```trade-proposal (`createAsset` empty, then the trade) or two ```asset-proposal (a property, then its mortgage); a card's outcome is saved on its message (`proposals["kind:N"]`, N the block's rank among its language's blocks, from the markdown) through `PATCH …/messages/[messageId]`, so a reload never writes twice; questions are ```assistant-question blocks, one per block, two on a registration and one elsewhere, answered by ONE user message.
- **The cards follow the MESSAGE's `mode`, never the page's** (2026-11-12): the page sends only `mode: 'auto'`, the stream's `route` event sets each turn's mode, and an old thread's messages keep theirs.
- **`mode: 'auto'` is read by ONE forced-tool Haiku 5.5 call (`lib/server/assistant/router.ts`) before any builder**; it never throws, below 0.6 it is a free question with no period, its `system` is a constant (2026-11-12; pinned by `assistantRouter.test.ts`). An explicit mode never calls it; after the selection the route reads `selection.*`, never `body.mode`/`month`/`year`/`chatContext`.
- **The portfolio block is REQUIRED and the allocation it reads is the Allocazione PAGE's base** (2026-10-20, `lib/utils/assistantPortfolioContext.ts`): every instrument with its role, the ledger, the registers, the household — printed whole or with the cut declared. **Every expense window is an Italian calendar window** (`getItalyMonthBoundsUtc`): the rows sit at Italian midnight and Vercel runs in UTC.
- **Tools on the data** (2026-11-26/30): nine, every mode but Registra and the budget review; the portfolio read at the first ask; a new tool is one entry of `ASSISTANT_TOOLS`.
- **The seventh mode, `budget_review`** (2026-12-16): the yearly budget review on the last closed Italian year, by its own pipeline (`budgetReviewResponse`: no bundle, no cashflow block, no tools, no memory); code's numbers, Sonnet 5.6's sentences behind a code gate, the table on the message, the year marked — `doc/guide/revisione-budget.md` § L'Assistente.
- Il resto — memory, streaming traps, the 64 000-token budget — in `doc/guide/assistente.md`; Registra in `assistente-registra.md`.

### Periodic Emails · PDF Export → `doc/guide/email-pdf.md`
- Both render OUTSIDE the DOM: every hex comes from `lib/constants/printTokens.ts` and nothing else; every email layout is a nested table (Outlook = Word). Verify by RENDERING — no check is in the suite.
- A verdict over tiles: the email opens on a RULE-generated verdict (also the preheader), the AI comment is a tile in SECOND position (the spending review: after its tiles) and non-blocking. ONE template for the two periods; «Rispetto a un anno fa» is ABSENT on a yearly email (`previousEqualsYoy`). The «mercato» residual is `Δ − risparmio + tasse stimate sulle vendite` (`periodSales` from the ledger): a broker's withholding has no cashflow row and used to read as a market loss.
- PDF: the cover IS the verdict; on Cashflow, «Tutto lo storico» applies `cashflowHistoryStartYear` as a floor and DECLARES it; the Rendimenti section measures the page's base (`resolvePerformanceBase`, `baseLabel` on its scope line), never the raw snapshots. No monospace, no typographic minus — `pdfSafeText` converts U+2212 at the boundary (react-pdf drops unencodable chars silently).
- The day after the period, once: crons `periodic-emails`, `spending-review`; ledger `emailDeliveries`.
- Il resto — `PDF_RAMP`, `signedPct`/`signedEur`, the AI prompts, the cuts' gate — in `doc/guide/email-pdf.md`.

### Impostazioni — tessere senza verdetto → `doc/guide/impostazioni.md`
- ONE draft, six views (2026-10-08): the page is an orchestrator over `useReducer(settingsDraftReducer)` (`lib/utils/settingsDraft.ts`), each tab a module-level CONTROLLED view of its slice with no form state of its own (Radix unmounts an inactive panel); `compose ∘ slice ≡ document` is pinned by `__tests__/settingsDraft.test.ts`; the read is an observed `useSettings` seeding the draft in render; the focus of a refused «Salva» crosses the tabs through the draft (`pendingFocus`).
- The page has NO verdict and must not grow one (a configuration page measures nothing) — it keeps the CADENCE: 23 `describe*` functions in `settingsNarrative.ts`, NO `build*Verdict`.
- ONE «Salva», so the save state is PER TAB (2026-09-22): a dot on each tab holding edits, a bottom bar naming them with «Annulla modifiche» (a re-read, not a copy); the target rules are `allocationTargetValidation.ts`, which says WHERE they failed so «Salva» opens the group and focuses the field. A failed read here is never an empty list (members, categories, accounts).
- A reading declares the effect DOWNSTREAM, not the control under it; the Narrative Honesty Rule holds (a missing input drops its clause).
- A field another page OWNS is DECLARED, never edited here («Parametri del piano» from FIRE, «Assistente» a mirror that loses on read). The colour theme and light/dark mode save themselves, outside `handleSave`.
- The write fan-out for any setting (the FIVE/SIX/SEVEN places) is `doc/guide/impostazioni.md § Settings — the FIVE places` (stub below).
- Il resto — the applicative-default naming rule, `ExpenseImportSection`/`AccountSharingSection`, the blind spots — in `doc/guide/impostazioni.md`.

### Accesso e Registrazione → `doc/guide/accesso-registrazione.md`
- ONE tile, no grid — a 420px column inside `AuthShell`. The verdict is the PRODUCT's promise but still generated by rules (`buildLoginVerdict`/`buildRegisterVerdict`), tone always `neutral`.
- The tile's reading IS the form's status line (`AuthReading` = words + tone); the container role stays a stable `role="status"`, never swapping to `alert`.
- `describeAuthError` is the ONE translation and an unknown code never falls through to Firebase's English string (14 codes mapped). A `code` must survive the context layer (`withCode`).
- `resolveRegistrationAccess` MIRRORS `isRegistrationAllowed`, deroga included — a listed email registers even with registrations off; keep them in step in the same commit.
- The two pages are on screen before hydration (CSS `auth-rise`): until then every button of the form is off and what was typed is kept (`useHydrated`, `AuthField`, 2026-12-25).
- Il resto — the password rows, the submit-stays-enabled rule, the demo/Google gating, the blind spots — in `doc/guide/accesso-registrazione.md`.

### Landing pubblica → `doc/guide/landing.md`
- The landing renders the app's OWN tiles (imported from `components/dashboard/overview/`), not pictures of them, fed an invented profile (`landingSampleData.ts`) with tested invariants.
- The month is FIXED (agosto 2026), not derived from the clock. The verdict is the SAME sentence as /login's (`PRODUCT_PROMISE_HEADLINE`).
- The «dati d'esempio» declaration belongs to the REGION, not the tile. The three promise tiles print NO invented figures — only facts about the TOOL, each read from the module that owns it (`BENCHMARKS.length`, `DEFAULT_MONTE_CARLO_SIMULATIONS`, `getPensionDeductionCeiling`).
- The footer counts asset classes from `ASSET_CLASS_SEQUENCE`; the «Registrati» link mirrors the server.
- Il resto — the hero-is-one-component rule, the sample-profile invariants, the blind spots — in `doc/guide/landing.md`.

### Stati: caricamento, vuoto, zero, errore → `doc/guide/stati.md`
- An absence has three names — `missing` · `zero` · `failed` (`AbsenceKind`, `lib/utils/statesNarrative.ts`) — and a
  failed read is checked BEFORE the empty branch: every query defaults to `[]`/`undefined`; an absent flag is unknown.
- `resolveSurfaceState({ loading, failed })` is the ONE decision on a surface's state; never `loading || !data`.
- `describeReadFailure` requires its `consequence`; a service must not swallow its failure into zeros.
- `Skeleton` is the only muted placeholder; a toast's severity is the icon and a 2px rule, never a `bg-*/10` surface;
  a failed WRITE speaks `describeWriteError`, never `(err as Error).message`.
- Il resto — why `loading` wins over `failed`, `canRetry`/`onRetry`, the decorative `isError` branch, the `compact`
  reassurance rule, reduced motion vs content, the surfaces, adding one — in `doc/guide/stati.md`.

### Dialog e form trasversali → `doc/guide/dialog.md`
- A modal is a tile lifted off the page (DESIGN.md → The Modal-Is-A-Tile Rule): `ResponsiveModal` owns the shell, a
  caller passes content, never chrome. Four widths and no others: `sm` 420 · `md` 560 · `lg` 720 · `xl` 960.
- The reading IS the status line (`describeModalStatus` + `ModalStatusLine`, ONE stable `role="status"` node, never
  `alert`); `describeWriteError` (`lib/utils/dialogNarrative.ts`) is the ONE translation of a failed write.
- Two-click confirms live in `lib/hooks/useArmedDelete.ts`: no timer, ever; Escape while armed means DISARM
  (`hasArmedConfirm()`). The two form rules stay here: § Dialog Form Reset, § Two-Step Create Dialogs.
- **Below 769px every dropdown is a bottom sheet** (2026-11-06, `components/ui/popper-sheet.ts` + `app/globals.css`
  § Popper sheet): a Radix `Select`/`DropdownMenu` and a `<Popover sheet>` keep their anatomy and are re-pinned by CSS;
  `SearchableCombobox` opens a vaul `Drawer` titled by its `label`. **No autofill on the app's fields**
  (`components/ui/autofill.ts`): `Input`/`Textarea` spread `NO_AUTOFILL_ATTRIBUTES`, a raw field spreads them by hand,
  every non-auth form is `autoComplete="off"` — held by `__tests__/fieldAutocomplete.test.ts`.
- A controlled modal with no Radix `Trigger` drops focus on `body` when it closes; since 2026-10-08 `ResponsiveModal`
  restores the element focused at open (every keyboard opener; pinned by `e2e/pension.spec.ts`), and a host whose opener
  never held the focus (Safari's click, a non-focusable row) still passes `returnFocusTo`, taken from `event.currentTarget`
  at the click (2026-09-20, `e2e/performance.degraded.spec.ts`).
- Il resto — the footer order, the status-line a11y traps, `userFacingError`, the `bg-muted` block, the singular
  eyebrow, the armed detail's READING, `triggerOrigin` at the click, no focus below 769px — in `doc/guide/dialog.md`.

### Settings — the FIVE places → `doc/guide/impostazioni.md`
- A new setting lands in all five or it silently disappears: the type (`types/assets.ts`), `getSettings`, BOTH write
  chains in `setSettings`, the wiring where its own Save lives — and `settingsRoundTrip`'s `STORED_SETTINGS` fixture.
- SIXTH place for anything the SERVER reads (`lib/services/dashboardOverviewService.ts`), SEVENTH for the periodic
  emails (`getSettingsAdmin`), EIGHTH for the Assistente and the Consulente's plan stage (`fetchSettings`); none is covered by the round-trip.
- A user-clearable field is guarded by `'x' in settings`, never `x !== undefined`. Only a hard refresh proves a
  setting was saved; one Save per page; booleans stored, never derived.
- Il resto — il ramo `targets` senza merge, `deleteField()`, lo snapshot dirty che segue il tab che MODIFICA, i quattro
  campi senza guardia, il secondo Salva dei Dividendi, `cashflowHistoryStartYear` — in `doc/guide/impostazioni.md`.

### Demo Mode · Shared Account / Delegated Access → `doc/guide/account-condiviso-demo.md`
- **Demo**: `useDemoMode()` (`lib/hooks/useDemoMode.ts`) **gates every mutation** — the demo account's data is shared
  by every visitor, and the assistant is blocked outright. Since 2026-12-07 the SERVER refuses it too: `firestore.rules` by the custom claim `demo` on its token, every mutating or model-call route by `assertNotDemo` after its access check (the map of the routes: `__tests__/demoGuard.test.ts`). Its data is a script, `npm run demo:seed` (dry run; `-- --write` writes), which also sets the claim.
- **Viewer vs owner**: `useAuth().user` is the viewer and never changes; `useActiveAccount().ownerId` is whose data is
  displayed. Data-scoped hooks and pages take `ownerId`; manual `useEffect` loaders include it in their deps.
- **Three enforcement layers, kept in sync** over the grant `account-access/{ownerUid}`: `firestore.rules`,
  `assertCanAccessAccount` on Admin routes, the client substituting `ownerId`. Rules changes are inert until deployed — by hand, never by a merge:
  what ADDS a rule or an index before the merge to `main` or with it, what REMOVES one after the deploy and alone (owner, 2026-11-24)
  (the `history` rule PR #509 wrote reached production only on 2026-11-08, deployed by hand in the next session on the owner's call).
- Il resto — l'auto-login dalla landing, dove resta `user.uid`, `memberUids` e la discovery, il banner demo, le rules
  per collezione, lo switcher in Sidebar E `SecondaryMenuDrawer` — in `doc/guide/account-condiviso-demo.md`.

### Dependencies → `doc/guide/dipendenze.md`
- `npm audit --json` is compared with the guide's § Registro at every session start (WORKFLOW.md rule 8).
- Never `npm audit fix`; an upgrade is its own session, one group at a time, undone by copy + `npm ci`, never `git checkout`.
- The gate and the acceptance filter live in the guide's § How an upgrade is done (2026-11-03).

### Color Theme System → `doc/guide/temi.md`
- **Parallel theming**: next-themes owns `.dark`, the custom system owns `data-theme` (an external store, 2026-09-06).
- **The chart palette is read ONCE per theme** (2026-10-08): `ChartColorsProvider` in `app/dashboard/layout.tsx`
  reads `--chart-*`, the action colours and the `--role-*` hexes; `useChartColors`/`useActionColors`/`useCssColorTokens`
  read its context and fall back to their own read without it (the landing). Timing: `useEffect + useState +
  requestAnimationFrame`, NOT `useMemo`. The browser RETURNS `lab(…)` or `#hex`, not the `oklch()` you authored: read it
  through `lib/utils/colorParse.ts`, never assert `/^oklch\(/` (2026-08-30).
- **A user-chosen identity colour is a SLOT, not a hex** (`'chart-1'..'chart-8'`, `resolveCostCenterColor`); indices
  0-8 theme-aware (`--chart-9` is Storico's «Previdenza» band), 9 static.
- **Every theme block is held to the distinctness floor** (`__tests__/chartPaletteDistinctness.test.ts`, all twelve
  since 2026-09-20, fourteen with Egeo, sixteen with Orbita): nine slots, ΔE00 ≥ 14 between any two. A new theme or a moved slot runs it first.
- **A mechanism beyond palette and radius goes through the costume contract** (2026-11-21): `data-costume` on
  `<html>`, `data-costume-scope` on the dashboard shell and a modal's content, the scope properties
  (`COSTUME_SCOPE_PROPERTIES`), every rule gated by `[data-costume] [data-costume-scope]` — doc/guide/temi.md § Il costume.
  A theme's name, description and costume live in `COLOR_THEME_META`; the gate tests and the swatches derive from it. Its
  drawings are `components/costumes/<id>.tsx`, fetched by who wears it (2026-12-31); a tile without its card wears `!` utilities.
- Il resto — il filtro di luminanza (vivo dal 2026-10-08), gli slot senza backfill, la tinta tenuta tra i due modi, `useActionColors`,
  i sign token per tema, `--chart-6/7/8`, `getAssetClassCssVar`, «Adding a theme» — in `doc/guide/temi.md`.

---

## 4. UI Patterns

### Motion → `doc/guide/motion.md`
- **ONE `<MotionConfig reducedMotion="user">`** (`components/providers/MotionProvider.tsx`, the nested copies went on 2026-09-28/29), the shared variants in `lib/utils/motionVariants.ts`, `useReducedMotion()` once per component — no separate CSS media queries for Framer (a new animation written in CSS carries its own `prefers-reduced-motion` query, as `auth-rise` of the two auth pages; doc/guide/motion.md names the ones that do not); **every looping animation carries `motion-safe:`** (the ONE placeholder is `components/ui/skeleton.tsx`; `animate-spin` is the exception).
- **Page transitions use `template.tsx`, NOT `layout.tsx` + `AnimatePresence`**; a shell-link click is a page SCENE through `lib/utils/viewTransition.ts`, the ONE entry to `document.startViewTransition` (2026-09-12; doc/guide/shell.md § Motion).
- **No `layout` on a page wrapper, and a `layout`/`layoutId` only where the element is VISIBLE** (2026-10-08, `e2e/motion.layout.spec.ts`): Framer measures it under `display: none` too; a gate is judged by `perf:census`, never by `LayoutCount`. **No `LazyMotion`/`m`** (2026-09-26).
- **Collapsible technique, by content shape**: sub-rows → CSS `grid-rows-[0fr]↔[1fr]` + `inert`; tall sections → Radix `Collapsible` + CSS; small content → `AnimatePresence`. **A closed TILE of the phone composition is `TileRowShell`** (2026-10-10): Radix `Collapsible` for the toggle, NEVER `CollapsibleContent`; the controller is `useMobileSections`, its `sections` and `defaultOpen` MODULE-LEVEL constants, its memory the ROWS' alone — «Il perché» opens for the visit (2026-12-23, `__tests__/useMobileSections.test.tsx`).
- `useCountUp` always `once: true`, before any early return, `landFirstValue` on a `fromPrevious` count-up (2026-09-23); an auto-dismiss timer in its OWN `useEffect([visible])`.
- The rest — the named elements of a scene, the `layout` gate remounted with a `key`, the grid-rows panel's padding and `min-h-0`, `aria-controls` after Radix's spread, the tabs that UNMOUNT (FIRE) and the `enabled` of a hook inside a closed row, the skeleton as a WAIT — in doc/guide/motion.md.

### React Compiler and the hooks rules
- **`react-hooks/set-state-in-effect` — four answers, in this order** (2026-09-06; lint at zero): (1) derive it
  (`useMemo`, or delete state that equals a form field); (2) store the state WITH its subject (`useState<{ key, value }
  | null>`, → *React Query and Derived State*); (3) settle it DURING render — `const [prev, setPrev] = useState(x); if
  (prev !== x) { setPrev(x); setDep(…) }`, before any early return, dependent state only — how every dialog resets on
  `(open, record)`; (4) `setTimeout(…, 0)` with its cleanup, ONLY for a loader that must raise `loading` before its
  `await`. Deferring a dialog's reset paints a frame of old state. The classic `mounted` guard is banned —
  `useSyncExternalStore(neverChanges, () => true, () => false)` declares the SSR/hydration split (`lib/hooks/useHydrated.ts`).
  **`react-hooks/refs`: a custom hook never RETURNS a ref inside its object** (every read of it during render is
  flagged): take the ref as an argument (`useArmedDelete(ref, onDelete)`, since 2026-08-31); nor is a ref PASSED to a
  function called during render (2026-10-10, `useMobileSections`: «Passing a ref to a function may read its value
  during render» — the handler reads the store at event time instead).
- **The React Compiler RUNS since 2026-10-05** (`reactCompiler: true`, `babel-plugin-react-compiler` 1.0): no
  `React.memo` by hand unless `npm run perf:census` shows it is needed (doc/guide/velocita-census.md). **A
  component it cannot compile is skipped WHOLE and in silence**, and lint at zero is NOT the map (`react-hooks/todo`
  and `react-hooks/hooks` are outside `recommended`; «value blocks within a try/catch» reaches no rule):
  **`__tests__/reactCompilerCoverage.test.ts` is the map** (48 skips on the first run, all rewritten; seen red with a
  `finally` and with an `eslint-disable` put back). Rewrites that keep behaviour: a `try … finally` → the finally's
  body after the try/catch when no branch returns or rethrows, else `.finally()` on the awaited call or a module-level
  helper (`runGuarded`); a `throw`, a loop or a `?:`/`&&`/`??`/`?.` inside a `try` → a module-level helper
  (`assertSnapshotCreated`, `forEachSseEvent`) or the body moved into a local `const save = async () => {…}`; an
  `import()` → a module-level loader; an `eslint-disable` of `exhaustive-deps` → `useEffectEvent`. **A build is
  compiled when its chunks carry `react.memo_cache_sentinel`** (3 without, 1318 with, 2026-10-05; `_c(` does not
  survive minification). **The price**: +20–26% gz on component code (`doc/guide/velocita.md` § Registro) and `next
  build` 29 → 47 s; Cashflow paid the most, so its four non-default tabs load on demand (doc/guide/cashflow.md).
  **Compiled is not memoized** (2026-10-07, `AssetDialog`: one root `useWatch` re-rendered 562 components per key):
  measure a form with the census, move a per-keystroke watch into its leaf (doc/guide/patrimonio.md § Two-Step). **It
  can leave ONE call out of the cache beside identical ones it caches** (2026-10-10, Hall of Fame's
  `describeIncomeRecords`): read the COMPILED output (`transformAsync` with `babel-plugin-react-compiler` from a
  throwaway `scripts/*.tmp.mjs`, grep `const tN =` outside an `if ($[…]`), then `useMemo` on the call's own inputs.
  **`react-hooks/preserve-manual-memoization` ("Compilation Skipped")**: a dep array *more specific* than the inferred
  value skips the component — align the dep; «Memoized in source but not in output» cannot be aligned away: a `useMemo`
  whose value never escapes is pruned — inline the computation.

### Recharts → `doc/guide/grafici.md`
- **Import recharts from `@/components/ui/charts/recharts`, never from `'recharts'`** (2026-09-30): the ONE module of real code that keeps the library in ONE chunk; `perf:budget`'s `libraryCopies: { recharts: 1 }` is red at two copies (§ Dynamic Imports and Module Hygiene). A primitive it lacks is added there.
- **`useChartColors()` for every series, once per page or tile, never once per row** (2026-10-07): a list of small charts takes the palette as a prop (`AssetSparkline`'s `colors`); the slots come from `ChartColorsProvider`, read once per theme in the dashboard layout since 2026-10-08 (`__tests__/chartColorsContext.test.ts`). Never pass it to a Nivo/react-spring component: the Sankey takes the theme's slots as HEX, through `useCssColorTokens`.
- **The legend is `SeriesLegend`, never Recharts' `<Legend>`** (`components/ui/series-legend.tsx`, 2026-09-20): one entry per series, one word one colour per page, a reference series that is not a part of the total in neutral ink, dashed.
- **Accessibility and style go on the chart itself**: `role="img"` + `aria-label` + `accessibilityLayer={false}`; `contentStyle`, `labelStyle` AND `itemStyle` as static objects (without `itemStyle` the rows vanish on dark), the card, border and shadow of every tooltip from `components/ui/charts/chartTip.ts`, never written by hand (2027-01-01, `__tests__/chartTip.test.ts`); `tick={CHART_TICK_STYLE}` on every axis (the Mono Mandate).
- **Parts of one whole are `RingChart`** (2026-11-12, The Ring Rule): hand-written SVG, never a Recharts `<Pie>`; its figure stays inside the hole (`formatRingCenter` + `ringCenterMaxChars`, held by `__tests__/ringChart.test.ts` and `e2e/ringFit.ts`) — doc/guide/grafici.md § The ring.
- Il resto — a horizontal `ReferenceLine` that extends the axis (2026-12-24, `__tests__/referenceLineOverflow.test.ts`), a series driving the page (the retired scrub, `useMorphingSeries`), `<Legend content=>` and `formatter`, negative bands and the 100% stack, `stackId`, `fontSize`/`interval`/margins, rolling charts that always render, server-cached colours remapped at render time, the sticky `<thead>` — in doc/guide/grafici.md

### Navigation → `doc/guide/shell.md`
- **The shell renders BEFORE Firebase Auth resolves** (2026-09-28; the Panoramica's first figures too since 2026-12-30, `isSeededRoute`): skip link, sidebar, `<main>` and bottom nav sit
  OUTSIDE `ProtectedRoute`, so nothing in them reads `window` during render and the first frame is decided by CSS —
  `useMediaQuery` is `false` on the server and during hydration (`e2e/shell.boot{,.mobile}.spec.ts`).
- **`PageHeader` mounts its `actions` and its `h1` TWICE** (2026-09-18): take the pressed node from
  `event.currentTarget`, never a ref; in a spec `main h1` needs `.filter({ visible: true })`.
- **Nav arrays have one source, `lib/constants/navigation.ts`, and a shell route link is a `SceneLink`** (2026-09-12);
  `PageContainer` is the 1920px root of a tile page, its loading state `TileGridSkeleton` with the page's own cells.
- **A tablet in landscape navigates by `TabletRail`** (56px icons, 2026-10-16, `tablet-landscape:`): the 53px bar with the
  hamburger stays only on a phone turned sideways.
- Il resto — `PageTabs` panels that name themselves and keep their `div`, the icon rail's 44px geometry, the eyebrow,
  the bottom nav and the FAB, the page scene and `data-vt` scoping, the `PageTabBar` pill at 44×44 — in `doc/guide/shell.md`.

### Hierarchy, Density and Disclosure → `doc/guide/gerarchia.md`
> The visual rules themselves are DESIGN.md's; only the implementation traps live here.
- **Keep ONE sequence: the DOM order is the reading order on every device**; the desktop places cells with
  `desktop:col-start-*`/`row-start-*`, never an `order` swap (2026-09-27): no composed grid carries `order-*`.
- **Two columns END ON ONE LINE, always** (owner, 2026-11-23, after Rendimenti left a hole under Plusvalenze; asked for Allocazione 2026-10-17 and 2026-11-12, Accumulo 2026-11-18): the LAST cell of each grows, rows at the top, one-line footer on the bottom edge — cured in the GRID, never in the tile (2026-09-20). Rendimenti, Coast FIRE, Impostazioni: wrapper `TILE_COLUMN_CLASS`, last cell `TILE_COLUMN_END_CLASS`, held at 1440 by `e2e/tileColumns.ts`; Allocazione, Accumulo, Storico by their own grid (`e2e/allocation.spec.ts`, `e2e/accumulo.spec.ts`).
- **A tile's footer is ONE line; the method goes behind «Come si calcola»** (2026-09-20); a list that must add up adds up
  ON SCREEN. **A row's caption WRAPS, it is never truncated** (2026-09-14, `RankedRows`).
- Il resto — the «Custom» period chip, the cardified view's reading note, the Impostazioni worked example of render
  helpers, `divide-y` and the radius, the small-screen code traps (2026-10-17) and every page's `order-*` removal with
  its spec — in doc/guide/gerarchia.md.

### Accessibility → `doc/guide/accessibilita.md`
- **`title` is not an accessible name**: `aria-label` on icon-only buttons, a Radix `<Popover>` for information.
- **Touch targets ≥ 44×44px** (`desktop:h-7` is never a target); a control that must stay small grows its HIT BOX
  (2026-10-08, `Switch`, proved by `elementFromPoint` in `e2e/fire.spec.ts`).
- **An `aria-label` on a `role="button"` REPLACES its contents** (2026-09-21): prefer a native `<button>`.
- **One live region per list, not per row; one live node for a phone's failed reads** (2026-10-10, `PageRest`).
- Il resto — tabs and `SegmentedPill` semantics, a tile's `ariaLabel`, live regions, data tables and calendar grids,
  colour swatches, the two-click confirm inside a modal, the roving Tab stop and the skip link, form error tokens — in
  doc/guide/accessibilita.md.

---

## 5. Testing and Workflow

> Session rules — one branch and one commit per session, no commit without explicit approval, the
> verification — live in **WORKFLOW.md**.

### Commands
- **The dependency gate** (Node 24 first, the whole list): `doc/guide/dipendenze.md` § How an upgrade is done (2026-11-03).
- **Phantom errors after a branch switch are a stale `node_modules`** (2026-10-07): ~25 `tsc` errors in `e2e/` and
  `lib/utils/expenseImport.ts`, or «Failed to resolve package babel-plugin-react-compiler» — `npm install`, then restore
  any lock line rewritten for the platform (`fsevents`'s `dev`). **A dependency RANGE alone is changed by hand** in
  `package.json` + the lock's root entry (2026-09-30: `npm install --package-lock-only` rewrote 66 unrelated lines).
- `npm run icons:build` — the installed app's PNGs from `app/icon.svg` into `public/icons/`, run by hand and committed (doc/guide/shell.md § L'app installata).
- `npm test -- <file>` / `npx vitest run <file>`; **`npx tsc --noEmit` before any PR**, again AFTER the tests. **Never
  `git checkout <file>` to undo ONE edit on uncommitted work** (2026-09-24): undo with the tool that made it; a scripted
  falsification that DELETES a line leaves a marker comment, or it cannot be undone (2026-11-07). **`next dev` rewrites
  `tsconfig.json`**: checked out again, never committed (2026-10-10).
- **Never `prettier --write` a whole file** (2026-11-17): `.prettierrc` exists but the repo is not formatted by it — one run rewrapped 143 lines of `IdealAllocationTile.tsx` and turned it LF; the file was rebuilt from the index. Edit by hand; a file that loses its CRLF shows in `git diff --stat` as a rewrite.
- **Tailwind scans every non-ignored file, `doc/` and `SESSION_NOTES.md` included** (2026-11-13): an arbitrary `rounded` class that holds a `var(--costume-control-*,…)`, quoted in a spec, made the CSS fail to compile and every page answer 500 in dev — a test's comment too (2026-11-22, a placeholder radius in `themeCostume.test.ts`'s header). Quote such a class broken up, or describe it in words; once removed, restart `next dev` (its cache keeps the broken rule). Pinned by nothing: a dev server that 500s on every page is the symptom.
- **Components and hooks are tested under jsdom** (2026-11-07): `.test.tsx` in the `dom` project of `vitest.config.ts`
  (Testing Library, `@testing-library/user-event`, `__tests__/domSetup.ts`: cleanup, `ResizeObserver`, `matchMedia`), no
  jest-dom. **Two concurrent `import()` of one mocked module from the same file: Vitest hands the REAL module to the second**
  (2026-12-25; green tests, a run red on «Unhandled Rejection»): let the first settle, `await act(async () => {})` or
  `vi.dynamicImportSettled()` (`__tests__/costumeScope.test.tsx`). An `aria-hidden` element has NO accessible name: take it by `querySelector`, then
  check it is among `getAllByRole(…, { hidden: true })` (`__tests__/pathRail.test.tsx`).
  Clocks: `vi.useFakeTimers` on a noon fixture, `{ toFake: ['Date'] }` + `vi.setSystemTime` for a hook's `Date.now()`
  (`__tests__/useConsulenteRun.test.tsx`). A Radix `Select` opens on `fireEvent.pointerDown` with `hasPointerCapture`,
  `releasePointerCapture`, `scrollIntoView` polyfilled; an option is picked by `focus()` + Enter, never `userEvent.click`
  (2026-11-08, `__tests__/questionCard.test.tsx`).
- **`npm run lint` is at zero since 2026-09-06 and stays there**: a new `any` gets its real type, no new
  `eslint-disable`; a local named `module` is refused by `@next/next/no-assign-module-variable` (2026-09-28). The config
  ignores `.agents/**`, the `.next-*/**` dist dirs and `.claude/**` (a session's worktree is a second checkout: 74.980
  problems with one on disk, none of this repo's, 2026-11-26).
- **A heavy module graph is a FIXTURE**: hoist a slow `await import()` into `beforeAll` with an explicit timeout (after
  checking nothing is read at module scope); inside a test its one-time cost lands on whichever case runs first.
- **Generated `.next*` type files that break `tsc` or `next build` are deleted, never edited**: a TS1109 in
  `.next/dev/types/validator.ts` is a killed dev server's half-written file; a TS2307 on a removed
  `…/app/api/<route>/route.js` in a `.next-*` `validator.ts` (2026-09-28) or in `.next/types/` (2026-10-07, PERF-09's
  `current-yield`); `.next-e2e/dev/types/` goes whole (2026-09-20).
- **A Node `execSync` on Windows runs through cmd.exe, where `^` escapes**: write `git show <sha>~1:<file>`, never
  `<sha>^` (2026-11-15).
- **Git Bash on Windows**: prefix `MSYS_NO_PATHCONV=1` to an argument starting with `/` (2026-10-04); **its `sed -i` is
  not a falsification tool** (2026-09-28: `€` matched nothing, exit 0, CRLF came back LF) — a node script asserting one
  match, its search text built with the file's own line ending (2026-12-17: a `\n` search found nothing in the CRLF
  `BudgetTab.tsx`, so the mutation never ran); a Markdown backtick in a double-quoted `node -e` runs as a command, and a `\\` in a quoted heredoc lands as ONE
  backslash (2026-11-07) — such text goes through the editor tools.
- **A surface with no DOM is verified by RENDERING it** (the PDF through `renderToFile` under Vitest, the emails in
  Chromium at 390 / 600 / 1440), and a render with hand-built data proves the WORDS, not the data path (2026-09-07: run
  `fetchPDFData` itself on the emulators) — doc/guide/email-pdf.md § Verifying a surface with no DOM.
- **A contributor's PR is tried in a worktree and merged as its diff applied, never its commits** (2026-09-07; never
  `git worktree remove --force` a worktree that held a junction, 2026-09-30) — doc/guide/contributi.md.
- **Vitest runs twice, under `TZ=Europe/Rome` and under `TZ=UTC`, and both must be green (owner, 2026-12-22)**: date fixtures sit at noon,
  day-of-year from UTC calendar fields (`Date.UTC(y,m,d) - Date.UTC(y,0,0)`), one fixture built as the dialog builds it.
  **A fixture BESIDE midnight is named by the Italian clock**: `fromZonedTime('2026-07-31T23:59:00', 'Europe/Rome')`,
  never `new Date(2026, 6, 31, 23, 59)`.
- **The suites to run after a change are listed per area in each guide's § *Files*** (since 2026-09-30). Two crossings
  no guide owns: `types/assets.ts`'s `AssetType` also means `assetDialogHelpers` + `allocationUtils` + the three ledger
  suites, `TYPE_TO_CLASS` and `TYPE_CARDS` in `AssetDialog.tsx`, `MANUALLY_VALUED_TYPES` when hand-valued,
  `exposureRequests.MODULE_BY_TYPE`, `DividendDialog`'s non-paying set (the `loan` of 2026-10-10 touched all five);
  widening `AssetClass` means `ASSET_CLASS_SEQUENCE` and its readers. **Perf tooling**: `perfBudget`, `perfRoutes`
  (`perf/routes.json` = `navigation.ts`), and for the first-screen census `mobileBudget`, `mobileSurfaces`
  (`perf/mobile-budget.json`'s surfaces = `navigation.ts` minus the assistant), `mobileCensusFigures` and
  `mobileCensusOptions`; `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` after `perf:build`, with `perf:serve` up
  (2026-10-05: without `--dist` the script read a `.next` of 15/08 — its first line names the build); a route that grows
  raises its ceiling with `raisedBy` in the same commit (`doc/guide/velocita.md`).
- **`firebase deploy --only firestore:rules` with a stale login fails with a 401 on `serviceusage`**: `npx firebase
  logout`, `npx firebase login --no-localhost`, open THAT run's URL, `npx firebase login <code>`. Always `npx firebase`.
- `npx knip` is green (owner, 2026-12-28) and stays so: a name nobody reads is deleted, not kept for later (one read only in its
  own file is not reported: `ignoreExportsUsedInFile`). The root `knip.json` holds the exceptions: `entry`, files a person or
  Playwright runs; `ignore`, the vendored `components/ui/**` and the Storybook mocks; `ignoreDependencies`, `firebase-tools` (a CLI),
  `playwright` and `@next/env` (they come with `@playwright/test` and `next`), the React Query devtools (kept unmounted, for
  debugging). An alias exported on purpose carries `@alias`. `knip` is not in `package.json`: `npx` takes its latest version.
- Emulators, Playwright, production-build verification and their environment traps: **SETUP.md → Steps 6-7**.

### Verification (*collaudo*) → `doc/guide/collaudo.md`
- WORKFLOW.md § 3 holds the commands, the gates and each rule in one line; the why, the history and the measures
  of each rule (the captures, the mirror, the evidence without Chrome, the end of a spec, the critiques) are the guide (2026-11-18).

### Emulator Exercise Scripts → `doc/guide/e2e-emulatori.md`
- A collection whose value is in the *wiring* gets an exercise: the unit suites mock Firestore away, so only an exercise
  covers the rules, real `Timestamp` values through `removeUndefinedDeep` and the real atomic transaction.
- **A throwaway is an `.mts` FILE run from INSIDE the repo** (`scripts/*.tmp.mts`, untracked, deleted in phase G): a
  `.ts` script is CJS under tsx with no top-level await, a bash heredoc dies on an apostrophe (2026-08-25), and from the
  session scratchpad `firebase-admin` fails with `ERR_MODULE_NOT_FOUND`. A throwaway Playwright spec lives in `e2e/`.
- **Drive the mutations through the app's services** (client SDK, rule-evaluated), reads and fixture edits with the
  Admin SDK; verify by **two independent paths** — a same-code-path comparison is circular. On a shared account never
  pin ABSOLUTE values, and never share document ids with the seed.
- **A Firestore `DELETE` on a missing document answers 200**: know where each write lands
  (`assetAllocationTargets/{uid}`, not `settings` — 2026-08-30) and confirm with a `GET` before calling a cleanup done.
- **Reading PRODUCTION is read-only and only one way** (2026-09-06): an in-repo `.mts` calling nothing but `.get()`,
  refusing to run with `FIRESTORE_EMULATOR_HOST` set, the dump in the scratchpad. Photographs on real data use the mirror:
  `npm run mirror:seed -- <email>` / `npm run mirror:remove` (2026-09-07). `npm run consulente:reset -- <email> [--yes]` deletes ONE
  account's Consulente path and archive in production after a backup, a dry run without `--yes` (2026-11-08; `:emulator` variant).
- **Stopping the emulators: export FIRST, then kill, then verify the directory's mtime moved** — a 200 with an
  unchanged mtime is the failure that looks like success. **`TaskStop` kills only the npm wrapper** (2026-09-19):
  `next dev`, the `firebase` CLI and the Firestore `java` stay listening.
- Il resto — the CRLF trap on a Windows clone, the stale `.next-e2e` / `NEXT_DIST_DIR=.next-throwaway` rule, the
  two-process anatomy of the mirror, the Windows `_admin/export` call and its slash trap, a port 3000 or 3100 held by
  another app — in `doc/guide/e2e-emulatori.md`.

### Browser-Driven E2E (Playwright) → `doc/guide/e2e-playwright.md`
- **What belongs in a browser test**: only what needs a real layout; the arithmetic stays with Vitest. Each suite
  its OWN fixture (`npm run e2e:seed:*` + one `runSeed` in `e2e/global-setup.ts`).
- **Four workers on the whole run, each its own universe** (2026-11-26): a Firestore emulator project
  (`demo-net-worth-wN`), a server (:3100+N) and the parked sessions per worker, Auth shared; an area run is one worker
  on the base project. **Nothing in `e2e/` names the project, a port or a session path outside `e2e/emulator.ts`**
  (`grep -rnE "demo-net-worth|\.auth/|localhost:31" e2e --include=*.ts` hits that file alone), no spec reads what
  another file wrote, and a fixed sleep is a condition of `e2e/atRest.ts`. The app's override lives behind the emulator
  flag and host only (`lib/firebase/emulatorProject.ts`, `__tests__/emulatorProject.test.ts`). The trace is recorded
  at the one retry of a red; a test green only there is «flaky» in the report and read like a red.
- **The whole run is a production build, an area run `next dev`** (2026-11-16); a chunk is known by a STRING its module
  carries (`CHUNK_SIGNATURES`), never a name a minifier drops.
- **The FILENAME chooses the project** (`*.mobile`, `*.tablet`, `*.degraded`, `*.degraded.mobile`); **`localhost`, never
  `127.0.0.1`**; `storageState` with `{ path, indexedDB: true }`.
- **Prove the test can fail before trusting it; assert on Firestore, not on pixels.**
- Il resto — the rules in brief (§ In brief, moved here whole on 2026-11-17), the page-reading traps, the vaul drawer,
  locators and `exact: true`, the euro regex, the cloud container, Java ≥ 21 — in `doc/guide/e2e-playwright.md`; the whole
  run, its known flakes and its speed in `doc/guide/e2e-suite.md` (2026-11-17).

### Performance tooling → `doc/guide/velocita.md`
- **Three tools, one port** (:3200): `perf:budget`, `perf:bench`, `perf:census`; options ALWAYS after `--`, in Git Bash.
- **A ceiling only a measure may lower, and only a new feature may raise** — `raisedBy`, the before/after and a row in
  § Registro dei tetti alzati, in the same commit.
- **A change that moves what a composed page shows on its first screen closes on `mobile:census` + `mobile:budget`
  green on the fixture** (2026-10-17) — doc/guide/prima-schermata.md § In brief.
- Il resto — the rules in brief (§ In brief, moved here whole on 2026-11-17), every column, the baselines, the census
  scenarios, `--revisit` — in `doc/guide/velocita.md`.

---

## 6. Quick-Fix Reference

- **A domain rule copy-pasted into a 3rd file will diverge, and the divergent copy is the one users see**
  (`assetPricing.ts` is the worked example).

### Audit habits
- **An `isError` branch above a service that never rejects is decoration**: a `catch` returning `[]`, `0` or a default
  turns every failure into a truthful-looking answer (`getAnnualCashflowData` until 2026-09-01). Read the service first.
- **"Keep" verdicts need the same grep as "Delete" verdicts; a doc comment naming a caller is a claim — grep it** and
  fix the comment in the same commit. Knip marks a dead chain's intermediate links "live", and a function that always
  returns `[]` keeps its pipeline "live": trace inward, delete the chain in ONE commit.
- **A green check never seen red asserts nothing** — the check's own arithmetic included. **When a falsification stays
  GREEN, the test is the bug** — one of six: another line holds the property (name it, or delete it as dead code —
  2026-09-21 `splitFromSurplus`, `estimateSaleTax`, `AsideToggle`; 2026-11-07 the cashflow block); a test added beside
  others is proven by a falsification turning ONLY it red (2026-09-28, `__tests__/exposureEngine.test.ts`); the
  ASSERTION is inert — suspect its anchor (2026-09-21, `toContain('1400')` matched a caption); the fixture makes a branch
  unreachable (`allocateByShare` on two shares); the test PINS the defect (2026-09-07, `summarizeLaborMetrics`) — put
  one row past every boundary; the REFERENCE carries the defect too — two renders compared to each other change alike
  (2026-11-30, `__tests__/rischioTile.test.tsx`: `daily={null}` against no prop both drew an empty block): anchor the
  absence itself.
- **A fire-and-forget whose `catch` only logs is verified by READING the document it should have written** (2026-09-06,
  `e2e/performance.degraded.spec.ts` on `performance-cache/{uid}`: an `undefined` in the metrics failed every write);
  `removeUndefinedDeep` before every `setDoc`.
- **A spec that edits a document another fixture writes RESTORES what it read, never deletes** (2026-09-11,
  `cashflow.owner.spec.ts`), the WHOLE document when a page save rewrites it (2026-09-25,
  `e2e/cashflow.transfer-fee.spec.ts`) — doc/guide/e2e-playwright.md § Browser-Driven E2E (Playwright).
- **An assertion of ABSENCE needs a positive anchor first** (`toHaveCount(0)` passes on an unrendered page), and a
  chunk held from the first navigation keeps an absence at mount green (2026-10-07, `e2e/assets.rows.mobile.spec.ts`).
- **«Saved before <date>» takes the day the code shipped, not the day it was decided** (2026-11-25): a record without a
  new field exists until the deploy, so the boundary of stored data is the deploy's date and the owner's decision keeps
  its own («owner, 2026-11-23») — four comments of the foreign dividend said the decision's (`lib/services/dividendService.ts`,
  `reconvertAtPaymentDay`).
- **A class that styles nothing may still be read** (2026-11-26): before removing one, grep `e2e/` and `__tests__/` for
  it as a selector or an expected class — the dead `not-prose` of the Assistente's cards was the hook of
  `e2e/assistant.register.question.spec.ts` (now `data-question-block`) and an expectation of
  `__tests__/expenseProposalCard.test.tsx`; `__tests__/markdownProseClasses.test.ts` keeps it out.
- **A value the app starts writing is looked for in EVERY reader of the convention it bends** (2026-12-02): the first
  income row below zero the app writes itself (a bond's rateo paid) was right on the pages of its feature and read by
  magnitude in eight other modules, the PDF and Budget among them. Grep the convention's idiom (`Math.abs(`, `> 0`), not
  the feature's name; one test file holds the class (`__tests__/negativeIncome.test.ts`).

### Per-page blind spots
The "looks like a bug, is not" behaviours live at the end of each `doc/guide/<page>.md` (*Per-page blind spots*,
moved verbatim from CLAUDE.md's Known Issues on 2026-08-28/29/30); read it before "fixing" anything on that page.
CLAUDE.md keeps only the cross-cutting ones.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

