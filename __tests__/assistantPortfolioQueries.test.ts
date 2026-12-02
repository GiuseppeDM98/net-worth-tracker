/**
 * The Assistente's portfolio queries (lib/utils/assistantPortfolioQueries.ts): the trades of a period
 * and their totals, the dividends received and announced as two figures, the month-end and the daily
 * history, an instrument's unit price only where it has a market price. Pure: no `vi.mock`; green in
 * `Europe/Rome` and `TZ=UTC`. Every fixture sits at Italian noon except the one beside midnight,
 * which is named by its UTC instant. Figures invented and round.
 *
 * Each rule was seen red by the session that wrote it (2026-11-30): the day read with
 * `toISOString()`; quantity × price on an adjustment; the fee netted into the realised result; an
 * unknown realised result counted as zero silently; the totals of the shown lines; the empty name
 * matched; one side for received and announced; zero for an unconverted dividend; groups by the
 * stored name; the oldest 60 months; the dummies always dropped; a unit price on what has no market
 * price; the first 120 days.
 */

import { describe, expect, it, vi } from 'vitest';
// allocationUtils (the class labels) pulls the client SDK: mocked, as advicePlan.test.ts does.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { fromZonedTime } from 'date-fns-tz';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { Dividend } from '@/types/dividend';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import { DELETED_INSTRUMENT_NAME } from '@/lib/utils/instrumentArchive';
import {
  dividendTotals,
  instrumentDays,
  instrumentMonths,
  listTrades,
  netWorthDays,
  netWorthMonths,
  resolveInstruments,
} from '@/lib/utils/assistantPortfolioQueries';

const noon = (iso: string) => fromZonedTime(`${iso}T12:00:00`, 'Europe/Rome');

type TestAsset = Pick<Asset, 'id' | 'name' | 'ticker' | 'displayTicker' | 'type'>;
const ALFA: TestAsset = { id: 'a-alfa', name: 'ETF Alfa', ticker: 'ALFA.MI', displayTicker: 'ALFA', type: 'etf' };
const BETA: TestAsset = { id: 'a-beta', name: 'Azione Beta', ticker: 'BETA.MI', type: 'stock' };
const FONDO: TestAsset = { id: 'a-fondo', name: 'Fondo Gamma', ticker: '', type: 'pensionFund' };
const CASA: TestAsset = { id: 'a-casa', name: 'Casa Delta', ticker: '', type: 'realestate' };
const MUTUO: TestAsset = { id: 'a-mutuo', name: 'Mutuo Epsilon', ticker: '', type: 'loan' };
const ASSETS = [ALFA, BETA, FONDO, CASA, MUTUO];

let tradeSeq = 0;
function trade(fields: Partial<AssetTransaction> & Pick<AssetTransaction, 'assetId' | 'type' | 'quantity' | 'priceEur'> & { day?: string }): AssetTransaction {
  const { day, ...rest } = fields;
  tradeSeq += 1;
  return {
    id: `t-${String(tradeSeq).padStart(4, '0')}`,
    userId: 'user-1',
    date: day ? noon(day) : noon('2026-03-10'),
    pricePerUnit: fields.priceEur,
    ...rest,
  } as AssetTransaction;
}

const ALL = { from: '2000-01-01', to: '2100-12-31', instrumentIds: null };

describe('listTrades', () => {
  it('lists the trades of a period newest first, by the Italian day, without the baseline; an adjustment has no total', () => {
    const trades = [
      trade({ id: 't-base', assetId: ALFA.id, type: 'buy', quantity: 5, priceEur: 90, day: '2025-01-02', isBaseline: true }),
      trade({ id: 't-b1', assetId: ALFA.id, type: 'buy', quantity: 10, priceEur: 100, day: '2026-02-01' }),
      trade({ id: 't-b2', assetId: BETA.id, type: 'buy', quantity: 2, priceEur: 50, day: '2026-02-01' }),
      // 23:30 UTC of 31 December is 00:30 of 1 January in Italy: the next year.
      { ...trade({ id: 't-eve', assetId: BETA.id, type: 'buy', quantity: 1, priceEur: 40 }), date: new Date('2025-12-31T23:30:00Z') },
      trade({ id: 't-adj', assetId: ALFA.id, type: 'adjustment', quantity: 20, priceEur: 95, day: '2026-03-01' }),
    ];

    const result = listTrades(trades, ASSETS, { from: '2026-01-01', to: '2026-12-31', instrumentIds: null });

    expect(result.lines.map((line) => line.date)).toEqual(['2026-03-01', '2026-02-01', '2026-02-01', '2026-01-01']);
    // Two trades of one day: a fixed order, whatever the input order.
    expect(result.lines.slice(1, 3).map((line) => line.instrument)).toEqual(['Azione Beta', 'ETF Alfa']);
    expect(result.lines.some((line) => line.quantity === 5 && line.priceEur === 90)).toBe(false);
    const adjustment = result.lines[0];
    expect(adjustment).toMatchObject({ type: 'adjustment', quantity: 20, priceEur: 95, totalEur: null });
    expect(result.totals.boughtEur).toBe(1000 + 100 + 40);
    expect(result.totals.soldEur).toBe(0);
  });

  // Red when the rateo is listed unsigned.
  it('lists a bond’s rateo signed by the cash it moved, null on a trade without one', () => {
    const trades = [
      trade({ id: 't-r1', assetId: ALFA.id, type: 'buy', quantity: 10, priceEur: 100, accruedInterestEur: 60, day: '2026-01-10' }),
      trade({ id: 't-r2', assetId: ALFA.id, type: 'sell', quantity: 4, priceEur: 101, accruedInterestEur: 12.5, day: '2026-02-10' }),
      trade({ id: 't-r3', assetId: ALFA.id, type: 'buy', quantity: 1, priceEur: 100, day: '2026-03-10' }),
    ];

    const byId = new Map(listTrades(trades, ASSETS, ALL).lines.map((line) => [line.date, line.accruedEur]));

    expect(byId.get('2026-01-10')).toBe(-60);
    expect(byId.get('2026-02-10')).toBe(12.5);
    expect(byId.get('2026-03-10')).toBeNull();
  });

  it('gives a sale its realised result against the average cost, fees and withheld tax apart', () => {
    const trades = [
      trade({ assetId: ALFA.id, type: 'buy', quantity: 10, priceEur: 100, fees: 5, day: '2026-01-10' }),
      trade({ id: 't-sell', assetId: ALFA.id, type: 'sell', quantity: 4, priceEur: 130, fees: 3, withheldTaxEur: 20, settledTotalEur: 517, day: '2026-02-10' }),
    ];

    const result = listTrades(trades, ASSETS, ALL);

    const sale = result.lines.find((line) => line.type === 'sell');
    expect(sale).toMatchObject({ totalEur: 520, realizedEur: 120, feesEur: 3, withheldTaxEur: 20, settledEur: 517 });
    expect(result.totals).toEqual({ boughtEur: 1000, soldEur: 520, feesEur: 8, realizedEur: 120, realizedUnknown: 0, withheldTaxEur: 20 });
    expect(result.lines.find((line) => line.type === 'buy')).toMatchObject({ settledEur: null, withheldTaxEur: null, realizedEur: null });
  });

  it('lists a history that does not replay with no realised result, and counts it as unknown', () => {
    // A sale of units never bought: the replay refuses the history.
    const trades = [trade({ assetId: BETA.id, type: 'sell', quantity: 5, priceEur: 60, day: '2026-02-10' })];

    const result = listTrades(trades, ASSETS, ALL);

    expect(result.rows).toBe(1);
    expect(result.lines[0]).toMatchObject({ type: 'sell', totalEur: 300, realizedEur: null });
    expect(result.totals.realizedUnknown).toBe(1);
    expect(result.totals.realizedEur).toBe(0);
  });

  it('shows at most the limit and totals ALL the matching rows', () => {
    const trades = Array.from({ length: 130 }, (_, index) =>
      trade({ assetId: ALFA.id, type: 'buy', quantity: 1, priceEur: 10, day: `2026-0${1 + (index % 9)}-15` }));

    const result = listTrades(trades, ASSETS, ALL, 100);

    expect(result.lines).toHaveLength(100);
    expect(result.rows).toBe(130);
    expect(result.omitted).toBe(30);
    expect(result.totals.boughtEur).toBe(1300);
  });

  it('names a deleted instrument «Strumento eliminato»', () => {
    const result = listTrades([trade({ assetId: 'gone', type: 'buy', quantity: 1, priceEur: 10 })], ASSETS, ALL);

    expect(result.lines[0]).toMatchObject({ instrument: DELETED_INSTRUMENT_NAME, ticker: '' });
  });
});

describe('resolveInstruments', () => {
  it('finds a name folded, a ticker, a display ticker and a partial name', () => {
    expect([...resolveInstruments(['etf alfa'], ASSETS).ids!]).toEqual([ALFA.id]);
    expect([...resolveInstruments(['beta.mi'], ASSETS).ids!]).toEqual([BETA.id]);
    expect([...resolveInstruments(['ALFA'], ASSETS).ids!]).toEqual([ALFA.id]);
    expect([...resolveInstruments(['gamma'], ASSETS).ids!]).toEqual([FONDO.id]);
    expect(resolveInstruments(undefined, ASSETS)).toEqual({ ids: null, unknown: [] });
  });

  // The owner's collaudo (2026-11-30): «MOND» answered «Nessun titolo» for MOND.DE. Seen red without the stem.
  it('finds a ticker without its exchange suffix', () => {
    const mond: TestAsset = { id: 'a-mondo', name: 'Indice Globale', ticker: 'MOND.DE', type: 'etf' };

    expect([...resolveInstruments(['mond'], [...ASSETS, mond]).ids!]).toEqual([mond.id]);
    expect([...resolveInstruments(['MOND.DE'], [...ASSETS, mond]).ids!]).toEqual([mond.id]);
  });

  it('returns a miss and an empty name as unknown', () => {
    const result = resolveInstruments(['Zeta', '  '], ASSETS);

    expect(result.unknown).toEqual(['Zeta', '  ']);
    expect(result.ids!.size).toBe(0);
  });
});

let dividendSeq = 0;
function dividend(fields: Partial<Dividend> & { day: string; net: number }): Dividend {
  const { day, net, ...rest } = fields;
  dividendSeq += 1;
  return {
    id: `d-${dividendSeq}`,
    userId: 'user-1',
    assetId: ALFA.id,
    assetTicker: 'ALFA',
    assetName: 'ETF Alfa',
    exDate: noon(day),
    paymentDate: noon(day),
    dividendPerShare: 1,
    quantity: 1,
    grossAmount: net + 10,
    taxAmount: 10,
    netAmount: net,
    currency: 'EUR',
    dividendType: 'ordinary',
    isAutoGenerated: false,
    ...rest,
  } as Dividend;
}

describe('dividendTotals', () => {
  const TODAY = '2026-06-15';

  it('keeps received and announced apart, by the payment day', () => {
    const dividends = [
      dividend({ day: '2026-06-14', net: 40 }),
      dividend({ day: '2026-06-16', net: 90, dividendType: 'coupon', isProvisional: true }),
    ];

    const result = dividendTotals(dividends, ASSETS, ALL, 'year', TODAY);

    expect(result.total.received).toEqual({ gross: 50, tax: 10, net: 40, count: 1 });
    expect(result.total.announced).toEqual({ gross: 100, tax: 10, net: 90, count: 1 });
    expect(Object.keys(result.total).sort()).toEqual(['announced', 'key', 'received']);
    expect(result.provisional).toBe(1);
  });

  it('counts a foreign dividend at its euro amounts, or at its native amount when it has none', () => {
    const dividends = [
      dividend({ day: '2026-03-10', net: 100, currency: 'USD', grossAmountEur: 80, taxAmountEur: 8, netAmountEur: 72 }),
      dividend({ day: '2026-03-11', net: 50, currency: 'USD' }),
    ];

    const result = dividendTotals(dividends, ASSETS, ALL, 'month', TODAY);

    expect(result.total.received).toEqual({ gross: 80 + 60, tax: 8 + 10, net: 72 + 50, count: 2 });
    expect(result.unconverted).toBe(1);
  });

  it('groups by month ascending, by kind under its Italian label, by instrument by size under its name today', () => {
    const dividends = [
      dividend({ day: '2026-04-10', net: 30, assetName: 'Vecchio nome Alfa' }),
      dividend({ day: '2026-02-10', net: 30 }),
      dividend({ day: '2026-03-10', net: 100, assetId: BETA.id, assetName: 'Azione Beta' }),
      dividend({ day: '2026-03-20', net: 10, assetId: BETA.id, assetName: 'Azione Beta', dividendType: 'coupon' }),
    ];

    expect(dividendTotals(dividends, ASSETS, ALL, 'month', TODAY).groups.map((group) => group.key)).toEqual(['2026-02', '2026-03', '2026-04']);
    expect(dividendTotals(dividends, ASSETS, ALL, 'kind', TODAY).groups.map((group) => group.key)).toContain('Cedola');
    const byInstrument = dividendTotals(dividends, ASSETS, ALL, 'instrument', TODAY).groups;
    expect(byInstrument.map((group) => [group.key, group.received.net])).toEqual([['Azione Beta', 110], ['ETF Alfa', 60]]);
  });
});

function snapshot(year: number, month: number, fields: Partial<MonthlySnapshot> = {}): MonthlySnapshot {
  return {
    userId: 'user-1',
    year,
    month,
    totalNetWorth: 1000 * month,
    liquidNetWorth: 500 * month,
    illiquidNetWorth: 500 * month,
    byAssetClass: { equity: 600, cash: 400 },
    byAsset: [],
    ...fields,
  } as MonthlySnapshot;
}

describe('netWorthMonths', () => {
  it('returns the months between two, ascending, the classes under their Italian labels', () => {
    const snapshots = [snapshot(2026, 3), snapshot(2026, 1), snapshot(2026, 2), snapshot(2025, 12)];

    const result = netWorthMonths(snapshots, '2026-01', '2026-02', false);

    expect(result.points).toEqual([
      { month: '2026-01', netWorth: 1000, liquid: 500, byClass: { Azioni: 600, Liquidità: 400 } },
      { month: '2026-02', netWorth: 2000, liquid: 1000, byClass: { Azioni: 600, Liquidità: 400 } },
    ]);
    expect(result.omitted).toBe(0);
  });

  it('keeps the newest 60 of 70 months', () => {
    const snapshots = Array.from({ length: 70 }, (_, index) => snapshot(2020 + Math.floor(index / 12), (index % 12) + 1));

    const result = netWorthMonths(snapshots, '2000-01', '2100-12', false);

    expect(result.points).toHaveLength(60);
    expect(result.omitted).toBe(10);
    expect(result.points[0].month).toBe('2020-11');
    expect(result.points[59].month).toBe('2025-10');
  });

  it('follows the dummy preference', () => {
    const snapshots = [snapshot(2026, 1), snapshot(2026, 2, { isDummy: true })];

    expect(netWorthMonths(snapshots, '2026-01', '2026-12', false).points.map((point) => point.month)).toEqual(['2026-01']);
    expect(netWorthMonths(snapshots, '2026-01', '2026-12', true).points.map((point) => point.month)).toEqual(['2026-01', '2026-02']);
  });
});

const row = (asset: TestAsset, quantity: number, totalValue: number) =>
  ({ assetId: asset.id, ticker: asset.ticker ?? '', name: asset.name, quantity, price: quantity > 0 ? totalValue / quantity : 0, totalValue });

describe('instrumentMonths and instrumentDays', () => {
  const snapshots = [
    snapshot(2026, 2, { byAsset: [row(ALFA, 10, 1100), row(FONDO, 5000, 5000), row(CASA, 1, 200000), row(MUTUO, 1, -100000)] }),
    snapshot(2026, 1, { byAsset: [row(ALFA, 10, 1000)] }),
  ];
  const day = (iso: string, assets: DailyPoint['assets']): DailyPoint =>
    ({ iso, netWorth: 1000, liquid: 500, byClass: { equity: 1000 }, assets, at: `${iso}T20:00:00Z` });

  it('gives an instrument its quantity, unit price and value month by month', () => {
    const result = instrumentMonths(snapshots, ALFA, '2026-01', '2026-12', false);

    expect(result.points).toEqual([
      { month: '2026-01', quantity: 10, unitPrice: 100, value: 1000 },
      { month: '2026-02', quantity: 10, unitPrice: 110, value: 1100 },
    ]);
  });

  it('gives a pension fund, a property and a loan no unit price, by month and by day', () => {
    for (const asset of [FONDO, CASA, MUTUO]) {
      const months = instrumentMonths(snapshots, asset, '2026-01', '2026-12', false).points;
      expect(months).toHaveLength(1);
      expect(months[0].unitPrice).toBeNull();
      const days = instrumentDays([day('2026-11-01', { [asset.id]: { q: 5000, v: 5000 } })], asset);
      expect(days).toEqual([{ day: '2026-11-01', quantity: 5000, unitPrice: null, value: 5000 }]);
    }
    expect(instrumentDays([day('2026-11-01', { [ALFA.id]: { q: 10, v: 1200 } })], ALFA)[0].unitPrice).toBe(120);
  });

  it('skips the days without the instrument, and keeps the last 120 days', () => {
    expect(instrumentDays([day('2026-11-01', {}), day('2026-11-02', { [ALFA.id]: { q: 1, v: 10 } })], ALFA).map((point) => point.day)).toEqual(['2026-11-02']);

    const points = Array.from({ length: 130 }, (_, index) => day(`d-${String(index).padStart(3, '0')}`, {}));
    const result = netWorthDays(points);

    expect(result).toHaveLength(120);
    expect(result[0].day).toBe('d-010');
    expect(result[0].byClass).toEqual({ Azioni: 1000 });
  });
});
