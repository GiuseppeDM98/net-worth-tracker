# Cashflow › Dividendi e cedole

> **Quando aprire questa guida** — chi tocca `components/dividends/*` (la tab, le tessere, la
> tabella, il calendario), le pure `lib/utils/{dividendAnalytics,dividendiNarrative,couponUtils}.ts`,
> lo scheduler `lib/services/couponScheduling.ts` o il cron cedole. In `AGENTS.md` resta lo stub
> con l'essenziale; qui c'è la regola completa. Moduli e file: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Dividendi**: `components/dividends/DividendTrackingTab.tsx` + `tiles/*` + `DividendiDettaglio.tsx`, pure `lib/utils/{dividendAnalytics,dividendiNarrative,dividendEligibility,dividendFx}.ts` (`dividendFx`: the two withholdings and the euro side of a foreign dividend) (`resolveDividendFloor` = the ONE floor under a scraped dividend), `lib/hooks/useDividendStats.ts` (`useDividendRegistry` for the page's list, `useDividendStats` for the tab's measures: ONE request) → `app/api/dividends/stats/route.ts`; registry and coupons `components/dividends/{DividendTable,DividendCalendar,DividendDialog,DividendDetailsDialog,DividendRecordDetailsDialog,InflationRateDialog,ProvisionalCouponBanner}.tsx`, `lib/utils/couponUtils.ts` (`resolveCoupon` for both mechanisms, `resolveInflationIndexation`, `hasCouponPayments`, the coefficient lookups), `lib/services/couponScheduling.ts`, `lib/utils/bondPremium.ts` (the final premium's entitled units, 2026-12-04), `types/dividend.ts`
- **Suites to run after a change here — Dividendi / cron** (moved from `AGENTS.md` § Commands on 2026-09-30): `dividendUseCase`, `dividendProcessor`, `dividendEntitlement`, `dividendServiceItalyDay`, `dividendScrapeRoute`, `couponScheduling`, `bondPremium`, `dividendEntitlementService`, `transactionDialog.announced` (dom), `dividendAccount`, `dividendIncomeService`, `floatNoise`, `dividendFx`, `dividendService.fx`, `dividendRoutesFx`, `dividendDialog.fx` (dom) · **Email** `monthlyEmailService`
- **Suites to run after a change here — Cashflow › Dividendi** (moved from `AGENTS.md` § Commands on 2026-09-30): `dividendAnalytics`, `dividendiNarrative` (with `describeDividendiClosedAnswers`, the landscape index), `tabletComposition` (+ `patrimonioNarrative` for the articles), `pagatoriTile`, `incassoNettoTile`, `searchableComboboxRefocus` (the picker after a refusal) · **Browser** `e2e/cashflow.dividendi{,.mobile}.spec.ts`, `e2e/ring-chart.dividendi.spec.ts`, `e2e/assets.announced-dividends.spec.ts`, `e2e/cashflow.dividendi.fx.spec.ts` · **The stats route** `dividendStatsRoute` (its answer pinned on a fixture, 2026-10-05)

## Cashflow › Dividendi (`components/dividends/DividendTrackingTab.tsx`, `components/dividends/tiles/*`)
- **RECEIVED AND ANNOUNCED ARE NEVER ONE FIGURE.** A dividend whose `paymentDate` is in the future is
  a promise, not income: it is counted, totalled and coloured apart on every surface — its own chip in
  the hero, two `tfoot` rows in the table, a muted amount and an «Attesa» badge in the row, a fainter
  wash in the calendar cell, its own subtotal in the day dialog, its own clause in every reading.
  `summarizePayments` returns the two halves and no sum; there is deliberately no "total" field to reach for.
- **ONE period axis, and the announced money is ON it.** `DividendPeriod` (Mese | Anno | 12 mesi |
  Storico) sits beside the verdict from `desktop:`. `resolvePeriodBounds` is the ONE window — upper
  bound = the end of the period's own unit, **not today** — and everything reads it:
  `filterPaidByPeriod` = in-window AND paid (the income figures), `sliceForList` = in-window
  (the list, received and announced alike), the hero's «già annunciati» chip and its «Prossimi
  pagamenti» footer, and the calendar's navigation clamp. The first cut left announced rows
  unbounded and it showed: a BTP final premium dated 2032 sat in the «agosto» list, and the chip
  printed 127 € beside a list holding one 57 € coupon. *An unscoped figure beside a scoped one is
  two windows in one tile.* The instrument/type filters narrow only the list; never route a tile
  through the filtered list.
- **The verdict's «il prossimo pagamento è …» (until 2026-12-16 «stacco», over a date that is the payment's) is the ONLY deliberately unscoped clause**, because it
  names an instrument AND a date and therefore states its own scope. When the period holds no
  announced money the sentence drops the total and keeps the date («Nessun pagamento incassato ad
  agosto; il prossimo pagamento è ENI il 15 settembre.») — never «0 € sono annunciati».
- **The calendar cannot browse out of the window** (`bounds` prop): the arrows stop at its edges and
  are not rendered at all when the window IS one month — the picker is that axis, and an arrow
  leading to a month the slice cannot fill would present an empty month as a fact.
- **The Rendimento tile does NOT follow the axis, and says so.** YOC, current yield (TTM on the
  current holding) and DPS growth (closed calendar years) are the server's; the picker cannot change
  them. The aside reads «ultimi 12 mesi» and `describeYieldFooter` states the base. Generalise: *a
  tile measured on a window other than the page's axis must name its window, not pretend to follow.*
- **The comparison is named once, with its preposition** (`describeComparisonPhrase`, 2026-12-23): «su luglio», «su gen–ago
  2025», «sui 12 mesi prima», read by the verdict and by Incasso netto; a «su » written by the reader gave «su i 12 mesi prima».
- **`useDividendStats` carries NO date bounds.** They only ever narrowed `periodStats`, a block the
  tab now derives in memory, while `yieldOnCostAssets`, `totalReturnAssets` and `dividendGrowthData`
  are TTM/all-time by construction — so the bounds bought nothing and cost a refetch per click, and
  they let a period change silently move figures that are not on the period axis. One query per owner.
  It also no longer follows the asset filter: that is the list's filter, not the portfolio's.
- **Every number is born in `lib/utils/dividendAnalytics.ts`** (`rankPayerShares`, `summarizeYearlyIncome`,
  `nextPayments`, `summarizePayments`, `resolveMonthlyWindow`, `buildCoverageMonths`, `summarizeYield`,
  `summarizeDpsGrowth`, `summarizeTotalReturn`, `sliceForList`), every sentence in `dividendiNarrative.ts`.
  `rankPayers`/`MAX_RANKED_PAYERS`/`buildMonthlyNetSeries`/`periodToDateBounds`/`computeUpcomingNet`
  were retired with the redesign — `rankPayerShares` is the ONE payer ranking and it carries the
  residual row the tiles need, and announced money is only ever counted on the period's window.
- **The running window is drawn but never ranked.** The current calendar year is a soft, outlined bar
  in «Per anno» and is out of the average, the best/worst and the reading — at the end of August a year
  two thirds done would be the worst year by construction. "Already passed the best closed year" IS a
  fact, so the sentence says it. Same rule as Tracciamento's running month.
- **A window it cannot draw is not drawn at all.** `buildCoverageMonths` returns `[]` past `maxMonths`
  (24): five years of coverage as sixty squares is not a reading, and a slice of the window under a KPI
  measured on the whole of it would put two windows in one tile. A square is filled by a PAYMENT of an instrument still
  held, as the count above it (`heldAssetIds`): a month whose only row is a rateo, or whose only payer was sold, stays
  empty (2026-12-27; both were filled, five squares under «3 mesi su 12»). When such a month did receive money (a sold
  payer, a rateo received) the reading names no dry month: «non è arrivato niente» would be false of it (`receivedOther`).
- **Italian grammar is data.** `LARGEST_TYPE_PREFIX` gives each `DividendType` its article («la cedola»,
  «l'acconto», «il premio finale») and gives an ordinary dividend NO prefix — a list of dividends does
  not need to say "dividendo". Percentages go through `articleForPercent`/`ofThePercent`. The collaudo
  caught «il ordinario» exactly because the prefix was once built with string concatenation.
- **The two page-level actions talk through window events** (`cashflow:add-dividend`,
  `cashflow:scrape-dividends`), like Tracciamento's `cashflow:add-expense`: the header dispatches, the
  tab owns the dialogs. The header's buttons are desktop-only — on a phone the add button sits beside
  the period axis and is the ONLY add affordance there, since the bottom-nav FAB belongs to
  Tracciamento, and «Scarica storico» sits in the Pagamenti toolbar beside «Esporta CSV» (2026-09-14;
  four period labels and two 44px squares did not fit 390).
- **The list is a table where a table is right, and flat rows elsewhere.** `DividendTable` keeps the
  sortable grid from `desktop:` inside the tile (sub-eyebrow headers with `scope`, `th scope="row"`,
  13px mono cells, `-mx-5 px-5` scroll so it never takes the page with it) and becomes a `divide-y`
  list of buttons below it — a card per row inside a tile is a card inside a card. Its page is stored
  WITH the list length it was opened under, never reset in an effect.
- **The calendar has no card of its own**: the cell hairlines are the frame, and clicking a day opens
  its dialog. It no longer cross-filters the list (`focusedDate` is gone): with the calendar on screen
  the narrowed list it produced was invisible. Its month is stored WITH the period window it was
  browsed under (`boundsKey`), so a switch of the axis lands on today's month, and the 42 cells are a
  roving tabindex the arrows walk (2026-09-14).
- **TWO POPULATIONS, BOTH NAMED (2026-09-14, the owner's call).** The verdict, the hero and the
  inventory read the REGISTRY: every payment of the period, sold instruments included, because the
  income was real («Nel 2026 hai incassato 300 € netti da 3 strumenti»). Affidabilità and Chi paga di
  più answer in the present tense («posso contare su questo reddito?»), so they measure the
  instruments STILL HELD — `computeReliability` and `rankPayerShares` take `heldAssetIds` (the page's
  assets with `quantity > 0`) — and name what the sold ones paid in their own clause: the reading
  («altri 200 € da 2 strumenti venduti»), the residual row («2 strumenti venduti», so the amounts still
  add up to the aside's total, which stays the period's), the footer (`describeSoldIncomeNote`) and,
  when every payer was sold, the empty copy of Affidabilità. On a tour «Concentrazione
  alta: ABC.MI vale il 50% del netto» was a risk warning on a stock already sold. The window's length
  never follows the subset: two months paid out of nine is «2 su 9», not «2 su 2».
- **The verdict's yield clause names its window and its population.** « L'unico strumento con costo
  medio rende l'1,3% lordo sul costo negli ultimi 12 mesi.» (or « I 7 strumenti con costo medio
  rendono …»), a sentence of its own since 2026-12-23: the figure is TTM on the held instruments with a cost basis, off the period axis, and
  until 2026-09-14 it read «; rendono l'1,3%» right after «da 3 strumenti» — identical in all four
  periods. In `describeYield` two yields that print the same are «in linea con il valore di mercato»,
  never «contro l'1,3%». A one-month window says «nell'unico mese del periodo» (no «i 1 mesi»), and a
  «Prossimi pagamenti» row outside the current year prints its year (`describeUpcomingDate`).
- **The form (`DividendDialog`) is in the modal vocabulary** (doc/guide/dialog.md): the reading is the
  status line (`describeDividendIntent` idle, `describeFormRefusal` on a refused submit with
  `aria-invalid` and the focus on the first refused field in READING order — `shouldFocusError: false`,
  or react-hook-form moves it to the first registered one and skips the combobox), the submit is never
  `disabled`, a failed write speaks `describeWriteError` there, a duplicate (`skipped`) says so instead of
  closing. The picker lists every instrument of an equity or bonds class that is not a pension fund,
  an account or a house, held or sold («· venduto»), plus the record's own instrument on an edit; it
  stays mounted while the assets load (disabled). The withholding proposal is the instrument's own
  `taxRate` over the gross per unit — net of the foreign part for a foreign issuer, which has a foreign proposal too
  (§ A dividend of a foreign issuer) — on a new record and an untouched field only; a bond's payment
  defaults to «Cedola». The summary is a `bg-muted` block in the mono face with no sign colour.
- **The row is reachable and its delete arms in place.** The instrument's name in the desktop table
  is a `<button>` («Dettagli: la cedola di BTP del 10/09/2026») that opens the record and receives the
  focus back (`returnFocusTo`); the two actions name their record; the delete is `useArmedDelete`
  (no timer): «Conferma» in words AND in the accessible name («Premi di nuovo per eliminare …»),
  `describeDividendDeleteConsequence` printed in the row (it says «e dal Cashflow» when a booked
  expense goes with it), one live region per table. **The record's detail deletes too** (owner, 2026-12-04: it is all a
  phone opens, and until then a phone had no delete): «Elimina» arms in its footer, the reading says the consequence and,
  let go, «Eliminazione annullata. …» — never on a rateo tied to its trade, alone on an unlinked one; both actions off in
  the demo. The words and the call are shared by the two surfaces (`components/dividends/dividendDelete.ts`).
- **«Annunciato» is a word on every surface**: the «Attesa»/«Provvisoria» chips are on the desktop
  `<th>` AND the phone's row; the phone's list closes on the two totals; the calendar's announced day
  carries a `--warning-border` hairline and the word «attesa» under its amount. Its name to a reader is
  «10 dicembre 2026 — 1 pagamento in attesa».
- **Nothing recorded is one tile, not five zeros**: with `dividends.length === 0` the grid is a single
  «Pagamenti» tile with the `EmptyState` sentence and the two actions (add, scrape); the axis is not
  rendered. Measures the server could not compute (`stats: null` beside a list it did read, which
  `useDividendStats` hands out as `isError`) are said in place of the Dettaglio (`ErrorNotice compact`)
  and inside Rendimento with the «Lettura fallita» eyebrow, never an empty space; a request that
  failed whole is the tab's own failure (§ Dividends and Coupons, the ONE request).
- **The type labels are the readings' words**: «Acconto» and «Saldo» (`dividendTypeLabels`), the one
  map of the select and the filters; a row of the table or of a detail goes through `dividendRowTypeLabel`, which
  reads it and names a rateo by its sign — the article map `LARGEST_TYPE_PREFIX`
  and `dividendTypeNoun` («la cedola», «il dividendo») live in `dividendiNarrative.ts`.
- **«Chi paga di più» is a ring when the payers are one positive whole** (2026-11-15; The Ring Rule, 2026-11-12):
  `payerRingSegments(ranking)` — the held rows by rank (`RING_CATEGORY_COLORS`), then the remainder («Altri N strumenti» /
  «N strumenti venduti») in `RING_REST_COLOR`; `null` with fewer than two parts above zero (one held payer and nothing else,
  or only sold instruments) or a part that prints below zero — a remainder below zero enters the segments so the whole is
  refused (the centre prints `ranking.total`, which counts it); one at zero is left out, as `RankedRows` leaves it. One held
  payer beside a sold one's remainder is a ring of two. The centre is `total` «netti» (the aside's figure again, declared);
  the rows its legend, the swatch of their key. In the `desktop:col-span-4` cell the ring stands above its rows. Tests
  `dividendAnalytics.test.ts` (V1), `__tests__/pagatoriTile.test.tsx`; browser `e2e/ring-chart.dividendi.spec.ts`.

## Dividends and Coupons
- **A pending record follows the ledger** (2026-11-23, `lib/utils/dividendEntitlement.ts`, the server half
  `lib/server/dividendEntitlementService.ts`). A dividend is owed on the quantity held at the end of the Italian day
  before its ex-date — a share by its trade day, a coupon and a final premium by its value date (trade day + 2
  working days, `settlementDayIso`), a baseline on its own day; no trade in the ledger, or an ex-date before a
  migration baseline, → today's quantity. **What is touched**: an auto-generated record with no `expenseId` whose
  Italian payment day is today or later — rewritten (quantity, gross, the tax in the proportion it had, net, the euro
  fields) when its entitled quantity changed, deleted when it is 0. **What never is**: a bond's rateo, a hand-entered record, a cashed
  one (`expenseId`), one already paid. **The three moments**: after every trade's commit — create, edit, delete — the
  use case reconciles the asset OUTSIDE the transaction and never fails the trade (a failure logs and answers zeros;
  the answer's `announcedDividends` is the one `toast.info` of `components/assets/announcedDividendsToast.ts`); the
  cron's payment-day pass re-applies the verdict before cashing (a record deleted there writes no income, a rewritten
  one is read back and cashed as written); phase 3 creates a coupon on its entitled quantity and steps over a date at
  0 like a duplicate, so a bond sold before one coupon and bought back after it is scheduled again. **The scrape**:
  the cron does not ask Borsa Italiana for an instrument at quantity 0 with no trade in the 60-day window
  (`canBeOwedSince`); cron and button create each dividend on its entitled quantity and none at 0 — the button's
  answer counts those in `notHeld`, and a run that found only those says «Nessun nuovo dividendo: 1 dividendo
  staccato quando non avevi lo strumento.». **A user whose ledger does not read is skipped** in each cron phase and
  counted as an error — never a fallback to `[]`, which would read as «held today»; on the button's route the
  same failed read is its 500. The schedulers make no request
  at quantity 0, and a purchase that opens a bond from 0 schedules its coupon and premium
  (`scheduleCouponsForOpenedPosition`, from `TransactionDialog`). Pinned by `__tests__/{dividendEntitlement,
  dividendProcessor,dividendScrapeRoute,couponScheduling,assetTransactionWriteTx}.test.ts`,
  `__tests__/transactionDialog.announced.test.tsx` and `e2e/assets.announced-dividends.spec.ts`.
- **An ex-date's day is the Italian one** (2026-11-24, `lib/services/dividendService.ts`): `isDuplicateDividend`
  searches `getItalyDayBoundsUtc(exDate)` and the deterministic id of an automatic record keys `getItalyDateIso(exDate)`.
  The cron stores a coupon at Italian midnight (23:00 UTC of the day before), the asset form at UTC midnight: with the
  process zone's day (UTC on Vercel) the cron missed the form's coupon and wrote it again under another id — two
  identical coupons on one day, on a lived account. Records created before keep their UTC-keyed ids; the duplicate
  check, not the id, is what stops a second one. The same day governs «already paid» in `syncDividendExpenses` and
  in the scrape route (`isItalyDayAfter`) and «upcoming» in `deleteUpcomingCouponsForAsset` (from the Italian day's
  start). **A cashed coupon is never deleted by a bond's re-save** (owner, 2026-11-24): the cleanup skips a record
  with `expenseId`, and `createDividendWithOptionalExpense` then creates no coupon on a day that still holds one —
  re-creating it would drop its `expenseId` and the cron would cash it twice. Pinned by
  `__tests__/{dividendServiceItalyDay,dividendUseCase,dividendIncomeService,dividendScrapeRoute}.test.ts`.
- **A bond may pay ONE coupon, with the redemption** (`CouponFrequency 'maturity'`, 2026-10-10 — the BTP Valore
  «Insieme» of the 19–23 October dual-tranche issue, MEF comunicato of 2026-09-25: five years, no intermediate coupon,
  «rendimenti equivalenti» to the quarterly step-up Valore). The owner's reading of that equivalence is COMPOUND:
  the coupon is `nominal × ((1 + rate)^years − 1)` (`calculateMaturityCouponPerShare`), years = whole months from issue
  to maturity over 12 (`bondTermYears`); simple interest would understate it — the MEF publishes the rates on 16/10, the
  form's preview («Cedola unica a scadenza (3,50% capitalizzato per 5,00 anni)») is what the owner checks against the
  scheda. `getPeriodsPerYear('maturity')` is 0 and every caller that divides by it asks `isSingleCouponAtMaturity`
  first: `getNextCouponDate` answers the maturity date (or null once past), `getFollowingCouponDate` null,
  `resolveCoupon` carries `termYears`, `buildCouponNote` says «Cedola unica a scadenza — tasso annuo 3,5% capitalizzato
  per 5 anni = 18,77% del nominale»; the step-up schedule leaves the form (one coupon has one rate), the inflation
  mechanisms are not combined with it (none exists on the market). The Patrimonio row's «prossima cedola» is the
  maturity; YOC and the current yield read nothing until it is paid (a blind spot, below). Pinned by
  `__tests__/couponUtils.test.ts` and `e2e/assets.bond.spec.ts` (the coupon materialised on the maturity date, the
  compound figure, the note).
- **A payment credits a cash account — per instrument, then a default** (2026-09-20, `lib/utils/dividendAccount.ts`).
  `Asset.dividendCashAssetId` (the asset form, only for `paysDividends` types: stock/etf/bond — two brokers, two
  accounts) wins over the setting `dividendCashAssetId` (Impostazioni › Dividendi); neither → the income row moves
  nothing, as before. **Only a payment whose Italian day is today or later when its row is created credits**
  (`isPaymentDueOrAhead`, owner's decision): the scrape and the coupon catch-up bring in up to 370 days of arrears the
  balance already holds. `createExpenseFromDividend` resolves the account ITSELF (no caller can forget it; an arrear
  costs no read) and writes the row, the balance and the dividend's `expenseId` in ONE transaction — the cron is
  idempotent on `expenseId`, so a row without its link would be credited again. The row is an ordinary linked income
  row (no `balancePending`: applied), so Tracciamento's edits and deletes give the account back through
  `lib/utils/cashSettlement.ts`; `updateExpenseFromDividend` moves the DIFFERENCE and `deleteExpenseForDividend` gives
  back what was applied. The amount is cents (`dividendIncomeAmount`); an account that is not the user's own cash
  account, or is in another currency than the row, is skipped and the row written without a link. The BALANCE the
  credit lands on is rounded to the cent too (2026-10-07, doc/guide/cashflow.md § Expense Sign Convention).
- **The final premium is owed on the units bought at issue and never sold** (owner, 2026-11-23; built 2026-12-04,
  `lib/utils/bondPremium.ts`, pure). `BondDetails.finalPremiumQuantity` counts them; absent, everything held
  (`premiumEntitledQuantity`: the count capped by the holding). Until then the record took the whole quantity, and a
  second purchase on the market raised a premium nobody pays. **Three writers**: the bond's form («Unità con diritto al
  premio», empty = all the units held); a trade CREATED on a bond that already holds something, which stores the missing
  count at the quantity held before it; any mutation after which less is held, which lowers it (`nextPremiumQuantity`,
  called by the ledger's use case inside its transaction). A purchase never raises it; a sale takes the units WITHOUT
  the premium first. A trade settled on the maturity day or after — the redemption — leaves it alone
  (`settlesBeforeMaturity`). **The record at maturity** is owed on the smaller of the count and the quantity the ledger
  gives for its date: `reconcileAnnouncedDividend`'s fourth argument (`premiumQuantity`), read from the asset by
  `readPremiumQuantity` for the reconcile after a trade and again on the payment day; at 0 the record is deleted,
  and `scheduleFinalPremium` writes none. Only an asset of type `bond`: the details left on an instrument whose type was
  changed are not read — by `premiumDetailsOf`, and, coupons included, by the form's save, a purchase from 0 and the cron's
  next coupon (2026-12-04: until then those three kept scheduling on them).
- **A coupon per unit is stored as the decimal it is, not its binary neighbour** (2026-10-07,
  `lib/utils/floatNoise.ts`): `(1,3 / 100 / 2) × 1000` is 6.500000000000001 in binary, and a BTP Valore showed
  it in «Importo lordo per unità». It cannot be cents — a BTP€i per 1 € of nominal has five or six meaningful decimals —
  so `stripFloatNoise` keeps twelve significant digits: in `calculateCouponPerShare`, in `resolveCoupon`'s indexed
  coupon (× coefficient, + FOI inflation) and in the final premium (`couponScheduling`). Records saved before keep their
  value; `DividendDialog` shows the clean one and saves it back on the next edit. The totals (gross, tax, net) keep
  their exact values as before; the cents are applied where money moves. `__tests__/floatNoise.test.ts`.
- **A route reads settings and categories with the ADMIN SDK** (`resolveDividendIncomeCategory`, 2026-09-20): the
  dividend PUT route used the client readers (`getSettings`, `getCategoryById`), which the rules refuse with no
  signed-in client, and its `catch` swallowed the refusal — an edited dividend NEVER reached its income row. Found by
  the emulator exercise reading the row back (AGENTS.md § Audit habits: a fire-and-forget is verified by reading the
  document it should have written).
- **A coupon's cashflow expense is created only by the daily cron on payment date, never at asset-save time**
  (`createDividendWithOptionalExpense` gates on `!isAutoGenerated`; cron Phase 2 is idempotent via `expenseId`).
  Corollary: `deleteUpcomingFinalPremiumForAsset` and `deleteUpcomingCouponsForAsset` skip one that has its row (a collected
  one stays, and no other is written beside it). The premium was deleted with its row until 2026-12-30, and the account kept the sum. Correcting the maturity of a bond whose premium is cashed therefore schedules no other premium, and nothing says so: delete the cashed one first.
- **The coupon cron is self-healing, not exact-day**: Phases 2-3 query a 370-day lookback and Phase 3 walks
  `getFollowingCouponDate` forward, so a missed run cannot stop the chain.
- **Adding a `DividendType` fans out over several files** and nothing enforces it: the list is the comment over the
  type in `types/dividend.ts` — the labels, the narrative's articles, the `byType` initializer, the form and the API's
  schema only for a type the owner may type — plus every reader that tells one type from another.
- **A coupon's tax rate is the asset's own `taxRate`** (12,5% government, 26% corporate), never a constant.
- **YOC and Current Yield share one pure function**, `computeDividendYieldMetrics`, prospective and per-share:
  `annualizedDPS = Σ(grossEur/div.quantity)` annualized, YOC = `DPS ÷ averageCost`, Current Yield = `DPS ÷ price`, only
  `quantity > 0` contributing. Never reintroduce an inline YOC in Rendimenti or `/api/dividends/stats`.
- **YOC, Current Yield and per-asset Total Return are scoped to the CURRENT holding** (`createAsset` gives a deleted instrument's id back by ISIN, so
  dividends before `holdingStartDate` are dropped, with `deriveHoldingStartDates` for legacy rebuys). **DPS growth is
  deliberately NOT scoped** — it is a security-level payout history.
- **A scraped dividend has ONE floor** (`lib/utils/dividendEligibility.ts`, 2026-09-13): the holding start from the
  ledger when there is one (`holdingStartDate`), else the asset's creation date (`createdAt`) — shared by
  `/api/dividends/scrape` and cron Phase 1. A floor is never silent: the route returns `filtered`, `floorDate` and
  `floorSource`, and «Scarica dividendi storici» toasts `describeFilteredDividends` — how many were dropped and, when a
  floor was the creation date, the recovery (record the purchase in the Registro operazioni with its real date and
  scrape again). Until then the button said «Nessun nuovo dividendo trovato» for every stock added to the app after
  its dividends, which read as «none exist». (The two sources by field name came from the `AGENTS.md` stub on
  2026-09-20 as a second bullet; merged into this one on 2026-09-30.)
- **Received metrics filter on `paymentDate`, not `exDate`**; use `setHours(23,59,59,999)` for the upper bound, or a
  `…T00:00:00Z` dividend reads as future.
- **Two inflation mechanisms, ONE field** (`BondDetails.inflationIndexation`, read only through
  `resolveInflationIndexation`, which maps the legacy `isInflationLinked: true` to `italia`; the flag is never written
  any more). **`italia` (BTP Italia) is additive**: the FOI rate is already per-period, deflation is floored to 0, the
  capital redeems at par. **`euro` (BTP€i, issue #341, 2026-09-11) is multiplicative**: coupon = real rate per period ×
  the HICP indexation coefficient at the payment date × nominal; the revaluation accrues in the coefficient and is
  cashed at maturity, never with the coupon — no minimum coupon, no loyalty premium. Both are resolved by
  `resolveCoupon`/`buildCouponNote` for the client scheduler (`scheduleNextCoupon`), `InflationRateDialog` and cron
  Phase 3. An unannounced coupon is stored **provisional**: at the fixed floor for `italia`, at the LATEST KNOWN
  coefficient for `euro` (par when none — the note says which). The coefficients live in
  `bondDetails.indexationCoefficients` (`{ date, coefficient }[]`, keyed by calendar DAY: `findIndexationCoefficient`
  takes the coupon's day, else the latest of its month; `latestIndexationCoefficient(entries, asOf)` feeds the
  valuation and the provisional estimate; `upsertIndexationCoefficient` replaces the same day only). The dialog that
  finalises a provisional coupon is ONE component for both mechanisms (`InflationRateDialog`: FOI % or coefficient,
  copy from `MECHANISM_COPY`), and the banner/button say «dato d'inflazione», never «tasso FOI». The banner lists
  a provisional coupon through its payment day by the ITALIAN calendar (`isPendingProvisionalCoupon`,
  `lib/utils/couponUtils.ts`, 2026-11-15): a coupon is stored at the UTC midnight of its date, and an instant
  comparison with `now` dropped it on the very day it is paid.
- **A zero-coupon bond (rate 0) saves its details and materialises nothing** (issue #340): `buildBondDetailsFromForm`
  (`lib/utils/bondDetailsForm.ts`, pure, tested against the real function) treats only an EMPTY rate as missing, and
  `scheduleNextCoupon` returns `{ scheduled: false }` through `hasCouponPayments` (rate 0 and no positive tier). Cron
  Phase 3 never sees such a bond: it walks from an existing coupon.
- **The redemption is PROPOSED, never generated** (owner, 2026-12-04; `lib/utils/bondRedemption.ts`): from the maturity day on,
  a bond still held says «scaduta il 04/03 · rimborso da registrare» on its row in Patrimonio, whose button becomes «Registra
  rimborso» and opens the trade form on a sale already filled in — every unit, at 100 (the nominal, for a bond priced in
  euro), on the maturity day, note «Rimborso a scadenza». The account is the owner's choice, like any sale. A BTP€i asks for
  the maturity day's coefficient, empty when the bond does not hold it, with a floor of 1 said in the hint. The last coupon and
  the final premium are records of Dividendi and never part of the price; a sale settled on the maturity day leaves both as
  they are. Until the sale is saved the bond keeps its last price. Held by `bondRedemption.test.ts` and `e2e/assets.redemption.spec.ts`.
- **`/api/dividends/stats` returns the NET yields too** (`portfolioYieldOnCostNet`,
  `portfolioCurrentYieldGross/Net`): `computeDividendYieldMetrics` has always produced them and the
  route used to drop them, which forced every consumer wanting a net figure to re-derive it from an
  average tax rate. `averageYield` stays only as the deprecated alias of the gross current yield.
- **`/api/dividends/stats` reads every collection ONCE** (2026-10-05): the dividends, the assets, the snapshots and
  the trade ledger in one parallel round, then the period, all-time and upcoming figures are derived from
  that ONE dividend list by the pure `summarizeDividendStats(list, { startDate?, endDate?, assetId?, now })` and
  `selectUpcomingDividends(list, now)` in `lib/utils/dividendAnalytics.ts` — it was seven serial reads, the dividends
  four times (a range, the whole collection, a `paymentDate >= now` query, the whole collection again).
  `calculateDividendStats` and `getUpcomingDividends` are gone from `dividendService.ts`. The pure functions keep the
  old queries' semantics to the bit: the NATIVE amounts (not the `*Eur` fields the tab reads), the end of «today» as
  `endOfServerDay(now)` (23:59:59.999 of the process day — UTC on Vercel), upcoming as a payment INSTANT ≥ `now`,
  nearest first with ties by id (Firestore's order), and the list's newest-first order so every float sum adds in the
  same order. `now` is read ONCE per request and passed to every figure, the TTM window included. Pinned by
  `__tests__/dividendStatsRoute.test.ts`: an in-memory Admin Firestore serves a fixture of the mirror's shape and the
  route must answer the JSON the OLD route answered on it (`dividendStatsRoute.answer.json`, four query shapes,
  captured before the change) with one read per collection («dividends: 4» seen red on the old route). `Server-Timing:
  auth, db, compute, total` on the response. On the mirror (2026-10-05, production build): 25/22 → 12/11 ms of median
  wall time, `db` ~8–10 ms; the answers identical before and after.
- **The tab opens on ONE request, and the list survives a failed measure** (2026-10-05): the answer of
  `/api/dividends/stats` carries `dividends` beside `stats` — the owner's WHOLE registry, whatever the bounds or the
  instrument asked. Until then the page asked `/api/dividends` for the list: a second request and a second read of
  the collection at every opening (that route stays: Impostazioni's expense sync reads it).
  `lib/hooks/useDividendStats.ts` reads the answer with two hooks on one key (`dividendStatsQueryKey`):
  `useDividendRegistry`, the page's list, enabled by the mounted tab, and `useDividendStats`, the tab's measures.
  `staleTime: 0` — every opening rereads behind the cached answer: dividends are also written where nothing
  invalidates the key (the coupon scheduler on Patrimonio, the daily cron), and while the list lived in the page's
  state it was read at every mount. The page's `handleRefresh` invalidates the key after every write of the tab, so
  the list stays drawn while it is reread (it went back to a skeleton) and the measures follow the write (they
  waited out the global five minutes). The route AWAITS the dividends first, with all four reads already in flight,
  and keeps the registry outside its `try`: a failed read of the assets, the snapshots or the ledger, or a failed
  computation, answers 200 with `stats: null` and the list — as two requests a failed measure never took the list
  with it — while a failed read of the dividends is 500. Pinned by `__tests__/dividendStatsRoute.test.ts` (the
  registry equal to `/api/dividends`'s own answer on the fixture, four query shapes; `stats: null` with the ledger
  unreadable; both seen red) and by `e2e/cashflow.dividendi.spec.ts` (one GET under `/api/dividends` at the opening;
  seen red on the page that made two).
- **The date bounds of that route only ever narrowed `periodStats`.** `yieldOnCostAssets`,
  `totalReturnAssets` and `dividendGrowthData` are TTM/all-time whatever is passed — do not add a
  range expecting them to move (§ Cashflow › Dividendi).
- **Per-type badge colours are gone** (`dividendTypeBadgeColor` deleted): six literal Tailwind palettes
  stayed the same hue on every theme and made the type the loudest thing in a list about money. Type is
  plain text on a neutral outline; only `--warning*` colours anything there (announced / provisional).
- **Persist a bondDetails-only change with `updateAssetBondDetails`, never `updateAsset`** (which `deleteField()`s an
  absent `averageCost`/`taxRate`), passing the COMPLETE object — `updateDoc` replaces the whole map.

## A bond's rateo (type `accrued`, 2026-12-01)

- **Written by the trade, never by the form**: buying or selling a bond in euro with a rateo writes a record of
  type `accrued` at `accrued_{tradeId}` on the trade's date (doc/guide/registro-operazioni.md § Accrued interest).
  It is always received (its date is its trade's), signed — negative when paid — and reads «Rateo pagato» /
  «Rateo incassato» (`dividendRowTypeLabel`); «Rateo» (`dividendTypeLabels.accrued`) stays for the filters, the
  groups and the narrative. `DividendDialog` never offers the type.
- **Changed only through its trade**: while it names its trade (`sourceTradeId`, `isTradeOwnedDividend`) the
  table, the record's details and the calendar print «Segue la sua operazione: si modifica da Patrimonio ›
  Movimenti» in place of «Modifica» / «Elimina», and PUT / DELETE of `/api/dividends/[id]` answer 409 with the same
  sentence. Unlinked by a bulk delete it offers «Elimina» alone (`accruedEditBlock`, owner 2026-12-02).
- **Never in a yield** (2026-12-02): `computeDividendYieldMetrics` skips the type. Per unit of ONE trade, annualised and
  projected on the whole holding, it bent the YOC and the current yield of a bond bought or sold in the window.
- **Left out where a payment is counted**: the growth figure (`/api/dividends/stats`, with coupons and final
  premiums), the reliability (`computeReliability`: no paid month, no payer's share), the cron's expense creation,
  «Sincronizza», the reconciliation of announced dividends (kept), the duplicate check of a new dividend. It is
  summed under `byType.accrued` and counts in the total return.
- **In the sums, never in the counts** (owner, 2026-12-02): the period's net, gross and average and a payer's
  net include it; the number of payments (`DividendPeriodSummary.count`, the «N pagamenti» of «Incasso netto»), a
  payer's stacchi and the instruments that paid (`rankPayerShares`: `payerCount`, `top`) do not. A bond whose only
  rows are rateos stays a row of «Chi paga di più» (its money is in the total) but is no payer and no leader.
- **A period below zero** (the rateos paid outweigh the income — a bond bought before its first coupon): the verdict
  reads «I ratei pagati superano gli incassi.» (neutral) and «Nel 2026 hai pagato 89 € netti di ratei più di quanto
  hai incassato», with no comparison and no yield clause; «Incasso netto» prints the gross and the average with
  their sign (`signedEuro`), as the Pagamenti reading its sums and its largest row (a rateo is a row of the list,
  so it stays among its «voci»). A period of rateos received alone reads as money received, not as «Nessun
  dividendo» (`isEmptyPeriod`: no payment, no net, no gross). Found by the guided verification of 2026-12-02.
- **A month or a year below zero is drawn and signed** (2026-12-27): its bar hangs from the baseline in `--destructive`
  (`buildBarScale`, doc/guide/grafici.md), the dashed average of the closed years follows it there, and «Per anno» prints
  «Un solo anno chiuso, il 2025: −150 € netti.» — until that day no bar, no line, and the figure without its sign. «Chi paga di più» keeps the sign too, a payer below zero has an
  empty track (it filled it whole: CSS drops a negative width) and a sold remainder below zero stays in the list. Its shares are
  of the payers above zero (2026-12-27: over the net one read 204%), a row at or below zero, or a remainder that holds one, prints «—»; the amounts add up to the total.
  In the calendar, in the day's dialog and in the list's totals a received net below zero is in `--destructive`, and a month of them says
  «−160 € netti». Affidabilità measures the first payer and the first three on the same payers (`topThreeSharePct`). The
  legend reads «Netto incassato (rosso se sotto zero)» only with a month below zero (DESIGN → Chart Legend Swatch). With
  one closed year the footer reads «La tratteggiata è l’unico anno chiuso.»

## A dividend of a foreign issuer

Since 2026-11-25 (`lib/utils/dividendFx.ts`, the service `lib/services/dividendService.ts`, the form
`components/dividends/DividendDialog.tsx`). Two questions kept apart: the ISSUER decides the withholdings, the
CURRENCY only the conversion.

- **Two withholdings by the ISIN** (owner, 2026-11-23): an ISIN that does not start with `IT` — in any currency, the
  euro included — is withheld abroad on the gross («Ritenuta estera per unità») and in Italy on what crosses the border
  («Ritenuta italiana per unità», gross minus the foreign part); an instrument with no ISIN has them when its currency
  is not EUR (`hasForeignWithholding`). An Italian ISIN keeps the single «Ritenuta per unità». **Stored**:
  `foreignTaxAmount` (the foreign part, native) beside `taxAmount`, which STAYS THE TOTAL — every reader of
  `taxAmount` and `netAmount` (the stats route, the tiles, the email, the PDF) is unchanged; `foreignTaxAmountEur`
  on a converted record. A record with no `foreignTaxAmount` had one withholding.
- **The proposals**, for a new record and an untouched field only: abroad, the rate of the instrument's LAST record
  that had a foreign part (`foreignRateOf`, the latest `paymentDate` among the tab's registry), else 15% for an
  EQUITY whose ISIN starts with `US` (`US_TREATY_RATE`, the treaty with the W-8BEN), else 0; in Italy, the
  instrument's own `taxRate` (26% when it declares none) on the gross less the foreign part. Each label says
  «proposta al {x}%». On an edit nothing is proposed: the reset shows the stored per-unit figures (a record without a
  foreign part shows a foreign 0 and the saved total as the Italian one).
- **The currency follows the instrument** on a new record until the owner picks one (GBp → GBP); the select offers
  `INSTRUMENT_CURRENCIES` plus the instrument's own and the record's when not listed. Every amount label and the
  «Riepilogo» carry it.
- **The conversion, at the PAYMENT day**, the rate service and the 25% guard of a trade (`resolveEcbRateToEur`,
  doc/guide/registro-operazioni.md § A trade in a foreign currency). Three sources, stored in `fxSource` with
  `exchangeRate`: `'statement'` — «Netto accreditato in euro» typed from the statement: the euro net IS that figure
  (`settledNetEur`), the rate the one it implies, refused with a **422** (the sentence of `describeTotalOff`) when
  more than 25% away from the day's ECB rate; `'ecb'` — the payment day's fixing; `'ecb-latest'` — the latest
  fixing, for a payment still to come or a day the ECB has not published. No rate at all (the service down) → the
  record is saved without euro fields, logged. The two routes map a refusal to its 422 sentence through ONE function,
  `describeDividendFxRefusal` (`lib/utils/dividendFx.ts`; `nothing-to-convert` reads «Il netto accreditato in euro
  richiede un netto maggiore di zero.»). The form previews the same figure (`useFxRate`, `resolveDividendFx`):
  «Cambio BCE del …: EUR/USD … · netto stimato …», «Cambio dal tuo accredito: …», «Cambio di oggi: quello del giorno di
  pagamento lo applico quando arriva.», and for a past day the ECB has not published «Cambio BCE più recente, quello
  del giorno non è disponibile: …»; a refused credit is said under the field and the submit stays enabled.
- **The re-conversion on the payment day** (owner, 2026-11-23): the cron's payment-day pass calls `reconvertAtPaymentDay`
  BEFORE the income is created — a foreign record with `fxSource` `'ecb-latest'` or with none (announced before
  2026-11-25) and no `settledNetEur` is converted at its day's rate, and the income row is built from the record so
  rewritten (its amount equals the euro net). A record with the credit or an `'ecb'` source is left as it is.
- **An edit resolves a rate only for a changed value**: currency, gross, net, foreign part, credit or the Italian
  payment day. A note corrected leaves the euro figures — and the income row of a cashed record — as they are. On the
  wire `null` removes: `foreignTaxAmount: null` when the form went back to one withholding, `settledNetEur: null`
  when a stored credit was cleared; a currency back to EUR deletes every euro field. The form sends
  `foreignTaxAmount` on an edit only when the record had one or the owner typed it — a record corrected in its note
  must not gain a foreign 0, which the next proposal would read as 0%.
- **A pending record recomputed by a trade** (§ Dividends and Coupons, the ledger) scales its foreign part with the
  rest (`reconcileAnnouncedDividend`).
- **The scrape taxes at the INSTRUMENT's rate** (owner, 2026-11-23; until 2026-11-25 a fixed 26%): cron and button, `computeDividendTaxes(gross, 0,
  asset.taxRate ?? 26)`; a rate of 0 stays 0. A scraped dividend has no foreign part.
- Pinned by `__tests__/{dividendFx,dividendService.fx,dividendRoutesFx,dividendEntitlement,dividendProcessor,
  dividendScrapeRoute}.test.ts`, `__tests__/dividendDialog.fx.test.tsx` and `e2e/cashflow.dividendi.fx.spec.ts`
  (a USD dividend with the credited euro → an income of exactly that figure).

## Composizione mobile

Composed on 2026-10-12 (PR #454; its spec, retired the same day, is in `git log -- doc/mobile/`; the primitives in doc/guide/hall-of-fame.md § Composizione mobile): below `desktop:` one sequence, the desktop DOM — the `order-1/4/2/3/5/6` of the phone went that day, so Affidabilità now precedes Rendimento there too (the DOM order is the reading order: DESIGN.md → The First-Screen Rule). The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what this page does with them.

- **THE tile**: Incasso netto (`dvd-incasso`), open at every width (THE tile stays outside the sections controller: DESIGN.md → The First-Screen Rule), received and announced in their own material at its top.
- **The strip**: none (2026-10-10): received and announced are never one figure — two cells or none, and the two already open THE tile on the period's window (The Received-vs-Announced Rule); the Rendimento does not follow the axis and is never in a strip. The cut: below.
- **The axis** (DESIGN.md → Page Verdict): the period `SegmentedPill` and the «+» (44×44) in `PageVerdict.axis`, the desktop pill beside the verdict; `DividendsTabSkeleton` draws the same slot. The scrape stays in the Pagamenti toolbar on a phone.
- **Lifted blocks**: none — with no strip no cell repeats a figure, so no tile of the tab takes `liftedFigures` and Incasso netto prints all of its own.
- **The rows and their aside, in DOM order** (`DIVIDEND_SECTIONS`, module-level; ids `DIVIDEND_SECTION_IDS`, the words in `lib/utils/dividendiNarrative.ts`): `dvd-affidabilita` (`describeReliabilityClosedAside`: «9 mesi · in portafoglio» — a window and a population), `dvd-rendimento` («ultimi 12 mesi»: a window, not an amount), `dvd-pagatori` («in portafoglio»), `dvd-per-anno` (`describeYearsAside`: «5 anni» / «1 anno» / «nessun incasso»), `dvd-pagamenti` (`describePaymentsCount`: «15 voci», «4 di 15 voci»); then the Dettaglio as it is. Pagamenti is in `defaultOpen` while a provisional BTP Italia/BTP€i coupon asks for its rate there (`PAGAMENTI_OPEN_BY_DEFAULT`, `ProvisionalCouponBanner`).
- **The cut, below 768 only and past 160 characters only** (owner, 2026-12-05 and 2026-12-23: it overturns «never cut», 2026-10-12): the first sentence ends at the payers («Nel 2026 hai incassato 3116 € netti, +18,0% su gen–ago 2025, da 7 strumenti.»), the yield and the next payment are sentences of their own behind «Il perché · il rendimento sul costo e il prossimo pagamento» (or the one of the two there is); below zero the cut is before the next payment. A paragraph of at most 160 characters stays whole (`cutOnlyWhenLong`: the button takes 44px), as does every one from 768 (`restOnPhoneOnly`) and a period with nothing received. At 1440 only the punctuation moved that day: «; i 7 strumenti» became «. I 7 strumenti».
- **`binding` clauses and the `scope`**: none — no sentence behind «Il perché» changes a figure in view; the tab passes `PageVerdict` no `scope`.
- **Absences**: loading is `DividendsTabSkeleton`, the same element the page draws while the tab's chunk is on its way; a failed read of the dividends or the assets (`loadFailed`) is one `ErrorNotice` in place of the whole tab, before the loading branch; the stats read fails as Rendimento's row (below). **Nothing recorded**: no axis, no rows, no `PageRest` and nothing written to the memory (`NO_SECTIONS`): Pagamenti alone with its two actions, as on desktop.
- **A failed stats read is Rendimento's row** (`statsError` of `useDividendStats`, true also when the answer carries the list and `stats: null`): `DIVIDEND_SECTIONS_STATS_FAILED` marks the row `failed` — open on every visit, its eyebrow red once closed — and below `desktop:` its panel is `<ErrorNotice collapse live={false}>` («Rendimento · lettura fallita») in place of `RendimentoTile`; the Dettaglio's notice is `live={!sections.compact}`, so the tab's ONE live node is `PageRest`'s sentence. At 1440 the tile's own `isError` branch and the Dettaglio's `role="alert"` stay. `dividendsError || assetsError` is the TAB's failure, as before.
- **The memory**: `mobile-sections:cashflow:dividends` (route `cashflow`, tab `dividends`: the tab is mounted once visited and kept with `forceMount`, each Cashflow tab with its own key), per device and browser, not per account; absent or unreadable → the tab's defaults, every row closed — Pagamenti open while a provisional coupon is there. The verdict's rest is the id `dvd-perche`, the visit's state, never in the memory. `active` remounts `PageRest`.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`, `useTabletComposition` + `useTabletStage`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage — the tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`): with payments, at 768 two columns — Incasso netto on both, «Il resto» on a row of its own, the five rows two by two (Pagamenti, the fifth, alone on the whole row), an open row whole. **On a tablet in landscape** (a content box ≥ 880px below 1440: 936 at 1024×768 beside the icon rail) the tab is a STAGE: on the left the whole verdict (the axis under its title; no strip, no «Il perché») and Incasso netto under it, 16px apart, sticky while the page scrolls when the left stack fits the screen, the tile reaching the fold; on the right the 360px INDEX, ONE card with «Il resto» and the five rows flat under hairlines, each opening in place — a provisional coupon's Pagamenti open by default and a failed Rendimento (a red row) included. With nothing recorded the grid of before (one tile).
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, landscape only, since 2026-10-16; `describeDividendiClosedAnswers({ reliability, yieldSummary, ranking, yearly })` in `dividendiNarrative.ts`, through `RowAnswers`; a `null` keeps the row's aside, a failed row never shows one, and below landscape every row keeps it):
  - Affidabilità: «copertura {%}» (integer, the months that paid over the window); null with no payer.
  - Rendimento: «YOC netto {%}» (two decimals; the gross YOC is the verdict's); null while the stats load, without a cost basis or on a failed read.
  - Chi paga di più: the largest payer still held «{ticker or name} {€ compact}»; «solo {ticker}» with one held payer (its net would be the verdict's total again); null with no payer.
  - Per anno: «in media {€ compact}» over at least two closed years; «primo anno» with only the running one; null with one closed year (the aside «2 anni» stays) or none.
  - Pagamenti: null — it keeps its count and follows the filters.
- **The specs**: `e2e/mobile-composition.cashflow.mobile.spec.ts` (a coupon planted through the emulator's REST API on the base account, which has none: the rows' order and no `order-*`; the stats read failed by REWRITING `/api/dividends/stats` with `stats: null` — `route.fetch()` + `route.fulfill`, never an abort, which is the tab's failure), `e2e/cashflow.dividendi.mobile.spec.ts` (opens Pagamenti first; two coupons planted, one received and one announced: the first sentence, «Il perché», the whole paragraph at 768), `e2e/bundle.lazy.mobile.spec.ts` (the chunk lands on the fallback, axis included); `__tests__/dividendiNarrative.test.ts` (`describeDividendiClosedAnswers`); `npm run mobile:budget` holds the surface `cashflow-dividendi` of `perf/mobile-budget.json`.

## Per-page blind spots

- **The final premium's count, its limits** (2026-12-04): a deleted sale does not give its units back; a missing count is
  stored only by a trade created in the app, never by an edit or a delete; a stored count does not follow a correction
  of the trade it came from (a toast reminds the owner to check the form); a purchase at issue recorded AFTER a
  market purchase leaves the count at the market quantity until the owner corrects it; a premium typed by hand beside
  the automatic one is a second record, and both show.
- **A bond whose type is changed keeps what was already announced** (2026-12-04): nothing new is scheduled, but the pending
  coupon and premium stay and, the count being no longer read, a trade brings the premium to the whole holding. Delete
  them in Dividendi before or after the change.
- **The rateo is stored net** (2026-12-01): gross = net, tax 0 — the statement's figure. A month whose only row is a
  rateo paid shows a negative income.

- **No strip on a phone** (2026-10-12): under the title there is the period pill and the «+», then the verdict's sentence, a long one cut after the payers — received and announced are never one figure, and the two already open THE tile; a reader looking for the three cells the other tabs show finds none here, by design. Not proven in a browser: Pagamenti open by default while a provisional coupon asks for its rate, and the «nothing recorded» state on a phone (no axis, no rows, no memory) — the fixtures' coupons are past and not provisional.
- **Rendimento's failure is spoken once, by the page** (2026-10-12): on a phone the row's notice and the Dettaglio's are silent (`live={false}`), `PageRest`'s one sentence says «1 sezione non è stata letta: Rendimento.»; a reader who closed the row sees the red eyebrow and nothing else until the next visit, when it opens again.
- **A refused submit focuses the picker back, and it stays open to typing** (2026-11-19): the click on «Registra
  pagamento» blurs the field the dialog focused at open, and the refusal focuses it again inside the combobox's 200 ms
  blur delay; `SearchableCombobox`'s `handleFocus` clears that pending blur (`__tests__/searchableComboboxRefocus.test.tsx`).
  Before, «BTP» typed right after a refusal opened no list — the intermittent red of `e2e/cashflow.dividendi.spec.ts`
  «the form refuses…» since 2026-09-30 (doc/guide/e2e-suite.md).

- **A pending record follows the ledger — where it cannot** (2026-11-23): a record created before a migration
  baseline keeps today's quantity (the ledger knows nothing earlier); an ADJUSTMENT (a split) before the ex-date
  changes the quantity while `dividendPerShare` stays as scraped; an instrument re-created on an ISIN that already
  paid shares the asset id, so its trades reach only the records still to be paid; a record whose income row the
  user deleted is pending again, and follows the ledger like any other; no one-off pass rewrote the stale records on
  the day of the deploy — each is corrected at its asset's next trade or on its payment day; an instrument of a type
  the ledger does not track has no trades, so its dividends keep today's quantity.
- **A coupon recovered the day after a missed cron is NOT credited to its account** — by the owner's rule (only a
  payment dated today or later credits, so arrears never count twice). The income row is there, without an account:
  adjust the balance by hand or link the row from Tracciamento.
- **A single coupon at maturity** (2026-10-10): YOC and the current yield of a BTP Valore Insieme read 0 until the coupon is paid — the registry holds one future payment and the yields measure what was received; the coupon's note states the capitalisation the OWNER chose (compound), not a figure the MEF published — the scheda of 16/10 is the check; a step-up schedule saved on a bond later switched to «Unica a scadenza» is dropped by the form (`showStepUp` off), by design.
- **Dividendi**: the payments table dropped *Tax/Netto/Costo per azione*; the calendar day opens the day dialog instead of filtering; under «Mese» no month arrows, under «Anno» they stop at January/December; the list toolbar is rendered twice (desktop and phone, one hidden). The yield never follows the period (TTM on the current holding); the DPS running-year column is a partial sum; no `averageCost` → the tile becomes an explanation. Since 2026-09-14: Chi paga di più ranks only the HELD payers while its aside's total is the whole period's (the «venduti» row closes the gap); the verdict's «da 3 strumenti» counts sold payers too, on purpose; an edit form opens with the picker focused and its list open (Radix focuses the first field); the Dividendi axis options are `radio`, not `tab`, in a spec.
- **The form's dates left on «today» are the day's start** (2026-11-25, `startOfToday` in `DividendDialog.tsx`), as
  a typed date (`T00:00:00`): with the clock of the form's opening a payment of today was later than the tab's
  `now` (read once, at its mount) and showed «Attesa» among the announced until a reload. A record saved before
  keeps its time; the tab's `now` still does not move while it stays open (`dividendDialog.fx` pins the dates).
- **A foreign dividend** (2026-11-25): the foreign rate is a PROPOSAL (the last record's, else 15% on a US share),
  not a treaty table — a French or a Swiss share starts at 0 until its first record is typed; a scraped dividend never
  has a foreign part (Borsa Italiana gives the gross only); the foreign tax is recorded and no view credits it on the
  tax return; an automatic coupon of a foreign-currency bond is converted at its payment day and has no foreign part;
  a record saved on its payment day before the ECB publishes (≈ 16:00) carries the previous fixing
  (`'ecb-latest'`) and is converted again by the cron only while it has no income; the PUT does not check the
  currency against the instrument (the POST does: «Valuta non ammessa per questo strumento.»); a dividend scraped
  before 2026-11-25 on an instrument whose rate is not 26% keeps its 26% tax — no pass rewrote it, the owner edits
  the record.
- **YOC/Current Yield** exclude sold assets and are scoped to the current holding via `holdingStartDate`; a sell+rebuy inside one month counts the prior holding's dividends against the new cost basis (an overstated YOC, never a regression). (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
