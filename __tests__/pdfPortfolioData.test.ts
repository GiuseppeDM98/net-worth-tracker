/**
 * The PDF's Patrimonio section weighs and counts as the page does (owner, 2026-12-28): a weight is a share
 * of what is owned, a debt has none, a loan is neither an instrument nor an account and a sold-out
 * position is in no count. Until then the house below read 138%, its mortgage −103%, and the report
 * said «6 strumenti». Invented figures.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Asset, MonthlySnapshot } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { prepareHistoryData, preparePortfolioData, prepareSummaryData } from '@/lib/services/pdfDataService';
import { summarizeUnrealizedGains } from '@/lib/utils/patrimonioSummary';

const asset = (id: string, type: string, assetClass: string, quantity: number): Asset =>
  ({ id, userId: 'u1', ticker: '', name: id, type, assetClass, currency: 'EUR', quantity, currentPrice: 1, lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) }) as Asset;

describe('preparePortfolioData', () => {
  const assets = [
    asset('casa', 'realestate', 'realestate', 200000),
    asset('mutuo', 'loan', 'realestate', 150000),
    asset('fondo', 'etf', 'equity', 90000),
    asset('conto', 'cash', 'cash', 10000),
    asset('venduto', 'etf', 'equity', 0),
    asset('prestito', 'loan', 'cash', 5000),
  ];

  it('weighs on what is owned, and a debt has no weight', () => {
    const data = preparePortfolioData(assets);
    const weight = new Map(data.assets.map((row) => [row.name, row.weight]));
    expect(data.totalValue).toBe(145000);
    expect(weight.get('casa')).toBeCloseTo(66.67, 1);
    expect(weight.get('conto')).toBeCloseTo(3.33, 1);
    expect(weight.get('mutuo')).toBeNull();
    expect(weight.get('prestito')).toBeNull();
  });

  it('counts the loans and the accounts apart, and no sold-out position', () => {
    expect(preparePortfolioData(assets).holdings).toEqual({ instruments: 2, accounts: 1, loans: 2 });
    // An account at zero or in the red is still an account, as in the verdict of Patrimonio.
    const card = asset('carta', 'cash', 'cash', -2000);
    expect(preparePortfolioData([...assets, card, asset('vuoto', 'cash', 'cash', 0)]).holdings).toEqual({ instruments: 2, accounts: 3, loans: 2 });
    expect(preparePortfolioData([]).holdings).toEqual({ instruments: 0, accounts: 0, loans: 0 });
  });
});

describe('the unrealized gain and the TER', () => {
  // Bought at 100, worth 110, beside a house and its mortgage: +10% of what was paid, whatever the net worth.
  const fund = { ...asset('fondo', 'etf', 'equity', 100), currentPrice: 110, averageCost: 100, averageCostEur: 100 } as Asset;

  it('measures the gain on the price of carry, as the Rendimento tile of Patrimonio', () => {
    const assets = [fund, asset('casa', 'realestate', 'realestate', 200000), asset('mutuo', 'loan', 'realestate', 150000)];
    const data = preparePortfolioData(assets);
    expect(data.totalUnrealizedGains).toBeCloseTo(1000, 6);
    expect(data.totalUnrealizedGainsPercent).toBeCloseTo(10, 6);
    expect(data.totalUnrealizedGainsPercent).toBe(summarizeUnrealizedGains(assets).gainPercent);
  });

  it('has no gain and no cost to state when nothing carries one', () => {
    const nothing = { totalUnrealizedGains: null, totalUnrealizedGainsPercent: null, weightedTER: null, annualCost: null };
    expect(preparePortfolioData([asset('conto', 'cash', 'cash', 5000)])).toMatchObject(nothing);
    expect(preparePortfolioData([])).toMatchObject(nothing);
    expect(preparePortfolioData([{ ...fund, totalExpenseRatio: 0.2 }]).weightedTER).toBeCloseTo(0.2, 6);
    // Sold out: its TER costs nothing, it does not average to «0,00%».
    expect(preparePortfolioData([{ ...fund, quantity: 0, totalExpenseRatio: 0.2 }, asset('conto', 'cash', 'cash', 5000)])).toMatchObject(nothing);
  });
});

describe('prepareSummaryData', () => {
  // The Riepilogo exported alone read «0 €» for the net worth.
  it('states the portfolio without the Patrimonio section', () => {
    const context = { assets: [asset('casa', 'realestate', 'realestate', 200000), asset('mutuo', 'loan', 'realestate', 150000)], snapshots: [], generatedAt: new Date(0), allocationTargets: {} };
    const summary = prepareSummaryData({}, context as never, { summary: true } as never);
    expect(summary).toMatchObject({ totalNetWorth: 50000, holdings: { instruments: 1, accounts: 0, loans: 1 } });
    expect(summary.dataCompleteness.assetCount).toBe(2);
  });

  const context = { assets: [asset('fondo', 'etf', 'equity', 6000), asset('conto', 'cash', 'cash', 4000)], snapshots: [], generatedAt: new Date(0), allocationTargets: {} };

  it('leaves null what no section measured', () => {
    const summary = prepareSummaryData({}, context as never, { summary: true } as never);
    expect(summary).toMatchObject({ allocationScore: null, fireProgress: null, incomeToExpenseRatio: null });
    expect(summary.dataCompleteness.expenseCount).toBeNull();
    expect(prepareSummaryData({}, context as never, { summary: true } as never, []).dataCompleteness.expenseCount).toBe(0);
    expect(summary.sectionsIncluded).toEqual(['Riepilogo']);
    // Chosen, and left out of the document for want of snapshots.
    expect(prepareSummaryData({}, context as never, { summary: true, performance: true } as never).sectionsIncluded).toEqual(['Riepilogo']);
  });

  it('measures the distance from the plan without the Allocazione section', () => {
    const targets = { equity: { targetPercentage: 50 }, cash: { targetPercentage: 50 } };
    const summary = prepareSummaryData({}, { ...context, allocationTargets: targets } as never, { summary: true } as never);
    // Two classes ten points away each: 100 − 5 × 10.
    expect(summary.allocationScore).toBeCloseTo(50, 6);
    expect(summary.topAssetClass).toBe('Azionario');
    // The debts over what is invested: every gap read as none, and the plan as met.
    const indebted = { ...context, assets: [...context.assets, asset('prestito', 'loan', 'cash', 15000)], allocationTargets: targets };
    expect(prepareSummaryData({}, indebted as never, { summary: true } as never).allocationScore).toBeNull();
    // A fund at 2× beside a loan: 12.000 of exposure, −3000 of money.
    const leveraged = { ...asset('leva', 'etf', 'equity', 6000), leverageRatio: 2 } as Asset;
    const exposed = { ...context, assets: [leveraged, asset('prestito', 'loan', 'cash', 9000)], allocationTargets: targets };
    expect(prepareSummaryData({}, exposed as never, { summary: true } as never).allocationScore).toBeNull();
  });

  it('has no ratio and no FIRE progress with nothing spent', () => {
    const data = { cashflow: { totalExpenses: 0, incomeToExpenseRatio: 0 }, fire: { fireNumber: 0, progressToFI: 0 } };
    const none = prepareSummaryData(data as never, context as never, { summary: true, cashflow: true, fire: true } as never);
    expect(none).toMatchObject({ fireProgress: null, incomeToExpenseRatio: null });
    const given = { cashflow: { totalIncome: -60, totalExpenses: 800, incomeToExpenseRatio: -0.075 } };
    expect(prepareSummaryData(given as never, context as never, { summary: true, cashflow: true } as never).incomeToExpenseRatio).toBeNull();
    const measured = { cashflow: { totalIncome: 0, totalExpenses: 100, incomeToExpenseRatio: 0 }, fire: { fireNumber: 500000, progressToFI: 0 } };
    expect(prepareSummaryData(measured as never, context as never, { summary: true, cashflow: true, fire: true } as never)).toMatchObject({ fireProgress: 0, incomeToExpenseRatio: 0 });
  });
});

describe('prepareHistoryData', () => {
  const snapshot = (year: number, month: number, totalNetWorth: number) => ({ year, month, totalNetWorth, liquidNetWorth: 0, byAssetClass: {} }) as unknown as MonthlySnapshot;

  it('states no growth rate from a debt or from zero', () => {
    const rows = [snapshot(2026, 1, -20000), snapshot(2026, 6, 10000)];
    const data = prepareHistoryData(rows, rows);
    expect(data).toMatchObject({ totalGrowth: null, totalGrowthAbsolute: 30000 });
    expect(data.yoyComparison[0]).toMatchObject({ growth: 30000, growthPercent: null });
    const grown = [snapshot(2026, 1, 20000), snapshot(2026, 6, 30000)];
    expect(prepareHistoryData(grown, grown).totalGrowth).toBeCloseTo(50, 6);
  });

  it('compares no year made of one snapshot alone', () => {
    const rows = [snapshot(2025, 12, 20000), snapshot(2026, 1, 21000)];
    expect(prepareHistoryData(rows, rows).yoyComparison).toMatchObject([{ year: 2026, startValue: 20000, growth: 1000 }]);
  });
});
