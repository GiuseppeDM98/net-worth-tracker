# ESP-10 — The AI's note on a month's jolt, the rule: five named jolts computed by code, their sentences

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: nothing. Feeds ESP-11 (the job reads the
> month and calls this rule), ESP-13 and ESP-14 (the surfaces print its sentences). Adds contracts C11
> (`lib/utils/monthShock.ts`), C12 (`lib/utils/monthNoteNarrative.ts`) and the third method of the Driver's meter.
> Written on 2026-12-05; every `file:line` is cited @ a17ae44d (the function's name is the anchor). Owner's
> point 7; decisions 51, 52, 53, 54, 55.

## 1. The problem today (evidence on the code)

- **No rule says what a «scossone» is.** The Driver (`lib/utils/growthDrivers.ts`) splits a month's change —
  `netWorthGrowth = netSavings + market − taxes + debtRepaid + pensionContributions + other` (header, line 6;
  `GrowthDrivers`, 65–86) — and nothing reads its parts against a threshold. A big expense is negative savings:
  a month with a 10.000 € deed moves the net worth by a few percent and no existing figure singles it out.
- **The market per instrument is computed and thrown away.** `createGrowthDriverMeter › measuredMarket` (183–221)
  returns `{ market, byAsset }`; `byAsset` reaches `splitOther` alone (278) and the meter returns
  `{ measure, hasCashflowBetween }` (283). Nothing can name the instruments that moved a month.
- **The market is measured only with both `byAsset`** (`measure`, 268: `isMarketMeasured`); otherwise it is the
  residual (275) and `debtRepaid`, `other` and its parts are 0.
- **A property's change of value is not market.** A property is measured gross (`grossRows`, 166) and its price
  is 1 (`lib/utils/propertyTransfer.ts › isTransferableProperty`, 22–24), so a revaluation or a Compravendita's
  `saleAdjustment` (`lib/utils/realEstateOperationPlan.ts › figuresOf`, 336–355) has price effect 0 and lands in
  `otherProperties` (since 2026-12-16, net of the transfers that moved it; `otherAccounts` before). A loan closed with the price moves house and loan together with no row (`payOffWithSale`,
  551–558): it reads `+debtRepaid` and `−other`.
- **A snapshot's row has no type** (`types/assets.ts › MonthlySnapshot.byAsset`, 633–640: `assetId`, `ticker`,
  `name`, `quantity`, `price`, `totalValue`): classifying it needs today's assets. A loan deleted since is
  recognised only by its negative value (`lib/utils/marketEffect.ts › isLoanRowOf`, 154–156).
- **The data a property rule needs exists on the rows**: a transfer names the property as origin or destination
  (`Expense.linkedCashAssetId`, `Expense.transferCashAssetId`; `lib/utils/cashSettlement.ts › balanceEffectsOf`,
  50–59), an instalment names its loan and stores the principal it repaid (`Expense.debtAssetId`,
  `Expense.debtPrincipalRepaid`), a loan names the property it finances (`Asset.financedAssetId`), an effect dated
  ahead waits on the property (`Asset.scheduledEffects`, read by `lib/utils/scheduledAssetEffects.ts ›
  readScheduledEffects`, 23).
- **A «typical month» exists for spending only, privately**: `lib/utils/spendingReview.ts › median` (81–85, not
  exported, no guard on an empty list) and the window of `buildSpendingReview` (99–106: the twelve months
  before, from the first that holds a row, at least three). Nothing does the same for income.
- **A hand-priced asset is known**: `lib/utils/assetPricing.ts › requiresManualPricing` (64–67) — true for
  `realestate`, `cash`, `pensionFund`, `loan`, «Private Equity» and any asset with `autoUpdatePrice: false`.

## 2. Goal and acceptance criteria

A pure function reads one closed month — its two snapshots, the Driver's measure, the per-instrument market,
today's assets and thirteen months of cashflow rows — and returns the jolts of the month, each with the figures
its sentence needs, ordered by size; a second module turns them into Italian sentences. No model, no Firestore.

1. The meter returns the market of each asset for a measured pair, the same figures `measure` summed, and null
   for a pair that is not measured. Proof: U1.
2. **Market**: fires when the market of the instruments with a market price is at least 7% of their value at the
   previous month's end AND at least max(1.000 €, 1% of the previous net worth); never when the market is not
   measured; hand-priced assets, pension funds, properties, accounts and loans are outside both sides. Proof: U2, U3.
3. **Spending**: fires when the month's `fixed` + `variable` rows exceed the median of the twelve months before by
   at least max(5.000 €, 1% of the previous net worth) AND are at least twice that median; needs three months of
   history; `debt` rows (instalments, payoffs) and transfers never count. Proof: U4, U5.
4. **Income**: the same rule on the `income` rows. Proof: U6.
5. **Property**: fires when a property's equity moved, beyond the transfers into and out of it and the principal
   its instalments repaid, by at least max(5.000 €, 5% of its value) — «venduta» when its value went to zero,
   «rivalutata» otherwise; never for a property that was not in the previous snapshot, in the month a loan
   financing it was born, while an effect dated up to the month's end is still waiting, with a legacy debt on a
   property, or when a loan row of the snapshots has no asset today. Proof: U7, U8, U9.
6. **Unexplained**: fires when what is left outside savings, market, taxes, pension, the instalments' principal
   and the properties' moves is at least 5% of the previous net worth; only with a measured market, a tracked
   cashflow and no blocked property measure; it names where to look, never a cause. Proof: U10.
7. The parts always add up: savings + market − taxes + pension + instalments' principal + properties + unexplained
   equals the month's change, on every fixture. Proof: U11.
8. No jolt at all for a previous net worth ≤ 0, a dummy snapshot, or two snapshots that are not consecutive
   months. Proof: U12.
9. The jolts are ordered by absolute amount, at most three; the sentences print every figure from the result and
   nothing else. Proof: U13, U14.

## 3. Decisions

**The owner's** (index § 3): 51 (spending: `fixed` + `variable` against the MEDIAN of the last twelve months;
excess ≥ max(5.000 €, 1% of the previous net worth) and at least double; ≥ 3 months of history) · 52 (market: ±7%
of the invested part, market-priced instruments only, floor max(1.000 €, 1%); only when MEASURED) · 53 (house: a
rule of its own, «venduta / rivalutata X € sopra (sotto) il valore registrato»; not in a purchase month, not with
a pending dated effect, not on a deleted loan; the sale price only when the rows give it) · 54 (income: yes,
symmetrical; a sale's transfers do not count) · 55 (unexplained: ≥ 5% of the previous net worth; says what does
not add up and where to look, never why).

**Adopted, reversible** (declared in the index § 4):
- (a) |Δ| ≥ 10% of the net worth is NOT a trigger (second jury, unanimous).
- (b) The invested part is every asset for which `requiresManualPricing` is false, valued at the previous month's
  end; an instrument bought during the month is in the market and not in the base.
- (c) The property threshold is max(5.000 €, 5% of the property's value) — the larger of its two month-end values.
- (d) The registered value of a sold property is its value at the previous month's end plus what left it by
  transfer in the twelve months before (deposits received); the sale price is that plus the difference. A deposit
  older than twelve months is not seen: the difference stays right, the two absolute figures are short by it.
- (e) The details: up to two instruments of the market's sign, up to three categories of the flow, each only when
  at least 25% of the jolt.
- (f) At most three jolts a month; the largest is the note's subject.
- (g) A month before `cashflowHistoryStartYear` has no spending, income or unexplained jolt.
- (h) The pure `median` moves to `lib/utils/median.ts` (guarded on an empty list); `spendingReview.ts` and
  `budgetReview.ts` import it (the latter as `roundToCents(median(months))`).
- (i) A property that went to zero is `sold` only when at least one transfer left it, in the month or in the
  history the input holds; typed to zero with no transfer out it is not measured and its move stays in the
  unexplained part (decision 53: the sale price only when the rows give it).
- (j) A row of the previous snapshot with a value other than zero and no asset today blocks the property and the
  unexplained jolts: its type is unknown, and a property sold and then deleted would read as unexplained.

**Overturned while writing** (my own earlier plan): the unexplained part is not the Driver's `other` — `other`
holds a sale's payoff with the opposite sign of `debtRepaid` — but `debtRepaid + other` net of the instalments'
principal and of the properties' moves (§ 4.2, the identity).

## 4. Solution

### 4.1 The meter — `lib/utils/growthDrivers.ts`

Inside `createGrowthDriverMeter`, after `measure` (281); `measure` is untouched:

```ts
  /**
   * The market each asset contributed between two snapshots — the very figures `measure` summed — or null
   * when the pair is not measured instrument by instrument (the month note names what moved).
   */
  function marketByAsset(previous: MonthlySnapshot, current: MonthlySnapshot): ReadonlyMap<string, number> | null {
    if ((previous.byAsset?.length ?? 0) === 0 || (current.byAsset?.length ?? 0) === 0) return null;
    const trades: AssetTransaction[] = [];
    for (let index = monthIndexOf(previous.year, previous.month) + 1; index <= monthIndexOf(current.year, current.month); index++) {
      trades.push(...(tradesByMonth.get(index) ?? []));
    }
    return measuredMarket(previous, current, trades).byAsset;
  }

  return { measure, hasCashflowBetween, marketByAsset };
```

### 4.2 `lib/utils/median.ts` (new) and `lib/utils/monthShock.ts` (new — contract C11)

```ts
// lib/utils/median.ts
/** The median of a list; 0 for an empty one (callers that need «no history» test the length first). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
```

`lib/utils/spendingReview.ts` deletes its private `median` (81–85) and imports this one; `lib/utils/budgetReview.ts`
(ESP-05) deletes its own and calls `roundToCents(median(months))` where it called it. Their tests stay green.

```ts
// lib/utils/monthShock.ts
/**
 * The jolts of one closed month («scossoni»): five named events measured by code, each on a base of its
 * own. No model and no Firestore here; the monthly job gathers the input, the surfaces print the sentences of
 * `monthNoteNarrative.ts`.
 *
 * The identity the unexplained part rests on (`MonthShockParts`):
 *   Δ = savings + market − taxes + pension + debtPrincipal + properties + unexplained
 * where the Driver's `debtRepaid + other` is split into the principal the month's instalments repaid (rows), the
 * properties' moves beyond their transfers and instalments (snapshots + rows) and what is left.
 */
import { isLoanAsset, type Asset, type MonthlySnapshot } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import type { GrowthDrivers } from '@/lib/utils/growthDrivers';
import { requiresManualPricing } from '@/lib/utils/assetPricing';
import { isLoanRowOf } from '@/lib/utils/marketEffect';
import { readScheduledEffects } from '@/lib/utils/scheduledAssetEffects';
import { getItalyMonth, getItalyYear } from '@/lib/utils/dateHelpers';
import { roundToCents } from '@/lib/utils/cents';
import { sideAmount } from '@/lib/utils/expenseGrouping';
import { median } from '@/lib/utils/median';

export const SHOCK_MARKET_MIN_SHARE = 0.07;
export const SHOCK_MARKET_MIN_EUR = 1000;
export const SHOCK_FLOW_MIN_EUR = 5000;
export const SHOCK_FLOW_MIN_MULTIPLE = 2;
/** The share of the previous net worth both euro floors rise to. */
export const SHOCK_FLOOR_NET_WORTH_SHARE = 0.01;
export const SHOCK_PROPERTY_MIN_EUR = 5000;
export const SHOCK_PROPERTY_MIN_SHARE = 0.05;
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
  /** Their value at the previous month's end. */
  base: number;
  /** `amount / base`, signed. */
  share: number;
  movers: MonthShockDetail[];
}

export interface FlowShock {
  kind: 'spending' | 'income';
  /** The month's total, positive. */
  total: number;
  /** The median month of the history, positive. */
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

/** The month's change, part by part: the seven add up to `delta` (taxes are subtracted). */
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
type FlowKind = 'spending' | 'income';
const EMPTY_MONTH: MonthTotals = { spending: 0, income: 0, hasSpending: false, hasIncome: false };

const monthIndexOf = (year: number, month: number) => year * 12 + (month - 1);
const indexOfRow = (row: Pick<Expense, 'date'>) => monthIndexOf(getItalyYear(row.date), getItalyMonth(row.date));
const grossOf = (row: SnapshotRow | undefined) => (row ? row.quantity * row.price : 0);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function totalsByMonth(expenses: readonly Expense[]): Map<number, MonthTotals> {
  const totals = new Map<number, MonthTotals>();
  for (const row of expenses) {
    if (row.type === 'transfer') continue;
    const index = indexOfRow(row);
    const entry = totals.get(index) ?? { ...EMPTY_MONTH };
    if (row.type === 'fixed' || row.type === 'variable') {
      entry.spending += Math.abs(row.amount);
      entry.hasSpending = true;
    }
    if (row.type === 'income') {
      entry.income += row.amount;
      entry.hasIncome = true;
    }
    totals.set(index, entry);
  }
  return totals;
}

/**
 * The twelve months before `index`, from the first that holds a row of the flow's own kind (as
 * `buildSpendingReview` does: a month of income alone is no month of spending at zero); months before the
 * floor year are out.
 */
function historyOf(totals: ReadonlyMap<number, MonthTotals>, index: number, floorYear: number | undefined, kind: FlowKind): MonthTotals[] {
  const months: MonthTotals[] = [];
  for (let i = index - SHOCK_HISTORY_MONTHS; i < index; i++) {
    if (floorYear !== undefined && Math.floor(i / 12) < floorYear) continue;
    months.push(totals.get(i) ?? EMPTY_MONTH);
  }
  const first = months.findIndex((entry) => (kind === 'spending' ? entry.hasSpending : entry.hasIncome));
  return first === -1 ? [] : months.slice(first);
}

/** Each category by what its rows bring to the side (`sideAmount`): an income below zero lowers its category. */
function topCategories(rows: readonly Expense[], jolt: number): MonthShockDetail[] {
  const byCategory = new Map<string, number>();
  for (const row of rows) byCategory.set(row.categoryName, (byCategory.get(row.categoryName) ?? 0) + sideAmount(row));
  return [...byCategory.entries()]
    .map(([label, amount]) => ({ label, amount: roundToCents(amount) }))
    .filter((detail) => detail.amount >= SHOCK_DETAIL_MIN_SHARE * jolt)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
}

function detectFlowShock(kind: FlowKind, rows: readonly Expense[], total: number, history: readonly MonthTotals[], floorEur: number): FlowShock | null {
  if (history.length < SHOCK_MIN_HISTORY_MONTHS) return null;
  const typical = roundToCents(median(history.map((entry) => (kind === 'spending' ? entry.spending : entry.income))));
  const amount = roundToCents(total - typical);
  if (amount < floorEur || total < SHOCK_FLOW_MIN_MULTIPLE * typical) return null;
  return { kind, total: roundToCents(total), typical, amount, rows: topCategories(rows, amount) };
}

function detectMarketShock(input: MonthShockInput, floorEur: number): MarketShock | null {
  if (!input.marketByAsset) return null;
  const priced = new Set(input.assets.filter((asset) => !requiresManualPricing(asset)).map((asset) => asset.id));
  const names = new Map([...input.previous.byAsset, ...input.current.byAsset].map((row) => [row.assetId, row.name]));
  let amount = 0;
  const effects: MonthShockDetail[] = [];
  for (const [assetId, effect] of input.marketByAsset) {
    if (!priced.has(assetId)) continue;
    amount += effect;
    effects.push({ label: names.get(assetId) ?? assetId, amount: roundToCents(effect) });
  }
  const base = sum(input.previous.byAsset.filter((row) => priced.has(row.assetId) && row.quantity > 0).map((row) => row.totalValue));
  if (base <= 0) return null;
  const share = amount / base;
  if (Math.abs(share) < SHOCK_MARKET_MIN_SHARE || Math.abs(amount) < floorEur) return null;
  const movers = effects
    .filter((detail) => Math.sign(detail.amount) === Math.sign(amount) && Math.abs(detail.amount) >= SHOCK_DETAIL_MIN_SHARE * Math.abs(amount))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 2);
  return { kind: 'market', amount: roundToCents(amount), base: roundToCents(base), share, movers };
}

interface PropertyMeasure {
  assetId: string;
  name: string;
  residual: number;
  registered: number;
  sold: boolean;
  /** The larger of the two month-end values: what the 5% is taken of. */
  scale: number;
}

/**
 * Each property's move beyond its transfers and its instalments' principal. `blocked` = the month cannot be
 * read for properties at all (a legacy debt, an effect still waiting, a loan row with no asset today, a row of
 * the previous snapshot worth something whose asset is gone — its type is unknown): then
 * neither a property jolt nor an unexplained one is told.
 */
function measureProperties(input: MonthShockInput, monthRows: readonly Expense[], historyRows: readonly Expense[], monthEndIso: string): { blocked: boolean; measures: PropertyMeasure[] } {
  const properties = input.assets.filter((asset) => asset.type === 'realestate');
  const loans = input.assets.filter(isLoanAsset);
  const loanIds = new Set(loans.map((loan) => loan.id));
  const assetIds = new Set(input.assets.map((asset) => asset.id));
  const isLoanRow = isLoanRowOf(loanIds, new Set(properties.map((property) => property.id)));
  const blocked =
    properties.some((property) => (property.outstandingDebt ?? 0) > 0) ||
    properties.some((property) => readScheduledEffects(property.scheduledEffects).some((effect) => effect.dateIso <= monthEndIso)) ||
    [...input.previous.byAsset, ...input.current.byAsset].some((row) => isLoanRow(row) && !loanIds.has(row.assetId)) ||
    input.previous.byAsset.some((row) => row.totalValue !== 0 && !assetIds.has(row.assetId));
  if (blocked) return { blocked, measures: [] };

  const previousById = new Map(input.previous.byAsset.map((row) => [row.assetId, row]));
  const currentById = new Map(input.current.byAsset.map((row) => [row.assetId, row]));
  const debtOf = (rows: ReadonlyMap<string, SnapshotRow>, loanId: string) => -(rows.get(loanId)?.totalValue ?? 0);
  const measures: PropertyMeasure[] = [];
  for (const property of properties) {
    const grossPrevious = grossOf(previousById.get(property.id));
    const grossCurrent = grossOf(currentById.get(property.id));
    // A property that was not there a month ago was bought or typed in: not a revaluation.
    if (grossPrevious === 0) continue;
    const financing = loans.filter((loan) => loan.financedAssetId === property.id);
    // The month a loan financing it was born: the mortgage's excess reached an account with no row.
    if (financing.some((loan) => debtOf(previousById, loan.id) <= 0 && debtOf(currentById, loan.id) > 0)) continue;
    const financingIds = new Set(financing.map((loan) => loan.id));
    const debtPrevious = sum(financing.map((loan) => debtOf(previousById, loan.id)));
    const debtCurrent = sum(financing.map((loan) => debtOf(currentById, loan.id)));
    const transfers = monthRows.filter((row) => row.type === 'transfer');
    const transfersIn =
      sum(transfers.filter((row) => row.transferCashAssetId === property.id).map((row) => Math.abs(row.amount))) -
      sum(transfers.filter((row) => row.linkedCashAssetId === property.id).map((row) => Math.abs(row.amount)));
    const principal = sum(monthRows.filter((row) => row.type === 'debt' && row.debtAssetId !== undefined && financingIds.has(row.debtAssetId)).map((row) => row.debtPrincipalRepaid ?? 0));
    const residual = roundToCents(grossCurrent - debtCurrent - (grossPrevious - debtPrevious) - transfersIn - principal);
    const leftOf = (rows: readonly Expense[]) => sum(rows.filter((row) => row.type === 'transfer' && row.linkedCashAssetId === property.id).map((row) => Math.abs(row.amount)));
    const sold = grossCurrent === 0;
    // Typed to zero with no transfer out, in the month or in the history: the rows give no sale price
    // (decision 53). Not measured: its move stays in `unexplained`.
    if (sold && leftOf(monthRows) === 0 && leftOf(historyRows) === 0) continue;
    const leftEarlier = sold ? leftOf(historyRows) : 0;
    measures.push({ assetId: property.id, name: property.name, residual, registered: roundToCents(grossPrevious + leftEarlier), sold, scale: Math.max(grossPrevious, grossCurrent) });
  }
  return { blocked, measures };
}

function whereOf(unexplained: number, drivers: GrowthDrivers): UnexplainedShock['where'] {
  const places: [UnexplainedShock['where'], number][] = [
    ['accounts', unexplained - drivers.otherProperties - drivers.otherPension - drivers.otherHoldings],
    ['holdings', drivers.otherHoldings],
    ['pension', drivers.otherPension],
  ];
  return places.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0][0];
}

/** The jolts of one closed month. */
export function detectMonthShocks(input: MonthShockInput): MonthShockResult {
  const { previous, current, drivers } = input;
  const start = previous.totalNetWorth;
  const netWorth = { start, end: current.totalNetWorth, delta: current.totalNetWorth - start };
  const index = monthIndexOf(input.year, input.month);
  const monthRows = input.expenses.filter((row) => indexOfRow(row) === index);
  const historyRows = input.expenses.filter((row) => indexOfRow(row) < index);
  const debtPrincipal = roundToCents(sum(monthRows.filter((row) => row.type === 'debt').map((row) => row.debtPrincipalRepaid ?? 0)));
  const lastDay = new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
  const monthEndIso = `${input.year}-${String(input.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const { blocked, measures } = measureProperties(input, monthRows, historyRows, monthEndIso);
  const propertiesTotal = roundToCents(sum(measures.map((measure) => measure.residual)));
  const unexplained = roundToCents(drivers.debtRepaid + drivers.other - debtPrincipal - propertiesTotal);
  const parts: MonthShockParts = {
    savings: drivers.netSavings, market: drivers.market, taxes: drivers.taxes, pension: drivers.pensionContributions,
    debtPrincipal, properties: propertiesTotal, unexplained,
  };
  const base = { year: input.year, month: input.month, netWorth, parts };

  const consecutive = monthIndexOf(current.year, current.month) === index && monthIndexOf(previous.year, previous.month) === index - 1;
  if (!consecutive) return { ...base, skipped: 'gap', shocks: [] };
  if (previous.isDummy || current.isDummy) return { ...base, skipped: 'dummy', shocks: [] };
  if (start <= 0) return { ...base, skipped: 'no-base', shocks: [] };

  const share = SHOCK_FLOOR_NET_WORTH_SHARE * start;
  const tracked = input.cashflowHistoryStartYear === undefined || input.year >= input.cashflowHistoryStartYear;
  const shocks: MonthShock[] = [];

  const market = detectMarketShock(input, Math.max(SHOCK_MARKET_MIN_EUR, share));
  if (market) shocks.push(market);

  if (tracked) {
    const totals = totalsByMonth(input.expenses);
    const historyFor = (kind: FlowKind) => historyOf(totals, index, input.cashflowHistoryStartYear, kind);
    const month = totals.get(index) ?? EMPTY_MONTH;
    const floorEur = Math.max(SHOCK_FLOW_MIN_EUR, share);
    const spending = detectFlowShock('spending', monthRows.filter((row) => row.type === 'fixed' || row.type === 'variable'), month.spending, historyFor('spending'), floorEur);
    if (spending) shocks.push(spending);
    const income = detectFlowShock('income', monthRows.filter((row) => row.type === 'income'), month.income, historyFor('income'), floorEur);
    if (income) shocks.push(income);
  }

  for (const measure of measures) {
    if (Math.abs(measure.residual) < Math.max(SHOCK_PROPERTY_MIN_EUR, SHOCK_PROPERTY_MIN_SHARE * measure.scale)) continue;
    shocks.push({
      kind: 'property', assetId: measure.assetId, name: measure.name, event: measure.sold ? 'sold' : 'revalued',
      amount: measure.residual, registered: measure.registered, salePrice: measure.sold ? roundToCents(measure.registered + measure.residual) : null,
    });
  }

  if (drivers.isMarketMeasured && tracked && !blocked && Math.abs(unexplained) >= SHOCK_UNEXPLAINED_MIN_SHARE * start) {
    shocks.push({ kind: 'unexplained', amount: unexplained, where: whereOf(unexplained, drivers) });
  }

  shocks.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { ...base, skipped: null, shocks: shocks.slice(0, SHOCK_MAX_PER_MONTH) };
}
```

### 4.3 The sentences — `lib/utils/monthNoteNarrative.ts` (new — contract C12)

```ts
/**
 * The sentences of a month's jolts: every figure comes from `MonthShockResult`, the words are fixed.
 * The headline is rendered at READ time from the stored facts, so a wording fix reaches the notes already written.
 */
import { MONTH_NAMES } from '@/lib/constants/months';
import { cachedFormatCurrencyEUR, formatSignedPercentIt } from '@/lib/utils/formatters';
import type { MonthShock, MonthShockDetail, MonthShockResult } from '@/lib/utils/monthShock';

const euro = (value: number) => cachedFormatCurrencyEUR(Math.abs(value), true);
const listOf = (items: readonly string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`);
const detailsOf = (details: readonly MonthShockDetail[]) => listOf(details.map((detail) => `${detail.label} (${euro(detail.amount)})`));

/** «Dicembre 2026». */
export function describeShockMonth(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** One jolt as a clause with no capital and no full stop. */
export function describeShockClause(shock: MonthShock): string {
  switch (shock.kind) {
    case 'market':
      return `i mercati hanno ${shock.amount < 0 ? 'tolto' : 'aggiunto'} ${euro(shock.amount)} agli investimenti (${formatSignedPercentIt(shock.share * 100)})`;
    case 'spending':
      return `spese per ${euro(shock.total)}, ${euro(shock.amount)} più di un mese tipico (${euro(shock.typical)})`;
    case 'income':
      return `entrate per ${euro(shock.total)}, ${euro(shock.amount)} più di un mese tipico (${euro(shock.typical)})`;
    case 'property': {
      const side = shock.amount >= 0 ? 'sopra' : 'sotto';
      return shock.salePrice !== null
        ? `${shock.name} venduta a ${euro(shock.salePrice)}, ${euro(shock.amount)} ${side} il valore registrato (${euro(shock.registered)})`
        : `${shock.name} rivalutata ${euro(shock.amount)} ${side} il valore registrato (${euro(shock.registered)})`;
    }
    case 'unexplained':
      return `${euro(shock.amount)} in ${shock.amount >= 0 ? 'più' : 'meno'} che i movimenti registrati non spiegano`;
  }
}

/** The note's first line: the month and its largest jolt. Null for a month with none. */
export function describeShockHeadline(result: Pick<MonthShockResult, 'year' | 'month' | 'shocks'>): string | null {
  const [primary] = result.shocks;
  return primary ? `${describeShockMonth(result.year, result.month)}: ${describeShockClause(primary)}.` : null;
}

/** What the largest jolt is made of, or where to look; null when there is nothing to name. */
export function describeShockDetail(shock: MonthShock): string | null {
  switch (shock.kind) {
    case 'market':
      return shock.movers.length > 0 ? `Pesano di più: ${detailsOf(shock.movers)}.` : null;
    case 'spending':
    case 'income':
      return shock.rows.length > 0 ? `Le voci più grandi: ${detailsOf(shock.rows)}.` : null;
    case 'property':
      return null;
    case 'unexplained':
      return shock.where === 'holdings'
        ? 'Guarda le quantità degli strumenti e le operazioni del registro.'
        : shock.where === 'pension'
          ? 'Guarda i versamenti registrati in Previdenza.'
          : 'Guarda i saldi dei conti e il valore degli immobili.';
  }
}

/** The other jolts of the same month, in one sentence; null when the largest is alone. */
export function describeShockAlso(shocks: readonly MonthShock[]): string | null {
  const others = shocks.slice(1);
  return others.length > 0 ? `Nello stesso mese: ${others.map(describeShockClause).join('; ')}.` : null;
}
```

### 4.4 The fixture — `__tests__/fixtures/monthShockStories.ts` (new)

Builders with invented, round figures (`snapshotOf(year, month, rows)`, which sums `totalNetWorth` from its rows;
`instrument`, `account`, `property`, `loan`, `fund` for the assets; `spend`, `earn`, `instalment`, `payoff`,
`transferBetween` for the rows, each at noon of an Italian day), and one exported `story(name)` per case that
returns a complete `MonthShockInput` whose `drivers` and `marketByAsset` come from the REAL meter
(`createGrowthDriverMeter({ expenses, transactions: [], assets, pension: { contributions: [], startMonth: null },
today })`). The household of every story: an account, two ETFs worth 120.000 € together, a home of 130.000 € with
a mortgage of 50.000 €, a previous net worth of 300.000 €, twelve months of history at 2.500 € of spending and
3.000 € of income. Every story is the month of December 2026 (previous snapshot November 2026, history December
2025 – November 2026) and the meter's `today` is 5 January 2027 at noon, so the whole month is closed for it.
The stories:

| Story | What happens in the month | Expected |
| --- | --- | --- |
| `ordinary` | 2.600 € spent, 3.000 € earned, the ETFs +1% | no jolt |
| `market-fall` | the two ETFs −8% (−9.600 €) | `market`, amount −9.600, share −0,08, both movers |
| `market-near` | the two ETFs +6% | no jolt |
| `market-hand-priced` | an asset with `autoUpdatePrice: false` worth 100.000 €, added to the household, −50% (−50.000 €), the ETFs flat | no `market` jolt (without the `requiresManualPricing` filter its −50.000 € enters the market and fires) |
| `market-unmeasured` | `market-fall` with `previous.byAsset` emptied AFTER the build, `previous.totalNetWorth` kept at 300.000 | `skipped` null; no `market`, no `property`, no `unexplained` |
| `deed` | 12.500 € spent (Notaio 4.000, Agenzia 3.500, Banca 2.500, the ordinary 2.500 split over two categories of 1.250 € each) | `spending`, total 12.500, typical 2.500, amount 10.000, three rows: Notaio, Agenzia, Banca |
| `cash-payoff` | a `debt` row of 20.000 € with `isDebtPayoff` and `debtPrincipalRepaid: 20000`, spending ordinary | no jolt; `parts.unexplained` 0 |
| `short-history` | `deed` with two months of history | no `spending` |
| `inheritance` | an `income` row of 14.000 € beside the 3.000 € | `income`, total 17.000, typical 3.000, amount 14.000 |
| `sale` | the home sold at 145.000 €: +15.000 on the property, the mortgage and the home −50.000 with no row, a transfer of 95.000 € out of the property | `property`, `sold`, amount +15.000, registered 130.000, salePrice 145.000; `parts.unexplained` 0 |
| `sale-after-deposit` | a deposit of 10.000 € left the home two months before; the month holds the rest of `sale` | `property`, registered 130.000, salePrice 145.000, amount +15.000 |
| `revaluation` | the home's `quantity` 130.000 → 145.000 with no row | `property`, `revalued`, amount +15.000, salePrice null |
| `purchase` | a second property: a deposit of 10.000 € transferred into it the month before (so it is in the previous snapshot at 10.000 €); in the month 40.000 € transferred in and a mortgage of 110.000 € born (100.000 on the property, 10.000 on the account, no row) | no `property`, no `unexplained`; `parts.unexplained` 0 (without the «loan born this month» test the property reads −10.000 € and fires) |
| `pending-effect` | `revaluation` with a `scheduledEffects` entry dated the 20th of the month still on the home | no `property`, no `unexplained` |
| `deleted-loan` | `sale` with the mortgage's asset missing from `assets` | no `property`, no `unexplained` |
| `deleted-property` | `sale` with the home's asset missing from `assets` | no `property`, no `unexplained` |
| `zeroed-home` | the home's `quantity` typed to 0 with no transfer out, the mortgage untouched | no `property`; `unexplained`, amount −130.000 |
| `typed-balance` | the account 16.000 € higher than its rows explain | `unexplained`, amount +16.000, where `accounts` |
| `small-account` | a previous net worth of 15.000 €, the market −8% (−400 €) | no jolt |
| `two-jolts` | `deed` and `market-fall` together | `spending` first (10.000), `market` second (9.600) |

## 5. Constraints and traps

- **The Narrative Honesty Rule** (DESIGN.md): a figure is told only when measured. Here it means: no market jolt
  on a residual market, no property or unexplained jolt when the month cannot be read (`blocked`), and the
  unexplained sentence names a place to look, never a cause.
- **One market, the Driver's**: the market jolt reads `meter.marketByAsset`, never `marketEffectOf` nor a live
  price — Storico, the email and the note must not print three markets for one month.
- **The Expense Sign Convention** (doc/guide/cashflow.md): income positive, spending and debt negative, a transfer
  positive with its direction in the two asset ids. Here it means: spending is summed as `Math.abs`, a transfer
  never enters a flow.
- **A row's month is the Italian one** (`getItalyYear` / `getItalyMonth`), under the three zones the suite runs in.
- **Float noise**: every figure a sentence prints passes through `roundToCents`; the thresholds compare unrounded
  shares.
- **`lib/utils/spendingReview.ts`** keeps its behaviour: the shared `median` is never called there on an empty
  list (`enough` guards it), so the new guard changes nothing.
- **`createGrowthDriverMeter`'s return type is inferred**: adding `marketByAsset` breaks no caller —
  its only callers are `buildMonthlyGrowthDrivers` and `buildYearlyGrowthDrivers` (`lib/utils/growthDrivers.ts`, 311,
  331); `lib/utils/assistantNetWorthDrivers.ts` reaches it only through `buildMonthlyGrowthDrivers` and reads the
  rows, never the meter.
- **No owner data**: every figure of the fixture is invented and round; no real instrument or property name.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | growthDrivers | `marketByAsset` on a measured pair: one entry per asset `measure` measured (no loan; a pension fund only from `startMonth` on), their sum equal to `measure(...).market`; null when either `byAsset` is empty | return the map for an unmeasured pair |
| U2 | monthShock (new) | `market-fall` → the `market` jolt with its figures and both movers; `market-near` → none; `small-account` → none (the euro floor) | `SHOCK_MARKET_MIN_SHARE` 0,05 |
| U3 | monthShock | `market-hand-priced` → no market jolt; `market-unmeasured` → no market jolt | drop the `requiresManualPricing` filter |
| U4 | monthShock | `deed` → the `spending` jolt (12.500 / 2.500 / 10.000) and its three categories in order; `ordinary` → none; a month at 7.000 € on a typical 4.000 € (excess 3.000) → none; a month at 16.000 € on a typical 10.000 € (excess 6.000, above the floor, not double) → none | drop the «at least double» test |
| U5 | monthShock | `cash-payoff` → no jolt; `short-history` → no `spending`; a history whose first two months are empty and the next three hold rows → the median of the three; a history whose first nine months hold income alone and the last three spending → the spending's typical month is the median of the three, the income's of the twelve | count `debt` rows as spending |
| U6 | monthShock | `inheritance` → the `income` jolt; a transfer of 95.000 € into an account in the same month adds nothing | count transfers as income |
| U7 | monthShock | `sale` → `sold`, +15.000, 130.000, 145.000; `sale-after-deposit` → registered 130.000 and salePrice 145.000; `revaluation` → `revalued`, salePrice null; a revaluation of 4.000 € → none; `zeroed-home` → no property jolt, its −130.000 in `unexplained` | drop `leftEarlier` |
| U8 | monthShock | `purchase` → no property jolt; a property absent from the previous snapshot → not measured | drop the «loan born this month» test |
| U9 | monthShock | `pending-effect`, `deleted-loan` and `deleted-property` → no `property` and no `unexplained`; a property with `outstandingDebt` → the same | return the measures when blocked |
| U10 | monthShock | `typed-balance` → `unexplained`, +16.000, `accounts`; the same at 14.000 € (under 5% of 300.000) → none; with `cashflowHistoryStartYear` after the month → none; `sale` → no `unexplained` (its `other` is −35.000) | use `drivers.other` alone |
| U11 | monthShock | on EVERY story: `savings + market − taxes + pension + debtPrincipal + properties + unexplained` equals `netWorth.delta` within a cent; `sale`, `cash-payoff` and `purchase` have `unexplained` 0 | subtract `debtPrincipal` twice |
| U12 | monthShock | a previous net worth of 0 → `no-base`; a dummy snapshot → `dummy`; snapshots two months apart → `gap`; each with no jolt | read a dummy month |
| U13 | monthShock | `two-jolts` → `spending` then `market`; four jolts in a month → the three largest | sort ascending |
| U14 | monthNoteNarrative (new) | the headline of `deed` is «Dicembre 2026: spese per 12.500 €, 10.000 € più di un mese tipico (2500 €).»; of `market-fall` «…: i mercati hanno tolto 9600 € agli investimenti (−8,0%).»; of `sale` «…: Casa venduta a 145.000 €, 15.000 € sopra il valore registrato (130.000 €).»; the detail of each kind; `describeShockAlso` of `two-jolts`; null headline for `ordinary`. it-IT does not group four digits and puts U+00A0 before «€»: each expected string is compared after replacing U+00A0 and U+202F with a space | print `shock.total` where the excess goes |
| U15 | median (new), spendingReview, budgetReview | odd, even, one value, empty → 0; the spending review's and the budget review's existing tests untouched and green | return the lower middle on an even list |
| U16 | negativeIncome | `detectMonthShocks` on `inheritance` with the 14.000 € as two rows of one category, 15.000 € received and an accrued interest paid of −1.000 €: the category's row reads 14.000 | sum `Math.abs(row.amount)` in `topCategories` |

The property's name in the fixture is «Casa».

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, the whole Vitest suite under the three zones, `npx knip` (the
two new modules have no caller until ESP-11: any knip finding on `monthShock.ts` and `monthNoteNarrative.ts` is
expected and named in the commit message). B–E: nothing on screen changes; B is the reading of the
fixture's table against the rule with the owner's four examples (the −7% market, the deed, the home sold at
145.000 €, an ordinary month). F. The owner reads the Italian sentences of U14 — the words are his. G. Nothing
planted.

## 8. Putting it into service

No rule, no index, no migration. Nothing reaches the user with this commit: the PR `develop` → `main` carries a
rule nothing calls yet.

## 9. Documentation

- `doc/guide/nota-ai.md` — NEW, § La regola: the five jolts with their bases and thresholds, the identity, the
  gates (`skipped`, `blocked`, `tracked`), the details, what each sentence prints; § Per-page blind spots: a
  deposit older than twelve months shortens the registered value and the sale price of a sold property, never the
  difference; an instrument bought in the month is in the market and not in its base; a property typed in by hand
  reads as unexplained, not as a revaluation; a property typed to zero with no transfer out reads as unexplained,
  not as a sale; an asset deleted since is outside the market jolt, and while a row of the previous snapshot
  worth something has no asset the month tells neither a property nor an unexplained jolt. A stub in
  AGENTS.md § 3.
- `doc/guide/storico.md` — the Driver's meter returns `marketByAsset`.
- `doc/guide/email-pdf.md` — the spending review's median is the shared one; `doc/guide/cashflow-budget.md` — the
  budget review's too.
- CLAUDE.md — «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10).
- `doc/esperienza/README.md` § 6 — the row of 10 to `implemented`.

## 10. Declared out of scope

- Reading the month from Firestore, the cron, the model, the store → ESP-11.
- Editing and removing a note → ESP-12. The surfaces → ESP-13 (Hall of Fame), ESP-14 (Storico).
- A jolt on a year, on a week, on the running month → not planned (the note is of a closed month).
- A per-account threshold → not planned (the thresholds are the owner's decisions 51–55; reversible there).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-10-nota-ai-regola.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/storico.md (il Driver), doc/guide/compravendita.md (che cosa scrive un evento),
  doc/guide/cashflow.md (§ Expense Sign Convention, la rata che ripaga un prestito) e
  doc/guide/email-pdf.md (la revisione delle spese e il suo mese tipico) PRIMA di scrivere codice in
  quei domini; leggi lib/utils/growthDrivers.ts per intero
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Implementa la spec così com'è scritta, nell'ordine: il terzo metodo del meter (§ 4.1; U1), la
mediana condivisa (§ 4.2; U15), la fixture delle storie (§ 4.4: costruita sul meter VERO), la regola
(§ 4.2, già scritta; U2–U13), le frasi (§ 4.3, già scritte; U14), i documenti del § 9 e la riga 10 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una storia della fixture non dà il risultato atteso della tabella con il
codice del § 4.2 così com'è (me la mostri con le parti dell'identità: la regola è una decisione mia,
non si aggiusta la soglia per far passare il test); l'identità di U11 non chiude su una storia; il
meter vero misura una storia in modo diverso da come la spec la racconta (per esempio il mutuo
chiuso col prezzo); una frase italiana ti sembra sbagliata in un caso (le parole sono mie).

Collaudo: § 7 (A e la lettura della tabella; F la faccio io sulle frasi quando mi dici «pronto»).
Un branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si
committa. A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec, but two shared contracts every later spec of the note reads
(C11, C12), a change to the Driver's meter, and an identity over money that a wrong sign breaks silently.
Estimated size: M (four new source files, one fixture, three touched, 16 tests).
