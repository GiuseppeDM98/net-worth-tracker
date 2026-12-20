# La nota del mese: la regola

> **When to open this guide** — you are editing `lib/utils/monthShock.ts` (which «scossoni» a closed month holds) or
> `lib/utils/monthNoteNarrative.ts` (their Italian sentences). Since 2026-12-19 the rule and its sentences exist and
> NOTHING calls them: no page, no job, no store, no model (doc/esperienza/README.md § 5 for what comes next). The
> Driver they are read on is `doc/guide/storico.md`.

## Files

- **The rule**: `lib/utils/monthShock.ts` — `detectMonthShocks(input)`, pure, the `SHOCK_*` thresholds, the types of
  its input and result. The caller gathers the two snapshots, the Driver's two readings (`meter.measure`,
  `meter.marketByAsset`), the assets, the cashflow rows from twelve months before to the month's end, the whole ledger.
- **The sentences**: `lib/utils/monthNoteNarrative.ts` — `describeShockHeadline` (month and largest jolt),
  `describeShockDetail` (what it is made of, or where to look), `describeShockAlso` (the others), `describeShockClause`,
  `describeShockMonth`. Every figure comes from the result; the words are fixed and rendered at READ time.
- **What they share**: `lib/utils/median.ts` (0 on an empty list; also `spendingReview.ts` and `budgetReview.ts`, where
  each had its own until 2026-12-19) and `GrowthDriverMeter.marketByAsset` (`growthDrivers.ts`).
- **Tests**: `__tests__/{monthShock,monthNoteNarrative,median}.test.ts` on the stories of
  `__tests__/fixtures/monthShockStories.ts` — one invented household, one December per story, built through the REAL
  meter, so a change to the Driver that breaks the rule goes red here.

## La regola

Five jolts, each on a base of its own; at most three per month, the largest first; an ordinary month has none.

| Jolt | Fires at | On |
| --- | --- | --- |
| `market` | ±7% of the base AND the larger of 1.000 € and 1% of the previous net worth | instruments whose price updates by itself (`requiresManualPricing` leaves out the others, an ETF with the update off too); the base is last month's value plus the NEW money of the month |
| `spending` | the larger of 5.000 € and 1% above the typical month, AND at least its double | `fixed` + `variable` rows against the median of the last 12 months, from the first that holds one; 3 at least |
| `income` | the same | `income` rows, their own history |
| `property` | the larger of 5.000 € and 5% of its value | one per property, beyond its transfers |
| `unexplained` | 5% of the previous net worth | what is left of the month |

Thresholds are compared in cents: `0.07 × 20.000` is 1400,0000000000002 in floating point.

- **The identity.** `Δ = savings + market − taxes + pension + debtPrincipal + properties + unexplained`
  (`MonthShockParts`), whatever the month. The Driver's «altre» is NOT the unexplained part: a mortgage closed with the
  price of a sale reads there as `+mutuo` against an equal and opposite «altre».
- **Not read at all** (`skipped`): a pair of snapshots that is not one month apart, a dummy one, a previous net worth
  that is not positive. Before `cashflowHistoryStartYear` only market and property are read, and those months are not in
  the median: in the first three months after it no spending or income jolt can fire. Without `byAsset` on both snapshots
  (an unmeasured market) only spending and income are.
- **A property SOLD** — its value went to zero and a transfer of the month left it — counts the equity: the debt that
  closed comes off, the principal its instalments repaid does not count twice; the deposits received in the twelve
  months before and the works paid into it in the month go into the registered value and the price. **One NOT
  sold counts its gross value alone** (owner, 2026-12-19: a debt corrected by hand is not a revaluation; it stays
  unexplained). Skipped when it was not there a month ago (a property typed in by hand is unexplained), when a loan financing it was born in the month, or grew by at least half of its rise (`SHOCK_LOAN_FINANCED_SHARE`).
- **Blocked** — neither property nor unexplained told: a legacy `outstandingDebt`, a property's dated effect still
  waiting at the month's end, a loan row with no asset today, a row of the previous snapshot worth something whose asset
  is gone, a transfer on a property changed after the photo that held it.
- **The photos rule over the dates** (`gapsOf`) for the savings, the principal, the properties and the unexplained part;
  the two jolts of the cashflow are told by the rows' own date, as Cashflow shows them. A row typed after the photo of its month is in the NEXT photo: its
  money moves with it (`missing`, `carried`), only a row that moved an account counts, and a sale is told in the month
  whose photo first holds its deed. One typed after both photos is in neither. One changed after its photo
  (`updatedAt`) moved the account by an amount nobody knows: its whole amount is allowed for before the unexplained part
  is told. A trade dated before the month and
  written or corrected between the two photos, or dated in the month and written after this one, silences the unexplained part; the market too when it is
  the month's.
- **The market is the meter's**, instrument by instrument, never a live price; a split is no market there
  (doc/guide/registro-operazioni.md § A split is told by its cost).
- **The new money** is the most the month's trades held at once (`newMoneyOf`): on last month's value alone a first
  large purchase that falls by 4% read −44%; a switch from one fund to another brings none, when the
  sale comes first.

**The sentences** name no gender for a property (owner, 2026-12-19): «vendita di Casa a 145.000 €, 15.000 € sopra il
valore registrato (130.000 €)», «il nuovo valore di Casa è …». The detail names two instruments or three categories at
most, each at least a quarter of the jolt. The unexplained part says where to look (accounts, loans and properties ·
the instruments and the ledger · Previdenza), never a why.

## Per-page blind spots

- **A sale whose debt takes the whole price** has no transfer, so no price: it reads as unexplained. So does a property
  typed to zero by hand, even after a deposit of months before; one of the SAME month reads as a sale at the deposit.
- **A full-price transfer with the mortgage zeroed by hand** in the same month adds the debt to the price.
- **A deposit older than twelve months** is outside the rows read: price and registered value are both short of it.
- **A new loan whose money reached no account** — the life policy Compravendita finances, which writes no premium row
  on purpose (doc/guide/compravendita.md, «The policies») — reads as unexplained, by the premium.
- **A touch that moves no money silences too**: renaming a category or editing a note rewrites `updatedAt`, and the row
  does not say what changed. The unexplained part may stay untold, and, after a touched deposit, a property's sale.
- **One late trade silences the whole month's market**, however small it is.
- **An instrument deleted since** is outside the market jolt: its type is not known any more.
