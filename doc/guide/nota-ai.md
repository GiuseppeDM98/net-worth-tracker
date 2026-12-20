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
| `market` | ±7% of the base AND the larger of 1.000 € and 1% of the previous net worth | instruments whose price updates by itself (`requiresManualPricing` leaves out the others, an ETF with the update off too); the base is last month's value plus the month's NEW money for the days it was invested |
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
  months before and the works paid into it in the month go into the registered value and the price. What is paid INTO
  the property is deposits given back when it is the amount of some of them, or the double; works
  otherwise (`depositsOf`). **A price the transfers do not tell alone** (2026-12-20, `settleSales`) is read against what the
  ACCOUNTS do not add up to, never the instruments, the funds, the other properties or their loans. The loans linked to no house and
  closed in the month go into the price of its one sale, when no loan names that house and they explain the accounts to
  within a tenth (`SHOCK_DEBT_MATCH_SHARE`). A sale at least 20% below its value (`SHOCK_SALE_DOUBT_SHARE`) while the accounts
  hold, with no row, half of what it misses or more (a deposit of the month, the rest typed by hand; never a purchase settled on no account, nor the month's tax) is not told, and its move
  joins the unexplained part. Any other gap leaves the sale as its rows tell it. **One NOT
  sold counts its gross value alone** (owner, 2026-12-19: a debt corrected by hand is not a revaluation; it stays
  unexplained); its registered value is last month's plus what the month's transfers moved on it. Skipped when it was not there a month ago (a property typed in by hand is unexplained), when a loan financing it was born in the month, or grew by at least half of its rise (`SHOCK_LOAN_FINANCED_SHARE`).
- **Blocked** — neither property nor unexplained told: a legacy `outstandingDebt`, a property's dated effect still
  waiting at the month's end, a loan row with no asset today, a row of the previous snapshot worth something whose asset
  is gone, a transfer on a property changed after the photo that held it.
- **The photos rule over the dates** (`gapsOf`) for the savings, the principal, the properties and the unexplained part;
  the two jolts of the cashflow are told by the rows' own date, as Cashflow shows them. A row typed after the photo of its month is in the NEXT photo: its
  money moves with it (`missing`, `carried`), only a row that moved an account counts, and a sale is told in the month
  whose photo first holds its deed. One typed after both photos is in neither. One changed after its photo
  (`updatedAt`) moved the account by an amount nobody knows: its whole amount is allowed for before the unexplained part
  is told. A trade dated before the month and
  written or corrected between the two photos, or dated in the month and written after this one, silences the unexplained part. The market leaves out the
  INSTRUMENT of a trade of the month written after the photo, and is silent only when those left out weigh more than 10%
  (`SHOCK_UNREAD_MAX_SHARE`; 2026-12-20); a trade on an instrument priced by hand changes nothing there.
- **The market is the meter's**, instrument by instrument, never a live price; a split is no market there
  (doc/guide/registro-operazioni.md § A split is told by its cost).
- **The new money counts for the days it was invested** (owner, 2026-12-20; `newMoneyOf`): 50.000 € of the 30th are
  3.226 € of base, so they do not dilute a fall they never saw, and a switch from one fund to another weighs the days
  between its two trades. The base is never less than the most the month's trades held at once: a first purchase of
  90.000 € of the 30th on 10.000 € held would read a fall of 10% as −63%.

**The sentences** name no gender for a property (owner, 2026-12-19): «vendita di Casa a 145.000 €, 15.000 € sopra il
valore registrato (130.000 €)», «il nuovo valore di Casa è …». The detail names two instruments or three categories at
most, each at least a quarter of the jolt. The unexplained part says where to look (accounts, loans and properties ·
the instruments and the ledger · Previdenza), never a why.

## Per-page blind spots

- **A sale whose debt takes the whole price** has no transfer, so no price: it reads as unexplained. So does a property
  typed to zero by hand, even after a deposit of months before (owner, 2026-12-20: the price is recorded nowhere).
- **A sale price is the transfers' alone** when the accounts say nothing against it (a deposit of the month, the house
  typed to zero and the rest of the price nowhere), when another gap of the accounts hides the debt, with two sales
  and a mortgage linked to neither, when the deposit and the debt already make 80% of the value, and in a month whose unexplained part is not read (a late trade, a row
  changed after its photo, a month before the cashflow's first year).
- **A full-price transfer with the mortgage zeroed by hand** in the same month adds the debt to the price: a gap of
  that size can be any other.
- **A true sale 20% or more below its value is lost** beside as much as half of that difference typed by hand on an
  account: it joins the unexplained part, which may then stay under its own threshold and say nothing.
- **A personal loan typed to zero** in the month of a sale whose house no loan names goes into the price.
- **Works of the very amount of a deposit** read as that deposit given back, and a part of one given back as works:
  registered value and price are both off by it, the difference is right.
- **Money of the last days falls whole and weighs little**: 50.000 € held and 50.000 € bought on the 30th, all down by 4%,
  read −7,5%. **Money taken out early stays in the base**: half sold on the 2nd, the other half down by 10%, reads −5%.
- **A deposit older than twelve months** is outside the rows read: price and registered value are both short of it.
- **A new loan whose money reached no account** — the life policy Compravendita finances, which writes no premium row
  on purpose (doc/guide/compravendita.md, «The policies») — reads as unexplained, by the premium.
- **A touch that moves no money silences too**: renaming a category or editing a note rewrites `updatedAt`, and the row
  does not say what changed. The unexplained part may stay untold, and, after a touched deposit, a property's sale.
- **The market of a month with a small late trade** is short of that instrument, by its own market.
- **An instrument deleted since** is outside the market jolt: its type is not known any more.
