/**
 * Tests for lib/utils/andamentoMatrix.ts — Patrimonio › Andamento's matrix: each instrument across
 * the twelve months of a year and year to date, from the monthly snapshots.
 *
 * Two readings of the same rows: «Prezzo %» is the UNIT price against the previous month end, so a
 * purchase never moves it; «Valore €» is the value's change NET of the month's trades (gross when the
 * Registro was not read), coloured by that gain on the euro at work. Three absences stay three cells:
 * no snapshot, not held, held without a base. A year, or «Storico»: every month with a snapshot.
 * Fixtures are invented and round; dates sit at noon, the one beside midnight is named in UTC on purpose.
 */

import { describe, expect, it, vi } from 'vitest';
import type { Asset, MonthlySnapshot } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(),
}));

import { buildInstrumentMatrix, listMatrixYears, summarizeMatrix, type AndamentoPeriod, type AndamentoRow, type AndamentoTrade } from '@/lib/utils/andamentoMatrix';
import { hasNoMarketPrice } from '@/lib/utils/assetPerformanceDeltas';

type Row = MonthlySnapshot['byAsset'][number];

function makeAsset(id: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id,
    userId: 'u1',
    ticker: id.toUpperCase(),
    name: `Nome ${id}`,
    type: 'etf',
    assetClass: 'equity',
    currency: 'EUR',
    quantity: 10,
    currentPrice: 100,
    lastPriceUpdate: new Date(0),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

/** A snapshot row priced at `unit` per share: `totalValue = quantity × unit`. */
function row(assetId: string, quantity: number, unit: number, extra: Partial<Row> = {}): Row {
  return { assetId, ticker: assetId.toUpperCase(), name: `Nome ${assetId}`, quantity, price: unit, totalValue: quantity * unit, ...extra };
}

function snapshot(year: number, month: number, byAsset: Row[]): MonthlySnapshot {
  return {
    userId: 'u1',
    year,
    month,
    totalNetWorth: 0,
    liquidNetWorth: 0,
    illiquidNetWorth: 0,
    byAssetClass: {},
    byAsset,
    assetAllocation: {},
    createdAt: new Date(0),
  } as MonthlySnapshot;
}

const PAST_TODAY = { year: 2026, month: 3 };

/** December 2024 then the twelve months of 2025, each built by `rowsOf(slot)`, slot 0 = December. */
function fullYear(rowsOf: (slot: number) => Row[], skip: number[] = []): MonthlySnapshot[] {
  const snapshots = [snapshot(2024, 12, rowsOf(0))];
  for (let month = 1; month <= 12; month++) if (!skip.includes(month)) snapshots.push(snapshot(2025, month, rowsOf(month)));
  return snapshots;
}

function build(input: {
  assets: Asset[];
  snapshots: MonthlySnapshot[];
  trades?: Array<Partial<AndamentoTrade> & { assetId: string; date: Date }> | null;
  today?: { year: number; month: number };
  year?: AndamentoPeriod;
}) {
  return buildInstrumentMatrix({
    year: input.year ?? 2025,
    assets: input.assets,
    snapshots: input.snapshots,
    trades: input.trades === null ? null : (input.trades ?? []).map((t) => ({ type: 'buy' as const, quantity: 0, priceEur: 0, ...t })),
    today: input.today ?? PAST_TODAY,
  });
}

function rowOf(rows: AndamentoRow[], id: string): AndamentoRow {
  const found = rows.find((r) => r.id === id);
  if (!found) throw new Error(`row ${id} not listed`);
  return found;
}

describe('buildInstrumentMatrix — which instruments are listed', () => {
  it('should list an instrument held all year with twelve cells, one sold in May with endValue 0, and drop one never held', () => {
    const assets = [makeAsset('alfa'), makeAsset('beta'), makeAsset('zero')];
    const snapshots = fullYear((slot) => [
      row('alfa', 10, 100),
      ...(slot === 0 || slot <= 5 ? [row('beta', 5, 50)] : [row('beta', 0, 50)]),
      row('zero', 0, 20),
    ]);

    const matrix = build({ assets, snapshots });

    expect(matrix.rows.map((r) => r.id).sort()).toEqual(['alfa', 'beta']);
    expect(rowOf(matrix.rows, 'alfa').cells).toHaveLength(12);
    expect(rowOf(matrix.rows, 'alfa').cells.every((c) => c.held)).toBe(true);
    const beta = rowOf(matrix.rows, 'beta');
    expect(beta.cells.filter((c) => c.held).map((c) => c.month)).toEqual([1, 2, 3, 4, 5]);
    expect(beta.endValue).toBe(0);
  });

  // Seen red (2026-11-29) with the scope cut to the year's own months (`scope = months`).
  it('should list an instrument held only at the previous December, sold before the year began', () => {
    const assets = [makeAsset('alfa'), makeAsset('dicembre')];
    const snapshots = fullYear((slot) => [row('alfa', 10, 100), row('dicembre', slot === 0 ? 4 : 0, 50)]);

    const dicembre = rowOf(build({ assets, snapshots }).rows, 'dicembre');

    expect(dicembre.cells).toHaveLength(12);
    expect(dicembre.cells.some((c) => c.held)).toBe(false);
    expect(dicembre.endValue).toBe(0);
  });

  // Seen red (2026-11-29) with `valuePct` computed on the gross change: a figure that includes a purchase never takes the scale.
  it('should give the gross change no percent to colour when the Registro was not read', () => {
    const assets = [makeAsset('alfa')];
    const snapshots = fullYear((slot) => [row('alfa', slot >= 6 ? 20 : 10, 100)]);

    const gross = rowOf(build({ assets, snapshots, trades: null }).rows, 'alfa');
    const net = rowOf(build({ assets, snapshots, trades: [{ assetId: 'alfa', date: new Date('2025-06-10T12:00:00'), quantity: 10, priceEur: 100 }] }).rows, 'alfa');

    expect(gross.cells[5].valueDelta).toBe(1000);
    expect(gross.cells.every((c) => c.valuePct === null)).toBe(true);
    expect(net.cells[5].valueDelta).toBe(0);
    expect(net.cells[5].valuePct).toBe(0);
  });
});

describe('buildInstrumentMatrix — names, tickers and what is not an instrument', () => {
  it('should keep the name and ticker of the last snapshot row for a deleted instrument', () => {
    const snapshots = fullYear((slot) => [row('gone', 2, 100, slot >= 6 ? { name: 'ETF Alfa', ticker: 'ALFA.MI' } : { name: 'Vecchio', ticker: 'OLD' })]);

    const gone = rowOf(build({ assets: [], snapshots }).rows, 'gone');

    expect(gone.label).toBe('ETF Alfa');
    expect(gone.ticker).toBe('ALFA.MI');
    expect(gone.priced).toBe(true);
  });

  it('should show the alias of a living instrument with a displayTicker', () => {
    const assets = [makeAsset('alfa', { ticker: 'ALFA.MI', displayTicker: 'ALFA' })];
    const alfa = rowOf(build({ assets, snapshots: fullYear(() => [row('alfa', 1, 100)]) }).rows, 'alfa');
    expect(alfa.ticker).toBe('ALFA');
  });

  it('should leave out a bank account and a deleted row that reads like one, and price a deleted negative row as unpriced', () => {
    const assets = [makeAsset('conto', { type: 'cash', assetClass: 'cash' })];
    const snapshots = fullYear(() => [row('conto', 2500, 1), row('vecchioconto', 1200, 1), row('prestito', 1, -5000, { price: -5000 })]);

    const matrix = build({ assets, snapshots });

    expect(matrix.rows.map((r) => r.id)).toEqual(['prestito']);
    expect(rowOf(matrix.rows, 'prestito').priced).toBe(false);
  });
});

describe('buildInstrumentMatrix — «Prezzo %» is the unit price', () => {
  it('should read +2,0% then −2,0% on 100 → 102 → 99,96, January against December, and 0% on a doubled quantity', () => {
    const units = [100, 102, 99.96];
    const snapshots = fullYear((slot) => [
      row('alfa', 10, units[Math.min(slot, 2)]),
      row('beta', slot >= 3 ? 20 : 10, 50),
    ]);

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('beta')], snapshots });

    const alfa = rowOf(matrix.rows, 'alfa');
    expect(alfa.cells[0].pricePct).toBeCloseTo(2, 6);
    expect(alfa.cells[1].pricePct).toBeCloseTo(-2, 6);
    expect(rowOf(matrix.rows, 'beta').cells[2].pricePct).toBeCloseTo(0, 6);
    expect(rowOf(matrix.rows, 'beta').cells[2].valueDelta).toBe(500);
  });
});

describe('buildInstrumentMatrix — what has no market price', () => {
  it('should give a pension fund, a loan and a property no percent but keep their values', () => {
    const assets = [
      makeAsset('fondo', { type: 'pensionFund', assetClass: 'equity' }),
      makeAsset('mutuo', { type: 'loan', assetClass: 'realestate' }),
      makeAsset('casa', { type: 'realestate', assetClass: 'realestate' }),
    ];
    const snapshots = fullYear((slot) => [
      row('fondo', 1000 + slot * 100, 1),
      row('mutuo', 1, -50000 + slot * 500, { price: -50000 + slot * 500 }),
      row('casa', 1, 200000 + slot * 1000),
    ]);

    const matrix = build({ assets, snapshots });

    for (const id of ['fondo', 'mutuo', 'casa']) {
      const r = rowOf(matrix.rows, id);
      expect(r.priced).toBe(false);
      expect(r.cells.every((c) => c.pricePct === null)).toBe(true);
      expect(r.cells.every((c) => c.value !== null)).toBe(true);
      expect(r.ytdPricePct).toBeNull();
    }
  });

  it('should hold hasNoMarketPrice true for the four types and false for an ETF in the realestate class', () => {
    for (const type of ['pensionFund', 'cash', 'loan', 'realestate'] as const) expect(hasNoMarketPrice({ type })).toBe(true);
    expect(hasNoMarketPrice(makeAsset('reit', { type: 'etf', assetClass: 'realestate' }))).toBe(false);
  });
});

describe('buildInstrumentMatrix — «Valore €» and the month with trades', () => {
  it('should read a flat month as 0 € net of a 500 € buy, 500 € with the Registro unread, and mark the month of a buy in the Italian month, never for a baseline', () => {
    const snapshots = fullYear((slot) => [row('alfa', slot >= 4 ? 15 : 10, 100), row('beta', 10, 100)]);
    const trades = [
      { assetId: 'alfa', date: new Date('2025-04-10T12:00:00Z'), quantity: 5, priceEur: 100 },
      // 23:30 UTC of 31 March is 01:30 of 1 April in Italy.
      { assetId: 'beta', date: new Date('2025-03-31T23:30:00Z') },
      { assetId: 'alfa', date: new Date('2025-06-10T12:00:00Z'), isBaseline: true },
    ];

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('beta')], snapshots, trades });

    const alfa = rowOf(matrix.rows, 'alfa');
    expect(matrix.netOfTrades).toBe(true);
    expect(alfa.cells[3].valueDelta).toBe(0);
    expect(alfa.cells[3].valuePct).toBe(0);
    expect(alfa.cells[3].traded).toBe(true);
    const gross = build({ assets: [makeAsset('alfa'), makeAsset('beta')], snapshots, trades: null });
    expect(gross.netOfTrades).toBe(false);
    expect(rowOf(gross.rows, 'alfa').cells[3].valueDelta).toBe(500);
    expect(rowOf(gross.rows, 'alfa').cells[3].traded).toBe(false);
    expect(alfa.cells[5].traded).toBe(false);
    const beta = rowOf(matrix.rows, 'beta');
    expect(beta.cells[3].traded).toBe(true);
    expect(beta.cells[2].traded).toBe(false);
  });
});

describe('buildInstrumentMatrix — the euro gain, net of buys and sales', () => {
  it('should read a sale of half at 110 as +100 € (+10%) and a first buy of 1000 € worth 1020 € as +20 € (+2%), and the YTD net of both', () => {
    // alfa: 10 × 100 until February; 5 sold at 110 in March, the other 5 worth 110 at its end.
    // beta: bought 10 at 100 in June, 102 at June's end, flat after.
    const snapshots = fullYear((slot) => [
      row('alfa', slot >= 3 ? 5 : 10, slot >= 3 ? 110 : 100),
      ...(slot >= 6 ? [row('beta', 10, 102)] : []),
    ]);
    const trades = [
      { assetId: 'alfa', date: new Date('2025-03-14T12:00:00Z'), type: 'sell' as const, quantity: 5, priceEur: 110 },
      { assetId: 'beta', date: new Date('2025-06-02T12:00:00Z'), type: 'buy' as const, quantity: 10, priceEur: 100 },
      // An adjustment moves no money, and a baseline is no trade of the month.
      { assetId: 'beta', date: new Date('2025-07-02T12:00:00Z'), type: 'adjustment' as const, quantity: 10, priceEur: 999 },
    ];

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('beta')], snapshots, trades });

    const alfa = rowOf(matrix.rows, 'alfa');
    expect(alfa.cells[2].valueDelta).toBe(100);
    expect(alfa.cells[2].valuePct).toBeCloseTo(10, 6);
    expect(alfa.ytdValueDelta).toBe(100);
    // The amounts the hover and the line read: sold, bought, and the gross change.
    expect(alfa.cells[2]).toMatchObject({ soldEur: 550, boughtEur: 0, grossValueDelta: -450 });
    const beta = rowOf(matrix.rows, 'beta');
    expect(beta.cells[5]).toMatchObject({ soldEur: 0, boughtEur: 1000, grossValueDelta: 1020 });
    expect(beta.cells[6]).toMatchObject({ soldEur: 0, boughtEur: 0 });
    expect(beta.cells[5].valueDelta).toBe(20);
    expect(beta.cells[5].valuePct).toBeCloseTo(2, 6);
    expect(beta.cells[6].valueDelta).toBe(0);
    expect(beta.ytdValueDelta).toBe(20);
  });
});

describe('buildInstrumentMatrix — an entry with no purchase is no gain (U11)', () => {
  it('should read «no base» for a month entered with no buy in the Registro and start the euro YTD from it, and keep a bought entry net of its buy', () => {
    // casa appears in April at 300.000 (no trade), 301.000 in May; beta is bought in April (10 × 100), 1020 at its end.
    const snapshots = fullYear((slot) => [
      row('alfa', 10, 100),
      ...(slot >= 4 ? [row('casa', 1, slot === 4 ? 300_000 : 301_000)] : []),
      ...(slot >= 4 ? [row('beta', 10, 102)] : []),
    ]);
    const trades = [{ assetId: 'beta', date: new Date('2025-04-08T12:00:00Z'), quantity: 10, priceEur: 100 }];

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('casa'), makeAsset('beta')], snapshots, trades });

    const casa = rowOf(matrix.rows, 'casa');
    expect(casa.cells[3].valueDelta).toBeNull();
    expect(casa.cells[4].valueDelta).toBe(1000);
    expect(casa.ytdValueDelta).toBe(1000);
    const beta = rowOf(matrix.rows, 'beta');
    expect(beta.cells[3].valueDelta).toBe(20);
    expect(beta.ytdValueDelta).toBe(20);

    // The Registro unread: the gross change, the whole value included.
    const gross = build({ assets: [makeAsset('casa')], snapshots, trades: null });
    expect(rowOf(gross.rows, 'casa').cells[3].valueDelta).toBe(300_000);
  });
});

describe('buildInstrumentMatrix — «Storico», every month with a snapshot (U10)', () => {
  it('should draw one column per snapshot across the years, never bridge a gap, and measure «Da sempre» from the first month that holds it', () => {
    // December 2024 and 2025 without March; alfa +1 a month from 100, gamma from June.
    const snapshots = fullYear((slot) => [row('alfa', 10, 100 + slot), ...(slot >= 6 ? [row('gamma', 4, 50 + (slot - 6) * 2)] : [])], [3]);

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('gamma')], snapshots, year: 'all' });

    expect(matrix.period).toBe('all');
    expect(matrix.columns).toHaveLength(12);
    expect(matrix.columns[0]).toEqual({ year: 2024, month: 12 });
    expect(matrix.columns.some((key) => key.year === 2025 && key.month === 3)).toBe(false);
    const alfa = rowOf(matrix.rows, 'alfa');
    expect(alfa.cells[0]).toMatchObject({ year: 2024, month: 12, pricePct: null });
    // April follows a missing March: no base, never bridged to February.
    expect(alfa.cells.find((c) => c.year === 2025 && c.month === 4)?.pricePct).toBeNull();
    expect(alfa.ytdFrom).toEqual({ year: 2024, month: 12 });
    expect(alfa.ytdPricePct).toBeCloseTo(12, 6);
    const gamma = rowOf(matrix.rows, 'gamma');
    expect(gamma.ytdFrom).toEqual({ year: 2025, month: 6 });
    expect(gamma.ytdPricePct).toBeCloseTo((62 / 50 - 1) * 100, 6);
  });
});

describe('buildInstrumentMatrix — year to date', () => {
  it('should measure from December, from the first month of one bought in June, and to the last month of one sold in May', () => {
    // alfa +1 a month from 100; gamma bought in June at 50 rising 2 a month; delta sold after May.
    const snapshots = fullYear((slot) => [
      row('alfa', 10, 100 + slot),
      ...(slot >= 6 ? [row('gamma', 4, 50 + (slot - 6) * 2)] : []),
      ...(slot <= 5 ? [row('delta', 3, 200 - slot * 10)] : []),
      ...(slot === 8 ? [row('eta', 1, 10)] : []),
    ]);

    const trades = [{ assetId: 'gamma', date: new Date('2025-06-03T12:00:00Z'), quantity: 4, priceEur: 50 }];
    const matrix = build({ assets: ['alfa', 'gamma', 'delta', 'eta'].map((id) => makeAsset(id)), snapshots, trades });

    const alfa = rowOf(matrix.rows, 'alfa');
    expect(alfa.ytdFrom).toEqual({ year: 2024, month: 12 });
    expect(alfa.ytdPricePct).toBeCloseTo(12, 6);
    const gamma = rowOf(matrix.rows, 'gamma');
    expect(gamma.ytdFrom).toEqual({ year: 2025, month: 6 });
    expect(gamma.ytdPricePct).toBeCloseTo((62 / 50 - 1) * 100, 6);
    // 248 € held at the end, 200 € of it bought in June: the gain is 48 € (net of the buy since 2026-11-29).
    expect(gamma.ytdValueDelta).toBe(48);
    const delta = rowOf(matrix.rows, 'delta');
    expect(delta.ytdTo).toEqual({ year: 2025, month: 5 });
    expect(delta.ytdPricePct).toBeCloseTo((150 / 200 - 1) * 100, 6);
    expect(rowOf(matrix.rows, 'eta').ytdPricePct).toBeNull();
    expect(rowOf(matrix.rows, 'eta').ytdFrom).toBeNull();
  });

  it('should start the value YTD at the first month when there is no December snapshot', () => {
    const snapshots = fullYear((slot) => [row('alfa', 10, 100 + slot)]).filter((s) => s.year === 2025);

    const alfa = rowOf(build({ assets: [makeAsset('alfa')], snapshots }).rows, 'alfa');

    expect(alfa.ytdValueDelta).toBe(110);
  });
});

describe('buildInstrumentMatrix — the month in progress and the three absences', () => {
  it('should mark only today’s month of today’s year as in progress', () => {
    const snapshots = fullYear(() => [row('alfa', 1, 100)]);
    const current = rowOf(build({ assets: [makeAsset('alfa')], snapshots, today: { year: 2025, month: 7 } }).rows, 'alfa');
    expect(current.cells.filter((c) => c.inProgress).map((c) => c.month)).toEqual([7]);
    const past = rowOf(build({ assets: [makeAsset('alfa')], snapshots }).rows, 'alfa');
    expect(past.cells.some((c) => c.inProgress)).toBe(false);
  });

  it('should leave a missing March empty and April without a change, never bridged, and tell a month not held apart', () => {
    const snapshots = fullYear((slot) => [row('alfa', 1, 100 + slot), ...(slot !== 5 ? [row('beta', 1, 10)] : [])], [3]);

    const matrix = build({ assets: [makeAsset('alfa'), makeAsset('beta')], snapshots });

    const alfa = rowOf(matrix.rows, 'alfa');
    expect(alfa.cells[2]).toMatchObject({ snapshot: false, held: false, pricePct: null, valueDelta: null });
    expect(alfa.cells[3]).toMatchObject({ snapshot: true, held: true, pricePct: null, valueDelta: null });
    expect(matrix.months.some((key) => key.month === 3)).toBe(false);
    expect(rowOf(matrix.rows, 'beta').cells[4]).toMatchObject({ snapshot: true, held: false });
  });

  it('should list the years newest first', () => {
    expect(listMatrixYears([snapshot(2023, 5, []), snapshot(2025, 1, []), snapshot(2024, 12, []), snapshot(2025, 2, [])])).toEqual([2025, 2024, 2023]);
  });
});

describe('summarizeMatrix', () => {
  it('should count the instruments with a YTD and name the best and the worst', () => {
    const snapshots = fullYear((slot) => [row('alfa', 1, 100 + slot), row('beta', 1, 100 - slot), row('casa', 1, 1000)]);
    const assets = [makeAsset('alfa', { name: 'ETF Alfa' }), makeAsset('beta', { name: 'Azione Beta' }), makeAsset('casa', { type: 'realestate', assetClass: 'realestate' })];

    const summary = summarizeMatrix(build({ assets, snapshots }));

    expect(summary).toMatchObject({ priced: 2, up: 1, down: 1 });
    expect(summary.best?.label).toBe('ETF Alfa');
    expect(summary.worst?.label).toBe('Azione Beta');
  });
});
