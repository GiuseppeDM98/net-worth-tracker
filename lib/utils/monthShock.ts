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
import { getItalyDateIso, getItalyMonth, getItalyYear, toDate } from '@/lib/utils/dateHelpers';
import { getCategoryKey, getCategoryName, resolveDisplayLabels, sideAmount } from '@/lib/utils/expenseGrouping';
import { isLoanRowOf, tradeMoneyIn } from '@/lib/utils/marketEffect';
import { median } from '@/lib/utils/median';
import { appliedDebtRepaymentOf } from '@/lib/utils/mortgageRepayment';
import { readScheduledEffects } from '@/lib/utils/scheduledAssetEffects';

export const SHOCK_MARKET_MIN_SHARE = 0.07;
export const SHOCK_MARKET_MIN_EUR = 1000;
/** Instruments with a trade the photo does not hold are left out; weighing more than this, they silence the market. */
export const SHOCK_UNREAD_MAX_SHARE = 0.1;
export const SHOCK_FLOW_MIN_EUR = 5000;
export const SHOCK_FLOW_MIN_MULTIPLE = 2;
/** The share of the previous net worth both euro floors rise to. */
export const SHOCK_FLOOR_NET_WORTH_SHARE = 0.01;
export const SHOCK_PROPERTY_MIN_EUR = 5000;
export const SHOCK_PROPERTY_MIN_SHARE = 0.05;
/** A loan that grew by at least this share of its house's rise paid for it; by less, its debt was corrected. */
export const SHOCK_LOAN_FINANCED_SHARE = 0.5;
/** A closed debt explains what the accounts do not add up to when no more than this share of it is left over. */
export const SHOCK_DEBT_MATCH_SHARE = 0.1;
/** A sale this far below its registered value is doubted when the accounts hold money no row brought. */
export const SHOCK_SALE_DOUBT_SHARE = 0.2;
export const SHOCK_UNEXPLAINED_MIN_SHARE = 0.05;
export const SHOCK_HISTORY_MONTHS = 12;
export const SHOCK_MIN_HISTORY_MONTHS = 3;
/** A named part (an instrument, a category) is printed only when it is at least this share of its jolt. */
export const SHOCK_DETAIL_MIN_SHARE = 0.25;
export const SHOCK_MAX_PER_MONTH = 3;
/** A house bought in the month is worth at least this many times what it was: a deposit before, the price after. */
export const SHOCK_PURCHASE_MIN_RISE = 2;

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
  /** Their value at the previous month's end, plus the month's new money for the days it was invested. */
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
  /** The last value recorded, with the month's transfers on it; for a sale, with the deposits received and the works. */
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

export interface MonthPurchase {
  assetId: string;
  name: string;
}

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
  /** The houses bought in the month with a mortgage; empty when the month was not read. No jolt of their own. */
  purchases: MonthPurchase[];
  parts: MonthShockParts;
  /** False on a pair with no instrument rows: `parts.market` is then the residual of the month, not a measure. */
  isMarketMeasured: boolean;
  /** False when the month could not be read for what no row explains: `parts.unexplained` then says nothing. */
  isRestRead: boolean;
  /** Signed euros of the rows the photos hold in another month than their date: `parts.savings` has them, the flows do not. */
  rowsShift: number;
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

/**
 * The month's new money: `weighted` by the days it was invested, its own day included, and the `peak`
 * it reached at once. A sale that pays for a purchase brings none.
 */
function newMoneyOf(trades: readonly AssetTransaction[], lastDay: number): { weighted: number; peak: number } {
  const ordered = [...trades].sort((a, b) => a.date.getTime() - b.date.getTime() || (a.type === 'sell' ? -1 : 0) - (b.type === 'sell' ? -1 : 0));
  let weighted = 0;
  let held = 0;
  let peak = 0;
  for (const trade of ordered) {
    const money = tradeMoneyIn([trade]);
    weighted += (money * (lastDay - Number(getItalyDateIso(trade.date).slice(8)) + 1)) / lastDay;
    held += money;
    peak = Math.max(peak, held);
  }
  return { weighted: Math.max(0, weighted), peak };
}

/**
 * The base is what the instruments were worth plus the month's new money for the days it was invested
 * (owner, 2026-12-20): money of the 30th does not dilute a fall it never saw. Never less than that money
 * itself: a first purchase of 100.000 € of the 30th would stand on a tenth of it.
 *
 * An instrument with a trade its photo does not hold (`unread`) is left out on every side, for the meter
 * counts units that are not there; when those weigh over `SHOCK_UNREAD_MAX_SHARE` the month is not read.
 */
function detectMarketShock(input: MonthShockInput, monthTrades: readonly AssetTransaction[], unread: ReadonlySet<string>, lastDay: number, floorEur: number): MarketShock | null {
  const { marketByAsset } = input;
  if (!marketByAsset) return null;
  const automatic = input.assets.filter((asset) => !requiresManualPricing(asset)).map((asset) => asset.id);
  const priced = new Set(automatic.filter((assetId) => !unread.has(assetId)));
  const names = new Map([...input.previous.byAsset, ...input.current.byAsset].map((row) => [row.assetId, row.name]));
  const effects = [...marketByAsset].filter(([assetId]) => priced.has(assetId));
  const amount = roundToCents(sum(effects.map(([, effect]) => effect)));
  const held = sum(input.previous.byAsset.filter((row) => priced.has(row.assetId) && row.quantity > 0).map((row) => row.totalValue));
  const { weighted, peak } = newMoneyOf(monthTrades.filter((trade) => priced.has(trade.assetId)), lastDay);
  const base = roundToCents(Math.max(held + weighted, peak));
  const [before, after] = [rowsById(input.previous.byAsset), rowsById(input.current.byAsset)];
  const left = automatic.filter((assetId) => unread.has(assetId));
  const leftOut = sum(left.map((assetId) => Math.max(before.get(assetId)?.totalValue ?? 0, after.get(assetId)?.totalValue ?? 0, Math.abs(tradeMoneyIn(monthTrades.filter((trade) => trade.assetId === assetId))))));
  if (leftOut > SHOCK_UNREAD_MAX_SHARE * (base + leftOut)) return null;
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
  /** A loan of today names it: its debt is already in the equity of a sale. */
  isFinanced: boolean;
}

interface PropertyReading {
  blocked: boolean;
  measures: PropertyMeasure[];
  /** What the properties and their loans moved with no row and outside `measures`: not the accounts'. */
  elsewhere: number;
  /** Loans that name no property of today, closed in the month with no row: what each still owed. */
  looseDebts: number[];
}

/** `amounts` without the ones that add up to `amount` to the cent; null when none do. The deposits of a year are a handful. */
function withoutAmount(amounts: readonly number[], amount: number): number[] | null {
  if (roundToCents(amount) === 0) return [...amounts];
  if (amount < 0 || amounts.length === 0 || amounts.length > 12) return null;
  const [first, ...others] = amounts;
  const taken = withoutAmount(others, amount - first);
  if (taken) return taken;
  const kept = withoutAmount(others, amount);
  return kept && [first, ...kept];
}

/**
 * The sales whose transfers do not tell the price alone, read against what the ACCOUNTS do not add up to
 * (`accountsBeyond`: never the instruments, the funds, the other properties or their loans):
 *   - the one sale of the month, of a house no loan names, while the loans that name none closed with no row and
 *     explain the accounts: they were closed out of its price, which takes them in;
 *   - a sale far below its registered value while the accounts hold, with no row, half of what it misses at least:
 *     a deposit, and the rest typed by hand. The price is recorded nowhere, and the sale is not measured.
 *     `ledgerMoney` is no such money: a purchase settled on no account, and the tax a broker may not have withheld.
 * Any other gap leaves the sale as its rows tell it.
 */
function settleSales({ measures, looseDebts }: PropertyReading, accountsBeyond: (measures: readonly PropertyMeasure[]) => number, ledgerMoney: number): PropertyMeasure[] {
  const shortfall = (sale: PropertyMeasure) => -sale.move / sale.scale;
  const sales = measures.filter((measure) => measure.sold).sort((a, b) => shortfall(b) - shortfall(a));
  const loose = sum(looseDebts);
  let settled = measures;
  if (sales.length === 1 && !sales[0].isFinanced) {
    const accounts = accountsBeyond(settled);
    const debt = [loose, ...looseDebts].find((candidate) => candidate > 0 && Math.abs(accounts - candidate) <= SHOCK_DEBT_MATCH_SHARE * candidate);
    if (debt !== undefined) return measures.map((measure) => (measure === sales[0] ? { ...measure, move: roundToCents(measure.move + debt) } : measure));
  }
  for (const sale of sales) {
    if (shortfall(sale) >= SHOCK_SALE_DOUBT_SHARE && accountsBeyond(settled) - loose - ledgerMoney >= -sale.move / 2) settled = settled.filter((measure) => measure !== sale);
  }
  return settled;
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
function measureProperties(input: MonthShockInput, index: number, monthEndIso: string, gaps: PhotoGaps, heldRows: readonly Expense[], repayments: readonly { assetId: string; principal: number }[]): PropertyReading {
  const { marketByAsset } = input;
  // Not measured instrument by instrument: the Driver's market is the residual and holds these moves already.
  if (!marketByAsset) return { blocked: false, measures: [], elsewhere: 0, looseDebts: [] };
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
  if (blocked) return { blocked, measures: [], elsewhere: 0, looseDebts: [] };

  const previousById = rowsById(input.previous.byAsset);
  const currentById = rowsById(input.current.byAsset);
  const debtOf = (rows: ReadonlyMap<string, SnapshotRow>, loanId: string) => -(rows.get(loanId)?.totalValue ?? 0);
  const byDate = (rows: readonly Expense[]) => rows.filter((row) => row.type === 'transfer').sort((a, b) => toDate(a.date).getTime() - toDate(b.date).getTime());
  const monthTransfers = byDate(heldRows);
  const earlierTransfers = byDate(input.expenses.filter((row) => indexOfRow(row) < index && !heldRows.includes(row) && toDate(row.createdAt).getTime() <= toDate(input.current.createdAt).getTime()));
  /** What the rows moved on an asset: a transfer still waiting for its date has moved nothing. */
  const movedOn = (rows: readonly Expense[], assetId: string) => rows.flatMap(appliedBalanceEffectsOf).filter((effect) => effect.assetId === assetId).map((effect) => effect.delta);
  /** What a loan lost in the month with no row: closed out of a price, or by hand. */
  const closedOf = (loan: Asset) =>
    debtOf(previousById, loan.id) - debtOf(currentById, loan.id) - sum(repayments.filter((repayment) => repayment.assetId === loan.id).map((repayment) => repayment.principal));
  const looseDebts = loans
    .filter((loan) => !(loan.financedAssetId && propertyIds.has(loan.financedAssetId)) && debtOf(currentById, loan.id) === 0)
    .map(closedOf)
    .filter((debt) => debt > 0);
  /**
   * The deposits a buyer left, and what was paid INTO the property: deposits given back when it is the amount of
   * some of them, or the double (the half beyond it is the property's); works otherwise.
   */
  const depositsOf = (deltas: readonly number[], start: readonly number[] = []) => {
    let open = [...start];
    let paidIn = 0;
    for (const delta of deltas) {
      if (delta < 0) {
        open.push(-delta);
        continue;
      }
      const single = withoutAmount(open, delta);
      const double = single ? null : withoutAmount(open, delta / 2);
      open = single ?? double ?? open;
      paidIn += single ? 0 : double ? delta / 2 : delta;
    }
    return { open, paidIn };
  };

  const measures: PropertyMeasure[] = [];
  let elsewhere = 0;
  for (const property of properties) {
    const grossPrevious = grossOf(previousById.get(property.id));
    const grossCurrent = grossOf(currentById.get(property.id));
    const financing = loans.filter((loan) => loan.financedAssetId === property.id);
    const moved = movedOn(monthTransfers, property.id);
    const market = marketByAsset.get(property.id) ?? 0;
    const debtClosed = sum(financing.map(closedOf));
    let move = grossCurrent - grossPrevious - sum(moved);
    const beyondRows = move + debtClosed - market;
    // A loan larger than what it paid leaves the rest on an account, as Compravendita writes it: no gap of the accounts.
    const isLent = financing.some((loan) => closedOf(loan) < 0);
    const leaveOut = () => {
      elsewhere += isLent ? Math.max(0, beyondRows) : beyondRows;
    };
    // A property that was not there a month ago was bought or typed in: not a revaluation.
    if (grossPrevious === 0) {
      leaveOut();
      continue;
    }
    const sold = grossCurrent === 0;
    // Zeroed with no transfer out in the month: the rows give no sale price, not even after a deposit
    // received earlier. Not measured: its move stays in `unexplained`.
    if (sold && !moved.some((delta) => delta < 0)) {
      leaveOut();
      continue;
    }
    // The month a loan financing it was born, or gave more: the principal reached the house with no row.
    const isBorn = financing.some((loan) => debtOf(previousById, loan.id) <= 0 && debtOf(currentById, loan.id) > 0);
    const grown = sum(financing.map((loan) => Math.max(0, debtOf(currentById, loan.id) - debtOf(previousById, loan.id))));
    if (isBorn || (grown > 0 && move > 0 && grown >= SHOCK_LOAN_FINANCED_SHARE * move)) {
      leaveOut();
      continue;
    }

    if (sold) move += debtClosed;
    else elsewhere += debtClosed;
    const deposits = sold ? depositsOf(movedOn(earlierTransfers, property.id)).open : [];
    // A sale: the deposits received and the works. Otherwise what the transfers left on it, which `move` starts from.
    const onTop = sold ? sum(deposits) + depositsOf(moved, deposits).paidIn : sum(moved);
    measures.push({
      assetId: property.id, name: property.name, sold,
      move: roundToCents(move),
      market,
      registered: roundToCents(grossPrevious + onTop),
      scale: Math.max(grossPrevious, grossCurrent),
      isFinanced: financing.length > 0,
    });
  }
  return { blocked, measures, elsewhere, looseDebts };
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

/**
 * The houses bought in the month, on a certain sign only: a loan financing the house born between the two photos,
 * its value at least doubled (a loan for works on a house already owned is no purchase), and a transfer onto it in
 * the month or the twelve before (a house typed in by hand with its mortgage has none). One paid with no loan
 * reads like a deposit, and is not told; nor is any when a photo lists no asset, where every house looks new.
 */
function purchasesOf(input: MonthShockInput, index: number, heldRows: readonly Expense[]): MonthPurchase[] {
  if (!input.marketByAsset) return [];
  const [before, after] = [rowsById(input.previous.byAsset), rowsById(input.current.byAsset)];
  const rows = [...heldRows, ...input.expenses.filter((row) => indexOfRow(row) < index)];
  const isPaidInto = (assetId: string) =>
    rows.some((row) => row.type === 'transfer' && appliedBalanceEffectsOf(row).some((effect) => effect.assetId === assetId && effect.delta > 0));
  // A loan's row is negative in a snapshot: born = nothing owed before, something after.
  const isLoanBorn = (assetId: string) =>
    input.assets.some((asset) => isLoanAsset(asset) && asset.financedAssetId === assetId && (before.get(asset.id)?.totalValue ?? 0) >= 0 && (after.get(asset.id)?.totalValue ?? 0) < 0);
  return input.assets
    .filter((asset) => asset.type === 'realestate')
    .filter(({ id }) => {
      const value = grossOf(after.get(id));
      return value > 0 && value >= SHOCK_PURCHASE_MIN_RISE * grossOf(before.get(id)) && isLoanBorn(id) && isPaidInto(id);
    })
    .map(({ id, name }) => ({ assetId: id, name }));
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
  const reading = measureProperties(input, index, monthEndIso, gaps, heldRows, repayments);
  const trades = input.transactions.filter((trade) => !trade.isBaseline && indexOfRow(trade) <= index);
  const monthTrades = trades.filter((trade) => indexOfRow(trade) === index);
  // Typed or corrected: either moves the units and the settlement account on that day.
  const isWrittenAfter = (trade: AssetTransaction, photo: MonthlySnapshot) =>
    Math.max(toDate(trade.createdAt).getTime(), toDate(trade.updatedAt).getTime()) > toDate(photo.createdAt).getTime();
  const isWrittenBetween = (trade: AssetTransaction) =>
    [trade.createdAt, trade.updatedAt].some((at) => toDate(at).getTime() > toDate(previous.createdAt).getTime() && toDate(at).getTime() <= toDate(current.createdAt).getTime());
  const unread = new Set(monthTrades.filter((trade) => isWrittenAfter(trade, current)).map((trade) => trade.assetId));
  const isLedgerReadable = unread.size === 0 && !trades.some((trade) => indexOfRow(trade) < index && isWrittenBetween(trade));
  // On a residual market the Driver names no debt: the principal is inside the market, as `debtRepaid` is 0.
  const debtPrincipal = drivers.isMarketMeasured ? roundToCents(sum(repayments.map((repayment) => repayment.principal))) : 0;
  // Only a row that moved an account can be missing from a photo, or carried into the next one.
  const moneyOf = (rows: readonly Expense[]) => rows.filter((row) => row.type !== 'transfer' && appliedBalanceEffectsOf(row).length > 0).map((row) => row.amount);
  const shifted = drivers.isMarketMeasured ? sum(moneyOf(gaps.carried)) - sum(moneyOf(gaps.missing)) : 0;
  const tracked = input.cashflowHistoryStartYear === undefined || input.year >= input.cashflowHistoryStartYear;
  const isRestRead = drivers.isMarketMeasured && tracked && !reading.blocked && isLedgerReadable;
  // What a row changed after its photo may explain is not unexplained.
  const unclearMoney = sum(moneyOf(gaps.unclear).map(Math.abs));
  const restBeyond = (told: readonly PropertyMeasure[]) =>
    roundToCents(drivers.debtRepaid + drivers.other + sum(told.map((measure) => measure.market)) - shifted - debtPrincipal - sum(told.map((measure) => measure.move)));
  const accountsBeyond = (told: readonly PropertyMeasure[]) => roundToCents(restBeyond(told) - drivers.otherHoldings - drivers.otherPension - reading.elsewhere);
  const ledgerMoney = drivers.taxes + sum(monthTrades.filter((trade) => !trade.linkedCashAssetId).map((trade) => Math.max(0, tradeMoneyIn([trade]))));
  // A row changed after its photo moved the accounts by an amount nobody knows: nothing is read against them.
  const measures = isRestRead && unclearMoney === 0 ? settleSales(reading, accountsBeyond, ledgerMoney) : reading.measures;
  const properties = roundToCents(sum(measures.map((measure) => measure.move)));
  const propertiesMarket = sum(measures.map((measure) => measure.market));
  const unexplained = restBeyond(measures);
  const parts: MonthShockParts = {
    savings: drivers.netSavings + shifted, market: drivers.market - propertiesMarket, taxes: drivers.taxes, pension: drivers.pensionContributions,
    debtPrincipal, properties, unexplained,
  };
  const base = { year: input.year, month: input.month, netWorth, purchases: [], parts, isMarketMeasured: drivers.isMarketMeasured, isRestRead, rowsShift: shifted };

  const isPair = monthIndexOf(current.year, current.month) === index && monthIndexOf(previous.year, previous.month) === index - 1;
  if (!isPair) return { ...base, skipped: 'gap', shocks: [] };
  if (previous.isDummy || current.isDummy) return { ...base, skipped: 'dummy', shocks: [] };
  if (!(start > 0)) return { ...base, skipped: 'no-base', shocks: [] };

  const floorShare = SHOCK_FLOOR_NET_WORTH_SHARE * start;
  const shocks: MonthShock[] = [];

  const market = detectMarketShock(input, monthTrades, unread, lastDay, Math.max(SHOCK_MARKET_MIN_EUR, floorShare));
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

  if (isRestRead && reaches(Math.max(0, Math.abs(unexplained) - unclearMoney), SHOCK_UNEXPLAINED_MIN_SHARE * start)) {
    shocks.push({ kind: 'unexplained', amount: unexplained, where: whereOf(unexplained, drivers.otherPension, drivers.otherHoldings) });
  }

  shocks.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { ...base, skipped: null, shocks: shocks.slice(0, SHOCK_MAX_PER_MONTH), purchases: purchasesOf(input, index, heldRows) };
}
