# Patrimonio

> **Quando aprire questa guida** — chi tocca `app/dashboard/assets/page.tsx`, `components/assets/*`, `lib/utils/{patrimonioSummary,patrimonioNarrative,assetPerformanceDeltas,assetPricing,assetLiquidity}.ts`. Include le regole di valutazione degli asset (prezzo di mercato, FX, GBp). Il secondo tab, «Andamento» (`?tab=andamento`, 2026-11-29), ha la sua guida: doc/guide/patrimonio-andamento.md. In `AGENTS.md` resta lo stub con l'essenziale; qui c'è la regola completa. File: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Mutuo tile** (2026-09-25; per LOAN since 2026-10-10): `components/assets/tiles/MutuoTile.tsx`, pure `lib/utils/mortgageSummary.ts` (`summarizeMortgage`, `projectPayoff`, `interestPaidOf`), words `describeMortgage*` + `loanNoun` in `patrimonioNarrative.ts`, reader `getMortgageInstalments` + `lib/hooks/useMortgageInstalments.ts`; tests `__tests__/mortgageSummary.test.ts`, `e2e/cashflow.mortgage.spec.ts`, `__tests__/mutuoTile.test.tsx`; the ring `mortgageRingSegments`, `mortgageYearPaid`, `MORTGAGE_RING_COLORS` (2026-11-15)
- **Loans — a debt as an asset** (2026-10-10): `types/assets.ts` (`LOAN_ASSET_TYPE`, `isLoanAsset`, `Asset.financedAssetId`), the sign in `calculateAssetValue` (`lib/services/assetService.ts`, with `isFireExcluded`), `lib/utils/mortgageRepayment.ts` (`debtBalanceOf`, `debtBalanceField`, `isRepayableDebt`), the one-shot migration `lib/utils/loanMigration.ts` (pure plan) + `lib/services/loanMigration.ts` (fired by `app/dashboard/assets/page.tsx`), the Liquidità rows `isLiquidityRow` (`patrimonioSummary.ts`), the row's words `describeLoanRow`, the badge `resolveMortgageOf` (`AssetRow.tsx`), the form's «Prestito» card and `loanClassOf` (`AssetDialog.tsx`); tests `__tests__/loanAssets.test.ts`, `__tests__/updateAssetDebtFields.test.ts`, `e2e/cashflow.mortgage.spec.ts` (the migration case too)
- **Intestatari** (2026-10-17; per QUOTA since the same day): the ONE slice primitive `lib/utils/assetSlice.ts` (`AssetSlice`, `sliceFraction`, `summarizeSlices`, `sliceUnit`), the pure `lib/utils/assetOwnership.ts` (`resolveAssetOwnership`, `summarizeOwnership`, `isOwnedHolding`, the Strumenti filter `listAssetOwnerFilterOptions`/`matchesAssetOwnerFilter`, the sub-line `describeAssetOwnerLabel`, `formatOwnerUnits`/`formatOwnerPercent`/`formatOwnerSlice`, `ownerShareSlice`), the ring builder `lib/utils/ownershipRing.ts` (`ownershipRingSegments`, 2026-11-15), the words `describeOwnership*` + `describeOwnershipFooter` in `patrimonioNarrative.ts`, the tile `components/dashboard/overview/IntestatariTile.tsx` (Panoramica and Patrimonio), `Asset.ownerShares` (units or percent) + `Asset.ownerMemberId` (`types/assets.ts`), the form's «Intestatari» rows `OwnerSharesRows` in `AssetDialog.tsx` (the % | quote switch `ownerSharesMode`, `defaultOwnerSharesMode`, the schema's `ownerShares` refusal), the clear-guards in `assetService.ts` (`updateAsset`, `updateAssetMetadata`), the owner filter and the sub-line in `StrumentiTile.tsx`/`AssetRow.tsx`; tests `__tests__/assetSlice.test.ts`, `__tests__/assetOwnership.test.ts`, the answers in `patrimonioSummary.test.ts` and `overviewSummary.test.ts`; **the «Valore | Carico» switch** (2026-10-18): `costBasisOf` in `patrimonioSummary.ts` (the ONE «quantity × PMC in euro», the G/P's own), `OwnershipBasis`/`hasCostFigures` in `assetOwnership.ts`, `ownershipRowOn` in the leaf `ownershipBasis.ts` (every narrative imports `patrimonioNarrative`: never give that file a value import of `assetOwnership`), `describeOwnership(summary, basis)` + `describeOwnershipFooter(summary, basis)`, the `AsideToggle` and the memory `patrimonio.intestatari.base` in `IntestatariTile.tsx`; the carry cases in `__tests__/assetOwnership.test.ts`, the switch and its memory in `e2e/mobile-composition.patrimonio.spec.ts`
- **Dialogs on demand** (2026-12-25): `components/assets/lazyAssetDialogs.tsx` (the five `Lazy…` and `ASSET_DIALOGS`), `components/assets/assetDialogs.ts` (their one `import()` target); the page's `dropPendingDialogs`, `dropDialogsOf`, `openTool`, `changeTab`; tests `__tests__/lazyDialogs.test.ts`, `e2e/bundle.lazy.spec.ts`, signatures in `e2e/chunkProbe.ts` (AGENTS.md § Dynamic Imports and Module Hygiene)
- **Patrimonio**: `app/dashboard/assets/page.tsx` (owns every dialog; the trade ledger's meta is ensured by `lib/hooks/useEnsureAssetLedger.ts`, called with `canMigrate = !isDemo` — the same hook serves the first steps' path, doc/guide/primi-passi.md, 2026-12-15), `components/assets/*` (+ `PatrimonioTile`/`ComposizioneTile` reused from the overview), pure `lib/utils/{patrimonioNarrative,patrimonioSummary,patrimonioStages,assetPerformanceDeltas,costBasisEur}.ts` (`patrimonioStages` = what the page shows from what has been read, 2026-12-28; `costBasisPerUnitEur` = the fee-free PMC, `fiscalCostPerUnitEur` = the fiscal cost, `unitPriceEur` = EUR against EUR), `lib/utils/bondPricing.ts` (`resolveBondPrice` = the ONE Borsa Italiana quote → euro per unit, nominal 1 € by default, BTP€i coefficient; `toBorsaItalianaQuote` the inverse; shared with `lib/helpers/priceUpdater.ts`), `lib/utils/bondDetailsForm.ts` (`buildBondDetailsFromForm`, a rate of 0 is a zero coupon); `lib/services/assetService.ts`, `types/assets.ts`; specs `e2e/assets.bond.spec.ts`, `e2e/assets.ledger-meta.spec.ts` (a new ledger instrument under a cached `null` ledger meta, doc/guide/registro-operazioni.md § Per-page blind spots)
- **Suites to run after a change here — Asset / bond** (moved from `AGENTS.md` § Commands on 2026-09-30): `assetDialogHelpers`, `assetService.createAsset`, `couponUtils`, `priceUpdater` (no empty ticker to Yahoo, 2026-11-20), `yahooFinanceService` (the quote's `quotedAt`) · **Composizione mobile** `patrimonioSummary` (with `describePatrimonioClosedAnswers`, the landscape index), `tabletComposition` · **Browser (tablet)** `e2e/patrimonio.tablet.spec.ts` · **The two stages** `patrimonioStages`, `e2e/patrimonio.stages.spec.ts` · **Mutuo · Intestatari** (2026-11-15) `mortgageSummary`, `mutuoTile`, `ownershipRing`, `intestatariTile` · **Browser** `e2e/cashflow.mortgage.spec.ts`, `e2e/ring-chart.owners{,.mobile}.spec.ts`

## Asset Pricing, FX and Assets

- **The price job never changes an instrument's currency, and every price carries the market's time** (2026-12-07,
  `lib/helpers/priceUpdater.ts`). The currency is the owner's pick or the one the operations are recorded in; a quote in
  ANOTHER currency (pence read as pounds first) is a wrong ticker — the same fund's line on another exchange — so the job
  writes NO price, sets `Asset.quoteCurrencyMismatch` to the quote's currency and names the ticker in `failed` and in the
  result's `currencyMismatch`. Until then it overwrote `currency` with the quote's and left quantity and average cost in
  the old one. Only a document with no currency takes the quote's. The form is where a currency changes: at save, a kept
  currency other than the quote's takes no price from it (the instrument keeps its own, a new one has 0) and a toast says
  which ticker to fix. Beside each price the job stores `Asset.lastQuoteAt` — Yahoo's `regularMarketTime`, the read's time
  for Borsa Italiana, removed when the source gives none.
- **A price that stands still says so on its row, and only there** (2026-12-07, `lib/utils/quoteFreshness.ts`,
  `describeQuoteWarning` in `patrimonioNarrative.ts`, the sub-line of `AssetRow`): «prezzo fermo dal 01/10» when
  `lastQuoteAt` is more than `STALE_QUOTE_DAYS` (7: Easter's closure is five days and some hours between Thursday's
  close and the Tuesday evening's run, and five fired on a market that had only been closed) behind, «prezzo
  fermo: il ticker quota in USD, le operazioni sono in EUR» for a currency mismatch, which comes first because it is the
  reason. Silent wherever the question has no answer: a value typed by hand (`requiresManualPricing`), nothing held, no
  time stored — an instrument priced before 2026-12-07 says nothing until its next quote. «prezzi aggiornati oggi alle
  18:05» in the header is the FRESHEST quote of the account: a ticker that stopped answering hid behind it. Never in the
  verdict or the strip; the overview payload does not carry it. The toast of «Aggiorna prezzi» names the tickers left
  without a price (`describePriceUpdateResult`, up to four, then «e altri N»; a ticker once, an instrument with no ticker
  counted and not printed). **The form stamps the quote it fetches** (`resolveQuoteStamp` → `quoteStampFields`, the third
  argument of `updateAssetMetadata`; the fields' writer is `lib/utils/quoteStamp.ts`, a module of its own because
  `assetService` is in the chunk every page loads and the warning's reading is Patrimonio's alone): a price taken at «Salva» clears the mark and stores the quote's time, a quote in
  another currency writes the mark at once, and a ticker or ISIN changed with the price left in its field (an edit opens
  with it, so no quote is fetched) drops both — they were the old code's. A save that touches neither says nothing. A
  create carries its stamp too (`createAsset`'s third argument): a new instrument whose quote was refused is worth 0 and
  says why from its first render. **A bond priced on Borsa Italiana is never compared**: its quote is a % of par labelled
  EUR whatever the bond is in, so the form takes it and both bond branches of the price job remove a mark with the price.
- **The ISIN is a field of every instrument with a ledger** (2026-12-07): stock, ETF, bond, and now `commodity` and
  `crypto` (an ETC, an ETP), never disabled by the class. It is what a target's «Ticker o ISIN» matches the held
  instrument by. The dividend cron still reads class `equity` only, so an ETC's ISIN is never scraped.

- **"Does this asset have a market price?" is ONE rule in ONE place** (`lib/utils/assetPricing.ts`): `hasMarketPrice` is
  false for `realestate`, `cash`, `pensionFund`, `Private Equity`; `requiresManualPricing` adds the `autoUpdatePrice ===
  false` opt-out. **A new hand-valued `AssetType` goes into `MANUALLY_VALUED_TYPES` and nowhere else.** The `--chart-3`
  row tint means "no market quote", NOT "illiquid".
- **`suggestIsLiquid` is the single liquidity-default predicate**, keyed on the TYPE so a REIT **ETF** stays liquid; three
  call sites in lock-step (create-mode effect, edit-mode legacy fallback, liquid/illiquid net-worth read-time fallback).
- `buildAssetFormDataFromValues` clamps `autoUpdatePrice` to `false` when `hasMarketPrice()` is false. **That clamp is
  the only defense — never remove it.**
- **GBp (pence) ≠ GBP**: normalize `price / 100` before any FX call or values inflate 100×. **Never call Frankfurter from
  the browser** — all FX is server-side via `/api/prices/quote` (since 2026-11-20 its answer carries `quotedAt`, the ISO time of the last trade, when Yahoo gives it: the Consulente's click reads a price at most 5 days old). `quantity = 0` marks a sold asset, cash balance lives
  in `quantity`.
- **A cash account is in euro** (owner, 2026-11-23): `AssetDialog` saves a cash account with `currency: 'EUR'` and
  shows no currency select; an account stored in another currency before then is counted as if its balance were
  euro, is absent from the trade form's settlement list and its dialog (`CashAccountDialog`) says so: «Conto in
  {CUR}: l'app lo conta come se fossero euro e non può regolare operazioni. Riscrivi il saldo in euro: salvando
  diventa un conto in euro.» A trade already settled on one keeps it (doc/guide/registro-operazioni.md § A trade in a
  foreign currency).
- **A Borsa Italiana bond quote is `% of par`, ALWAYS, and ONE rule turns it into euro per unit** —
  `lib/utils/bondPricing.ts` (2026-09-11, issue #340): `eurPerUnit = quote / 100 × nominalValue × indexationCoefficient`,
  with the nominal defaulting to **1 €** (`effectiveBondNominal`) — the quantity is then the nominal in euro, as on a
  broker statement (5.000 € of BTP → quantity 5000, quote 99,5 → 4.975 €) — and 1000 meaning the quantity counts
  1.000 € lots (e.g. a BTP Valore: quantity 10, 980 € per lot). Before the fix the conversion was skipped unless
  the nominal was set and > 1, so a bond saved with the field empty kept the raw quote as euro (93 % → 93 € per unit,
  93.000 € on quantity 1000) — and NO quantity made that right, because coupons, the final premium and the cron
  already assumed a 1 € unit. `isBondQuotedInPercent` (bond + bonds + ISIN) decides WHETHER a price is a quote;
  `toBorsaItalianaQuote` is the inverse the edit forms use. The four callers — `AssetDialog` (fetched, manual and
  purchase price), `TransactionDialog`, `priceUpdater` (both scraper and Yahoo fallback) — import it; none re-implements
  it. **Never re-implement it in a component or the cron; never guard it on `nominal > 1` again (issue #340).** **No migration for documents saved wrong before the fix** (owner's call): the current price self-heals at the next
  cron, the PMC and the opening trade are corrected by the user from the Registro (the form shows 9900 for a 99 stored
  as euro; typing 99 saves 0,99).
- **A bond has a lot** (2026-12-03): «Taglio minimo» (1.000 when empty) and «Multipli di» (the minimum when empty) beside the
  nominal, stored as `bondDetails.minimumLot` / `lotStep` (`buildBondDetailsFromForm`) and read ONLY through
  `lib/utils/bondLot.ts`: they change no value and no price, only which quantities the plan of accumulation, the Consulente
  and the trade form's warning accept (doc/guide/accumulo.md § Rules).
- **«Unità con diritto al premio»** (2026-12-04) sits under «Premio finale a scadenza (%)» when a held bond is edited with a rate above 0:
  never more than the units held — refused only while the field is shown, or a redeemed bond could not be saved —,
  empty = all of them; the preview multiplies by these units (doc/guide/cashflow-dividendi.md § Dividends and Coupons).
- **A BTP€i's quote is REAL** (`inflationIndexation: 'euro'`, issue #341): the euro value carries the HICP indexation
  coefficient, so the price cron multiplies the quote by the latest coefficient the user has entered
  (`latestIndexationCoefficient`, never scraped — Borsa Italiana does not publish it), the asset form takes «il
  coefficiente di oggi» (stored as today's entry when it differs from the latest known), and a trade asks for the
  coefficient at ITS date and remembers it (`AssetTransaction.indexationCoefficient`, metadata for the back-conversion,
  never read by the replay). A BTP€i without any coefficient is valued at par of the real price: understated by the
  accrued inflation, and declared in the form. The coupon side is in doc/guide/cashflow-dividendi.md.
- **Inputs that receive a back-converted quote carry `step="any"`** (`manualPrice`, both `averageCost` fields, the
  trade's price): a stored 980,1234 € per lot comes back as 98,01234 — five decimals — and a fixed `step="0.0001"` made
  the browser's native validation refuse the form's OWN value on every edit of a lot-quoted BTP Valore (found in the
  browser, 2026-09-11).
- **Two numbers, one module: the PMC for every G/P, the fiscal cost for every tax** (owner, 2026-11-12; EUR against EUR
  since 2026-09-07, PR #326 merged with changes; `lib/utils/costBasisEur.ts`). A trade's fee is a spending row of its
  own (doc/guide/registro-operazioni.md § The fee as a spending row), so the PMC carries none.
  `fiscalCostPerUnitEur` is the ledger's `fiscalAverageCostEur` (the PMC plus the purchase fees — what a capital gain
  is taxed on), falling back to the PMC; it is read by `assetService.calculateEstimatedTaxes`, the withdrawal tax
  (`withdrawalTax.ts`), the Allocazione holdings (`allocationUtils.buildHoldings`) and `TaxCalculatorModal` (which
  prints «Costo fiscale» beside «PMC» when they differ). `costBasisPerUnitEur` is the ledger's `averageCostEur` (the
  position's cost at trade-date rates, no fee) when the ledger has projected it, the
  native `averageCost` only for a EUR-native asset until the backfill reaches it, and `undefined` for a foreign asset
  without a EUR PMC — the consumers then print nothing rather than a dollar PMC against a euro value, which is what
  every G/P did before. `unitPriceEur` is the per-unit twin of `calculateAssetValue`'s rule (`currentPriceEur`, else
  the native price with the GBp guard). The consumers, all on the same two functions: `computeUnrealizedGain` /
  `summarizeUnrealizedGains` (the table, the mobile row, the Sintesi), `assetService.calculateUnrealizedGains` (the
  overview's total, the estimated taxes, `netTotal`; pinned equal to the table's sum by `assetService.test.ts`),
  `dashboardOverviewService` (`topAssets[].returnPercent`, `hasCostBasisTracking`; payload version 15),
  `pdfDataService` (the Patrimonio section's rows), `TaxCalculatorModal` (the simulation runs in EUR on both sides
  and shows the native price and PMC as extra rows on a foreign asset), `yieldOnCost` (YOC and current yield over the
  EUR PMC and the EUR price; a foreign asset without a EUR PMC is left out). **The PMC cell prints the EUR PMC**, and
  on a foreign row the native one under it (alone until the backfill). Never one against the other (DESIGN → The
  Same-Basis Rule): a G/P on the fiscal cost, or a tax on the PMC, would mix the two.
- **The two PMCs are projected by every ledger mutation and, once, by `backfillAverageCostEur`** (`POST
  /api/asset-transactions/backfill-average-cost-eur`, fired by the Patrimonio page after the ledger migration, gated on
  the demo like every write): a pure re-projection of the trades' own `priceEur` — no FX call — that writes ONLY
  `averageCostEur` and `fiscalAverageCostEur`, skips a closed position, logs and counts a ledger the replay rejects
  instead of failing, and stamps `averageCostEurFeeFreeAt` on the meta doc so it never runs twice (re-run once on
  2026-11-12: the PMC lost the fees; `averageCostEurBackfilledAt` is superseded). Until an account opens Patrimonio
  once, its stored PMC still carries the fees and stands in for the fiscal cost; its foreign positions without a EUR
  PMC have no G/P on the Panoramica and in the PDF.
- **Patrimonio's Δ (the phone rows' three windows, Andamento's «Da sempre») are UNIT-PRICE variations over time windows, not profit/loss and not value changes**
  (`lib/utils/assetPerformanceDeltas.ts`): the canonical EUR unit `totalValue / quantity` of the snapshot row against
  today's, the property (by TYPE `realestate` — a REIT ETF in that class is a quoted fund) gross of debt, pension
  funds and cash `null` (their quantity IS the value), and no window based on the current month's snapshot. Never
  measure a hand-priced asset on its total value: a purchase then reads as performance. `Δ Inizio`'s base is the
  first recorded unit price, never `averageCost`.
  **Any table whose column set changes at runtime must derive its group-header `colSpan` from the same flag.**
- **A cash *account picker* requires `type === 'cash' && assetClass === 'cash'`** (a money-market ETF can carry
  `assetClass: 'cash'`), for the trade form's settlement account (which also requires euro, below), `ExpenseDialog`'s
  payment account, the pension origin and `assertCashSettlementAsset`. Do NOT extend it to aggregate-liquidity computations.
- **`getAssetDisplayTicker` is the ONLY place resolving the alias→ticker fallback.** Every
  instrument label built in `lib/utils/dashboardOverviewUtils.ts` (`rankCostDrivers`,
  `computeTopInstrumentMovers`) and `dashboardOverviewService.ts` (`topAssets`) resolves through
  it too — a long fund name never gets cut mid-word in the Costi/Rendimento/Mercato tiles. The
  `makeAsset()` test fixture in `__tests__/dashboardOverviewUtils.test.ts` defaults `ticker:
  'VWCE'`: any test that overrides only `name` and asserts on the returned label will silently
  see `'VWCE'` back unless it also overrides `ticker` (to `''` to fall through to `name`, or to a
  distinct value to test the ticker path).

## Patrimonio (`app/dashboard/assets/page.tsx`, `components/assets/*`)

- **Two tabs since 2026-11-29**: «Posizioni» (everything this guide describes) and «Andamento» (each instrument
  month by month, doc/guide/patrimonio-andamento.md), `PageTabs` under the header (`layoutId="assets-tab"`, «Sezioni
  di Patrimonio»), the tab in the URL (`?tab=andamento`, `getInitialTab` in `lib/utils/assetsTabs.ts`: anything else
  is «Posizioni»; `router.replace` on a switch, as Allocazione does). Only the active panel is mounted — each
  carries its own `PageVerdict`, and two with the page-verdict view-transition name break the page scene. The
  Andamento tab is a `lazyComponent` (its fallback `AndamentoTabSkeleton`, preloaded once the assets and the
  snapshots are in: `usePreloadWhenIdle`), so neither its code nor recharts' line enters Posizioni's first load.
  **Posizioni arrives in two stages** (2026-12-28, `lib/utils/patrimonioStages.ts`; until then it waited for every read):
  the verdict waits for the assets and the overview, the grid, whole, for the snapshots, the ledger's meta and the
  instalments too. In between the header, the live tab bar and the verdict stand over the grid's skeleton, and the
  phone's strip keeps its room, empty (`invisible`: a cell opens a row that is not there yet), so «Il perché» does not
  move when it lands (owner, 2026-12-28). **The trades are not awaited**: «Movimenti del mese» says for a moment «Lettura
  del registro…»; holding the tiles for them put the grid 372 ms after the old one on `4g-lento`, over the 300 allowed
  (measured and taken out the same day, `perf/misure/2026-12-28-20744f68/`). Andamento waits for the assets and the
  snapshots, and its press never takes back a tab bar Posizioni has shown: its panel waits alone (`isPatrimonioWaiting`).
  **With the overview failed the notice lands with the grid**: in between the whole skeleton stands under the live tab bar, the
  dialogs mounted; shown first, the notice pushed the skeleton down by its own height. Before the first stage the tab bar's place is held (`PageTabs loading`) over the tab's own skeleton. The page computes
  `performance` once and hands it to Strumenti (the phone rows' Δ) and to Andamento («Da sempre»); Andamento gets
  the ledger's rows only once the query succeeded (`trades: null` otherwise — the query may never run).
- **The page owns every dialog** (`AssetDialog`, `TransactionDialog`, `AssetMovementsDialog`, `TaxCalculatorModal`,
  `CashAccountDialog`): the header's «Aggiungi asset», the Liquidità tile's «Aggiungi conto», the table's Modifica and
  the Movimenti tile's rows all go through the same instances, so the dual invalidation (`assets.all` +
  `dashboard.overview`) happens in ONE `handleAssetDialogClose`. Tiles receive callbacks, never open dialogs.
- **Every number the page shows that is not in the overview payload is born in `lib/utils/patrimonioSummary.ts`**
  (`summarizeCashAccounts`, `summarizeMonthTrades`, `summarizeUnrealizedGains`, `rankInstrumentReturns`,
  `computeTopWeightShare`, `resolveLastPriceUpdate`, `computeUnrealizedGain`) or `assetPerformanceDeltas.ts`; the words in
  `patrimonioNarrative.ts`. `isCashAccount` = the cash-picker rule (`type === 'cash' && assetClass === 'cash'`);
  **`isHeld` (`quantity > 0`) gates every count, share and sum** — a sold position is not owned: with operations in the Registro it leaves the list for the closed group of
  Strumenti, without any row it stays as «Azzerato» or «Mai comprato» (doc/guide/patrimonio-strumenti.md), and the Panoramica's `assetCount` already counts held only; `hasCostBasis` excludes cash
  accounts, pension funds (a leftover `averageCost` from a type conversion is not a PMC) and sold positions, and
  `rankInstrumentReturns` applies the same exclusions to the payload's `topAssets` (whose `returnPercent` is computed
  on ANY `averageCost`) so the Rendimento KPI, its ranking and its footer share one rule.
- **The hero's «3M» is the Panoramica's, daily once the archive holds 20 days** (2026-11-30, `useHeroSparkline`, the
  same component and hook — doc/guide/panoramica.md § Panoramica and Dashboard Data Isolation).
- **The verdict's driver is an INSTRUMENT** (`topInstrumentMovers`, `computeTopInstrumentMovers` — the same
  `computePriceEffectsByAsset` as the class digest, an instrument never split by its `composition`, capped at ten),
  named only when `marketEffect !== null`. Patrimonio's hero footer lists the top three instruments; the
  Panoramica's lists classes — the two pages never print the same «Mercato:» line. **The cause of a falling month is
  the Panoramica's decision** (`resolveDeclineCause`, 2026-09-11): a taxed sale from the ledger (`monthSales`) or the
  own flows outweighing the market change the headline («il mercato ha pesato, le tasse sulle vendite di più»), and
  the sentence closes on the market-vs-flows split and the sale — doc/guide/panoramica.md.
- **«Movimenti del mese» reads the owner's whole ledger** (`useAssetTransactions(ownerId, undefined, { enabled:
  ledgerReady })`) and filters the Italian calendar month in memory: a month query would need a `(userId, date)`
  composite index that does not exist. Baselines and adjustments are not trades; a buy's amount is gross + fees,
  a sell's gross − fees (the engine's `computeInvestedCapital` definition).
- **A cash account may be NEGATIVE — a credit card** (2026-09-19): an account in the red until the monthly transfer
  from the bank brings it back to zero. `AssetDialog`'s schema refuses a negative quantity for every type but `cash`
  (it used to refuse it for all, so the card could not even be renamed while in the red); the Panoramica's cash split
  (`dashboardOverviewService`, `cashNetWorth`) counts it (a `quantity > 0` filter moved its debt into «investimenti
  liquidi»). The allocation's `buildHoldings` still drops a non-positive holding: a card belongs OUT of the allocation
  (`allocationRole: 'excluded'`, the form's hint says so), or the cash class would count a debt the per-instrument
  list does not show. On the Liquidità tile the row shares are of the money HELD (the positive balances) and an account
  in the red reads «debito» (`summarizeCashAccounts`, `shareOfCash: null`): shares of a total that nets the card out
  read figures like «140%» and «−40%». The KPI «Sui conti» stays net of it.
- **Peso is measured on what is OWNED** (owner, 2026-12-28; `sumOwnedValue`, `computeWeight` in `lib/utils/ownedWeight.ts`, the rule of every list by asset): the sum of the
  values above zero, cash accounts included, a loan or an account in the red left out — the rows' Peso, a group's (its rows added
  up) and «i 3 maggiori» share it, and with a loan the note under the table says so. A debt has no weight and reads «debito», as in Liquidità. Until then the base was the total NET of
  the loans, and a house beside its mortgage weighed more than 100%. Classi and the Liquidità share stay on the net total
  (every sum by class is net, below), so a class's share and its group's Peso differ on an account with debts. A property still carrying its old debt field (the demo, for
  good) is owned net of it, as its Valore reads. The PDF, Storico's «Valore per strumento» and the
  Panoramica's «Asset principali» weigh the same way since that day — there with the house at its equity, so one instrument weighs more there than here.
- **«Sui conti» stays net of a personal loan too** (owner, 2026-12-29): the tile's KPI and the landscape answer say less than the
  accounts hold, and the rows under the KPI show both.
- **A loan is counted apart from accounts and instruments** (2026-12-28): «2 conti e 1 prestito» in Liquidità's aside, «12 strumenti e 1
  prestito» in Strumenti's reading and groups, the words of the verdict (`formatHoldingCounts`). Until then the two tiles counted every row.
- **Strumenti — the table, the rows, the sold-out group and the delete** live in `doc/guide/patrimonio-strumenti.md` (split off on 2026-11-24, when this guide passed ~500 lines): the table below `desktop:` as `AssetRow`, the composite class chip, no link to the «Andamento» tab, which the tab bar reaches (the Δ columns and their view left the table on 2026-11-29), what the table says that the storage does not, the armed delete, the closed group of sold-out instruments, the refusal to delete over a history.
- **The ledger's third vital is annualised only past six months** (`MIN_ANNUALIZABLE_DAYS` = 180,
  `ledgerSpanDays`, both in `assetTransactionUtils.ts`; the words in `describeLedgerReturnVital`): under the floor
  it is «Rendimento sul periodo · +66,92% · in 53 giorni, non annualizzato», never an XIRR — VWCE's ledger, opened
  47 days earlier, printed «XIRR +4388,68% annualizzato» in green beside two real figures.
- **A refused submit of the asset form lands in the reading line** (`onInvalid` in `AssetDialog.tsx`,
  `describeFormRefusal`): «Mancano 2 campi: Ticker e Nome.» — the fields named in FORM order (sorted by DOM
  position, not zod's, whose custom ticker issue comes last), the first refused field scrolled into view and
  focused; every zod message is Italian («Serve il ticker», «ISIN non valido…»). Step 2 keeps the counter in its
  eyebrow («Patrimonio · Passo 2 di 2 · ETF»). **«Aggiungi conto» opens on step 2 with `initialType: 'cash'`**
  (`AssetDialog`'s prop; the Liquidità tile's `onAdd` is `openCreateCashAccount`, the header's stays `openCreate`):
  the reader had already said what they wanted.
- **DOM order is the reading order** (same session): Movimenti before Liquidità in the JSX, as on a phone; the
  desktop row is placed by `desktop:col-start-6/-9 desktop:row-start-1`, never by a CSS `order` swap (a screen
  reader met Liquidità first while the eye met Movimenti). The hero's count line («18 strumenti e 4 conti») is a
  link to `#strumenti` at 1440 (the `Tile` primitive takes an `id`) and, below `desktop:`, a button that opens the
  Strumenti row (since 2026-10-14, § Composizione mobile).
  Footer actions («Aggiungi conto», «Mostra tutte», the links to Allocazione and Rendimenti) wear
  `TILE_FOOTER_ACTION_CLASS` — 11px words, a 32px target on a pointer and 44px on touch (`[@media(pointer:coarse)]`),
  folded by a negative margin so the footer's rhythm does not move (they measured 75×17 and 55×15).
- **Italian articles are data, not guesses**: `articleForPercent` («l'8%», «il 7%», «lo 0,5%»), `ofThePercent`
  («del 3%», «dell'8%», «dello 0,5%»), `atThePercent` («al 71%», «all'8%», «allo 0,5%») and `pluralArticleFor`
  («gli 8», «i 3») in `patrimonioNarrative.ts` — use them for any count or percentage a sentence names. **The article
  follows the figure as PRINTED**: 7,96 rounds to «8,0%», so it takes «l'», not «il» — decide on `formatPercentage`'s
  output, never on the raw value. **An articulated preposition typed by hand is a bug waiting for a small number**:
  `overviewNarrative`'s `describeComposition` wrote «al » literally and printed «carry al 0,1%» the first time a class
  landed under 0,5% on the Panoramica (found in the browser, 2026-08-30). A hard-coded «al »/«del » is correct for most
  figures, which is precisely why it survives review — grep for a quoted preposition sitting next to a
  `formatPercentage` call before writing another one.
- **A debt is a `loan` ASSET, worth minus its principal** (owner, 2026-10-10; `types/assets.ts` → `LOAN_ASSET_TYPE`).
  Until then a mortgage was two fields of the property (`outstandingDebt`, `debtInterestRate`) netted off its value by
  `calculateAssetValue`; now the property keeps its GROSS value and the loan is a row beside it: `quantity` is the
  outstanding principal as the bank states it, `currentPrice` 1, the value `−quantity` (ONE branch, in
  `calculateAssetValue`), so every sum — net worth, the class sums, the snapshots' `byAsset` (unit value −1, which keeps
  `attributeSelectedChange`'s split exact), Storico, FIRE — subtracts it with no second reader. **Its class is the class
  of what it finances** (`loanClassOf`): `realestate` when `financedAssetId` names a property, so «Immobili» still sums
  to the equity it summed to before; `cash` for a personal loan, which is negative liquidity like a credit card (owner's
  call) — it reads «debito» among the Liquidità rows (`isLiquidityRow`, wider than the cash-picker rule, which never
  offers a loan as a settlement account) and opens the asset form, not the account detail. Defaults the form suggests:
  `isLiquid` false when linked, no `allocationRole` of its own since 2026-10-17 (in the Allocazione a loan FOLLOWS
  what it finances — `resolveAllocationRoleWithin`, doc/guide/allocazione.md: a mortgage its property's role, a
  personal loan the base as negative liquidity, never a plan's leg; the `excluded` the form wrote until then, and the
  migration still writes, is inert), `stampDutyExempt` true (never a securities account), out of every Rendimenti base
  whatever the toggles (`resolvePerformanceExclusions`), no Δ column (`hasNoUnitPrice`), no G/P, never a dividend
  payer. **FIRE leaves the loan out with the primary residence it finances** (`isFireExcluded`): the house out and its
  mortgage in would charge the FIRE number with a debt on a thing it does not count. A repaid loan (`quantity` 0)
  reads «Estinto» where a sold position with no operations reads «Azzerato» (with operations it is in Strumenti's closed group) and counts in nothing (`isHeld`); the hero's count line says
  «18 strumenti, 4 conti e 1 prestito» (`formatHoldingCounts`, loans counted apart). The TAN (`debtInterestRate`) and
  the financed property are user-clearable through `updateAsset`'s `'x' in updates` guard; the form always sends
  `outstandingDebt: undefined`, so a property saved after the migration sheds its legacy field.
- **The migration is one shot, silent and idempotent** (`migratePropertyDebtsToLoans`, fired by the Patrimonio page
  like the ledger migration and the PMC backfill, gated on the demo): every property with `outstandingDebt > 0` gets a
  loan «Mutuo {name}» (debt, TAN, currency, class realestate, illiquid, excluded, exempt), the instalments linked to the
  property are re-pointed at the loan (their stamps are facts of their day, so the «Mutuo» tile keeps its history) and
  the two legacy fields leave the property — three writes in that order, the loan first, so a failure leaves the
  account readable. The legacy netting stays in `calculateAssetValue` for a document the migration never reaches (the
  demo account), the Driver reads both models across the migration month (doc/guide/storico.md), and `isRepayableDebt`
  still offers a legacy property to an instalment. **The decision is Firestore's, re-read from the server** (2026-11-03): the page's list can be the
  one IndexedDB restored, older than the migration, and a full E2E run wrote a second loan from it. Two tabs at the same
  instant can still both write. Pinned by `__tests__/loanAssets.test.ts`, `__tests__/loanMigrationService.test.ts` and the
  last two cases of `e2e/cashflow.mortgage.spec.ts` (a reload, and a restored list still showing the debt, create no second loan).
- **«Intestatari» — whose each asset is, by QUOTA** (owner, 2026-10-17; `lib/utils/assetOwnership.ts` over the ONE
  slice primitive `lib/utils/assetSlice.ts`, shared with FIRE › Obiettivi' quotas). A slice of an asset is UNITS —
  quote of an instrument, euro of an account, a property, a pension fund or a loan, whose value lives in `quantity`
  at price 1 (`sliceUnit`: `hasMarketPrice` decides) — or a PERCENT, resolved into a fraction on today's quantity
  (`sliceFraction`); the rows are typed in ONE of the two forms (the block's % | quote switch, the owner's call of that
  evening — the first cut had units only): a unit count stays put while the price moves, a percent follows the asset
  whole (a joint account is 50/50 whatever its balance), and the other figure is derived and printed beside. On the
  document: `Asset.ownerShares` is the list member → slice (`{ units }` or `{ percent }`, the rows typed), `Asset.ownerMemberId`
  the member who takes the REST — every unit the list does not name, the ones a trade adds included — and absent, the
  rest is «IN COMUNE», like `Expense.personalMemberId`; a document with `ownerMemberId` and no `ownerShares` (every one
  written before the quotas) is the whole asset to one member, so nothing migrates. Two assets derive theirs and the
  form shows them no rows: a pension fund's owner IS its «Membro famiglia» (`pensionFundDetails.familyMemberId`, whole),
  a mortgage follows the FRACTIONS of the property it finances (a personal loan has its own rows). `resolveAssetOwnership`
  is the ONE resolution (`slices`, each member once and the rest last; `source`; `needsReassignment`); an id whose member
  was deleted is «Senza intestatario» (the Divisione's word), a group of its own, never folded into «In comune».
  **Units past the quantity are DECLARED, never rescaled in silence** (owner's call): a sale or a value typed lower
  leaves the units as written, the asset's value is still split by their proportions so the tile adds up to the net
  worth, and the row and the tile say «quote da riassegnare» — the Strumenti sub-line closes with «quote da riassegnare
  (120 su 100 quote)», the tile's footer turns to the warning tone («1 asset ha quote da riassegnare: VWCE.»,
  `describeOwnershipFooter`, `OwnershipSummary.reassign`). **The gate is «saldo ≠ 0», not «quantity > 0»**
  (`isOwnedHolding`; the owner's P.S. of that day: a credit card in the red named to a person did not lower their share
  — its negative balance is a debt they hold, counted on the magnitude, `sliceBase`). `summarizeOwnership(assets,
  members, valueOf)` splits every held asset by its slices (a loan with its negative value: each group is net), members
  by value then «In comune» then the orphans, shares of the net total; **a divided asset counts in EVERY row that has a
  quota of it** («N asset» per row), the aside «su N asset» counts the distinct assets — the Panoramica's server builder
  (payload `ownership`, source version 24) and this page (live assets + `useSettings`) call it; `hasOwners` false
  (nobody named) means NO tile and no row on either page. The **«Intestatari» tile** (`IntestatariTile`, shared like
  `PatrimonioTile`): reading `describeOwnership` («Il 54% è intestato a Marco, il 31% a Giulia, il resto in comune.»,
  articles on the printed integer, «Tutto è intestato a Marco.», «Il 9% è senza intestatario, il resto in comune.» when only members removed from Famiglia are named, a group that is a net debt named as such, «In comune» included («la parte in comune è in negativo»), and then no «il resto» («il 55% in comune»), its row a «—» and no share, no sentence on a net total ≤ 0), ranked rows
  with amount, share and «N asset», aside «su N asset», footer where the quotas are set or the warning; a full row
  (`desktop:col-span-12`) before the loans here, after Asset principali on the Panoramica. **The form** (`OwnerSharesRows`
  in `AssetDialog.tsx`, a leaf that watches the quantity and the rows itself): the % | quote `SegmentedPill` on top
  (`ownerSharesMode`; absent = the type's default, `defaultOwnerSharesMode`: % where the value is money — conto, prestito,
  carta, immobile —, quote on a quoted instrument; switching converts the typed figures, «50%» of 100 quote ↔ «50 quote»;
  a saved asset opens in the form of its rows), one input per member in that form with the other figure derived beside
  it, the LAST row the rest, computed and never typed — «In comune» by default, or the last member with the «Nessuna
  quota in comune» switch (then that member's row moves last and reads what the others leave: «scrivo 40 a Paolo,
  Elena legge 60 da sola»; a legacy whole-to-one asset opens with its member last and whole) —, the sum under the rows
  («50% + 50% = 100%», «40 + 60 = 100 quote»), and a sum past the whole (100%, or the quantity) red there and a refusal in
  the reading line at submit (the schema's superRefine on `ownerShares`, `FIELD_LABELS` «Intestatari», `describeFormRefusal`), never a
  save. **Strumenti**: an «Intestatario» `Select` in the aside (every width; «Tutti · In comune · members · Senza
  intestatario» when an orphan exists) narrows ONLY the list — a quota of a member is enough for their filter, the
  reading counts every position, Tracciamento's rule —, and the owner part closes the row's sub-line
  (`describeAssetOwnerLabel`, `describeAssetRowSubLine`'s fourth argument, no column added): «di Marco» for a whole
  asset (the number would add nothing), «Marco 100 · Giulia 20 · 30 in comune» for a split one, every name with its
  part in the rows' form («Marco 5000 € · 3000 € in comune» on an account in euro, «Marco 50% · Giulia 50%» in percent,
  `formatOwnerSlice`). The form's `updateAsset`/`updateAssetMetadata` clear both
  fields with the `'ownerMemberId' in updates` / `'ownerShares' in updates` guards. Pinned by
  `__tests__/assetSlice.test.ts` and `__tests__/assetOwnership.test.ts`.
  **The tile reads the same groups on the VALUE or on the PRICE OF CARRY** (owner, 2026-10-18 — «magari tra i vari
  conti sono distribuiti più equamente guardando per i valori di carico»): `summarizeOwnership` takes `costOf` beside
  `valueOf` (`costBasisOf` of `patrimonioSummary.ts`: quantity × the fiscal PMC in euro, the G/P's own figure) and
  measures every group twice — `value`/`sharePct` on the net worth, `costValue`/`costSharePct` on `costTotal` —, so the
  two splits differ by exactly the gains, which sit with whoever holds the instruments that made them. An asset with no
  PMC to read counts at its value on both: by nature for an account, a property, a loan or a pension fund (the carry IS
  the value), by necessity for a quoted instrument without a EUR PMC, which is DECLARED (`withoutCostBasis`) and never
  left out — a carry total that skipped it would stop being comparable with the net worth. The tile's aside carries an
  `AsideToggle` «Valore | Carico» (`aria-label` «Base delle quote»), remembered per browser in `localStorage` under
  `patrimonio.intestatari.base` — ONE memory for the Panoramica and this page, like Strumenti's two toggles —; on
  «Carico» the rows and their shares switch, the reading opens by naming the basis («Al prezzo di carico, il 55% è
  intestato a Marco, il 31% a Giulia, il resto in comune.», `describeOwnership(summary, 'cost')`), the footer declares
  the uncosted instruments («2 asset senza prezzo di carico contano al valore attuale: X e Y.» — after a «quote da
  riassegnare» warning, which comes first on either basis), the rows' list is «Prezzo di carico per intestatario». The
  page's verdict never follows the switch (DESIGN.md → The Scope-Is-Not-An-Axis Rule) and the closed row's landscape
  answer stays on the value. A Panoramica payload cached before source version 25 carries rows without `costValue`:
  the tile offers no switch on it (`hasCostFigures`), the day's first read recomputes. Pinned by the carry cases of
  `__tests__/assetOwnership.test.ts` (two falsifications seen red: the carry read off the value, the slice-unit guard
  taken off) and, in the browser, by `e2e/mobile-composition.patrimonio.spec.ts` (the switch rewrites the reading and
  survives a reload).
- **Where a property reads GROSS and where NET of its mortgage** (owner, 2026-10-17). Every sum BY CLASS is net (the
  loan is in its class): Composizione here and on the Panoramica, Storico's bands, Allocazione (since 2026-10-17 the
  loan follows its property's role, doc/guide/allocazione.md) and the Previdenza tile's «tutto il patrimonio» (which
  skipped negatives until that day). The lists BY ASSET split: the Panoramica's «Asset principali» prints the house
  net with «netto del mutuo di 95.000 €» under it and no mortgage row (`rankTopAssets`, doc/guide/panoramica.md);
  Strumenti here, Storico's «Valore per strumento» and the PDF keep the house gross AND the loan as its own negative
  row, so the columns add up — a ledger lists documents. The «Mutuo» tile and the Δ columns read the house gross too
  (a valuation, below).
- **A property's value is a valuation, its mortgage a fact**: re-valuing the house from 130 to 150 moves the net worth
  by 20.000 and Storico reads it as the property's «mercato» (gross of debt, as before); the loan does not move.
- **«Mutuo» answers «quanto mi costa il mutuo?»** (2026-09-25, owner's choice of place): one full-width tile per
  LOAN with at least one linked instalment (per property until 2026-10-10), between Rendimento and Strumenti — eyebrow
  «Mutuo» for a loan that finances a property, «Prestito» for a personal one (`MortgageSummary.kind`, the aside names
  the property or the loan). The reading says what this year's
  SETTLED instalments paid in interest and repaid in principal, and where the plan ends; the KPIs are the debt, the
  year's interest and principal and the projected end; from the second measured year a «Per anno» table lists every
  year, the first one captioned from the link («da settembre») and the running one «finora». The interest is a MEASURE
  only from the rows the app settled — each stores `debtInterestPaid` beside `debtPrincipalRepaid` — and the
  instalments paid before the link are NOT reconstructed (owner): the footer says from when it counts. A row settled
  before the field existed reads it as instalment − principal (`interestPaidOf`). The end is the French amortisation
  on today's debt, TAN and the latest linked INSTALMENT (`projectPayoff`: n = −ln(1 − D·r/P)/ln(1 + r), rounded up;
  `never` when the instalment does not cover the interest) — a payoff row (`isDebtPayoff`, doc/guide/cashflow.md) counts
  in the year's principal but never sets the rhythm the end is projected on. No figure takes a sign colour: interest is a cost already
  counted in Cashflow, not a gain or a loss. The reader is ONE query for every property (`userId` equality +
  `debtAssetId in [...]`, two `.where()`, no composite index; past thirty properties the ids go in chunks of 30, read in
  parallel — Firestore's ceiling on an `in` filter, pinned by `__tests__/mortgageInstalmentsQuery.test.ts`; until
  2026-09-29 it was one query per property), keyed UNDER `queryKeys.assets.all` so every debt-moving mutation refreshes
  it under the global staleTime; «Collega la serie al mutuo» moves no asset, so `LinkSeriesDialog` invalidates the
  assets key itself (the hook carried `staleTime: 0` instead, and re-read on every mount). The grid's skeleton waits
  for it (the verdict does not) and a failed read is an `ErrorNotice` where the tile would be.
- **`AssetDialog` and `CashAccountDialog` exist only from their opening to the end of their exit animation**
  (2026-10-07): the page keeps `{ open, mounted }` for `AssetDialog` and `{ open, asset }` for the account detail (an
  account set IS mounted), each cleared in `onExitComplete`
  (`ResponsiveModal`, doc/guide/dialog.md) — never at `onClose`, which would cut the exit. The record stays through the
  exit, so the dialog leaves on its own title (it used to flip to the create title while closing). Each opener passes
  `event.currentTarget` (`onEdit(asset, opener)`, `onAdd(opener)`, `onSelect(asset, opener)`), the focus returns there;
  two hand-overs move it on purpose: «Modifica» in the account detail hands the account's Liquidità row to the asset
  form, and «Registra operazione» inside the edit form clears the opener, so no focus is sent behind the trade dialog
  that is opening. `CashAccountDialog` was already conditional, but the page cleared the account at close, so it
  vanished without its exit and dropped the focus. **Before 2026-10-07 `AssetDialog` read nothing while closed** (2026-09-29): the page mounted it closed, and until then it read
  the allocation targets at mount and the settings on a key of its own. Now `useSettings(ownerId, { enabled: open })` is
  its one read — the family members and the targets (`settings.targets`, what `getTargets` used to re-read) come from
  it, a new sub-category invalidates the key instead of re-reading. The page itself reads its keys through the hooks
  (assets, snapshots, overview, the ledger meta and the ledger, the instalments). All of them are in the persisted
  cache's allowlist (2026-09-29, doc/guide/cache-persistita.md) — the ledger META included, because the trades are `enabled` on it: with the
  meta left out, a reload painted the skeleton over figures it already had until that one read came back (measured:
  452 ms with a skeleton, 144 ms without one). The header's «Aggiornato alle…» reads the overview on its own minute.
- **A failed overview is an alert, not a skeleton**: the page gates its skeletons on the assets (`isPending`) and the
  overview (`isLoading`; both for the whole page, three more reads for the grid, and for the notice: the two stages, above; a read that has already failed counts as answered, `errorUpdateCount`, so reading it again never unmounts an open dialog — back on the page without a reload the notice stands at once, until the new read lands) and, when the overview errs, keeps Liquidità, Movimenti and
  Strumenti alive on the live assets (`totalValue` falls back to `calculateTotalValue(assets)`) behind a
  `role="alert"` notice where the verdict would be — the management surface must survive a payload failure.
- **The hero's «Mercato:» digest names three instruments and closes with «altri»** = `marketEffect − Σ shown`, so
  the three can never hide a negative total behind three gains (the class digest lists every class instead).
- **A costume may draw on the hero's curve** (2027-01-01): the page hands `heroCurveDressOf(useCostumeParts()?.chart)` to the tile as `chartDress`, as the Panoramica does; doc/guide/grafici.md § Il vestito.
- **The hero's curve is 120px below `desktop:`** (since 2026-10-11, the Panoramica's composition; `max-desktop:min-h-[120px]`
  on the shared `PatrimonioTile`): the curve shortens, never the reading (DESIGN.md → The First-Screen Rule, 2026-09-27). The page is
  composed since 2026-10-14: below `desktop:` the chips and the curve's last label are lifted, the digest when the
  sentence names the market (§ Composizione mobile).

- **«Mutuo» draws the year's instalments as a ring** (2026-11-15; The Ring Rule, 2026-11-12): `mortgageRingSegments(summary)`
  — «Interessi {Y}» `--chart-8` and «Capitale {Y}» `--chart-7` (`MORTGAGE_RING_COLORS`: on this page every slot is also a
  class's, and 7 and 8 are the two rarest, Trend following and Carry), `null` with no settled instalment in the year or with
  one of the two at zero. The 96px ring stands before the KPI grid, its centre `mortgageYearPaid(summary)` «pagati» — the
  year's SETTLED rows, principal and interest only (a fee on its own row is not in it) —, the two KPIs' labels led by their
  swatch; the grid is a container of its own, so beside the ring the four KPIs go across from 680px of the GRID's width
  (560px without it, as before): at 768 the grid beside the ring is ~584px and four six-figure KPIs of ~152px touched (the tour
  of 2026-11-15; 4 × 152 + 3 × 24 = 680), so there they stand two by two.
  The «Per anno» table is unchanged. Tests `mortgageSummary.test.ts` (M1), `__tests__/mutuoTile.test.tsx`; the figure inside
  its hole in `e2e/cashflow.mortgage.spec.ts`.
- **«Intestatari»: a ring on «Valore» and on «Carico»** (2026-11-15; the spec kept «Carico» on its bars, the owner added it on the
  mirror tour: the bars beside the ring read as a different tile): `ownershipRingSegments(summary, basis)`, the parts
  `ownershipRowOn(row, basis).value`
  in `lib/utils/ownershipRing.ts` — a module of its own: `ownershipBasis.ts` is value-imported by `patrimonioNarrative`, and a
  builder there would carry `ringChart.ts` into every route's first load. The rows in order, members and «In comune» coloured
  by rank (`RING_CATEGORY_COLORS`), «Senza intestatario» in `RING_REST_COLOR`, `null` when a group prints below zero; the
  centre `total` «patrimonio» on «Valore», `costTotal` «carico» on «Carico», the rows its legend (`bars={false}`, `ringSwatchAt`), capped at 560px from `desktop:` (twelve
  columns without the bars would put a label a thousand pixels from its figure). The bars come back only when a group prints below zero;
  the switch, its memory and the footer are unchanged. The same tile on the Panoramica. Tests
  `__tests__/ownershipRing.test.ts`, `__tests__/intestatariTile.test.tsx`; browser `e2e/ring-chart.owners{,.mobile}.spec.ts`.
## Two-Step Create Dialogs — `AssetDialog`

Moved here on 2026-09-30 from `AGENTS.md` § 2, now doc/guide/dialog.md § Two-Step Create Dialogs (`AssetDialog`, `ExpenseDialog`); the rule for any
form whose fields depend on a discriminant, and the marker rule itself, stay there.

- **A composite ETF is entered as its legs of EXPOSURE, stored as it always was** (owner, 2026-12-07;
  `lib/utils/compositionExposure.ts`, pure). The form's «Esposizione per 100 € investiti» takes 90 Azioni + 60
  Obbligazioni; `exposureLegsToStored` writes `composition` summing 100 (60/40, four decimals, the residue on the first
  leg) and `leverageRatio` 1,5 — the legs' sum over 100, between 100 and 1000 — and `storedToExposureLegs` reads them
  back. The «Leva» field is hidden while the instrument is composite (its leverage IS the sum of its legs) and takes a
  step of 0,01 otherwise (1,75 was refused by the 0,1 step). A leg's sub-category can be «Nessuna»; before, a composite's
  bond leg landed in «Senza sottocategoria» with no way to say so. A pension fund's legs still sum 100: it has no
  leverage. Prop surface, type cards and the step counter are as they were.

- `AssetDialog`: step 1 picks the type, step 2 shows only that type's fields; edit reuses the same visibility logic and
  shows a ledger asset's quantity/PMC read-only (the ledger owns them). Class select for ETFs, optional `displayTicker`,
  `leverageRatio`, and an opt-in TER only for `etf`/`commodity`/`crypto`.
- **A field typed key by key is watched by the leaf that reads it, never at the root** (2026-10-07): quantity,
  PMC, nominal, coupon rate, final premium and indexation coefficient feed five module-level leaves
  (`QuantityChangeNotice`, `BondPurchasePricePreview`, `BondQuoteInEuro`, `CouponPreview`, `FinalPremiumPreview`,
  with `useBondQuoteBasis`), each taking `control` (a sixth, `SettlementTimingHint`, left with the opening date on
  2026-11-23: the first purchase is the trade form's). The React Compiler compiles `AssetDialog`
  but leaves the step-2 form outside every memo scope (its output, read on 2026-10-07: the form JSX is rebuilt at each
  render), so a watch at the root re-renders EVERYTHING: 562 components and 2 commits per key in «Quantità» on the
  census, 0 and 0 after the move (`npm run perf:census -- --scenario=asset`, measured on an ETF then, on «Fondo Pensione» since 2026-11-25 — a
  ledger type has no «Quantità» on create; one `useWatch('quantity')` put back at the
  root read 563, seen red). The root keeps the watches that decide the form's SHAPE (type, class, the switches and
  selects — one change per click) and the ISIN. Submit-time reads stay `getValues()`/the `data` of `handleSubmit`.
- **A marker on a label is a claim the validation has to honour.** `*` = required, `(opzionale)` in
  `text-muted-foreground font-normal` = explicitly optional; the zod schema, any imperative guard in `onSubmit` and the
  marker's own condition must agree (2026-08-30: Sottocategoria was `.optional()` in zod, blocked by a guard, and
  starred on a condition — `availableSubCategories().length > 0` — NARROWER than the guard's). It is genuinely optional
  now: the Select carries a «Nessuna» item (`NO_SUB_CATEGORY_VALUE`, since Radix reserves `''`) and BOTH write paths
  clear the field — `updateAsset` for cash/realestate/pensionFund, `updateAssetMetadata` for every ledger type, each
  with the `'subCategory' in updates` guard so a partial caller does not wipe a classification it never sent. The
  allocation consequence is the `NO_SUBCATEGORY_LABEL` bucket: doc/guide/allocazione.md § Allocation — `allocationRole` and where the filter must live.
- **A second writer of assets: Registra's asset card** (2026-12-01, doc/guide/assistente-registra.md
  § Conti, immobili, fondi pensione e prestiti): an account, a property (with its mortgage), a pension fund or a loan
  told in words is created through `createAsset` with THIS form's create payload — value in `quantity` at price 1,
  the roles the form proposes (an account `tradable`, a property `excluded`, a pension fund `frozen`, a loan none),
  a loan's class following what it finances. A change to what the form writes for these four types changes
  `resolveAssetProposal` (`lib/utils/assetProposal.ts`, held by `__tests__/assetProposal.test.ts` S2/S6) too.

## Composizione mobile

Composed for a small screen on 2026-10-14, with Analisi and Storico, after Hall of Fame, the Panoramica, Cashflow and Rendimenti (its spec, retired on 2026-10-15, is in `git log -- doc/mobile/`; the primitives and the sample page are Hall of Fame's, doc/guide/hall-of-fame.md § Composizione mobile): below `desktop:` the page is composed, at 1440 it is the page above with four declared changes — the market a sentence of its own, the year's variation in the verdict, a printed zero without a sign, Movimenti as a notice when the ledger is not read. The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what this page does with them.

- **THE tile**: Patrimonio totale lordo (`PatrimonioTile`, shared with the Panoramica and the landing), `id="patrimonio-patrimonio"`, open at every width, its curve at 120px below `desktop:` (the chart yields, never the reading — DESIGN.md → The First-Screen Rule, 2026-09-27). Its hero is exempt from «non ripete» (THE tile's hero is never lifted — DESIGN.md → The Lifted-Figure Rule, 2026-10-10); what it hides below `desktop:` is under Lifted blocks.
- **The strip** (`selectPatrimonioStrip({ gains, cash })`, `patrimonioSummary.ts`): «G/P non realizzato» (`signed-currency`, `decimals: 2`: the tile prints the cents) → opens `patrimonio-rendimento`, lifts its KPI — `RendimentoTile`'s `liftedFigures: ['gain']` hides the 22px figure and its label, the percentage over the cost basis stays (of a lifted block only the repeated figure hides — DESIGN.md → The Lifted-Figure Rule, 2026-10-10); the tile prints it through `formatSignedEuro` (`lib/utils/formatters.ts`), the cell through `formatStripFigure`, one rule for a zero. «Liquidità» (`cash.shareOfTotal`, `percent`, one decimal) → opens `patrimonio-liquidita`; it repeats the Liquidità READING, which stays whole (only blocks are lifted — DESIGN.md → The Lifted-Figure Rule, 2026-10-10). `null` cells say why: «nessuna posizione con un prezzo di carico», «nessun conto registrato», «nessun totale su cui misurarla», «i debiti superano i conti». The overview unread: no verdict, no strip.
- **Lifted blocks** (`liftedFigures`, hidden below `desktop:` by `LIFTED_FIGURE_CLASS`; on the Rendimento tile guarded by `isAssetRendimentoLiftedBlock`): on THE tile the month's chip (its figures are the first sentence), the year's chip WHOLE (its percentage and euro are the first sentence of «Il perché», a sentence of its own at every width since 2026-10-14), the curve's last label (the hero in compact form) and the «Mercato:» digest only when the sentence names the market (`patrimonioVerdictNamesMarket`, the Panoramica's `verdictNamesMarket` on the built model); on Rendimento its G/P KPI (`liftedFigures: ['gain']`, under The strip).
- **The rows and their aside, in DOM order** (ids `PATRIMONIO_SECTION_IDS`; `resolvePatrimonioSections`, memoized: Classi and Rendimento exist with the overview, «Mutuo» once per loan): `patrimonio-movimenti` (the month's name) · `patrimonio-liquidita` (`formatHoldingCounts(0, accounts, personal loans)`: «3 conti e 1 prestito») · `patrimonio-classi` («per asset class») · `patrimonio-rendimento` («vs PMC») · `patrimonio-mutuo-<loanId>` (`patrimonioMutuoSectionId`; the property's or the loan's name with several, else «interessi e capitale»; a row opened before the first-visit migration closes after it — the new id is not in the memory; the id of a deleted loan falls out of `known`, so `resolveOpenSections` ignores it when the memory is read — it stays in the stored list through a single row's tap, and «Apri tutte»/«Chiudi tutte», which write only known ids, drop it) · `patrimonio-strumenti` (`formatHoldingCounts(instruments, 0, loans)`: the hero's figures). A tile whose aside was a mono span passes the same words as a STRING when it is a row (`Tile` keeps a text aside beside the eyebrow, a node goes into the panel as a control). Since 2026-10-17 `patrimonio-intestatari` («quote per persona») sits between Rendimento and the loans, only when a held asset names a person (`resolvePatrimonioSections`'s `hasOwnership`); its landscape answer is the largest owner's printed share («Marco 54%», `describeOwnershipAnswer`).
- **Strumenti is a closed row over its light rows**: closed, its panel is empty — no `AssetRow`, no chart in `main` at load (`e2e/mobile-composition.patrimonio.mobile.spec.ts`) — while `StrumentiTile` stays mounted, so the sparkline's idle preload still runs; the table OR the rows is decided by `!useCompactLayout()` since 2026-10-14 (one query with the CSS; the server's first frame would be the TABLE, never painted behind `ProtectedRoute`). The section takes the row's id below `desktop:` and keeps `#strumenti` at 1440 (`STRUMENTI_ANCHOR_ID`); the hero's count is a button that `reveal`s the row below `desktop:` and the link to `#strumenti` at 1440.
- **`binding` clauses and the `scope`** (`buildPatrimonioVerdict`): `leadLength` closes the first sentence — the total, the month's change, the counts. Behind «Il perché»: «Da inizio anno +4,10% (+4500,00 €).» (the owner's choice of 2026-10-14, interactive: a sentence of its own, at every width — a declared addition at 1440), the market as a sentence of its own («Sul mercato ha spinto soprattutto un ETF (+900 €).»; «; sul mercato» until 2026-10-14 — the phone's cut needs a full stop, at 1440 too, a rule of 2026-09-27), the month's split, the sale. `patrimonioRestLabel` names what the rest holds: «il mercato del mese», «la vendita del mese», «mercato e vendita del mese», and with the year in front «l'anno», «l'anno e il mercato del mese», «l'anno e la vendita del mese», «l'anno, il mercato e la vendita del mese». The sale's tax and counterfactual are `binding` (`describeSales`): they wait behind «Il perché» with the sale, and their line stands under the strip — «Tasse sulla vendita: circa 4000 € · senza, il mese +4200 €», `describeSalesBindingLine`, the Panoramica's words (doc/guide/panoramica.md § Composizione mobile; until 2026-12-23 that month kept the whole paragraph under the title). The page composes the model (`composeClosedVerdict`), and the first sentence always stays: the total, the month and the counts are never the strip's figures. A printed zero takes no sign and no colour (`signed` + `isPrintedZero`; AGENTS.md § Layout and Color Tokens, 2026-10-10) — «+0,00 €» in green until then. No `scope`: the page's `PageVerdict` passes none.
- **Absences**: loading is `TileGridSkeleton` under the header until the assets and the overview are in, then under the verdict until the snapshots, the ledger's meta and the instalments are (the two stages, § Patrimonio); a failed read of the assets is the whole page's `ErrorNotice`, no tile. Nothing recorded is said by the closed rows' asides («nessun conto», «nessuno strumento»). A failed read of the ledger or of its meta is Movimenti `failed` (`ErrorNotice collapse`, red eyebrow, open until dismissed) — and an `ErrorNotice` at 1440 too, never «Nessuna operazione» (the owner's choice of 2026-10-10; a client-SDK read cannot be failed from a spec, so the open-on-failure is Vitest's, `resolveOpenSections` — generic, not Patrimonio's: the notice itself, at 390 or at 1440, has no automated proof, declared 2026-10-15); a failed read of the instalments is ONE row `patrimonio-mutuo`, eyebrow «Mutuo» when a loan finances a property, else «Prestito». The overview unread: today's notice, «Il resto della pagina» the grid's first child, `defaultOpen: ['patrimonio-movimenti']`. Below `desktop:` every notice row is silent (`live={!sections.compact}`): `PageRest` speaks for them.
- **The memory**: `mobile-sections:assets` (`useMobileSections({ route: 'assets' })`; per device and browser, not per account); absent or unreadable → the page's defaults: every row closed, or Movimenti open when the overview is unread (`OVERVIEW_FAILED_DEFAULT_OPEN`). «Il perché» is never in it: it opens for the visit (since 2026-12-23; DESIGN.md → The Closed-Row Rule).
- **Measured** (`census@example.com`, 2026-10-14): 390 1,67 schermate · 1/0 tessere · 7/4 cifre (sopra la piega / fuori dal verdetto: le due celle, l'eroe, l'etichetta sinistra della curva — l'obiettivo «≤ 5» raggiunto, Liquidità resta) · prima riga chiusa sotto la pill (finisce a 976 contro 767, `raisedBy` «2026-10-14: …», in doc/guide/prima-schermata-registro.md § Registro delle voci allargate); 768 1,25 · 5/3 · 16/13; 1024 1,58 · 1/0 · 10/7, LA tessera non più intera sopra la piega (`tilesFullyAboveFold` 1 → 0 con `raisedBy`; il 1024 l'ha poi ricomposto lo stage orizzontale del 2026-10-16). Prima: 390 3,25 · 16/5; `mount` di Patrimonio a 390 (`perf:census`) 1235 → 889 componenti, 57 → 40 layout.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`, `useTabletComposition` + `useTabletStage`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage; the landscape tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`): at 768 two columns — Patrimonio totale lordo on both, «Il resto della pagina» on a row of its own, the rows two by two in DOM order, an open row and a closed one left alone on the whole grid row. **On a tablet in landscape** (a content box ≥ 880px below 1440: 936 at 1024×768 beside the icon rail) the page is a STAGE: on the left the short verdict (title, first sentence, «Il perché», the strip on one row) and Patrimonio totale lordo under it, 16px apart, both sticky when the left stack fits the screen, the tile reaching the fold and its curve growing to fill it; on the right the 360px INDEX, ONE card with «Il resto della pagina» and every row flat under hairlines (a per-loan row takes its place, the ones after it slide), each opening in place, at least as tall as the left stack. The lifted blocks (the hero's chips, the Rendimento tile's) hide below `desktop:`, the tablet included.
- **With the overview unread there is no hero and no stage**: the plain grid (`PLAIN_GRID_CLASS`), the month's movements open by default, Mutuo/Prestito and Strumenti on both columns at 768 and in landscape. **Fixed on 2026-10-16** (one of the landscape tablet's three runtime defects): in that state the composed cell classes had dropped their `tablet:col-span-2`, leaving Mutuo/Prestito and Strumenti on half the grid; `e2e/patrimonio.tablet.spec.ts` holds Strumenti across the plain grid in both tablet projects (seen red with the class taken off).
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, 2026-10-16, landscape only; `describePatrimonioClosedAnswers` in `patrimonioSummary.ts`, through `RowAnswers`; a `null` keeps the row's aside, and below landscape every row keeps it):
  - Movimenti: «netto {±€ compact}» (`formatSignedEuro`, no sign colour: investing is not a gain); null with no operation in the month, the ledger not active, loading or failed.
  - Liquidità: «sui conti {€}» (the amount, typographic minus below zero — its share is the strip's cell); null with no account, a personal loan on its own included.
  - Classi: «{class} {%}» (`describeLeadingClass`); null when that share prints as a strip cell does.
  - Rendimento: «sul costo {±%}» (one decimal, sign colour unless it prints as zero — its euro is the strip's); null with no position with a cost.
  - Mutuo/Prestito (one loan): «fine prevista {nov 2036}», «estinto», «il debito non scende»; null with several loans (the name tells them apart) or a failed read of the instalments.
  - Strumenti: «i/gli 3 maggiori {%}» (one decimal, of what is owned); null with three positions or fewer.
- **The specs**: `e2e/mobile-composition.patrimonio.mobile.spec.ts` (390, the overview patched by `e2e/overviewFixture.ts`), `e2e/mobile-composition.patrimonio.spec.ts` (1440; since 2026-10-18 the Intestatari «Valore | Carico» switch and its memory across a reload too); `assets.rows.mobile.spec.ts` and the 390 case of `assets.composite-chip.spec.ts` open Strumenti first. `e2e/patrimonio.tablet.spec.ts` (both tablet projects); `__tests__/patrimonioSummary.test.ts` holds `selectPatrimonioStrip` and the landscape answers.

## Per-page blind spots

- **Between the verdict and the tiles** (2026-12-28): on a tablet in landscape the skeleton stands in the 360px index column, two narrow
  columns inside it, and THE tile's place is white until the grid lands; a reader who has scrolled below `desktop:` is
  taken back up when the tiles are shorter than their skeleton. A new loan, or one deleted while others remain, changes the instalments' key: the
  grid alone goes back to its skeleton for a moment (with the overview unread the notice too), dialogs open (the whole page did, until then), Strumenti's filter
  and sort lost. From Andamento, a press on «Posizioni» while the overview is still on its way shows the whole skeleton,
  tab bar included, as before.
- **The five dialogs load on demand, together** (2026-12-25): on a first visit over a slow link, before the idle
  preload, a press shows nothing until the code lands (about 1 s measured at 390, 3 s at 1440 on a slowed `4g-lento`);
  the latest press wins (a second button replaces the first; a switch of tab cancels it, and a confirmed delete in Strumenti cancels that instrument's own, even if the delete is then refused, and once the delete succeeds it also closes, with no exit animation, a dialog already open on it; a button pressed after the delete has answered and before the list is reread still opens its dialog on the deleted instrument). A chunk that fails to load
  leaves that press with no dialog and no message: pressing another dialog's button and then the first one again, or
  reloading, retries; pressing the same one does not. After a deploy that renamed the chunks only a reload helps. A
  failed dialog can also appear on its own if the idle preload succeeds later. Closing the Strumenti row (phone)
  while the code is on its way leaves the focus nowhere at close; Safari focuses no pressed button, so trade,
  movements and tax return the focus nowhere there, as before.
- **Patrimonio**: the Δ of a phone row (`AssetRow`) are empty for pension funds and cash accounts by design; the Rendimento tile ranks only within the overview's `topAssets` (15 largest); «Movimenti del mese» reads the whole ledger and filters in memory; a hand-valued row shows «—» for quantity, price and PMC and has no G/P (its PMC is its price); `text-muted-foreground` on the tile surface measures 4,48:1 in light on the owner's named theme (0,02 under AA; the default theme passes — a theme issue, doc/guide/temi.md, not touched); **a foreign-currency position has no G/P, no YOC and no PMC in euro until its ledger has projected `averageCostEur`** (the backfill runs on the first visit to Patrimonio; before it, the Panoramica's «Asset principali» and the PDF print no return for it — never the old dollar-against-euro figure); a EUR position measured against the native PMC before the backfill reads a G/P higher by its purchase fees. **Two accepted side effects of the optional Sottocategoria** (2026-08-30; neither is new — without the asterisk they are only less signalled): a cash account without the «conti correnti» subcategory loses the 5.000 € stamp-duty threshold AND the flat fee — it pays the securities' rate on its balance (`calculateStampDuty`, a rule Impostazioni already states), and changing Tipo or Classe does not clear `subCategory`, so an out-of-class value can survive invisibly — Radix shows the placeholder because the value is not among the items. **The checking-account duty is a flat 34,20 € above 5.000 €** (`lib/constants/stampDuty.ts`, fixed 2026-09-24: until then the account paid `balance × 0,2%` while the comment beside it said the flat rule and the test pinned the wrong figure — 12 € on 6.000 €, 2.000 € on a million); the threshold reads TODAY's balance, while the law reads the year's average balance, which the app does not keep — an account that dips under 5.000 € on the day the Costi tile is read shows no duty.
- **A foreign instrument, four declared edges** (2026-11-23): a hand-typed price on a foreign instrument leaves
  `currentPriceEur` as it was until the next quote; a migration's opening position converts at today's ratio of the
  instrument's prices, not at its day's rate; `GBp` is a legacy value typed in pounds (÷ 100 before any rate, one
  rule in `lib/constants/currencies.ts`), no longer offered by the currency list; the other account pickers
  (Cashflow's payment account, the pension origin) still list a cash account stored in a foreign currency — only the
  trade form's settlement list is euro-only.
- **An instrument created by the Consulente's click** (2026-11-20, doc/guide/consulente-piano.md): 0 quotes, «mai comprato», and possibly no price — its ticker may be its ISIN or a slug of its name, completed from its form. It is never auto-updated until it has a symbol (`autoUpdatePrice: false`), but a government bond with its ISIN is (Borsa Italiana): priced at the click when it has a quote, else from the first daily update; an empty ticker never reaches Yahoo (`priceUpdater`'s guard).
- **Mutuo**: the interest counts from the first instalment the app settled, never before the link; the projected end assumes monthly instalments of the latest linked amount at today's TAN (a variable rate moves it); the tile appears only for a loan with a linked instalment, so a loan tracked without the link has no tile; the «Per anno» table appears from the second measured year.
- **Intestatari** (2026-10-17): the tile's rows share the NET total, so a member whose debts outweigh their assets has a negative amount and no bar (a bar has no negative width) and the reading names them «in negativo»; an owner set on a pension fund's `ownerMemberId` by hand is never read (the Previdenza member wins), and a mortgage's own rows are never read while its property exists (the property's fractions win); the Strumenti filter is a session lens, not remembered like the two toggles; **the rows' «N asset» no longer add up to the aside** since the quotas (a divided asset counts in every row that holds a quota of it, the owner's choice: «3 asset» and «2 asset» under «su 4 asset» is right); **an asset with quotas past its quantity is split by their proportions** (declared «quote da riassegnare», the tile still adds up) — the stored units are untouched until the owner reassigns them, and a buy that restores the quantity makes the declaration vanish on its own; the sum line of the form reads the typed rows only (an empty field is 0), and «Nessuna quota in comune» with a single member saves the legacy shape (`ownerMemberId` alone); **a document with a percent row AND a units row** (never written by the form, which saves one form) reads as a percent block — the units row's fraction is still its own (`resolveAssetOwnership.mode` says only how the rest is figured); a percent block is never «da riassegnare» (100% follows the asset); the base E2E fixture names an owner through its pension fund's member alone (the Previdenza seed), so the row EXISTS in every composed spec of Patrimonio and the Panoramica (their row lists carry it) while the filter, the sub-line, the form's rows and the tile's words have no browser proof — Vitest holds the slices, the summary, the words and the answers, the owner's look on the preview after the merge (phase F skipped on 2026-10-17, the owner's call). **The «Carico» view** (2026-10-18): a quoted instrument without a EUR PMC — a foreign position before its ledger backfill, a position with no PMC typed — counts at its value and is named in the footer, so on an account that holds many of them the two splits coincide for a reason the footer states; a pension fund counts at its value, never at its contributions (the owner's call: a fund's carry is Previdenza's measure, not this tile's); the closed row's answer in the landscape index («Marco 54%») is on the value whatever the remembered basis, since the switch is not visible on a closed row; the memory is per browser, not per account — a second account on the same browser opens on the last choice; the switch has a 1440 proof on the base account (`e2e/mobile-composition.patrimonio.spec.ts`), the phone row's switch has none beyond Vitest (phase F skipped on 2026-10-18 too, the owner's call).
- **Intestatari's ring** (2026-11-15, accepted): a row worth exactly 0 € beside six positive ones greys the sixth row's swatch while its arc keeps its colour (`ringSwatchAt` counts every row, the fold only the positive ones); and the owners, coloured by rank, share hues with the classes' ring on the same page, where every chart slot is also a class's.
- **«Mutuo»'s reading names no largest part** (2026-11-15, declared, no heir): the ring shows whether the year's
  interest or principal weighs more; the reading and its sentences stay as they were.
- **A class below zero keeps the bar** (2026-11-12): Classi (and the Panoramica's Composizione) draw a ring only when
  every class is ≥ 0 (`compositionRing`, DESIGN.md → The Ring Rule) — a whole with a negative member is a signed
  quantity; with one, today's `CompositionBar` and every row. **A class at 0 € has no row beside the ring**, as it has
  no segment in the bar: a legend row without an arc is a key to nothing.
- **Loans** (2026-10-10): a personal loan larger than the accounts turns the Liquidità class NEGATIVE on the Composizione tiles and in Storico's composition (the credit-card case of 2026-09-19, now reachable on purpose — declared, not clamped); a loan's row in Storico's «Valore per strumento» is a negative line that rises to zero; the Panoramica's «Asset principali» keeps it at the bottom of the list, «debito» (price effect 0 by construction); a loan deleted by hand after its payoff is read by the Driver as repaid in that month (its negative `totalValue` leaves the snapshots); the demo account keeps the legacy property debt (no write on the demo), so there a mortgage is still a field of the house and the «Mutuo» tile reads the property; the migration runs on the owner's next visit to Patrimonio and nowhere else — an account that never opens the page keeps the old model, which still works.
- **FX** depends on Frankfurter with a 24h in-memory cache (no fallback on a cold instance). Pre-migration non-EUR assets without `currentPriceEur` show the native price as EUR until the first update; one with `autoUpdatePrice: false` never self-heals until re-saved. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
- **The lot is the user's field** (2026-12-03): Borsa Italiana's page is not read for it, so a corporate bond of 100.000 keeps
  the default 1.000 until it is typed.
- **Bonds saved before 2026-09-11 with the nominal empty or 1 keep a wrong PMC and opening trade** (the raw quote as
  euro: 99 for 0,99); the current price heals at the next cron, the PMC does not — corrected by the user from the
  Registro, no backfill by the owner's decision. **A BTP€i is only as current as its coefficient**: Borsa Italiana does
  not publish it, so the value lags the last coefficient entered (~6 months between coupons unless refreshed from the
  form), a coupon is provisional until the payment-date coefficient is typed, the PMC entered in the asset form uses
  TODAY's coefficient (the Registro's trade carries the right one), and its redemption asks for the maturity
  day's coefficient (doc/guide/cashflow-dividendi.md § redemption). **`createAsset` on an ISIN that has payments** (ISIN continuity): an
  instrument still there, sold out included, refuses the create and is named («Hai già «…» con questo ISIN: registra
  l'operazione su quello strumento.», owner, 2026-12-04 — until then the write replaced its quantity, price and details);
  a deleted one gives its id back. The check (`lib/services/isinContinuity.ts`, loaded only for a create with an ISIN) lists the owner's assets: the rules deny the read of a document that does not
  exist, by id query too (`e2e/assets.isin-held.spec.ts`). Two instruments with one ISIN and no payments are still two. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
