# Cashflow — shared expense mechanics

> **When to open this guide** — this guide covers the rules shared by every Cashflow tab
> (Tracciamento, Analisi, Budget, Dividendi, Divisione) and by Centri di Costo — sign,
> recurrences, import, grouping, drill-down, Sankey. Open it when you touch
> `lib/utils/{expenseGrouping,expenseTypeTransition,recurrenceDates,expenseImport,cashflowSankey}.ts`,
> `lib/services/expenseImportService.ts`, `handleEntitySelect` in `AnalisiTab.tsx` or their
> consumers. In `AGENTS.md` only the stub with the essentials remains; the full rule is here.
> Modules and files: § *Files* below.
>
> The Assistente's card writes through the same services and the same field rules: every rule here holds there
> (2026-11, doc/guide/assistente-registra.md § Registra).

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Cashflow services**: services `lib/services/{budgetService,costCenterService,expenseImportService}.ts`, the four writes of a row `lib/services/{expenseCreateService,expenseEditService,expenseDeleteService,expenseRetypeService}.ts` with `balanceMoves.ts` and `contributionTransfers.ts`, `lib/utils/expenseImport.ts`; the settlement rule `lib/utils/cashSettlement.ts` (pure) + `lib/server/cashSettlement.ts` (the server half, run by `/api/portfolio/snapshot`), «Collega la serie» (to an account or to a mortgage) in `components/expenses/LinkSeriesDialog.tsx`
- **Expense fee** (2026-09-25 on a transfer; any row and every occurrence of a series since 2026-10-10): `lib/utils/expenseFee.ts` (pure; `transferFee.ts` until then), `createExpenseSettledOnDate(…, fee)` in `lib/services/expenseCreateService.ts`, `getFeeOf` / `getFeesOf` in `lib/services/expenseService.ts`, the edit of a row with its fee in `lib/services/expenseEditService.ts`, the deletion in `lib/services/expenseDeleteService.ts`, the words `describeExpenseFeeField` + `EXPENSE_FEE_*` in `dialogNarrative.ts`; tests `__tests__/{expenseFee,expenseEditService,expenseDeleteService}.test.ts`, `e2e/cashflow.transfer-fee.spec.ts` (a transfer, a spesa, a two-row series, a transfer onto a property)
- **50/30/20 roles**: pure `lib/utils/spendingRoles.ts` (resolution, summary, the printed shares `summarizeSpendingRoleShares`, classification counts, the badge colour), the bucket → `--role-*` token map `lib/constants/spendingRoleColors.ts`, the `deleteField()` in `updateCategory` (`lib/services/expenseCategoryService.ts`), the picker and the cache invalidation (`invalidateCategoryCaches`) in `components/expenses/CategoryManagementDialog.tsx`; tests `__tests__/{spendingRoles,expenseCategoryService}.test.ts`, `e2e/settings.roles.spec.ts`
- **Mortgage instalment → loan debt** (2026-09-25; on a `loan` asset since 2026-10-10, doc/guide/patrimonio.md): `lib/utils/mortgageRepayment.ts` (pure: `splitInstalment` with the payoff, `debtBalanceOf`/`debtBalanceField`, `isRepayableDebt`), `lib/services/debtRepaymentService.ts` (what the client's transactions write), the server half inside `lib/server/cashSettlement.ts`; tests `__tests__/{mortgageRepayment,serverCashSettlement,updateAssetDebtFields,loanAssets}.test.ts`, `e2e/cashflow.mortgage.spec.ts`
- **Category icons** (2026-09-30): the curated names and labels `lib/constants/categoryIcons.ts`, one loader per icon `components/expenses/categoryIconLoaders.ts` (deep paths to lucide's canonical files, typed by `types/lucide-icon-modules.d.ts`), the ONE lazy map `LAZY_CATEGORY_ICONS` + `CategoryIcon` in `components/expenses/IconPickerPopover.tsx`; test `__tests__/categoryIcons.test.ts`
- **«Fuori dal budget»** (2026-10-17): `Expense.excludeFromBudget` (`types/expenses.ts`), written by the form through
  `writeExpenseRows` (`expenseRowDocs.ts`) / the series and instalment writers (every occurrence), the gate `countsTowardBudget` in
  `lib/utils/budgetUtils.ts`, the words `EXPENSE_BUDGET_EXCLUSION_*` in `dialogNarrative.ts`, the chip in
  `CompactExpenseRow` and `ExpenseTable`; the rule in doc/guide/cashflow-budget.md
- **Expenses by window** (2026-09-30): pure `lib/utils/expenseWindows.ts` (`trackingWindow`, `budgetWindow`, `budgetSuggestionWindow`, `fireWindows`, `listExpenseYears`), hooks `useExpensesInRange` / `useExpenseBounds` / `expensesInRangeQueryOptions` in `lib/hooks/useExpenses.ts`, readers `getExpensesByDateRange` / `getExpenseDateBounds` in `lib/services/expenseService.ts`, keys `queryKeys.expenses.{range,bounds}`; tests `__tests__/expenseWindows.test.ts` (bounds and invariance), `__tests__/persistCache.test.ts` (the two builders), `e2e/cashflow.tracciamento.spec.ts` (the second window)
- **Tabs on demand** (2026-10-05): the four `lazyComponent`s at the top of `components/cashflow/CashflowPageClient.tsx`, their
  skeleton cells `lib/constants/cashflowTabSkeletons.ts`, the fallbacks of Dividendi and Divisione
  `components/cashflow/CashflowTabSkeletons.tsx` (2026-10-06); held by `perf:budget` (Cashflow's ceiling), by every
  `e2e/cashflow.*.spec.ts` that opens a tab, and by `e2e/lazyTabLanding.ts` (the fallback's geometry)
- **Suites to run after a change here — Transfers / cash** (moved from `AGENTS.md` § Commands on 2026-09-30): `balanceMoves`, `expenseCreateService`, `expenseEditService`, `expenseDeleteService`, `expenseRetypeService`, `transferFeature`, `cashSettlement`, `serverCashSettlement`, `propertyTransfer`, `propertyLink` · **Commissione** `expenseFee`, `dialogNarrative` (+ `settingsRoundTrip`, `settingsNarrative`) · **Mutuo** `mortgageRepayment`, `mortgageSummary`, `updateAssetDebtFields`, `loanAssets`, `growthDrivers` (+ `patrimonioNarrative` for the tile's words) · **Ricorrenze** `recurrenceDates` · **Browser** `e2e/cashflow.{accounts,transfer-fee,mortgage}.spec.ts`

## Expenses by window (`lib/utils/expenseWindows.ts`)
- **Tracciamento, Divisione, Budget and FIRE read a WINDOW of the expenses, never the collection** (2026-09-30).
  The pure functions of each page did not change — they still slice and bucket the list they are handed — what
  changed is the list: `useExpensesInRange(ownerId, window)`, one key per window under the `expenses.all` prefix.
  Until then every one of them read the whole collection to show a month (the whole history of a real-size account),
  and the cost was the SDK deserialising them on the main thread: Cashflow's cold load took 1,9 s to its first figure
  and takes 1,0 with the window's rows alone.
- **The server reads Analisi's default view by window** (`getExpensesBetween`, last year and this one, 2026-12-29, for its page summary); the page
  itself still reads the collection (doc/guide/cashflow-analisi.md § The summary stage).
- **The two whole-history reads of the server are the AI's and the recompute of Storico's summary** (`getAllExpensesForUser`, 2026-12-29,
  doc/guide/storico.md § The summary stage). The AI's (2026-11-07): `fetchCashflowBlockInputs`
  (lib/services/assistantMonthContextService.ts) reads every row up to the Italian end of the month 12 ahead, no
  lower bound, for the CASHFLOW 12 MESI block of every Assistente mode, of the Consulente's interview and strategy and of the
  emails' AI comments (doc/guide/assistente-contesto.md § Prompt builders). It is an Admin read off the browser, not a page
  window: no hook and no key here. Since 2026-11-26 the Assistente's tools read the SAME rows: one read per message,
  shared by the block and the tools (`readAssistantTurnData`, doc/guide/assistente-strumenti.md).
- **The windows, and the ONE module that defines them**: `trackingWindow(period)` — from the first day of the month
  twelve months before the period starts to the end of the MONTH it ends in (Tracciamento; Divisione on its own
  period); `budgetWindow(now)` — from the older of January and the first of the six trailing months, to December;
  `budgetSuggestionWindow(now, floor)` — whole years from the floor to last year, read by the budget dialog alone;
  `fireWindows(now, firstSnapshot)` — `recent` (January of last year → December) for every FIRE tab and for
  Allocazione › Accumulo's suggested instalment (`useMonthlySavingsMedian`, only while the path's «Versamento» or the
  empty tile is on screen, 2026-11-12; the path since 2026-11-20), and `older` (from
  eleven months before the first snapshot) for the Calcolatore's «Dettaglio» only. Each guide says what its window
  holds and why.
- **A window is the UNION of what its page reads, not its period.** The readers behind the period count: the
  previous period and the same days of the previous month, the six months of the flow chart, the twelve of the
  savings history — and both charts draw the period's LAST MONTH WHOLE, so a custom range that stops on the 20th
  reads to the end of that month (the first draft closed on the range's last day: the invariance test found it).
  A reader added to a page widens its window in the same commit and joins `__tests__/expenseWindows.test.ts`, which
  runs every reader twice — on the window's rows and on the whole list — and compares.
- **The bounds are calendar days in BOTH calendars, never UTC.** The form saves at LOCAL midnight
  (`new Date(dateString + 'T00:00:00')`), the period slice compares in the browser's calendar and every month bucket
  reads the ITALIAN one. So a window opens at the earlier of the two midnights of its first day and closes at the
  later of the two ends of its last: the same instants in Italy, a few hours wider anywhere else. Local midnight
  alone — the spec's first wording — lost the rows of the 1st from Budget's buckets in a browser west of Italy (seen
  red under `TZ=America/New_York`), and `Date.UTC` loses them in Italy itself.
- **What a window cannot say about the rest of the collection comes from `useExpenseBounds`**: the dates of the
  oldest and of the newest row (two one-document reads, `['expenses', uid, 'bounds']`). The period pickers take their
  years from it (`listExpenseYears`), CONTIGUOUS from the oldest to the newest — a year with no row in between is
  offered too, and opens on an empty period.
- **Who has NO window, by declared need**: Storico (the Driver spans every year), Centri di Costo and «Collega
  spese…» (a centre is lifetime), Hall of Fame's recalculation — and Analisi, by the owner's decision of 2026-09-30:
  its Scheda, Confronto, Dettaglio and search span the history from the floor on and the Andamento ranks its categories
  on the rows after this year too, so a window left out the rows dated after this year, for one more list in
  memory and in the persisted record. Compravendita reads it whole too (a series to stop can be anywhere ahead, a
  deposit anywhere behind). They share the one `useExpenses` list. **Measure before giving a page a
  window**: a window pays where the page reads a small part of the collection, and costs a key everywhere.
- **Every expense write invalidates `queryKeys.expenses.all`, and that is enough**: it is the prefix of every window
  and of the bounds. The windows on screen reread at once; the others (another period, another page) are marked and
  reread when next opened. Found while checking every writer: deleting or renaming a cost centre rewrites expense
  rows and invalidated the centres only — it now invalidates the prefix too (doc/guide/centri-di-costo.md).
- **A new window is a wait, never the previous window's rows** (no `placeholderData`): the rows of another period
  under the new one would be figures of the wrong months. A window read in the last seven days opens from the
  persisted cache (doc/guide/cache-persistita.md).
- **A window has no rollback flag: its rollback is the revert** (owner, 2026-10-01). Nothing written changes shape —
  the collection, the rows and every writer are as before — and every reader filters in memory the list it is handed,
  so the whole-collection list is one `git revert` away and no emergency switch has to be kept alive and tested. A
  flag is for a change that alters what sits on DISK across a release (the persisted cache, AGENTS.md § Caching),
  never for a refactor of the readers.

## Category icons: one chunk per icon, by name (`components/expenses/categoryIconLoaders.ts`)
- **A category stores its icon by lucide's PascalCase name; the screen loads that one icon, never the library**
  (2026-09-30). Until then each lazy icon ran `import('lucide-react')` and read the name off the module — an
  import read by a runtime name cannot be tree-shaken, so the first icon of Tracciamento downloaded all of lucide
  (575 KB raw, 143 gz). lucide's own `dynamicIconImports` was measured and refused: its ~1900 loaders land in the
  initial JS of every page that renders an icon (+49 KB gz on Cashflow and Impostazioni). The 121 loaders point at
  the CANONICAL file (six names are aliases: `Home` → `house.js`, `Train` → `tram-front.js`, `ParkingSquare` →
  `square-parking.js`, `BarChart2` → `chart-no-axes-column.js`, `AlertCircle` → `circle-alert.js`, `IceCream` →
  `ice-cream-cone.js`); one icon is a ~350 B gz chunk, the picker's grid loads one per icon it shows.
- **A new curated icon is two lines**: its label in `CATEGORY_ICONS`, its loader in `CATEGORY_ICON_LOADERS`.
  `__tests__/categoryIcons.test.ts` goes red until both lists agree and each loader draws what lucide's map draws
  under the same kebab name (seen red with an invented «Fenicottero»); a name without a loader renders the fallback.
- **The picker's grid has never been timed** (2026-09-30): opening it requests one chunk per icon it shows — up to
  121, ~350 B gz each — and nobody measured that on a slow network. If it proves slow, the picker imports the 121
  icons statically (tree-shaken, ~30 KB raw by the 2026-09-26 estimate) and only the render by name keeps the lazy map.

## Expense Grouping: key by id, label by name (`lib/utils/expenseGrouping.ts`)
- **Category names are NOT unique and never will be** — the product deliberately allows "Casa" as both a *Spese Necessarie*
  and a *Spese Non Necessarie* category, so anything keyed on `categoryName` merges them.
- **The one rule: group by `getCategoryKey`/`getSubCategoryKey`, display via `resolveDisplayLabels`.** `getCategoryKey` =
  `categoryId || trimmed name || UNCATEGORIZED_LABEL`; `getSubCategoryKey` maps missing/blank to `NO_SUBCATEGORY_KEY`, a
  key like any other — which is what lets callers drop their `=== 'Altro'` special cases.
- **`resolveDisplayLabels` qualifies ONLY where the rendered surface actually collides**: ambiguity is measured over the
  set of KEYS per name, not a row count. `selectExpensesForDrillDown` matches the type **EXACTLY** — `type !== 'income'` would lump
  fixed+variable+debt together and let transfers through.
- **The Assistente's tools are one more reader of the rule** (2026-11-26, `lib/utils/assistantExpenseQueries.ts`):
  they group through `getCategoryKey`/`getSubCategoryKey` and label through `resolveDisplayLabels`, so two «Casa»
  of two types stay two groups, «Casa (Spese Necessarie)» and «Casa (Spese Non Necessarie)».

## Expense Sign Convention and Type Changes
- **The two spending types mean NECESSITY, not cadence** (owner, 2026-10-20): `fixed` is labelled «Spese Necessarie»
  (rent, utilities, groceries, the car, the children, health, taxes) and `variable` «Spese Non Necessarie» (eating out,
  subscriptions, hobbies, clothes, gifts, holidays). The stored ids stay `fixed`/`variable`, every reader of the type is
  untouched, and the Budget's pace rule (`budgetUtils` — a `fixed` category is what is booked, never paced) keeps its
  name. The owner's categories were rationalised the same day with a one-off scratchpad script (fewer categories,
  their rows re-pointed), outside the repo. Blind spot: «necessarie» is a substring of «non necessarie», so a search for
  that token matches both types; the discriminating token is «non» (`__tests__/entitySearch.test.ts`).
- **A cash account's balance is stored to the cent, not only the movement** (2026-10-07): every movement was already
  `roundToCents`, but `balance + movement` in binary floats left a residue that grew at each write and surfaced raw in
  the asset form's «Saldo» (e.g. «1234,050000000001»). Every writer of a cash account's `quantity`
  rounds the RESULT — `lib/server/cashSettlement.ts`, `lib/server/assetTransactionUseCase.ts`, `lib/services/balanceMoves.ts`
  (`writeBalances`), the edit, the deletion and the re-type of a row, `dividendIncomeService`'s credit, difference and
  give-back; the list and the why in `lib/utils/cents.ts`. A new writer of a balance goes there too. A balance saved
  noisy before that day is cleaned by its next movement. Pinned per writer, each case anchored on a raw sum that IS
  noisy (`balanceMoves`, `serverCashSettlement`, `dividendIncomeService`, `assetTransactionWriteTx`;
  seen red together by taking the rounding out).
- Income positive, expenses negative, net savings = `sum(income) + sum(expenses)`; crossing the boundary flips the sign.
- **Classification is ALWAYS by `type`, never by the sign of `amount`** (`transfer` skipped, `income` income, everything
  else spending via `Math.abs`) — by sign, a refund counts as income. Fixtures must carry an explicit `type`.
- **An income is summed SIGNED, a spending by magnitude** (`sideAmount`, `lib/utils/expenseGrouping.ts`, 2026-12-02): a
  bond's rateo paid is an income row below zero the app writes itself, and the readers that took `Math.abs` of an
  income counted money paid as money received — Analisi's Entrate, Flusso by type, Confronto, history by category and
  Scheda, the income goals of Budget, the PDF, Registra's recent rows. A category of income at or below zero is no
  share: it leaves the rankings (`buildIncomeComposition`, `rankCategories`) and the Sankey takes what it owes off the
  largest sources (`trimToTotal`); a baseline below zero has no percentage. A single row prints «−» in the loss colour
  (`CompactExpenseRow`, the feed's detail, `ExpenseTable`, `FocusTransactions`). Pinned for the whole class by
  `__tests__/negativeIncome.test.ts`: a new reader of income gets its case there.
- **`ExpenseDialog` type change is shape-aware across all five types**: `editBalanceEffects` (lib/utils/cashSettlement.ts)
  gives back the OLD shape's applied effect and applies the new one, both legs of a transfer included, in one transaction with the row itself (`saveExpenseEdit`). The form hands
  the amount signed by the incoming type, and `transferCashAssetId` goes when the row leaves transfer.
  **That control lives in EDIT mode only** — creation picks the type in step 1 (doc/guide/dialog.md § Two-Step Create Dialogs), so the
  reconciliation paths above are reachable exclusively from a saved row.
- **A transfer IS its two accounts** (2026-09-13): `expenseSchema`'s last `superRefine` refuses a `transfer` without
  origin and destination or with the same account twice, with the error under each Select (the `__none__` sentinel
  counts as empty); the two labels carried an asterisk the schema did not honour, so a transfer saved without accounts
  moved no money and said nothing. Without any cash account the dialog says so in place of the pickers.
- **A linked row moves its account ON ITS OWN DATE** (2026-09-19, `lib/utils/cashSettlement.ts`). Until then a series
  moved its account ONCE, for its first row, the day it was saved, and the other occurrences never — a mortgage entered
  in January for the whole year left the account eleven instalments too high by December — and a single row dated in
  the future moved the account the day it was typed. Now: the expense form creates through `createExpenseSettledOnDate`,
  which puts the account on EVERY occurrence and writes the ones dated after today (Italian day, `settlesLater`)
  `balancePending: true`; the rows already happened (a series started in the past included) move the account at save,
  in the SAME transaction that writes them, with the sign of their type. `settleDueBalances`
  (`lib/server/cashSettlement.ts`) settles the rest on their day and deletes the flag; it runs at the top of
  `/api/portfolio/snapshot`, so the daily cron and «Crea snapshot» photograph the balances AFTER the day's instalments,
  whichever of the two `0 18 * * *` crons runs first. Idempotent: each row is re-read in the transaction and settled only
  while still pending. **The flag's ABSENCE means applied**, so every row written before the rule (it moved its account at
  save) needs no migration and is never applied twice. An edit is ONE set of effects (`editBalanceEffects`: the old row's
  APPLIED effect given back, the new one applied unless its new date is still to come) — it replaced the four
  `reconcile*Edit` functions; every delete, a single row or a whole series, gives back only what was applied
  (`deleteRowsGivingBack`). A voluntary pension contribution writes its own transfer, never pending
  (`pensionContributionService.ts`). Pinned by `__tests__/cashSettlement.test.ts`,
  `__tests__/expenseCreateService.test.ts` and `e2e/cashflow.accounts.spec.ts` (every row linked, today's debited
  at save, the next one waiting).
- **A creation is ONE write too** (2026-12-30, `lib/services/expenseCreateService.ts`): the rows, their fees, the balances and the
  loans' debt with the stamp of what each row repaid. As three writes, a tab closed after the first left a row that counted
  as applied on an account that had not moved: deleting it gave back money never taken, pressing «Salva» again wrote it twice.
  **Firestore's client runs a transaction again when its answer is lost**, landed or not, and a creation adds a sum decided
  outside: from the second run it looks for its own row on the server first, and writes nothing when it is there (`isWritten`).
  A move no row tells (`moveBalances`, Compravendita) leaves the save's own instant in the accounts' `updatedAt` instead
  (`newStamp`), which another write on the same accounts in those seconds would cover. An edit, a deletion and a re-type need neither: they work the sum out of the rows they read again (the re-type since that day: it planned on rows read before, and moved the accounts twice).
  Rows with nothing to move go in a plain batch. When nobody answers to the end (five attempts, some eight seconds) the form
  says so and asks to look before pressing again (`unlessAnswerLost`): the row may be there, and a second press writes another. A row with nothing to move waits for the network instead: a batch is queued.
- **The rule in one breath** (the stub's wording, moved here from `AGENTS.md` on 2026-09-20): every occurrence carries
  `linkedCashAssetId` and moves the account ON ITS OWN DATE (`lib/utils/cashSettlement.ts`, 2026-09-19): a row after
  today is `balancePending` until `settleDueBalances` runs in `/api/portfolio/snapshot`; a flag ABSENT means applied
  (older rows moved at save); edits and deletes move only what was applied. A `transfer` IS its two accounts: the schema
  refuses one without origin and destination, or with the same account twice (`e2e/cashflow.accounts.spec.ts`).
- **«Collega la serie a un conto»** (`LinkSeriesDialog`, from a series row's detail on the feed): a series written before
  the rule carries its account on the first row only; `linkSeriesToCashAccount` puts the chosen account on the
  occurrences still to come that have not moved one (`selectLinkableOccurrences`) and leaves them pending. The past is
  never touched — its effect is in today's balance — and an occurrence linked AND applied is never re-pointed.
- **A row's fee is a ROW of its own, linked both ways** (2026-09-25 on a transfer; ANY row, and every occurrence of
  a series, since 2026-10-10 — owner's call; `lib/utils/expenseFee.ts`). The bank's charge for an operation — a wire's
  commission, the «spese incasso rata», the penalty of a payoff — is a cost the row cannot carry: a transfer is net-zero
  and in no total, and on any other row it would be mixed into the category of the thing paid for. The form's
  «Commissione» writes a spending row in the category chosen in Impostazioni › Spese (`transferFeeCategoryId`, the key
  kept from the transfer-only days; its TYPE follows the category), same date, debiting the parent's account (a
  transfer's ORIGIN) on its date like any linked row. The parent carries `transferFeeExpenseId`, the fee
  `feeOfTransferId` — the stored names say «transfer» because they were born on one, and renaming them would have
  rewritten every row. Creation is ONE write with pre-generated ids (`writeExpenseRows(…, fee)`: a single row and its
  fee, or a series with ONE FEE PER OCCURRENCE, each on its occurrence's date and account, `balancePending` with it;
  `expenseCreateService.ts` keeps the 2N documents under Firestore's 500 — the `ids` list the parents first, then the fees).
  The fee is edited FROM its parent (`planExpenseFee`, carried out by `saveExpenseEdit`: the update follows the parent's date and
  account, a cleared field deletes it, a new one needs the category) — its category and note are its own and never
  rewritten; a fee row (`isFeeRow`) takes no fee of its own, so the field is absent when editing one. **A deletion is ONE transaction**
  (`deleteRowsGivingBack`, `lib/services/expenseDeleteService.ts`, 2026-12-29: the tab, the table, a series, Compravendita's stopped series;
  a pension contribution through its `deleteOnce`): the rows, their fees (`getFeesOf`, one `in` query per 30 parents), the balances and the loans' debt
  are read there and written together, on what each row holds at that moment. A row already gone gives nothing back, a fee deleted by hand
  unlinks itself from its row, and a refused deletion has changed nothing. The balances were given back first and the rows deleted after until that
  day: a pointer left on a fee that was gone, a row another window had deleted, a network lost in between gave the money back again at every
  attempt. A series over 200 rows is several transactions, each whole: stopped half way it leaves the rows it had, their money with them. **An edit is ONE
  transaction** (`saveExpenseEdit`, `lib/services/expenseEditService.ts`, 2026-12-29): the row, its fee, the balances and the loan are read
  there and written together. What is given back is what they hold at that moment, not what the form opened on; a refused save has changed
  nothing, and the next one is a first one (as separate writes, a save stopped half way left the row rewritten and the account where it was). A
  row gone meanwhile is said (`GONE_ROW_MESSAGE`); a fee added, changed or removed elsewhere stays as it is there when this form's field was not touched.
  Without a category the field is disabled and LINKS the setting; the edit form refuses to save while the saved fee is
  unread (it could only guess: a duplicate, or an orphan). **The fee is looked up by a QUERY on its back-pointer, never
  by `getDoc` on the parent's pointer** (2026-11-26, `getFeeOf`: `userId` + `feeOfTransferId == parent.id`): the rule on
  `expenses` reads `resource.data.userId`, and of a document that is gone there is no `resource` — a `get` of it is
  `permission-denied`, not «not found», while a query that matches nothing is an empty answer. A parent can point at
  a fee that is gone (deleted by a save the list on screen has not read yet — the list a reload restores from the
  persisted cache): the form then said «non è stata letta» and kept
  «Commissione» disabled at every reopening; now it reads «no fee» and the field takes a new one. Among several fees
  of one parent the pointed one wins (`__tests__/expenseFeeLookup.test.ts`; `e2e/cashflow.transfer-fee.spec.ts`).
- **A trade's fee is a row too, written by the ledger** (owner, 2026-11-12; `Expense.feeOfTradeId`,
  `lib/utils/tradeFeeExpense.ts`, doc/guide/registro-operazioni.md § The fee as a spending row): in the same fee
  category, on the trade's date, with NO account (the trade's settlement already debited it). Its trade owns amount,
  date and account, so the row's form hides type, amount, date and account and prints `TRADE_FEE_ROW_NOTE` in their
  place (`isTradeFeeRow`); its delete is disabled in the table and in the detail («Si elimina con la sua operazione, in
  Patrimonio»), and the detail's reading appends the same note. `isFeeRow` is true on it (it takes no fee of its own,
  the AI's patterns skip it). Category, subcategory, member, centre and note stay editable. A row whose trade
  was deleted wholesale loses `feeOfTradeId` and is a plain spending row again.
- **A bond's rateo is a row its trade owns too** (2026-12-01; `Expense.accruedOfTradeId`, `isAccruedRow`,
  doc/guide/registro-operazioni.md § Accrued interest): an income of the dividend category, signed (negative when
  paid), NO account. `isTradeOwnedRow` (the fee or the rateo) disables «Elimina» with the same title; `isAccruedRow`
  disables «Modifica» too, titled `ACCRUED_ROW_LOCKED`, and the detail's reading says it — the expense form's edit
  of a fee row signs the amount by the type and would turn a rateo paid into one received. `isTradeFeeRow` and
  `isFeeRow` stay false on it: a rateo is not a fee.
- **A `debt` row can repay a LOAN — by its PRINCIPAL** (2026-09-25 on the property's own debt, on a `loan` asset since
  2026-10-10 — doc/guide/patrimonio.md; `lib/utils/mortgageRepayment.ts`). `debtAssetId` names the loan; on the row's
  date (the SAME `balancePending` as its account: `hasDatedEffects`) the loan's principal falls by `instalment − debt
  × TAN / 12` (`splitInstalment`, French amortisation, TAN = `Asset.debtInterestRate`, absent = 0% and said in the
  form), never by the whole instalment — the interest would otherwise inflate the net worth every month. WHERE the debt
  lives on the document (a loan's `quantity`, a legacy property's `outstandingDebt`) is `debtBalanceField`'s knowledge
  alone: the client (`debtRepaymentService`) and the server (`cashSettlement.ts`) ask it, never spell a field. Rows
  applied together go in DATE ORDER on the debt the previous one left (`planDebtRepayments`). What a row repaid is
  STORED (`debtPrincipalRepaid`, and beside it the interest it paid, `debtInterestPaid`, read by Patrimonio's «Mutuo»
  tile) because the interest depends on that day's debt: an edit gives it back and re-splits on today's debt
  (`planDebtEdit`, a no-op when loan, amount, payoff flag and date side are unchanged), a delete gives back exactly it
  (`debtGiveBackWrites`, inside the deletion's transaction). The client applies the rows already happened, `settleDueBalances`
  the rest on their day, in the same transaction as the accounts. **The line under «Riduce il debito di» follows the
  same decision** (`describeDebtRepaymentField`, owner 2026-11-06 — an October instalment opened in November used to
  print today's split): a settled row the form has not changed (`planDebtEdit(...).unchanged`) reads the figures STAMPED
  that day, dated and in the past tense («Il 01/10/2026 il debito di X è sceso della quota capitale: 505,20 € di
  557,30 €, il resto (52,10 €) …»); a changed amount, loan or payoff flag goes back to today's split, as the save will;
  a date still to come declares it an estimate («stimata sul debito di oggi … la cifra esatta si calcola quel giorno»).
  Pinned by `__tests__/dialogNarrative.test.ts` and `e2e/cashflow.mortgage.spec.ts`. «Collega la serie al mutuo…»
  (`selectDebtLinkableOccurrences`) links only the future occurrences not yet linked whose account has not moved; the
  past is never touched — the typed debt reflects it.
- **«Estinzione anticipata» is a `debt` row that is ALL principal** (`isDebtPayoff`, owner 2026-10-10): the checkbox
  appears under «Riduce il debito di» on a single row (never a series — a payoff is one act), the hint says the debt it
  leaves («da 10.000 € a 6.000 €», «va a zero» for a total payoff), `splitInstalment(…, isPayoff)` caps the principal at
  the debt and pays no interest; a penalty or the period's accrued interest is a cost and goes on the row's
  «Commissione», never into the principal. The flag rides on the written row (`WrittenRow.isDebtPayoff`) so the
  client's `debtRepaymentWrites` reads it — without it a payoff saved today was split like an instalment (seen in the
  browser, pinned by `e2e/cashflow.mortgage.spec.ts`). A total payoff leaves the loan at zero: «Estinto» in Patrimonio,
  the «Mutuo» tile says «il debito è estinto».
- **A transfer can land on a PROPERTY** (owner, 2026-10-10 — the deposit on a house): `transferCashAssetId` may name a
  `realestate` asset whose value lives in `quantity` at price 1 (the shape the form writes; a property priced otherwise
  is not offered, since a euro delta cannot land on a quantity at another price — the pension fund's own rule,
  `assertFundValueLivesInQuantity`). The account falls and the property's value rises by the amount on the transfer's
  date (`balanceEffectsOf` is generic over asset ids; the client and the server write `quantity + delta` whatever the
  asset), net-zero for Cashflow, a transfer for the Driver (`other` on both legs, which cancel). The picker groups
  «Conti» and «Immobili» and the hint says it is patrimony changing form, not a spending. The feed and the table name
  the destination from EVERY asset (`accountNames`), not the cash ones alone.
- **A transfer can START from a property** (owner, 2026-10-21 — a sale, a deposit received;
  `lib/utils/propertyTransfer.ts`): «Origine» groups «Conti» and «Immobili» like the destination, a property is
  offered on one end only, the hint reads «una vendita o una caparra ricevuta non è un’entrata». A property never
  gives more than it is worth: an amount above its value (plus what the edited row already took, `propertyValueAvailable`)
  is refused under the amount, the revaluation being the owner's gesture in Patrimonio. «Commissione» is hidden on such
  a transfer (it would debit the house) and leaving the type clears a property origin. The guided path that writes a
  whole purchase or sale with these transfers is Patrimonio › Compravendita (doc/guide/compravendita.md).
- **«Legata all'immobile»** (`Expense.propertyAssetId`, owner 2026-10-21): any row but a transfer may name the house it
  belongs to (the form's «Impostazioni avanzate»; «Collega la serie a un immobile…» from a series row's detail links
  every occurrence, past included — it moves no balance; absent = none, no migration). Nothing in Cashflow reads it
  but the detail («Immobile», «· dal mutuo» when the row repays a loan that finances the house — the loan wins,
  `lib/utils/propertyLink.ts`); a sale in Compravendita proposes to stop the house's series. The rule and the reason in
  doc/guide/compravendita.md § «Legata all'immobile».
- **Re-typing in BLOCK does what the form would do to each row** (owner, 2026-12-04; `lib/utils/expenseRetype.ts`, pure, and
  `lib/services/expenseRetypeService.ts`): a category whose type changes in Impostazioni, or whose movements (or a
  subcategory's) move to one of another type, gives back to each account what the old sign had done and applies the new
  one, gives each loan its principal back and removes the link and the stamps; a row waiting for its date moves nothing,
  one already on the new type is left alone (the sign follows the ROW's type, so a repeated save never turns it twice).
  Rows, accounts and loans are ONE transaction, planned on what the rows hold in it (2026-12-30). Before the save `ExpensesRetypeNotice` says how many rows change and how many
  euro move on which account and loan, from the same plan, and the save waits for it. Only an account that no longer exists
  is skipped: a failed read stops the save. Before, the batch changed the type and the sign alone.
  Held by `expenseRetype.test.ts`, `expenseRetypeService.test.ts`, `e2e/settings.retype.spec.ts`.
- **An account or a loan deleted elsewhere is asked of the SERVER before anything is written** (owner, 2026-12-27,
  `lib/services/accountPresence.ts`): the rules refuse to READ a missing document, so a «skip» of the missing one inside a
  transaction never runs in the browser, and the write failed AFTER
  the row was written (a delete with a repaid loan gave the account back at every retry). A row that NEWLY names a
  missing one is refused and writes nothing (form, Registra, Compravendita, «Collega la serie»). A row that already
  named it stays correctable and deletable, and only what still exists moves; a pension contribution the same (from Previdenza only while a fund is left: with the
  only fund deleted the page is empty).
  A default account of Impostazioni › Spese deleted since (the settings keep its id) is left out of a new expense or
  income at the save, when this opening of the form never listed it and the server says it is gone (`ExpenseDialog`,
  `expenseDialogInitialValues.test.tsx`); a transfer from it is refused.
  Offline the read fails, so nothing is written. Held by `accountPresence.test.ts`,
  `expenseServiceParents.test.ts`, `pensionContributionService.test.ts`, `e2e/cashflow.deleted-account.spec.ts`.
- **The same path refuses to cross the transfer boundary** (`crossesTransferBoundary`): it throws `TransferBoundaryError`
  when expenses exist, since each row would need its own destination account.
- Changing the type always invalidates the category (categories are type-scoped) — `resolveEquivalentCategory` re-points
  to the same-named one under the new type.

## Recurring Series (`lib/utils/recurrenceDates.ts`)
- **A recurring expense is not a rule, it is N documents.** `createRecurringExpenses` materialises the whole series as
  real future-dated rows sharing a `recurringParentId`, which is why Cashflow, Analisi, Budget and the assistant know
  nothing about recurrence — and why the form states how many rows it is about to write, and over which span.
- **`canTypeRecur` is the single source on which types may recur** (`fixed`/`variable`/`debt`). `income` is a product
  decision; **`transfer` is structural** — the settlement would handle its two legs per occurrence
  (`balanceEffectsOf`), but the form, the series writers and `createRecurringExpenses`' negative sign were never widened
  to it; a monthly card payment is one transfer a month, typed on the day. Widening the set
  also breaks `createRecurringExpenses`' unconditional `-Math.abs(amount)`.
- **The ceilings of `MAX_RECURRENCE_OCCURRENCES` (360 monthly / 40 yearly)**: with a fee each, 360 occurrences are 720
  documents, so the series is created in writes of 450 and deleted 200 rows at a time (§ Per-page blind spots for one refused half way).
- **`new Date(y, m, 31)` rolls February forward into March** — the clamp must cap the day against the real length of
  the TARGET month before constructing the Date, never fix up an already-overflowed one.
- **«L’ultimo giorno del mese» IS day 31** (owner, 2026-12-04): that clamp makes a monthly `recurringDay` of 31 the
  end of every month, so nothing new is stored — `LAST_DAY_OF_MONTH`, `isLastDayOfMonth`, `endOfMonthIso` in
  `recurrenceDates.ts`. The form's switch `#recurringLastDay` (monthly cadence only) sets 31 and gives back the
  date's own day, capped at 30, when turned off; a date moved afterwards does not take a chosen 31 with it
  (`keepsLastDay`). `describeRecurrence` reads «Ogni mese, l’ultimo giorno»; a yearly 31 stays a date. The same
  word in Compravendita's series (compravendita.md) and in Registra's contract (`"day": 31`, assistente-registra.md).
- **An absent `recurringFrequency` means monthly, never unknown** (rows predate the cadence): read it through
  `resolveRecurrenceFrequency`. A yearly series' MONTH is not stored — it is the month of the row's own date, which
  every occurrence shares by construction, and `describeRecurrence` is the only place that turns that into words.
- **`recurringCount` is form-only and must never reach Firestore**: `saveExpenseEdit` writes the `fields` it is handed, so
  the edit path passes it as `undefined` explicitly. The toggle itself is **creation-only** — the length of a saved
  series is not editable from one of its rows.

## Expense CSV Import (`lib/utils/expenseImport.ts`, `lib/services/expenseImportService.ts`)
- Impostazioni → Spese. A pure parse → validate → plan layer with a MANDATORY preview before any write; every row of
  one import shares an `importBatchId`, which is what the one-tap undo deletes by. Category identity is **(name,
  type)**, never the name alone. `transfer` rows are rejected and cash balances are never touched by an import. A row given an account, a loan or a fee
  since goes with what it moved when the import is undone (`deleteRowsGivingBack`, 2026-12-30: the account kept it).

## Cashflow Drill-Down: One Landing Path
- **There is ONE drill destination and ONE transaction list**: every entity entry point on Analisi (a ranking row of
  «Dove vanno i soldi», a Spese maggiori row, a row of «Cosa è cambiato», an «Entrate» legend row, a Sankey node,
  `EntitySearch`, a Confronto row; the anomalies are a sentence since 2026-11-12, no entry point) lands through
  `handleEntitySelect` in `AnalisiTab.tsx`, which resolves labels exactly like a URL-restored focus and opens the
  Scheda tile. A new entry point calls that handler only.

## Sankey: node identity is the node id (`lib/utils/cashflowSankey.ts`)
- **d3-sankey resolves link endpoints through a `Map` of ids**, so a duplicate id keeps the LAST node and orphans the
  earlier one as a zero-value ghost. Ids are built from **ids**, never display names.
- **The type belongs inside the category id** (`cat:{tipo}:{chiave}`), because without that prefix an income and an
  expense category of the same name close a cycle through Budget and `computeNodeDepths` throws `"circular link"`,
  blanking the chart. **Ids are opaque**: `index` is the only sanctioned way to ask what a node is.

## 50/30/20 roles: Necessità · Desideri · Risparmi (`lib/utils/spendingRoles.ts`)
- **Opt-in** (`settings.spendingRolesEnabled`, default off, Impostazioni › Spese › «Ruoli 50/30/20», the five write
  places) and meant for Analisi's Flusso only (doc/guide/cashflow-analisi.md): no 50/30/20 tile, no budget per role,
  nothing in emails, PDF or the assistant. Off, the app is exactly what it was — the role colours are not even read
  (`useCssColorTokens` disabled), and the Flusso renders once at mount. (The phone's Flusso is a bar and rows for
  everyone since #401; the flag only adds the roles view to it.)
- **The role lives on the category, never on the row**: `ExpenseCategory.spendingRole`, with an optional per-subcategory
  override (`ExpenseSubCategory.spendingRole`, WiFi = need inside a want-classified Abbonamenti). Rows carry
  `categoryId`, so a reclassification is retroactive on every period with no bulk update. **`resolveSpendingRole` is the
  ONE resolution**: override → category → `null` («Da classificare»); a missing category and a non-spending one (income,
  transfer — a role left behind by a type change) are `null` too.
- **Risparmi is not a category total**: `summarizeSpendingRoles` gives savings = saving-classified rows + the period's
  surplus. When spending exceeds income the surplus is 0 and the gap becomes `deficit`, drawn on the income side as
  «Coperto dal patrimonio» — a Sankey has no negative width. Invariant, tested: `income + deficit = need + want +
  unclassified + saving + surplus`. **Income is SIGNED** (a negative income row is a reversal, as in `summarizeFlow`
  and Periodo, so «Delle entrate (X €)» is Periodo's X), spending a magnitude; the row's own type decides the side,
  transfers skip. The roles Sankey takes its income nodes from the same summary, net per category (a category at ≤ 0
  is left out: a link has no negative width), and balances Budget on the right side's money, `max(spending, income)`:
  the sources carry `max(income, 0)` — a left-out category's reversal comes off the largest sources — and «Coperto dal
  patrimonio» carries `spending − max(income, 0)`, never `summary.deficit`, which with income net negative would count
  the reversals a second time (tested: a lone 600 reversal against 100 in, and a category holding only a reversal).
- **The printed shares have ONE source, `summarizeSpendingRoleShares`**: the reading and the phone bar both read it, in
  `SPENDING_ROLE_FLOW_ORDER` (necessità, desideri, da classificare, risparmi — the Sankey's order). Each share is
  rounded to a whole percent and the drift goes to the bucket that is a remainder by definition — Risparmi with a
  surplus, else «Da classificare», else the largest — so the printed list adds up to 100. The income edge of a
  deficit is clamped to 0–100, and there is none when income is ≤ 0.
- **A category write reaches Analisi at once**: Analisi reads the roles off `queryKeys.expenses.categories`, so every
  category write invalidates it where it happens (`invalidateCategoryCaches`, doc/guide/impostazioni.md) — and
  `expenses.all` when the rows were rewritten too.
- **Clearing a role must delete the field**: «Da classificare» is the absence of `spendingRole`, and
  `removeUndefinedFields` would drop the key and keep the old role. `updateCategory` writes `deleteField()` when the key
  is present with `undefined`; the key absent means "not edited". **The dialog writes the role only when it showed it**
  (setting on), so a category saved with the setting off keeps its classification; a category moved to income or
  transfer sheds its roles.

## The expense form reads the keys (`components/expenses/ExpenseDialog.tsx`)
- **A category created from the form is SELECTED** (2026-12): `CategoryManagementDialog.onSuccess(created?)` hands back `{ id, type }` of a NEW category (an edit passes nothing), and `ExpenseDialog.handleCategoryCreated` selects it AFTER `loadCategories()` has put it in the options — before that the combobox could not show it — and only when its type is the form's current one (a category of another type is created and left alone, the field never holds an id its list does not offer); the sub-category is cleared. Held by `__tests__/{categoryManagementDialog,expenseDialogCategory}.test.tsx` and `e2e/cashflow-category.spec.ts`. A test of it lists the new category among the options BEFORE the reload and the other-type one under the form's own type: the combobox shows only the form's type, so a wrongly selected id is otherwise invisible.
- **`ExpenseDialog` opens from the cache** (2026-09-29): its four reads — the categories, the assets (the cash
  accounts and the repayable properties), the settings (the default accounts, the three feature flags, the family, the
  fee category) and the cost centres — are `useExpenseCategories`, `useAssets`, `useSettings` and `useCostCenters` with
  `enabled: open`, the keys every page shares; on Cashflow they are already in memory, so «Nuova spesa» waits for nothing.
  Until then every opening ran four reads of its own. A category created from the form reaches every reader through
  the invalidation `loadCategories` now is; the default account of a NEW row is set by an effect declared AFTER the
  form-reset effect, so the reset clears the field first in the commit that opens the dialog (the order the old async
  loader had by accident). The form's reset rules are unchanged (doc/guide/dialog.md § Dialog Form Reset).
- **The other category readers go through the key too**: `CategoryDeleteConfirmDialog`, `CategoryMoveDialog`,
  `CategoryManagementDialog` (once after a write) and the preview of a CSV import with
  `queryClient.fetchQuery(categoriesQueryOptions(ownerId))`. The import's COMMIT does not (2026-12-29): it reads
  `getAllCategories(ownerId, { answeredOnly: true })`, because the query hands back the list it holds when nobody answers (`keepHeldList`) and the
  merge of the subcategories writes over what is read.
- **A form body handed `form` subscribes to the errors itself: `useFormState({ control })`** (2026-10-05, the React
  Compiler). `FormBody` (here) and `CategoryFormBody` (`CategoryManagementDialog`) receive the `useForm` object, which
  is the same object on every render; with the compiler on, the parent hands them unchanged props, React skips them,
  and an error read off `form.formState.errors` never showed under its field («L'importo è obbligatorio», «Scegli il
  conto di origine»: `e2e/cashflow.{tracciamento,accounts}.spec.ts` went red until the subscription moved into the
  body). Any new child that reads `formState` from a `form` prop does the same.

## The tabs load their code on demand (`components/cashflow/CashflowPageClient.tsx`)
- **Dividendi, Budget, Divisione and Centri di Costo are `lazyComponent`s** (2026-10-05): only Tracciamento's
  code is in Cashflow's initial JavaScript, and since 2026-12-26 not even its three movement dialogs (doc/guide/cashflow-tracciamento.md). With the React Compiler on, the five tabs as static imports took the page
  from 736 to 832 KB gz and its first figure from 616 to 730 ms cold on the mirror; lazy, 717 KB and the same 593 ms as
  without the compiler (A/B, 7 runs). Each tab is preloaded once Tracciamento's data is in (`usePreloadWhenIdle`, the
  optional two only when their flag is on), so a click usually draws at once; a press of a tab asks for its code again (2026-12-26): a mounted tab never retries by itself, and a failed download says so in the panel, with «Riprova» (2026-12-27, doc/guide/stati.md); until the chunk arrives the panel shows
  the tab's OWN loading state, so nothing moves when the tab mounts: the cells of
  `lib/constants/cashflowTabSkeletons.ts` for Budget and Centri di Costo, and for the two tabs that draw a control row
  while they load the components of `components/cashflow/CashflowTabSkeletons.tsx` (2026-10-06) — Dividendi's IS its
  loading state, Divisione's mirrors the rows of its LIVE period picker (the tab keeps the picker mounted while it
  reads, so the fallback can only copy its size: change `periodRows` or `PeriodPicker`'s height, change it too).
  Until that day the two fallbacks were cells alone and a deep link jumped 52 px (Dividendi at 390), 56 (Divisione at
  390) and 4 (Divisione at 1440); `e2e/lazyTabLanding.ts` holds the geometry. A value imported from a tab module into
  the page puts it back in the initial graph — types only. A deep link (`?tab=dividends`) pays one chunk request
  before the tab's own reads.
- **Five composed tabs in ONE DOM** (2026-10-12): every panel is `forceMount`, so the five verdicts and their
  rows live together. Each tab owns a `useMobileSections` controller with its `tab` — the memory is per tab
  (`mobile-sections:cashflow:tracking|budget|cost-centers|cost-centers-center|split|dividends`) — and every id is prefixed
  (`trk-`, `bud-`, `cdc-`, `spl-`, `dvd-`, the rest ids `<prefix>-perche` included): two `perche-panel` in one `main`
  would be one id twice (held by `e2e/mobile-composition.cashflow.split.mobile.spec.ts`). The page passes `active`
  (`effectiveTab === value`) to each tab: `PageRest` remounts on activation (`key`), so its `role="alert"` — a live
  region under `display: none` is never heard — speaks for the tab that shows. The two fallbacks draw the axis in the
  skeleton's `axis` slot (`VerdictSkeleton.axis`), where the tabs put it (`PageVerdict.axis`, also while `pending`).

## Per-page blind spots

- **A series over 450 documents refused half way is taken back** (2026-12-29; with its balances since 2026-12-30, `expenseCreateService.ts`): 360 occurrences with a fee each are 720 documents, two writes, each whole with what its rows moved; when the second is refused the first is deleted again and gives its money back. Left, for a series of more than 225 occurrences with a fee: a tab closed between the two writes, or a clean-up refused too, leaves the first rows and the account where those rows say.
- **A mortgage instalment is split on the debt of the day it SETTLES** (2026-09-25): if the loan's debt is typed by hand after the instalments were linked, the next one is split on the new figure; a debt corrected by hand is never reconciled with the rows. A series started in the past repays its past instalments at save, like its account: if the debt typed on the loan already reflects them, leave the loan empty on the form and link the series afterwards («Collega la serie al mutuo…» takes only the future). A future row of a series written before 2026-09-19 whose account already moved at save cannot be linked to the loan (flagging it pending would debit the account twice). An instalment smaller than the month's interest repays nothing (negative amortisation is not modelled). The fee of a row follows the parent's date and account on every edit, so a date typed on the fee row itself is overwritten by the next edit of its parent. **A payoff never changes the instalment** (2026-10-10): after a partial payoff the bank shortens the plan or lowers the instalment, and the app learns it only from the next rows — the «Fine prevista» keeps projecting on the latest linked instalment. **A fee on a series is N rows the import never sees**: the CSV import still rejects transfers and writes no fee; a series' fees are deleted with the series from the tab and the table, but a fee deleted by hand leaves its occurrence unlinked and the other occurrences' fees in place. **A transfer onto a property is not a purchase**: the property's `lastPriceUpdate` does not move (the sub-line still says «valore a mano dal …» of the last hand-typed value), the Registro knows nothing of it, and a deposit lost (the sale falling through) is re-typed by the owner as a spending row — the app has no «caparra persa».
- **A row that comes due moves its account in the evening, not at midnight** (2026-09-19): the settlement runs with the snapshot at 18:00 UTC (20:00 in Italy), so until then Patrimonio shows the balance without the day's instalment while Tracciamento already counts it as happened. A row entered TODAY with a past or today's date moves the account at save — including a series started in the past: if the balance typed from the bank already reflects those rows, leave the account empty or they are debited twice. A credit card is a cash account allowed below zero (doc/guide/patrimonio.md); its monthly payment is one transfer typed on the day, since a transfer cannot recur.
- **A running year is the WHOLE calendar year on Tracciamento and Analisi**, so its figures include what is only scheduled; each verdict declares it with amount and horizon, each such row is chipped «In calendario» and drops its sign colour. **«Da inizio anno» (YTD) is the other window** (`Period.kind = 'ytd'`, Analisi's fourth `PeriodMode`): it runs to the END of today's month, not to today, so it carries scheduled rows too. **On «Anno corrente» the delta compares twelve months against twelve** (`resolveComparisonScope` → `fullYear`), biased downward as the year runs; YTD keeps `sameMonths`, and Tracciamento's verdict and a category's Scheda still say «stessi mesi». Not extended to Panoramica, Storico, Budget or Centri di Costo. DESIGN → *The Scheduled-Is-Not-Spent Rule*. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
