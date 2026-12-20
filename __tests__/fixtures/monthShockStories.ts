/**
 * One closed month told twenty-odd ways, for the rule of a month's jolts (lib/utils/monthShock.ts).
 *
 * Every story is December 2026 of the same invented household: an account, two ETFs worth 120.000 €
 * together, the home «Casa» at 130.000 €, its mortgage of 50.000 €, a net worth of 300.000 € at the
 * end of November, and twelve months of history at 2.500 € of spending and 3.000 € of income.
 *
 * A story says what HAPPENED, never what the figures become: the rows move the account, the property
 * and the loan by the app's own rules (`appliedBalanceEffectsOf`, `appliedDebtRepaymentOf`), `typed`
 * adds what reached an asset with no row (a revaluation, a mortgage's excess, a balance corrected by
 * hand), `prices` moves a unit price. `drivers` and `marketByAsset` come from the REAL meter of Storico,
 * never from a hand-made object: a story whose parts do not add up is a defect of the rule.
 *
 * Invented names and round figures only (WORKFLOW.md rule 6); every row at noon of an Italian day.
 */

import { fromZonedTime } from 'date-fns-tz';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction, AssetTransactionType } from '@/types/assetTransactions';
import type { Expense, ExpenseType } from '@/types/expenses';
import type { PensionContribution } from '@/types/pension';
import { appliedBalanceEffectsOf } from '@/lib/utils/cashSettlement';
import { createGrowthDriverMeter } from '@/lib/utils/growthDrivers';
import { appliedDebtRepaymentOf } from '@/lib/utils/mortgageRepayment';
import type { MonthShockInput } from '@/lib/utils/monthShock';

type SnapshotRow = MonthlySnapshot['byAsset'][number];

/** An asset of today and what it was worth at the end of November (`quantity × price`; 0 = not there yet). */
export interface Holding {
  asset: Asset;
  quantity: number;
  price: number;
}

export const YEAR = 2026;
export const MONTH = 12;
/** The month is closed for the meter: every row of December has happened. */
const TODAY = fromZonedTime('2027-01-05T12:00:00', 'Europe/Rome');
const CREATED = new Date('2020-01-01T12:00:00Z');

// ─── The household ─────────────────────────────────────────────────────────────

const assetOf = (fields: Partial<Asset> & Pick<Asset, 'id' | 'name' | 'type' | 'assetClass'>): Asset =>
  ({ userId: 'u1', ticker: '', currency: 'EUR', quantity: 0, currentPrice: 1, createdAt: CREATED, updatedAt: CREATED, ...fields }) as Asset;

export const account = (id: string, name: string, balance: number): Holding => ({ asset: assetOf({ id, name, type: 'cash', assetClass: 'cash' }), quantity: balance, price: 1 });
export const instrument = (id: string, name: string, quantity: number, price: number, fields: Partial<Asset> = {}): Holding => ({ asset: assetOf({ id, name, type: 'etf', assetClass: 'equity', ...fields }), quantity, price });
export const property = (id: string, name: string, value: number, fields: Partial<Asset> = {}): Holding => ({ asset: assetOf({ id, name, type: 'realestate', assetClass: 'realestate', ...fields }), quantity: value, price: 1 });
export const loan = (id: string, name: string, principal: number, financedAssetId: string): Holding => ({ asset: assetOf({ id, name, type: 'loan', assetClass: 'realestate', financedAssetId }), quantity: principal, price: 1 });
export const fund = (id: string, name: string, value: number): Holding => ({ asset: assetOf({ id, name, type: 'pensionFund', assetClass: 'equity' }), quantity: value, price: 1 });

/** 300.000 € of net worth: 100.000 + 72.000 + 48.000 + 130.000 − 50.000. */
export const household = (): Holding[] => [
  account('conto', 'Conto', 100000),
  instrument('etf-mondo', 'ETF Mondo', 720, 100),
  instrument('etf-europa', 'ETF Europa', 480, 100),
  property('casa', 'Casa', 130000),
  loan('mutuo', 'Mutuo', 50000, 'casa'),
];

/** A household with the November value of one holding changed. */
export const withHolding = (holdings: Holding[], id: string, change: Partial<Holding>): Holding[] => holdings.map((holding) => (holding.asset.id === id ? { ...holding, ...change } : holding));

// ─── The rows ──────────────────────────────────────────────────────────────────

let seq = 0;
function rowOf(type: ExpenseType, dayIso: string, category: string, amount: number, extra: Partial<Expense>): Expense {
  seq += 1;
  return {
    id: `row-${seq}`, userId: 'u1', type, categoryId: `cat-${category}`, categoryName: category, amount, currency: 'EUR',
    date: fromZonedTime(`${dayIso}T12:00:00`, 'Europe/Rome'), linkedCashAssetId: 'conto', createdAt: CREATED, updatedAt: CREATED, ...extra,
  } as Expense;
}

export const spend = (dayIso: string, category: string, amount: number, extra: Partial<Expense> = {}): Expense => rowOf('variable', dayIso, category, -amount, extra);
export const earn = (dayIso: string, category: string, amount: number, extra: Partial<Expense> = {}): Expense => rowOf('income', dayIso, category, amount, extra);
/** A mortgage instalment: `principal` of it repays the loan, the rest is interest. */
export const instalment = (dayIso: string, amount: number, principal: number, debtAssetId = 'mutuo'): Expense =>
  rowOf('debt', dayIso, 'Rata mutuo', -amount, { debtAssetId, debtPrincipalRepaid: principal, debtInterestPaid: amount - principal });
/** A loan repaid early with the account's own money: all principal. */
export const payoff = (dayIso: string, amount: number, debtAssetId = 'mutuo'): Expense =>
  rowOf('debt', dayIso, 'Estinzione', -amount, { debtAssetId, isDebtPayoff: true, debtPrincipalRepaid: amount });
export const transferBetween = (dayIso: string, from: string, to: string, amount: number, extra: Partial<Expense> = {}): Expense =>
  rowOf('transfer', dayIso, 'Trasferimenti', amount, { linkedCashAssetId: from, transferCashAssetId: to, ...extra });

/** Units bought, sold or corrected at a price, with no fee. */
export const tradeOf = (type: AssetTransactionType, dayIso: string, assetId: string, quantity: number, priceEur: number, extra: Partial<AssetTransaction> = {}): AssetTransaction => {
  const date = fromZonedTime(`${dayIso}T12:00:00`, 'Europe/Rome');
  return { id: `trade-${(seq += 1)}`, userId: 'u1', assetId, type, date, quantity, pricePerUnit: priceEur, priceEur, createdAt: CREATED, updatedAt: CREATED, ...extra } as AssetTransaction;
};

/** The `count` months before December 2026, oldest first, as `YYYY-MM`. */
export function monthsBefore(count: number): string[] {
  return Array.from({ length: count }, (_, position) => {
    const index = YEAR * 12 + (MONTH - 1) - count + position;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

/** An ordinary month: the spending split over two categories, the income in one. */
export const ordinaryMonth = (month: string, spending = 2500, income = 3000): Expense[] => [
  spend(`${month}-10`, 'Spesa', spending / 2),
  spend(`${month}-12`, 'Bollette', spending / 2),
  earn(`${month}-27`, 'Stipendio', income),
];

const historyOf = (count: number, spending = 2500, income = 3000): Expense[] => monthsBefore(count).flatMap((month) => ordinaryMonth(month, spending, income));

// ─── The story ─────────────────────────────────────────────────────────────────

export interface StorySpec {
  holdings?: Holding[];
  /** Twelve ordinary months unless told otherwise. */
  history?: Expense[];
  /** December's rows; an ordinary month (2.500 € spent, 3.000 € earned) unless told otherwise. */
  rows?: Expense[];
  /** What reached an asset with no row, on its `quantity` (for a loan, its principal). */
  typed?: Record<string, number>;
  /** December's unit price over November's, per asset. */
  prices?: Record<string, number>;
  /** December's purchases and sales: units at a price, settled on the account with no fee. */
  trades?: AssetTransaction[];
  /** The ledger before December: what a sale's gain is read on. */
  pastTrades?: AssetTransaction[];
  /** What December paid into the pension fund «fondo», as Previdenza records it; the fund is read from January 2026. */
  paidIn?: number;
  /** Assets deleted since: their rows stay in the snapshots. */
  deleted?: string[];
  /** The last word on today's assets, after the snapshots are built. */
  assets?: (assets: Asset[]) => Asset[];
  cashflowHistoryStartYear?: number;
}

const snapshotRow = ({ asset, quantity, price }: Holding): SnapshotRow => ({
  assetId: asset.id, ticker: asset.ticker, name: asset.name, quantity, price, totalValue: (asset.type === 'loan' ? -1 : 1) * quantity * price,
});

/** A month-end photo, its net worth the sum of its rows. */
export function snapshotOf(year: number, month: number, byAsset: SnapshotRow[], extra: Partial<MonthlySnapshot> = {}): MonthlySnapshot {
  const totalNetWorth = byAsset.reduce((total, row) => total + row.totalValue, 0);
  return { userId: 'u1', year, month, totalNetWorth, liquidNetWorth: totalNetWorth, illiquidNetWorth: 0, byAssetClass: {}, byAsset, assetAllocation: {}, createdAt: CREATED, ...extra } as MonthlySnapshot;
}

/** What December's rows and trades moved on each asset's `quantity`, by the app's own settlement rules. */
function movedBy(rows: readonly Expense[], trades: readonly AssetTransaction[]): Map<string, number> {
  const moved = new Map<string, number>();
  const add = (assetId: string, delta: number) => moved.set(assetId, (moved.get(assetId) ?? 0) + delta);
  for (const row of rows) {
    for (const { assetId, delta } of appliedBalanceEffectsOf(row)) add(assetId, delta);
    const repaid = appliedDebtRepaymentOf(row);
    if (repaid) add(repaid.assetId, -repaid.principal);
  }
  for (const trade of trades) {
    // An adjustment sets the units: what it adds is told by `typed`.
    if (trade.type === 'adjustment') continue;
    const units = trade.type === 'buy' ? trade.quantity : -trade.quantity;
    add(trade.assetId, units);
    add('conto', -units * trade.priceEur);
  }
  return moved;
}

/** The input read from two snapshots, measured by the real meter. */
export function measured(previous: MonthlySnapshot, current: MonthlySnapshot, assets: Asset[], expenses: Expense[], cashflowHistoryStartYear?: number, transactions: AssetTransaction[] = [], contributions: PensionContribution[] = []): MonthShockInput {
  const meter = createGrowthDriverMeter({ expenses, transactions, assets, pension: { contributions, startMonth: contributions.length > 0 ? '2026-01' : null }, today: TODAY });
  return {
    year: YEAR, month: MONTH, previous, current, assets, expenses, transactions, cashflowHistoryStartYear,
    drivers: meter.measure(previous, current),
    marketByAsset: meter.marketByAsset(previous, current),
  };
}

export function buildStory(spec: StorySpec = {}): MonthShockInput {
  const holdings = spec.holdings ?? household();
  const rows = spec.rows ?? ordinaryMonth('2026-12');
  const moved = movedBy(rows, spec.trades ?? []);
  const paidAt = fromZonedTime('2026-12-10T12:00:00', 'Europe/Rome');
  const contributions = spec.paidIn ? [{ id: 'paid-in', userId: 'u1', assetId: 'fondo', source: 'tfr', amount: spec.paidIn, date: paidAt, taxYear: 2026, deductible: false, createdAt: paidAt } as PensionContribution] : [];
  const december = holdings.map((holding) => {
    const { id } = holding.asset;
    return { ...holding, quantity: holding.quantity + (moved.get(id) ?? 0) + (spec.typed?.[id] ?? 0), price: holding.price * (spec.prices?.[id] ?? 1) };
  });
  // An asset not there yet (0 in November) is not in November's photo.
  const previous = snapshotOf(2026, 11, holdings.filter((holding) => holding.quantity > 0).map(snapshotRow));
  const current = snapshotOf(YEAR, MONTH, december.map(snapshotRow));
  const today = december.filter(({ asset }) => !spec.deleted?.includes(asset.id)).map(({ asset, quantity, price }) => ({ ...asset, quantity, currentPrice: price }));
  return measured(previous, current, spec.assets ? spec.assets(today) : today, [...(spec.history ?? historyOf(12)), ...rows], spec.cashflowHistoryStartYear, [...(spec.pastTrades ?? []), ...(spec.trades ?? [])], contributions);
}

// ─── The stories ───────────────────────────────────────────────────────────────

const DECEMBER = '2026-12';
const EARNED = earn('2026-12-27', 'Stipendio', 3000);
const ETF_FALL = { 'etf-mondo': 0.92, 'etf-europa': 0.92 };

/** The deed of a purchase: 10.000 € of one-off costs over the ordinary 2.500 €. */
const deedRows = (): Expense[] => [
  ...ordinaryMonth(DECEMBER),
  spend('2026-12-15', 'Notaio', 4000),
  spend('2026-12-15', 'Agenzia', 3500),
  spend('2026-12-15', 'Banca', 2500),
];

/** The home sold at 145.000 €: brought to the price, the mortgage closed out of it, the rest on the account. */
const saleSpec = (): StorySpec => ({
  rows: [...ordinaryMonth(DECEMBER), transferBetween('2026-12-16', 'casa', 'conto', 95000)],
  typed: { casa: 15000 - 50000, mutuo: -50000 },
});

/** A second house: 10.000 € of deposit in November, then 40.000 € of the account's and 100.000 € of a mortgage of 110.000 €. */
export const purchaseSpec = (): StorySpec => ({
  holdings: [...withHolding(household(), 'conto', { quantity: 90000 }), property('casa-nuova', 'Casa nuova', 10000), loan('mutuo-nuovo', 'Mutuo nuovo', 0, 'casa-nuova')],
  history: [...historyOf(12), transferBetween('2026-11-20', 'conto', 'casa-nuova', 10000)],
  rows: [...ordinaryMonth(DECEMBER), transferBetween('2026-12-16', 'conto', 'casa-nuova', 40000)],
  typed: { 'casa-nuova': 100000, conto: 10000, 'mutuo-nuovo': 110000 },
});

const STORIES = {
  ordinary: () => buildStory({ rows: [spend('2026-12-10', 'Spesa', 1300), spend('2026-12-12', 'Bollette', 1300), EARNED], prices: { 'etf-mondo': 1.01, 'etf-europa': 1.01 } }),
  'market-fall': () => buildStory({ prices: ETF_FALL }),
  'market-near': () => buildStory({ prices: { 'etf-mondo': 1.06, 'etf-europa': 1.06 } }),
  'market-hand-priced': () => buildStory({ holdings: [...household(), instrument('quota', 'Quota Alfa', 1000, 100, { type: 'stock', autoUpdatePrice: false })], prices: { quota: 0.5 } }),
  'market-unmeasured': () => {
    const { previous, current, assets, expenses } = buildStory({ prices: ETF_FALL });
    return measured({ ...previous, byAsset: [] }, current, [...assets], [...expenses]);
  },
  deed: () => buildStory({ rows: deedRows() }),
  'cash-payoff': () => buildStory({ rows: [...ordinaryMonth(DECEMBER), payoff('2026-12-18', 20000)] }),
  instalment: () => buildStory({ rows: [...ordinaryMonth(DECEMBER), instalment('2026-12-05', 600, 400)] }),
  'short-history': () => buildStory({ history: historyOf(2), rows: deedRows() }),
  inheritance: () => buildStory({ rows: [...ordinaryMonth(DECEMBER), earn('2026-12-20', 'Eredità', 14000)] }),
  sale: () => buildStory(saleSpec()),
  'sale-after-deposit': () =>
    buildStory({
      holdings: withHolding(withHolding(household(), 'casa', { quantity: 120000 }), 'conto', { quantity: 110000 }),
      history: [...historyOf(12), transferBetween('2026-10-15', 'casa', 'conto', 10000)],
      rows: [...ordinaryMonth(DECEMBER), transferBetween('2026-12-16', 'casa', 'conto', 85000)],
      typed: { casa: 15000 - 50000, mutuo: -50000 },
    }),
  // The instalment of the month repaid 400 € first: the price closed what was left of the mortgage.
  'sale-with-instalment': () =>
    buildStory({
      rows: [...ordinaryMonth(DECEMBER), instalment('2026-12-05', 600, 400), transferBetween('2026-12-16', 'casa', 'conto', 95400)],
      typed: { casa: 15000 - 49600, mutuo: -49600 },
    }),
  'sale-below': () => buildStory({ rows: [...ordinaryMonth(DECEMBER), transferBetween('2026-12-16', 'casa', 'conto', 65000)], typed: { casa: -15000 - 50000, mutuo: -50000 } }),
  revaluation: () => buildStory({ typed: { casa: 15000 } }),
  // A property typed as 1 × its value, as the form wrote it once: its revaluation is a PRICE move.
  'revaluation-by-price': () => buildStory({ holdings: withHolding(household(), 'casa', { quantity: 1, price: 130000 }), prices: { casa: 145 / 130 } }),
  'debt-corrected': () => buildStory({ typed: { mutuo: -20000 } }),
  purchase: () => buildStory(purchaseSpec()),
  // The same deed with its costs among the rows: a jolt of spending beside the house.
  'purchase-with-costs': () => buildStory({ ...purchaseSpec(), rows: [...deedRows(), transferBetween('2026-12-16', 'conto', 'casa-nuova', 40000)] }),
  // A mortgage already open gives 50.000 € more, straight into the works.
  'mortgage-grown': () => buildStory({ typed: { casa: 50000, mutuo: 50000 } }),
  // A split of two for one, recorded as an adjustment: twice the units at half the price.
  split: () => buildStory({ pastTrades: [tradeOf('buy', '2026-01-15', 'etf-mondo', 720, 50)], trades: [tradeOf('adjustment', '2026-12-10', 'etf-mondo', 1440, 25)], typed: { 'etf-mondo': 720 }, prices: { 'etf-mondo': 0.5 } }),
  // 100 units sold at 120 €, bought at 60: 6.000 € of gain, 1.560 € withheld, no row.
  'taxed-sale': () =>
    buildStory({
      holdings: withHolding(household(), 'etf-mondo', { asset: { ...household()[1].asset, taxRate: 26 } }),
      pastTrades: [tradeOf('buy', '2026-01-15', 'etf-mondo', 720, 60)],
      trades: [tradeOf('sell', '2026-12-10', 'etf-mondo', 100, 120)],
      typed: { conto: -1560 },
    }),
  'pension-paid-in': () => buildStory({ holdings: [...household(), fund('fondo', 'Fondo', 50000)], paidIn: 1500, typed: { fondo: 2000 } }),
  'first-purchase': () =>
    buildStory({
      holdings: [account('conto', 'Conto', 290000), instrument('etf-mondo', 'ETF Mondo', 100, 100)],
      trades: [tradeOf('buy', '2026-12-03', 'etf-mondo', 900, 100)],
      prices: { 'etf-mondo': 0.96 },
    }),
  'pending-effect': () =>
    buildStory({
      typed: { casa: 15000 },
      assets: (assets) => assets.map((asset) => (asset.id === 'casa' ? { ...asset, scheduledEffects: [{ dateIso: '2026-12-20', deltas: [{ assetId: 'casa', signedDelta: 5000 }] }] } : asset)),
    }),
  'pending-transfer': () => buildStory({ rows: [...ordinaryMonth(DECEMBER), transferBetween('2026-12-31', 'casa', 'conto', 10000, { balancePending: true })] }),
  'deleted-loan': () => buildStory({ ...saleSpec(), deleted: ['mutuo'] }),
  'deleted-property': () => buildStory({ ...saleSpec(), deleted: ['casa'] }),
  'zeroed-home': () => buildStory({ typed: { casa: -130000 } }),
  'typed-balance': () => buildStory({ typed: { conto: 16000 } }),
  'small-account': () => buildStory({ holdings: [account('conto', 'Conto', 10000), instrument('etf-mondo', 'ETF Mondo', 50, 100)], prices: { 'etf-mondo': 0.92 } }),
  'two-jolts': () => buildStory({ rows: deedRows(), prices: ETF_FALL }),
} satisfies Record<string, () => MonthShockInput>;

export type StoryName = keyof typeof STORIES;
export const STORY_NAMES = Object.keys(STORIES) as StoryName[];

export const story = (name: StoryName): MonthShockInput => STORIES[name]();
