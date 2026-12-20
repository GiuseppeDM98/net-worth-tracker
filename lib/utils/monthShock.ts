/**
 * The jolts of one closed month («scossoni»): five named events measured by code, each on a base of
 * its own. No model and no Firestore here: the caller gathers the input, the surfaces print the
 * sentences of `monthNoteNarrative.ts`. The rule in words: doc/guide/nota-ai.md.
 *
 * The identity the unexplained part rests on (`MonthShockParts`):
 *   Δ = savings + market − taxes + pension + debtPrincipal + properties + unexplained
 * where the Driver's `debtRepaid + other` is split into the principal the month's instalments repaid
 * (rows), the properties' moves beyond their transfers (snapshots + rows) and what is left. The
 * Driver's own `other` is not the unexplained part: a loan closed with the price of a sale has no
 * row, and reads `+debtRepaid` there against an equal and opposite `other`.
 */

import { isLoanAsset, type Asset, type MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import { EXPENSE_TYPE_LABELS, type Expense } from '@/types/expenses';
import type { GrowthDrivers } from '@/lib/utils/growthDrivers';
import { requiresManualPricing } from '@/lib/utils/assetPricing';
import { appliedBalanceEffectsOf } from '@/lib/utils/cashSettlement';
import { roundToCents } from '@/lib/utils/cents';
import { getItalyMonth, getItalyYear, toDate } from '@/lib/utils/dateHelpers';
import { getCategoryKey, getCategoryName, resolveDisplayLabels, sideAmount } from '@/lib/utils/expenseGrouping';
import { isLoanRowOf, tradeMoneyIn } from '@/lib/utils/marketEffect';
import { median } from '@/lib/utils/median';
import { appliedDebtRepaymentOf } from '@/lib/utils/mortgageRepayment';
import { readScheduledEffects } from '@/lib/utils/scheduledAssetEffects';

export const SHOCK_MARKET_MIN_SHARE = 0.07;
export const SHOCK_MARKET_MIN_EUR = 1000;
export const SHOCK_FLOW_MIN_EUR = 5000;
export const SHOCK_FLOW_MIN_MULTIPLE = 2;
/** The share of the previous net worth both euro floors rise to. */
export const SHOCK_FLOOR_NET_WORTH_SHARE = 0.01;
export const SHOCK_PROPERTY_MIN_EUR = 5000;
export const SHOCK_PROPERTY_MIN_SHARE = 0.05;
/** A loan that grew by at least this share of its house's rise paid for it; by less, its debt was corrected. */
export const SHOCK_LOAN_FINANCED_SHARE = 0.5;
export const SHOCK_UNEXPLAINED_MIN_SHARE = 0.05;
export const SHOCK_HISTORY_MONTHS = 12;
export const SHOCK_MIN_HISTORY_MONTHS = 3;
/** A named part (an instrument, a category) is printed only when it is at least this share of its jolt. */
export const SHOCK_DETAIL_MIN_SHARE = 0.25;
export const SHOCK_MAX_PER_MONTH = 3;

export type MonthShockKind = 'market' | 'spending' | 'income' | 'property' | 'unexplained';

/** A named part of a jolt: an instrument and its market, a category and its total. */
export interface MonthShockDetail {
  label: string;
  amount: number;
}

export interface MarketShock {
  kind: 'market';
  /** Signed euros the market-priced instruments gained or lost. */
  amount: number;
  /** Their value at the previous month's end, plus the new money put into them in the month. */
  base: number;
  /** `amount / base`, signed. */
  share: number;
  movers: MonthShockDetail[];
}

export interface FlowShock {
  kind: 'spending' | 'income';
  /** The month's total, positive. */
  total: number;
  /** The median month of the history. */
  typical: number;
  /** `total − typical`, positive. */
  amount: number;
  rows: MonthShockDetail[];
}

export interface PropertyShock {
  kind: 'property';
  assetId: string;
  name: string;
  event: 'sold' | 'revalued';
  /** Signed euros above (+) or below (−) the registered value. */
  amount: number;
  registered: number;
  /** `registered + amount` for a sale; null for a revaluation. */
  salePrice: number | null;
}

export interface UnexplainedShock {
  kind: 'unexplained';
  amount: number;
  /** The largest of the three places the unexplained part sits in. */
  where: 'accounts' | 'holdings' | 'pension';
}

export type MonthShock = MarketShock | FlowShock | PropertyShock | UnexplainedShock;

/**
 * The month's change, part by part: the seven add up to `delta` (taxes are subtracted). `market` is the
 * Driver's but for a property revalued through its price, which is among the `properties`. `savings` and `debtPrincipal`
 * stand on the PHOTOS: a row typed after the photo of its month counts in the month whose photo holds it.
 */
export interface MonthShockParts {
  savings: number;
  market: number;
  taxes: number;
  pension: number;
  debtPrincipal: number;
  properties: number;
  unexplained: number;
}

export interface MonthShockInput {
  year: number;
  month: number;
  previous: MonthlySnapshot;
  current: MonthlySnapshot;
  /** `meter.measure(previous, current)`. */
  drivers: GrowthDrivers;
  /** `meter.marketByAsset(previous, current)`. */
  marketByAsset: ReadonlyMap<string, number> | null;
  /** Today's assets: they classify the snapshots' rows. */
  assets: readonly Asset[];
  /** Every cashflow row from twelve months before the month to its end, transfers included. */
  expenses: readonly Expense[];
  /** The trade ledger, as the meter read it: the month's purchases and late rows. */
  transactions: readonly AssetTransaction[];
  cashflowHistoryStartYear: number | undefined;
}

export type MonthShockSkip = 'no-base' | 'dummy' | 'gap';

export interface MonthShockResult {
  year: number;
  month: number;
  /** Why the month was not read at all; null when it was. */
  skipped: MonthShockSkip | null;
  netWorth: { start: number; end: number; delta: number };
  /** Largest first, at most `SHOCK_MAX_PER_MONTH`; empty for an ordinary month. */
  shocks: MonthShock[];
  parts: MonthShockParts;
}

type SnapshotRow = MonthlySnapshot['byAsset'][number];
interface MonthTotals {
  spending: number;
  income: number;
  /** The month holds a `fixed` or `variable` row: the spending history starts at the first such month. */
  hasSpending: boolean;
  /** The month holds an `income` row: the income history starts at the first such month. */
  hasIncome: boolean;
}
type FlowKind = FlowShock['kind'];
const EMPTY_MONTH: MonthTotals = { spending: 0, income: 0, hasSpending: false, hasIncome: false };

const monthIndexOf = (year: number, month: number) => year * 12 + (month - 1);
const indexOfRow = (row: Pick<Expense, 'date'>) => monthIndexOf(getItalyYear(row.date), getItalyMonth(row.date));
const grossOf = (row: SnapshotRow | undefined) => (row ? row.quantity * row.price : 0);
const rowsById = (rows: readonly SnapshotRow[]) => new Map(rows.map((row) => [row.assetId, row]));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** A euro threshold is compared in cents, as the amount it judges: 0.07 × 20.000 is 1400.0000000000002. */
const reaches = (amount: number, thresholdEur: number) => Math.abs(amount) >= roundToCents(thresholdEur);

/** The flow a row belongs to; null for an instalment, a payoff and a transfer. */
function flowOf(row: Pick<Expense, 'type'>): FlowKind | null {
  if (row.type === 'fixed' || row.type === 'variable') return 'spending';
  return row.type === 'income' ? 'income' : null;
}

function totalsByMonth(expenses: readonly Expense[]): Map<number, MonthTotals> {
  const totals = new Map<number, MonthTotals>();
  for (const row of expenses) {
    const flow = flowOf(row);
    if (!flow) continue;
    const index = indexOfRow(row);
    const entry = totals.get(index) ?? { ...EMPTY_MONTH };
    entry[flow] += sideAmount(row);
    entry[flow === 'spending' ? 'hasSpending' : 'hasIncome'] = true;
    totals.set(index, entry);
  }
  return totals;
}

/**
 * The twelve months before `index`, from the first that holds a row of the flow's own kind (as
 * `buildSpendingReview` does: a month of income alone is no month of spending at zero); months before
 * the floor year are out.
 */
function historyOf(totals: ReadonlyMap<number, MonthTotals>, index: number, floorYear: number | undefined, kind: FlowKind): number[] {
  const months: MonthTotals[] = [];
  for (let i = index - SHOCK_HISTORY_MONTHS; i < index; i++) {
    if (floorYear !== undefined && Math.floor(i / 12) < floorYear) continue;
    months.push(totals.get(i) ?? EMPTY_MONTH);
  }
  const first = months.findIndex((entry) => (kind === 'spending' ? entry.hasSpending : entry.hasIncome));
  return first === -1 ? [] : months.slice(first).map((entry) => entry[kind]);
}

/**
 * Each category by what its rows bring to the side (`sideAmount`: an income below zero lowers its
 * category), keyed by id and labelled by name: two categories called alike stay two.
 */
function topCategories(rows: readonly Expense[], jolt: number): MonthShockDetail[] {
  const byCategory = new Map<string, { name: string; qualifier: string; amount: number }>();
  for (const row of rows) {
    const key = getCategoryKey(row);
    const entry = byCategory.get(key) ?? { name: getCategoryName(row), qualifier: EXPENSE_TYPE_LABELS[row.type], amount: 0 };
    entry.amount += sideAmount(row);
    byCategory.set(key, entry);
  }
  const top = [...byCategory.entries()]
    .map(([key, entry]) => ({ key, ...entry, amount: roundToCents(entry.amount) }))
    .filter((entry) => entry.amount >= SHOCK_DETAIL_MIN_SHARE * jolt)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
  const labels = resolveDisplayLabels(top);
  return top.map(({ key, name, amount }) => ({ label: labels.get(key) ?? name, amount }));
}

function detectFlowShock(kind: FlowKind, rows: readonly Expense[], history: readonly number[], floorEur: number): FlowShock | null {
  if (history.length < SHOCK_MIN_HISTORY_MONTHS) return null;
  const total = roundToCents(sum(rows.map(sideAmount)));
  const typical = roundToCents(median(history));
  const amount = roundToCents(total - typical);
  if (amount < roundToCents(floorEur) || total < SHOCK_FLOW_MIN_MULTIPLE * typical) return null;
  return { kind, total, typical, amount, rows: topCategories(rows, amount) };
}

/** The most new money the month's trades held at once: a sale that pays for a purchase brings none. */
function newMoneyOf(trades: readonly AssetTransaction[]): number {
  const ordered = [...trades].sort((a, b) => a.date.getTime() - b.date.getTime() || (a.type === 'sell' ? -1 : 0) - (b.type === 'sell' ? -1 : 0));
  let held = 0;
  let peak = 0;
  for (const trade of ordered) {
    held += tradeMoneyIn([trade]);
    peak = Math.max(peak, held);
  }
  return peak;
}

/**
 * The base is what the instruments were worth plus the NEW money of the month: on last month's value
 * alone, a first large purchase that falls by 4% reads as −44%. A month with a trade its photo does
 * not hold is not read: the meter counts units that are not there.
 */
function detectMarketShock(input: MonthShockInput, monthTrades: readonly AssetTransaction[], floorEur: number): MarketShock | null {
  const { marketByAsset } = input;
  if (!marketByAsset) return null;
  const priced = new Set(input.assets.filter((asset) => !requiresManualPricing(asset)).map((asset) => asset.id));
  const names = new Map([...input.previous.byAsset, ...input.current.byAsset].map((row) => [row.assetId, row.name]));
  const effects = [...marketByAsset].filter(([assetId]) => priced.has(assetId));
  const amount = roundToCents(sum(effects.map(([, effect]) => effect)));
  const held = sum(input.previous.byAsset.filter((row) => priced.has(row.assetId) && row.quantity > 0).map((row) => row.totalValue));
  const base = roundToCents(held + newMoneyOf(monthTrades.filter((trade) => priced.has(trade.assetId))));
  if (base <= 0 || !reaches(amount, SHOCK_MARKET_MIN_SHARE * base) || !reaches(amount, floorEur)) return null;
  const movers = effects
    .map(([assetId, effect]) => ({ label: names.get(assetId) ?? assetId, amount: roundToCents(effect) }))
    .filter((mover) => Math.sign(mover.amount) === Math.sign(amount) && Math.abs(mover.amount) >= SHOCK_DETAIL_MIN_SHARE * Math.abs(amount))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 2);
  return { kind: 'market', amount, base, share: amount / base, movers };
}

interface PropertyMeasure {
  assetId: string;
  name: string;
  /** The property's move beyond its transfers. */
  move: number;
  /** The part of `move` the Driver counts as market: a property revalued through its price. */
  market: number;
  registered: number;
  sold: boolean;
  /** The larger of the two month-end values: what the 5% is taken of. */
  scale: number;
}

/**
 * Each property's move beyond the transfers into and out of it. Two measures:
 *   - SOLD (its value went to zero and a transfer of the month gave its price): the EQUITY — the debt that
 *     financed it falls with the house, closed out of the price with no row;
 *   - otherwise the GROSS value alone. A debt corrected by hand is not the house being revalued
 *     (owner, 2026-12-19): it stays in the unexplained part.
 *
 * `blocked` = the month cannot be read for properties at all: a legacy debt on a property, an effect
 * still waiting, a transfer on a property changed after the photo that held it, a loan row with no
 * asset today, a row of the previous snapshot worth something whose asset is gone (its type is
 * unknown). Then neither a property jolt nor an unexplained one is told.
 */
function measureProperties(input: MonthShockInput, index: number, monthEndIso: string, gaps: PhotoGaps, heldRows: readonly Expense[], repayments: readonly { assetId: string; principal: number }[]): { blocked: boolean; measures: PropertyMeasure[] } {
  const { marketByAsset } = input;
  // Not measured instrument by instrument: the Driver's market is the residual and holds these moves already.
  if (!marketByAsset) return { blocked: false, measures: [] };
  const properties = input.assets.filter((asset) => asset.type === 'realestate');
  const loans = input.assets.filter(isLoanAsset);
  const loanIds = new Set(loans.map((loan) => loan.id));
  const assetIds = new Set(input.assets.map((asset) => asset.id));
  const propertyIds = new Set(properties.map((property) => property.id));
  const isLoanRow = isLoanRowOf(loanIds, propertyIds);
  const blocked =
    gaps.unclear.some((row) => row.type === 'transfer' && appliedBalanceEffectsOf(row).some((effect) => propertyIds.has(effect.assetId))) ||
    properties.some((property) => (property.outstandingDebt ?? 0) > 0) ||
    properties.some((property) => readScheduledEffects(property.scheduledEffects).some((effect) => effect.dateIso <= monthEndIso)) ||
    [...input.previous.byAsset, ...input.current.byAsset].some((row) => isLoanRow(row) && !loanIds.has(row.assetId)) ||
    input.previous.byAsset.some((row) => row.totalValue !== 0 && !assetIds.has(row.assetId));
  if (blocked) return { blocked, measures: [] };

  const previousById = rowsById(input.previous.byAsset);
  const currentById = rowsById(input.current.byAsset);
  const debtOf = (rows: ReadonlyMap<string, SnapshotRow>, loanId: string) => -(rows.get(loanId)?.totalValue ?? 0);
  const byDate = (rows: readonly Expense[]) => rows.filter((row) => row.type === 'transfer').sort((a, b) => toDate(a.date).getTime() - toDate(b.date).getTime());
  const monthTransfers = byDate(heldRows);
  const earlierTransfers = byDate(input.expenses.filter((row) => indexOfRow(row) < index && !heldRows.includes(row) && toDate(row.createdAt).getTime() <= toDate(input.current.createdAt).getTime()));
  /** What the rows moved on an asset: a transfer still waiting for its date has moved nothing. */
  const movedOn = (rows: readonly Expense[], assetId: string) => rows.flatMap(appliedBalanceEffectsOf).filter((effect) => effect.assetId === assetId).map((effect) => effect.delta);
  /**
   * The deposits a buyer left, one given back no longer counting, and what was paid INTO the property
   * beyond them: works, which are its value and not a return.
   */
  const depositsOf = (deltas: readonly number[], start = 0) =>
    deltas.reduce(({ kept, paidIn }, delta) => ({ kept: Math.max(0, kept - delta), paidIn: paidIn + Math.max(0, delta - kept) }), { kept: start, paidIn: 0 });

  const measures: PropertyMeasure[] = [];
  for (const property of properties) {
    const grossPrevious = grossOf(previousById.get(property.id));
    const grossCurrent = grossOf(currentById.get(property.id));
    // A property that was not there a month ago was bought or typed in: not a revaluation.
    if (grossPrevious === 0) continue;
    const financing = loans.filter((loan) => loan.financedAssetId === property.id);
    const sold = grossCurrent === 0;
    const moved = movedOn(monthTransfers, property.id);
    // Zeroed with no transfer out in the month: the rows give no sale price, not even after a deposit
    // received earlier. Not measured: its move stays in `unexplained`.
    if (sold && !moved.some((delta) => delta < 0)) continue;
    let move = grossCurrent - grossPrevious - sum(moved);
    // The month a loan financing it was born, or gave more: the principal reached the house with no row.
    const isBorn = financing.some((loan) => debtOf(previousById, loan.id) <= 0 && debtOf(currentById, loan.id) > 0);
    const grown = sum(financing.map((loan) => Math.max(0, debtOf(currentById, loan.id) - debtOf(previousById, loan.id))));
    if (isBorn || (grown > 0 && move > 0 && grown >= SHOCK_LOAN_FINANCED_SHARE * move)) continue;

    if (sold) {
      const financingIds = new Set(financing.map((loan) => loan.id));
      const debtClosed = sum(financing.map((loan) => debtOf(previousById, loan.id) - debtOf(currentById, loan.id)));
      const repaidByRows = sum(repayments.filter((repayment) => financingIds.has(repayment.assetId)).map((repayment) => repayment.principal));
      move += debtClosed - repaidByRows;
    }
    const deposits = sold ? depositsOf(movedOn(earlierTransfers, property.id)).kept : 0;
    const paidIn = sold ? depositsOf(moved, deposits).paidIn : 0;
    measures.push({
      assetId: property.id, name: property.name, sold,
      move: roundToCents(move),
      market: marketByAsset.get(property.id) ?? 0,
      registered: roundToCents(grossPrevious + deposits + paidIn),
      scale: Math.max(grossPrevious, grossCurrent),
    });
  }
  return { blocked, measures };
}

interface PhotoGaps {
  /** Dated in the month, typed after its photo: the photo does not hold them. */
  missing: Expense[];
  /** Dated before the month, typed after the previous photo: this month's photo is the first to hold them. */
  carried: Expense[];
  /** Changed after the photo that held them: by how much is not known. */
  unclear: Expense[];
}

/**
 * The rows the photos do not hold as their date says: a deed of the 30th typed on the 2nd moves the
 * accounts and the house in the NEXT month's photo.
 */
function gapsOf(input: MonthShockInput, index: number): PhotoGaps {
  const gaps: PhotoGaps = { missing: [], carried: [], unclear: [] };
  const previousPhoto = toDate(input.previous.createdAt).getTime();
  const currentPhoto = toDate(input.current.createdAt).getTime();
  for (const row of input.expenses) {
    const rowIndex = indexOfRow(row);
    if (rowIndex > index) continue;
    const typed = toDate(row.createdAt).getTime();
    const changed = toDate(row.updatedAt).getTime();
    if (rowIndex < index && typed > currentPhoto) continue; // In neither photo.
    if (rowIndex === index) {
      if (typed > currentPhoto) gaps.missing.push(row);
      else if (changed > currentPhoto) gaps.unclear.push(row);
    } else if (typed > previousPhoto) gaps.carried.push(row);
    else if (changed > previousPhoto && changed <= currentPhoto) gaps.unclear.push(row);
  }
  return gaps;
}

/** Where to look: the accounts, the loans and the properties are one place, what neither the funds nor the instruments hold. */
function whereOf(unexplained: number, pension: number, holdings: number): UnexplainedShock['where'] {
  const places: [UnexplainedShock['where'], number][] = [
    ['accounts', unexplained - pension - holdings],
    ['holdings', holdings],
    ['pension', pension],
  ];
  return places.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0][0];
}

/** The jolts of one closed month. */
export function detectMonthShocks(input: MonthShockInput): MonthShockResult {
  const { previous, current, drivers } = input;
  const start = previous.totalNetWorth;
  const netWorth = { start, end: current.totalNetWorth, delta: roundToCents(current.totalNetWorth - start) };
  const index = monthIndexOf(input.year, input.month);
  const monthRows = input.expenses.filter((row) => indexOfRow(row) === index);
  const lastDay = new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
  const monthEndIso = `${input.year}-${String(input.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const gaps = gapsOf(input, index);
  // What the pair of photos holds: the month's rows but the missing ones, and the ones carried over.
  const heldRows = [...monthRows.filter((row) => !gaps.missing.includes(row)), ...gaps.carried];
  const repayments = heldRows.flatMap((row) => appliedDebtRepaymentOf(row) ?? []);
  const { blocked, measures } = measureProperties(input, index, monthEndIso, gaps, heldRows, repayments);
  const trades = input.transactions.filter((trade) => !trade.isBaseline && indexOfRow(trade) <= index);
  const monthTrades = trades.filter((trade) => indexOfRow(trade) === index);
  // Typed or corrected: either moves the units and the settlement account on that day.
  const isWrittenAfter = (trade: AssetTransaction, photo: MonthlySnapshot) =>
    Math.max(toDate(trade.createdAt).getTime(), toDate(trade.updatedAt).getTime()) > toDate(photo.createdAt).getTime();
  const isWrittenBetween = (trade: AssetTransaction) =>
    [trade.createdAt, trade.updatedAt].some((at) => toDate(at).getTime() > toDate(previous.createdAt).getTime() && toDate(at).getTime() <= toDate(current.createdAt).getTime());
  const isMarketReadable = !monthTrades.some((trade) => isWrittenAfter(trade, current));
  // On a residual market the Driver names no debt: the principal is inside the market, as `debtRepaid` is 0.
  const debtPrincipal = drivers.isMarketMeasured ? roundToCents(sum(repayments.map((repayment) => repayment.principal))) : 0;
  // Only a row that moved an account can be missing from a photo, or carried into the next one.
  const moneyOf = (rows: readonly Expense[]) => rows.filter((row) => row.type !== 'transfer' && appliedBalanceEffectsOf(row).length > 0).map((row) => row.amount);
  const shifted = drivers.isMarketMeasured ? sum(moneyOf(gaps.carried)) - sum(moneyOf(gaps.missing)) : 0;
  const properties = roundToCents(sum(measures.map((measure) => measure.move)));
  const propertiesMarket = sum(measures.map((measure) => measure.market));
  const unexplained = roundToCents(drivers.debtRepaid + drivers.other + propertiesMarket - shifted - debtPrincipal - properties);
  const parts: MonthShockParts = {
    savings: drivers.netSavings + shifted, market: drivers.market - propertiesMarket, taxes: drivers.taxes, pension: drivers.pensionContributions,
    debtPrincipal, properties, unexplained,
  };
  const base = { year: input.year, month: input.month, netWorth, parts };

  const isPair = monthIndexOf(current.year, current.month) === index && monthIndexOf(previous.year, previous.month) === index - 1;
  if (!isPair) return { ...base, skipped: 'gap', shocks: [] };
  if (previous.isDummy || current.isDummy) return { ...base, skipped: 'dummy', shocks: [] };
  if (!(start > 0)) return { ...base, skipped: 'no-base', shocks: [] };

  const floorShare = SHOCK_FLOOR_NET_WORTH_SHARE * start;
  const tracked = input.cashflowHistoryStartYear === undefined || input.year >= input.cashflowHistoryStartYear;
  const shocks: MonthShock[] = [];

  const market = !isMarketReadable ? null : detectMarketShock(input, monthTrades, Math.max(SHOCK_MARKET_MIN_EUR, floorShare));
  if (market) shocks.push(market);

  if (tracked) {
    const totals = totalsByMonth(input.expenses);
    for (const kind of ['spending', 'income'] as const) {
      const flow = detectFlowShock(kind, monthRows.filter((row) => flowOf(row) === kind), historyOf(totals, index, input.cashflowHistoryStartYear, kind), Math.max(SHOCK_FLOW_MIN_EUR, floorShare));
      if (flow) shocks.push(flow);
    }
  }

  for (const { assetId, name, sold, move, registered, scale } of measures) {
    if (!reaches(move, Math.max(SHOCK_PROPERTY_MIN_EUR, SHOCK_PROPERTY_MIN_SHARE * scale))) continue;
    shocks.push({ kind: 'property', assetId, name, event: sold ? 'sold' : 'revalued', amount: move, registered, salePrice: sold ? roundToCents(registered + move) : null });
  }

  // What a row changed after its photo may explain is not unexplained; nor is a trade no photo of its month held.
  const unclearMoney = sum(moneyOf(gaps.unclear).map(Math.abs));
  const isLedgerReadable = isMarketReadable && !trades.some((trade) => indexOfRow(trade) < index && isWrittenBetween(trade));
  if (drivers.isMarketMeasured && tracked && !blocked && isLedgerReadable && reaches(Math.max(0, Math.abs(unexplained) - unclearMoney), SHOCK_UNEXPLAINED_MIN_SHARE * start)) {
    shocks.push({ kind: 'unexplained', amount: unexplained, where: whereOf(unexplained, drivers.otherPension, drivers.otherHoldings) });
  }

  shocks.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { ...base, skipped: null, shocks: shocks.slice(0, SHOCK_MAX_PER_MONTH) };
}
