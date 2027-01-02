export const DASHBOARD_OVERVIEW_SUMMARY_COLLECTION = 'dashboardOverviewSummaries';
// Bumped from 1→2: sparklineData expanded from slice(-11) to slice(-40)
// to support 3A and All period selectors in the hero card.
// Bumped from 2→3: cashNetWorth/liquidInvestmentsNetWorth/liquidEstimatedTaxes added to
// metrics; topAssets array added; topExpenseCategories/topIncomeCategories added to
// expenseStats — all needed for the Panoramica redesign (liquid card, asset list, cashflow).
// Bumped from 3→4: ath (all-time-high check), topMovers (monthly asset-class digest), and
// goalProgress (featured Goal-Based Investing progress) added — all needed for the
// Panoramica critique follow-up (2026-07-16).
// Bumped from 4→5: top categories keyed by category id instead of name — two same-named
// categories are now two rows (with a type qualifier on collision), no longer one merged one.
// Bumped from 5→6: topMovers now measures the MARKET price effect per class (quantity held at
// the start × unit-value change), no longer the raw class value delta that mixed in the
// user's own buys and sells; marketEffect (the portfolio-wide total) added alongside it.
// Bumped from 6→7: goalProgressList (every in-progress goal, featured order) added; pension funds
// and real estate measured differently in topMovers/marketEffect.
// Bumped from 7→8: costDrivers (held instruments by annual TER cost) added for the Costi tile.
// Bumped from 8→9: topInstrumentMovers (the per-instrument price effects behind topMovers) added
// for Patrimonio's verdict and hero footer.
// Bumped from 9→10: expenseStats.currentMonth.expensesScheduled (the month's spending dated
// after the computation, for the projection) added; sparklineData no longer capped at 40
// points, so the «All» period is the whole snapshot history.
// Bumped from 10→11: costDrivers[].name now resolves via getAssetDisplayTicker (alias →
// ticker → name) instead of the raw asset name, so a long fund name isn't truncated mid-word
// in the Costi tile's "Pesano di più" list.
// Bumped from 11→12: topAssets[].name now resolves via getAssetDisplayTicker too, for the same
// reason — it feeds both Panoramica's "Asset principali" and Patrimonio's "Rendimento" tile.
// Bumped from 12→13: topInstrumentMovers[].name now resolves via getAssetDisplayTicker too —
// it feeds the "Mercato:" digest (Patrimonio) and the verdict's named top mover.
// Bumped from 13→14: two payload changes at once. charts.assetClassData[].name carries the
// Italian label for trendFollowing/carry instead of the raw Firestore key (the Composizione and
// Classi tiles print that string verbatim), and expensesScheduled now splits by Italian calendar
// DAY, so a row recorded today counts as spent rather than as scheduled.
// Bumped from 14→15: every G/P figure (metrics.unrealizedGains, estimatedTaxes, netTotal,
// topAssets[].returnPercent, flags.hasCostBasisTracking) now stands against the EUR PMC with
// purchase fees included (lib/utils/costBasisEur.ts), never the native averageCost.
// Bumped from 15→16: monthSales (the current month's sells from the trade ledger, with the
// estimated capital-gains tax) added, so the verdict can name what left the portfolio besides
// the market (lib/utils/periodSales.ts).
// Bumped from 16→17: topExpenseCategories[] / topIncomeCategories[] carry `expenseType`, so a
// row of the Panoramica's category tiles can open its Scheda on Analisi (?focusType&focusCat).
// Bumped from 17→18: monthSales.purchases (the month's buys from the ledger), so a sale reads as a
// rebalancing when the proceeds were put back to work («Nello stesso mese hai comprato …»).
// Bumped from 18→19: marketEffect / topMovers / topInstrumentMovers read the month's traded quotes
// from the ledger (trade price → today), and expenseStats.currentMonth.incomeScheduled lets the
// verdict judge the savings already made.
// Bumped from 19→20: monthSales.estimatedTax is the tax WITHHELD where a sell carries it
// (`withheldTaxEur`, `taxIsWithheld`), and the estimate stands on the gain the broker taxes —
// the price difference, no commission on either side (`taxableGainEur`, lib/utils/saleTax.ts):
// a stored month would keep the old estimate.
// Bumped from 20→21: monthFlows (the pension contributions and the principal repaid per debt),
// so the month's split names them instead of a «+1792 € di altre variazioni» that was the TFR.
// Bumped from 21→22: ownership (the net worth by «Intestatario», lib/utils/assetOwnership.ts), so
// the Panoramica's Intestatari tile reads the day's summary like every other tile.
// Bumped from 22→23: topAssets list a property NET of its mortgage, with `debtNetted` (rankTopAssets),
// and no mortgage row of its own — a stored list would keep the house gross at its old weight.
// Bumped from 23→24: ownership splits an asset by its quotas (`Asset.ownerShares`, lib/utils/assetSlice.ts),
// counts a card in the red against its owner and carries `reassign` — a stored summary would keep
// the whole asset on one person and no declaration.
// Bumped from 24→25: ownership measures every group on the price of carry too (`costValue`,
// `costSharePct`, `costTotal`, `withoutCostBasis` — the Intestatari tile's «Valore | Carico» switch,
// 2026-10-18); a stored summary would offer no switch until its next recompute.
// Bumped from 25→26: every G/P stands on the fee-free PMC, every estimated tax on the fiscal cost
// (`fiscalCostPerUnitEur`), and `monthSales.realizedGain` is fee-free while `estimatedTax` deducts both fees
// (2026-11-12) — a stored summary would mix the two bases.
// Bumped from 26→27: monthSales.realizedGains / realizedLosses (the gains and the losses apart,
// 2026-11-25), so a month that sold at a gain and at a loss names both beside the tax — a stored
// summary would keep the net alone until its next recompute.
// Bumped from 27→28: flags.assetDocCount / instrumentDocCount / instrumentHeldCount / snapshotCount /
// hasExpenses (2026-12-14) — the first steps of a new account are derived from them; a stored summary
// would read unknown until its next recompute.
// Bumped from 28→29: variations.monthly / yearly stand on the live total instead of the month's stored
// snapshot, and monthFlows carries `pending` and `unexplained` (2026-12-16), so the month's split names
// what it called «altre variazioni» — a stored summary would keep the old gap until its next recompute.
// Bumped from 29→30: a split is no market (2026-12-19) — a stored summary would keep the fall it read.
// Bumped from 30→31: expenseStats.incomeAboveZero (2026-12-27), the total «Entrate per categoria» adds up to — a stored
// summary would keep printing the month's net over rows that exceed it.
// Bumped from 31→32: topAssets weigh on what is owned, null for a debt (2026-12-28) — a stored summary would keep the net
// worth as the base.
// Bumped from 32→33: variations.monthly / yearly have no percentage from a snapshot at or below zero, and carry the euro from one
// of 0 € (2027-01-02) — a stored summary would keep «+0,00 €», no year, or a percentage with its sign turned over.
export const DASHBOARD_OVERVIEW_SOURCE_VERSION = 33;
// The materialized summary is stale when invalidated, of another source version, computed on an
// earlier Italian DAY (the payload is the day's: the current/previous month and the month-end
// projection are read from «today»), or older than this. Every mutation of an input already
// invalidates it, so the age is only the safety net for an input no invalidation sees — the same
// 6 h as `performance-cache`. Until 2026-10-03 it was 5 minutes, which made almost every
// opening of the app a full recompute.
export const DASHBOARD_OVERVIEW_SUMMARY_TTL_MS = 6 * 60 * 60 * 1000;
