/**
 * Storico's growth drivers: a period's net-worth change split into what the user SAVED, what the
 * MARKET did, the TAX withheld on the period's sales, the mortgage principal repaid, the pension
 * contributions, and what none of them explains:
 *
 *   netWorthGrowth = netSavings + market − taxes + debtRepaid + pensionContributions + other
 *
 * Why not the old «market = growth − savings»: that residual charged the market with every euro
 * the cashflow does not record. In a month of 2026-09 it read a market LOSS while the portfolio
 * gained: the broker withheld the capital-gains tax on a sale (regime amministrato: no cashflow
 * row), and the month's savings counted instalments still in calendar after the snapshot. So:
 *
 *   - `netSavings` counts only the rows ALREADY happened (Italian calendar day ≤ `today`): the
 *     snapshot that closes a running month is a photo of today, and the savings stand on the same
 *     day (`isItalyDayAfter`, the Tracciamento rule);
 *   - `market` is MEASURED instrument by instrument whenever both snapshots carry `byAsset`: the
 *     held quantity's price move (`attributeSelectedChange`), the ledger's trades from trade price
 *     to the snapshot (`tradeAwarePriceEffect`, shared with the Panoramica; a split is no market), a pension fund's value
 *     change net of the contributions paid in (from `startMonth` on — before it the fund's growth
 *     is not attributable and stays in `other`), real estate GROSS of debt (quantity × price, so a
 *     mortgage instalment never reads as the house appreciating);
 *   - `taxes` is the ESTIMATE on the period's sales from the ledger (`summarizePeriodSales`:
 *     realized gain × the instrument's `taxRate`), a magnitude ≥ 0; an unknown rate counts 0 and
 *     the tax stays inside whichever figure absorbs the rest;
 *   - `debtRepaid` is the fall of the debt between the two snapshots: the loans' outstanding
 *     principal (`byAsset.totalValue` of a `loan` row is MINUS it, types/assets.ts) summed as a
 *     TOTAL — a loan opened in the month is debt that went up, a loan deleted after its payoff
 *     is debt that went to zero — plus, for a property that still carries a legacy debt and for
 *     the snapshots written before 2026-10-10, gross − net value of the property on both sides.
 *     The two parts cross the migration month without a jump: the property's legacy debt falls
 *     to 0 and the new loan's rises by the same figure. The cashflow books the whole instalment
 *     as spending, but its principal stays in the net worth. Its own item, so `netSavings` stays
 *     equal to the Cashflow page's net (owner's decision, 2026-09-19); negative when the debt
 *     went UP;
 *   - `pensionContributions` is what Previdenza records as paid into the funds in the window
 *     (TFR, employer, voluntary: none of them is a cashflow row, the salary is booked net), by the
 *     month the fund's VALUE moved (`valueEffectMonth`), from `startMonth` on like the fund's
 *     market. Real money, recorded — so it has its own name instead of swelling `other` in the
 *     month the statement lands (owner, 2026-09-19);
 *   - `other` is the remainder: a fund's growth before `startMonth` (not attributable),
 *     quantities the ledger does not explain (a correction), cash balances typed by hand on a
 *     different day than the rows (a credit card is debited the month AFTER its rows, so `other`
 *     swings and gives it back), the gap between the estimated and the withheld tax.
 *     `other` is printed in four parts (2026-11-12, the properties since 2026-12-16):
 *     `otherProperties`, `otherPension`, `otherHoldings`, and `otherAccounts`, which is what is
 *     left — so the four add up to `other` by construction. The properties have their own because a
 *     mortgage paid to the seller raises the house with no row, and reading it as an account
 *     balance was false.
 *
 * A pair of snapshots WITHOUT `byAsset` on both sides cannot be measured: its market falls back to
 * the residual net of the tax and of the recorded pension contributions (`growth − savings + taxes −
 * pensionContributions`), its `debtRepaid` and `other` are 0 — the old reading, minus what is
 * named. `isMarketMeasured` says which of the two a figure is.
 *
 * SDK-free and deterministic: `today` is a parameter.
 */

import { fromZonedTime } from 'date-fns-tz';
import { appliedBalanceEffectsOf } from '@/lib/utils/cashSettlement';
import { isCashAccount, isLoanAsset, type Asset, type MonthlySnapshot } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { PensionContribution } from '@/types/pension';
import { getItalyDateIso, getItalyMonth, getItalyYear, ITALY_TIMEZONE } from '@/lib/utils/dateHelpers';
import { isSplit, withSplitFactors, type LedgerTrade } from '@/lib/utils/assetTransactionUtils';
import { attributeSelectedChange } from '@/lib/utils/snapshotAssetBreakdown';
import { debtRepaymentsBetween, isLoanRowOf, pensionPaidInAcross, pensionPaidInBetween, tradeAwarePriceEffect, tradeMoneyIn, type PositionValue } from '@/lib/utils/marketEffect';
import { summarizePeriodSales } from '@/lib/utils/periodSales';

export interface GrowthDrivers {
  netWorthGrowth: number;
  /** Income + spending (negative) of the cashflow rows already happened, transfers excluded. */
  netSavings: number;
  market: number;
  /** Estimated tax on the period's sales, as a magnitude (≥ 0). */
  taxes: number;
  /** Principal repaid on real-estate debt (gross − net value fell); 0 where not measurable. */
  debtRepaid: number;
  /** Paid into the pension funds in the window, as recorded in Previdenza (not in the cashflow). */
  pensionContributions: number;
  /** netWorthGrowth − netSavings − market + taxes − debtRepaid − pensionContributions. */
  other: number;
  /** The part of `other` in the pension funds: their value change that is neither measured market nor a recorded contribution. */
  otherPension: number;
  /** The part of `other` in the instruments held today (not accounts, funds or loans): value change that neither price nor recorded trades explain. */
  otherHoldings: number;
  /** The part of `other` in the properties held today: their gross change beyond their revaluation and the transfers that landed on them. */
  otherProperties: number;
  /** The rest of `other`: account balances against rows and trades, the tax gap, assets deleted since. `other` minus the three parts above. */
  otherAccounts: number;
  /** True when every pair of snapshots in the period was measured instrument by instrument. */
  isMarketMeasured: boolean;
}

export interface GrowthDriverContext {
  expenses: Expense[];
  transactions: AssetTransaction[];
  /** Today's assets: they say which ids are real estate or pension funds, and carry `taxRate`. */
  assets: Asset[];
  pension: { contributions: PensionContribution[]; startMonth: string | null };
  /** Rows dated after this Italian calendar day are in calendar, not savings. */
  today: Date;
}

export interface MonthlyGrowthDrivers extends GrowthDrivers {
  year: number;
  month: number;
}

export interface YearlyGrowthDrivers extends GrowthDrivers {
  year: string;
  /** Growth over the baseline's value, in percent; `null` without a positive baseline. */
  growthPct: number | null;
  /** The snapshot the year is measured FROM (the previous year's last snapshot, or the year's first). */
  baseline: { year: number; month: number };
  /** The last snapshot of the year — where the window closes. */
  latest: { year: number; month: number };
}

type SnapshotRow = MonthlySnapshot['byAsset'][number];

const monthIndexOf = (year: number, month: number) => year * 12 + (month - 1);
const monthKeyOfIndex = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

/** The first and last instant of an inclusive range of month indexes, in Italian time. */
function italyRangeOf(fromIndex: number, toIndex: number): { start: Date; end: Date } {
  const endNext = toIndex + 1;
  return {
    start: fromZonedTime(`${monthKeyOfIndex(fromIndex)}-01T00:00:00.000`, ITALY_TIMEZONE),
    end: new Date(fromZonedTime(`${monthKeyOfIndex(endNext)}-01T00:00:00.000`, ITALY_TIMEZONE).getTime() - 1),
  };
}

const held = (row: SnapshotRow | undefined): PositionValue | undefined => (row && row.quantity > 0 ? row : undefined);

/**
 * Measures pairs of snapshots over one context. The expenses and the trades are indexed ONCE by
 * Italian month, so a page measuring every month of the history does not rescan them per pair.
 */
export function createGrowthDriverMeter(context: GrowthDriverContext) {
  const todayIso = getItalyDateIso(context.today);
  const realEstateIds = new Set(context.assets.filter((a) => a.type === 'realestate').map((a) => a.id));
  const savingsByMonth = new Map<number, { total: number; hasRows: boolean }>();
  /** The transfers' net effect on the properties, by month: a deposit is an account's money, not a change nobody explains. */
  const propertyTransfersByMonth = new Map<number, number>();
  for (const expense of context.expenses) {
    // A row after today is in calendar, not yet saved or spent.
    if (getItalyDateIso(expense.date) > todayIso) continue;
    const index = monthIndexOf(getItalyYear(expense.date), getItalyMonth(expense.date));
    if (expense.type === 'transfer') {
      // Net-zero: never savings.
      for (const { assetId, delta } of appliedBalanceEffectsOf(expense)) {
        if (realEstateIds.has(assetId)) propertyTransfersByMonth.set(index, (propertyTransfersByMonth.get(index) ?? 0) + delta);
      }
      continue;
    }
    const entry = savingsByMonth.get(index) ?? { total: 0, hasRows: false };
    // Income is stored positive, every other type negative.
    entry.total += expense.amount;
    entry.hasRows = true;
    savingsByMonth.set(index, entry);
  }

  const tradesByMonth = new Map<number, LedgerTrade[]>();
  for (const trade of withSplitFactors(context.transactions)) {
    const index = monthIndexOf(getItalyYear(trade.date), getItalyMonth(trade.date));
    const list = tradesByMonth.get(index) ?? [];
    list.push(trade);
    tradesByMonth.set(index, list);
  }

  /** The trades between two snapshots; and the splits of the month before, which its snapshot may not hold (`tradeAwarePriceEffect`). */
  function tradesBetween(fromIndex: number, toIndex: number): LedgerTrade[] {
    const trades: LedgerTrade[] = (tradesByMonth.get(fromIndex - 1) ?? []).filter(isSplit).map((trade) => ({ ...trade, isCarried: true }));
    for (let index = fromIndex; index <= toIndex; index++) trades.push(...(tradesByMonth.get(index) ?? []));
    return trades;
  }

  const pensionFundIds = new Set(context.assets.filter((a) => a.type === 'pensionFund').map((a) => a.id));
  // A loan's value is minus its principal; one deleted since (repaid in full, then removed) is
  // still read by its negative `totalValue` in the snapshots, which is why the set is not enough.
  const loans = context.assets.filter(isLoanAsset);
  const isLoanRow = isLoanRowOf(new Set(loans.map((a) => a.id)), realEstateIds);
  // Instruments: what is held today and is neither an account, a fund, a loan nor a property.
  const instrumentIds = new Set(
    context.assets.filter((a) => !isCashAccount(a) && !isLoanAsset(a) && a.type !== 'pensionFund' && a.type !== 'realestate').map((a) => a.id)
  );
  // A property is measured GROSS of its debt: the snapshot's `price` is the property value.
  const grossRows = (rows: SnapshotRow[]) => rows.map((row) => (realEstateIds.has(row.assetId) ? { ...row, totalValue: row.quantity * row.price } : row));

  /** Whether any cashflow row already happened in the month range (the Driver skips a year without). */
  function hasCashflowBetween(fromIndex: number, toIndex: number): boolean {
    for (let index = fromIndex; index <= toIndex; index++) if (savingsByMonth.get(index)?.hasRows) return true;
    return false;
  }

  /**
   * The debt at `previous` minus the debt at `current`, summed over every debt — the rule the
   * Panoramica lists by name (`debtRepaymentsBetween`, lib/utils/marketEffect.ts).
   */
  function debtRepaidBetween(previous: MonthlySnapshot, current: MonthlySnapshot): number {
    return debtRepaymentsBetween(previous.byAsset, current.byAsset, loans, realEstateIds).reduce((sum, debt) => sum + debt.repaid, 0);
  }

  /** The market, and the share of it each asset contributed — the split of `other` reads the SAME figures the market summed. */
  function measuredMarket(previous: MonthlySnapshot, current: MonthlySnapshot, trades: AssetTransaction[]): { market: number; byAsset: Map<string, number> } {
    const previousRows = grossRows(previous.byAsset);
    const currentRows = grossRows(current.byAsset);
    const previousById = new Map(previousRows.map((row) => [row.assetId, row]));
    const currentById = new Map(currentRows.map((row) => [row.assetId, row]));
    const tradesByAsset = new Map<string, AssetTransaction[]>();
    for (const trade of trades) tradesByAsset.set(trade.assetId, [...(tradesByAsset.get(trade.assetId) ?? []), trade]);

    const previousKey = monthKeyOfIndex(monthIndexOf(previous.year, previous.month));
    const currentKey = monthKeyOfIndex(monthIndexOf(current.year, current.month));
    const { startMonth, contributions } = context.pension;
    const pensionTrackable = startMonth !== null && startMonth <= previousKey;

    let market = 0;
    const byAsset = new Map<string, number>();
    for (const assetId of new Set([...previousById.keys(), ...currentById.keys()])) {
      const previousRow = previousById.get(assetId);
      const currentRow = currentById.get(assetId);
      // A loan has no market: its principal moves by repayment (`debtRepaid`), never by a price.
      if ((previousRow && isLoanRow(previousRow)) || (currentRow && isLoanRow(currentRow))) continue;
      const before = held(previousRow);
      const after = held(currentRow);
      if (pensionFundIds.has(assetId)) {
        // Before the contributions are complete the fund's growth is not attributable: `other`.
        if (pensionTrackable && before && after) {
          const effect = after.totalValue - before.totalValue - pensionPaidInBetween(contributions, assetId, previousKey, currentKey);
          market += effect;
          byAsset.set(assetId, effect);
        }
        continue;
      }
      const assetTrades = realEstateIds.has(assetId) ? undefined : tradesByAsset.get(assetId);
      const fromLedger = assetTrades ? tradeAwarePriceEffect(before, after, assetTrades) : null;
      const effect = fromLedger ?? attributeSelectedChange(previousRows, currentRows, new Set([assetId])).priceEffect;
      market += effect;
      byAsset.set(assetId, effect);
    }
    return { market, byAsset };
  }

  /**
   * The three named parts of `other`; the fourth (`otherAccounts`) is what is left, so the identity
   * cannot break. A fund counts its whole change net of its measured market and of the recorded
   * contributions; an instrument its change net of its market and of the money the trades moved; a
   * property its GROSS change net of its revaluation and of the transfers that landed on it.
   */
  function splitOther(
    previous: MonthlySnapshot,
    current: MonthlySnapshot,
    trades: AssetTransaction[],
    marketByAsset: Map<string, number>,
    pensionContributions: number,
    propertyTransfers: number
  ): { otherPension: number; otherHoldings: number; otherProperties: number } {
    const previousById = new Map(grossRows(previous.byAsset).map((row) => [row.assetId, row]));
    const currentById = new Map(grossRows(current.byAsset).map((row) => [row.assetId, row]));
    let pensionChange = 0;
    let pensionMarket = 0;
    let otherHoldings = 0;
    let otherProperties = 0 - propertyTransfers;
    for (const assetId of new Set([...previousById.keys(), ...currentById.keys()])) {
      const change = (currentById.get(assetId)?.totalValue ?? 0) - (previousById.get(assetId)?.totalValue ?? 0);
      if (pensionFundIds.has(assetId)) {
        pensionChange += change;
        pensionMarket += marketByAsset.get(assetId) ?? 0;
        continue;
      }
      if (realEstateIds.has(assetId)) {
        otherProperties += change - (marketByAsset.get(assetId) ?? 0);
        continue;
      }
      // Only an instrument that exists today has a type to read: accounts, loans and deleted assets stay in the rest.
      if (!instrumentIds.has(assetId)) continue;
      otherHoldings += change - (marketByAsset.get(assetId) ?? 0) - tradeMoneyIn(trades.filter((t) => t.assetId === assetId));
    }
    return { otherPension: pensionChange - pensionMarket - pensionContributions, otherHoldings, otherProperties };
  }

  /** The drivers between two snapshots, over the months after `previous` through `current`. */
  function measure(previous: MonthlySnapshot, current: MonthlySnapshot): GrowthDrivers {
    const fromIndex = monthIndexOf(previous.year, previous.month) + 1;
    const toIndex = monthIndexOf(current.year, current.month);
    let netSavings = 0;
    let propertyTransfers = 0;
    const trades = tradesBetween(fromIndex, toIndex);
    for (let index = fromIndex; index <= toIndex; index++) {
      netSavings += savingsByMonth.get(index)?.total ?? 0;
      propertyTransfers += propertyTransfersByMonth.get(index) ?? 0;
    }
    const sales = trades.some((t) => t.type === 'sell') ? summarizePeriodSales(context.assets, context.transactions, italyRangeOf(fromIndex, toIndex)) : null;
    const taxes = Math.max(sales?.estimatedTax ?? 0, 0);

    const netWorthGrowth = current.totalNetWorth - previous.totalNetWorth;
    const isMarketMeasured = (previous.byAsset?.length ?? 0) > 0 && (current.byAsset?.length ?? 0) > 0;
    const previousKey = monthKeyOfIndex(fromIndex - 1);
    const currentKey = monthKeyOfIndex(toIndex);
    // Named only once the contributions are complete (the Panoramica's rule): before `startMonth`
    // the fund's growth is not attributable, and naming half of it would push the other half negative.
    const pensionContributions = pensionPaidInAcross(context.pension.contributions, pensionFundIds, context.pension.startMonth, previousKey, currentKey);
    const measured = isMarketMeasured ? measuredMarket(previous, current, trades) : null;
    const market = measured ? measured.market : netWorthGrowth - netSavings + taxes - pensionContributions;
    const debtRepaid = isMarketMeasured ? debtRepaidBetween(previous, current) : 0;
    const other = netWorthGrowth - netSavings - market + taxes - debtRepaid - pensionContributions;
    const split = measured ? splitOther(previous, current, trades, measured.byAsset, pensionContributions, propertyTransfers) : { otherPension: 0, otherHoldings: 0, otherProperties: 0 };
    const otherAccounts = other - split.otherPension - split.otherHoldings - split.otherProperties;
    return { netWorthGrowth, netSavings, market, taxes, debtRepaid, pensionContributions, other, ...split, otherAccounts, isMarketMeasured };
  }

  /**
   * The market each asset contributed between two snapshots — the very figures `measure` summed — or null
   * when the pair is not measured instrument by instrument (the month's jolts name what moved).
   */
  function marketByAsset(previous: MonthlySnapshot, current: MonthlySnapshot): ReadonlyMap<string, number> | null {
    if ((previous.byAsset?.length ?? 0) === 0 || (current.byAsset?.length ?? 0) === 0) return null;
    const trades = tradesBetween(monthIndexOf(previous.year, previous.month) + 1, monthIndexOf(current.year, current.month));
    return measuredMarket(previous, current, trades).byAsset;
  }

  return { measure, hasCashflowBetween, marketByAsset };
}

/** Σ of periods; measured only when every part was. */
export function sumGrowthDrivers(rows: GrowthDrivers[]): GrowthDrivers | null {
  if (rows.length === 0) return null;
  return rows.reduce((sum, row) => ({
    netWorthGrowth: sum.netWorthGrowth + row.netWorthGrowth,
    netSavings: sum.netSavings + row.netSavings,
    market: sum.market + row.market,
    taxes: sum.taxes + row.taxes,
    debtRepaid: sum.debtRepaid + row.debtRepaid,
    pensionContributions: sum.pensionContributions + row.pensionContributions,
    other: sum.other + row.other,
    otherPension: sum.otherPension + row.otherPension,
    otherHoldings: sum.otherHoldings + row.otherHoldings,
    otherProperties: sum.otherProperties + row.otherProperties,
    otherAccounts: sum.otherAccounts + row.otherAccounts,
    isMarketMeasured: sum.isMarketMeasured && row.isMarketMeasured,
  }));
}

const sortSnapshots = (snapshots: MonthlySnapshot[]) => [...snapshots].sort((a, b) => monthIndexOf(a.year, a.month) - monthIndexOf(b.year, b.month));

/**
 * One row per snapshot whose previous CALENDAR month also has one — a gap is not a month.
 * Chronological.
 */
export function buildMonthlyGrowthDrivers(snapshots: MonthlySnapshot[], context: GrowthDriverContext): MonthlyGrowthDrivers[] {
  const meter = createGrowthDriverMeter(context);
  const ordered = sortSnapshots(snapshots);
  const rows: MonthlyGrowthDrivers[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1];
    const current = ordered[i];
    if (monthIndexOf(current.year, current.month) - monthIndexOf(previous.year, previous.month) !== 1) continue;
    rows.push({ year: current.year, month: current.month, ...meter.measure(previous, current) });
  }
  return rows;
}

/**
 * One row per year, chronological: from the baseline (the previous year's last snapshot, normally
 * December; the year's own first when there is none) to the year's last snapshot, summed over
 * every consecutive pair of snapshots in between — so a year and its months add up by
 * construction. A year with no cashflow row already happened in its window is skipped: without a
 * recorded savings figure the split would silently read «all market».
 */
export function buildYearlyGrowthDrivers(snapshots: MonthlySnapshot[], context: GrowthDriverContext): YearlyGrowthDrivers[] {
  const meter = createGrowthDriverMeter(context);
  const ordered = sortSnapshots(snapshots);
  const years = [...new Set(ordered.map((s) => s.year))];
  const rows: YearlyGrowthDrivers[] = [];

  for (const year of years) {
    const inYear = ordered.filter((s) => s.year === year);
    const latest = inYear[inYear.length - 1];
    const baseline = ordered.filter((s) => s.year === year - 1).at(-1) ?? inYear[0];
    const baselineIndex = monthIndexOf(baseline.year, baseline.month);
    const latestIndex = monthIndexOf(latest.year, latest.month);
    if (!meter.hasCashflowBetween(baselineIndex + 1, latestIndex)) continue;

    const chain = ordered.filter((s) => {
      const index = monthIndexOf(s.year, s.month);
      return index >= baselineIndex && index <= latestIndex;
    });
    const pairs: GrowthDrivers[] = [];
    for (let i = 1; i < chain.length; i++) pairs.push(meter.measure(chain[i - 1], chain[i]));
    const total = sumGrowthDrivers(pairs);
    if (!total) continue;

    rows.push({
      ...total,
      year: String(year),
      growthPct: baseline.totalNetWorth > 0 ? (total.netWorthGrowth / baseline.totalNetWorth) * 100 : null,
      baseline: { year: baseline.year, month: baseline.month },
      latest: { year: latest.year, month: latest.month },
    });
  }
  return rows;
}
