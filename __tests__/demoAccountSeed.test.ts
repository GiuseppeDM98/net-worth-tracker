/**
 * Tests for scripts/demoAccount.ts (the seed; `isDemoUid` is in demoAccount.test.ts) — the public demo account as documents (2026-12-07), held against
 * the app's own rules: the targets' validation, the conversion of money targets to exposure,
 * Allocazione's engine, the ledger's replay, the snapshot job's totals. The amounts are the
 * builder's invented ones; nothing here is read from an account.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', async (original) => ({ ...(await original<typeof import('firebase/firestore')>()), doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { calculateCurrentAllocation, compareAllocations } from '@/lib/services/assetAllocationService';
import { calculateTotalValue } from '@/lib/services/assetService';
import { replayTransactions } from '@/lib/utils/assetTransactionUtils';
import { getNextCouponDate } from '@/lib/utils/couponUtils';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { findSliceTargetProblem, sliceSettings } from '@/lib/utils/settingsDraft';
import { findSubCategoryRenames } from '@/lib/utils/subCategoryRename';
import { readTargetsAsExposure } from '@/lib/utils/targetsExposure';
import type { Asset, AssetAllocationSettings, AssetAllocationTarget } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import {
  DEMO_HISTORY_MONTHS,
  DEMO_INSTRUMENTS,
  DEMO_INVESTED_EUR,
  DEMO_MONEY_PLAN,
  DEMO_RESERVE_EUR,
  DEMO_TARGETS,
  buildDemoAccount,
  readDemoDoor,
} from '../scripts/demoAccount';

const NOW = new Date('2026-12-07T11:00:00.000Z');
const build = (now = NOW) => buildDemoAccount({ uid: 'demo-uid', email: 'demo@example.com', now });
const assetsOf = (account: ReturnType<typeof build>) => account.assets.map((asset) => ({ id: asset.id, ...asset.data }) as unknown as Asset);

describe('the demo plan', () => {
  it('spreads the invested money over the instruments: the shares sum 100', () => {
    expect(DEMO_INSTRUMENTS.reduce((sum, instrument) => sum + instrument.planPct, 0)).toBeCloseTo(100, 6);
  });

  it('is a document Impostazioni would save as it is', () => {
    const slices = sliceSettings(build().settings as unknown as AssetAllocationSettings, {} as AssetAllocationTarget);
    expect(slices.allocazione.autoCalculate).toBe(false);
    expect(findSliceTargetProblem(slices.allocazione)).toBeNull();
    expect(findSubCategoryRenames(slices.allocazione)).toEqual([]);
  });

  it('is the money plan read as exposure, by the app’s own conversion', () => {
    const reading = readTargetsAsExposure(DEMO_MONEY_PLAN, assetsOf(build()));
    expect(reading).not.toBeNull();
    expect(reading!.targets).toEqual(DEMO_TARGETS);
    expect(reading!.leverage).toBeCloseTo(1.04, 6);
  });

  it('pins on every leaf an instrument the account holds', () => {
    const held = new Set(assetsOf(build()).map((asset) => asset.isin));
    const codes: string[] = [];
    for (const entry of Object.values(DEMO_TARGETS)) {
      if (entry.instrument) codes.push(entry.instrument);
      for (const sub of Object.values(entry.subTargets ?? {})) {
        if (typeof sub === 'number') continue;
        if (sub.instrument) codes.push(sub.instrument);
        for (const specific of sub.specificAssets ?? []) if (specific.instrument) codes.push(specific.instrument);
      }
    }
    expect(codes).toHaveLength(DEMO_INSTRUMENTS.length);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(held.has(code)).toBe(true);
  });
});

describe('the demo portfolio', () => {
  it('is worth the round figure: 170.000 invested and 30.000 on the accounts, to the rounding of whole units', () => {
    const assets = assetsOf(build());
    const cash = assets.filter((asset) => asset.type === 'cash');
    expect(calculateTotalValue(cash)).toBe(DEMO_RESERVE_EUR);
    const invested = calculateTotalValue(assets.filter((asset) => asset.type !== 'cash'));
    expect(Math.abs(invested - DEMO_INVESTED_EUR)).toBeLessThan(1500);
  });

  it('reads on Allocazione slightly off the plan: crypto to sell, bonds to buy, no row outside the targets', () => {
    const result = compareAllocations(assetsOf(build()), DEMO_TARGETS);
    expect(result.byAssetClass.crypto.action).toBe('VENDI');
    expect(result.byAssetClass.bonds.action).toBe('COMPRA');
    expect(result.byAssetClass.cash.differenceValue).toBeCloseTo(0, 2);
    for (const row of Object.values(result.bySubCategory)) expect(row.untargeted).toBeUndefined();
    // No class is further than a few points of the base from its target: off, not broken.
    for (const row of Object.values(result.byAssetClass)) expect(Math.abs(row.difference)).toBeLessThan(6);
  });

  it('holds every instrument for what its ledger says', () => {
    const account = build();
    for (const asset of assetsOf(account).filter((item) => item.type !== 'cash')) {
      const trades = account.trades.filter((trade) => trade.data.assetId === asset.id).map((trade) => ({ id: trade.id, ...trade.data }) as unknown as AssetTransaction);
      expect(trades.length).toBeGreaterThan(0);
      const state = replayTransactions(trades);
      expect(asset.quantity).toBe(state.quantity);
      expect(asset.quantity).toBeGreaterThan(0);
      expect(asset.averageCost).toBeCloseTo(state.averageCost!, 8);
      expect(asset.averageCostEur).toBeCloseTo(state.averageCostEur!, 8);
    }
    expect(account.ledgerMeta.migratedAssetCount).toBe(DEMO_INSTRUMENTS.length);
  });

  it('buys a government bond in lots of 1.000 of nominal, priced per euro of nominal', () => {
    for (const asset of assetsOf(build()).filter((item) => item.type === 'bond')) {
      expect(asset.quantity % 1000).toBe(0);
      expect(asset.currentPrice).toBeGreaterThan(0.9);
      expect(asset.currentPrice).toBeLessThan(1.2);
      expect(asset.bondDetails?.maturityDate.getTime()).toBeGreaterThan(NOW.getTime());
    }
  });

  it('takes the day’s quote and the quote’s name when the seed has them', () => {
    const quotedAt = new Date('2026-12-07T16:35:00.000Z');
    const account = buildDemoAccount({ uid: 'demo-uid', email: 'demo@example.com', now: NOW, quotes: { vall: { price: 5, name: 'Fondo Ornitorinco', quotedAt } } });
    const vall = assetsOf(account).find((asset) => asset.id === 'demo-vall')!;
    expect(vall).toMatchObject({ currentPrice: 5, name: 'Fondo Ornitorinco', lastQuoteAt: quotedAt });
    expect(account.snapshots.at(-1)!.data.byAsset).toContainEqual(expect.objectContaining({ assetId: 'demo-vall', price: 5, name: 'Fondo Ornitorinco' }));
  });
});

describe('the demo history', () => {
  it('is twelve past months and the running one, each adding up', () => {
    const { snapshots } = build();
    expect(snapshots).toHaveLength(DEMO_HISTORY_MONTHS + 1);
    expect(snapshots[0].id).toBe('demo-uid-2025-12');
    expect(snapshots.at(-1)!.id).toBe('demo-uid-2026-12');
    for (const { data } of snapshots) {
      const rows = data.byAsset as Array<{ totalValue: number; quantity: number }>;
      const total = rows.reduce((sum, row) => sum + row.totalValue, 0);
      expect(data.totalNetWorth as number).toBeCloseTo(total, 2);
      expect(Object.values(data.byAssetClass as Record<string, number>).reduce((sum, value) => sum + value, 0)).toBeCloseTo(total, 1);
      for (const row of rows) expect(row.quantity).toBeGreaterThanOrEqual(0);
    }
  });

  it('ends on today’s portfolio, split by class as the snapshot job splits it', () => {
    const account = build();
    const assets = assetsOf(account);
    const last = account.snapshots.at(-1)!.data;
    expect(last.totalNetWorth as number).toBeCloseTo(calculateTotalValue(assets), 2);
    const allocation = calculateCurrentAllocation(assets);
    for (const [assetClass, value] of Object.entries(allocation.byAssetClass)) {
      if (value === 0) continue;
      expect((last.byAssetClass as Record<string, number>)[assetClass]).toBeCloseTo(value, 1);
    }
  });

  it('never leaves an account in the red, and moves the current account by what was saved', () => {
    const { snapshots, expenses } = build();
    const balanceOf = (index: number, assetId: string) => (snapshots[index].data.byAsset as Array<{ assetId: string; totalValue: number }>).find((row) => row.assetId === assetId)!.totalValue;
    for (let i = 0; i < snapshots.length; i++) {
      expect(balanceOf(i, 'demo-conto-corrente')).toBeGreaterThan(0);
      expect(balanceOf(i, 'demo-conto-deposito')).toBeGreaterThan(0);
    }
    // November 2026: the month before the running one.
    const november = expenses.filter((row) => (row.data.date as Date).toISOString().startsWith('2026-11')).reduce((sum, row) => sum + (row.data.amount as number), 0);
    const october = snapshots.length - 3;
    expect(balanceOf(october + 1, 'demo-conto-corrente') - balanceOf(october, 'demo-conto-corrente')).toBeCloseTo(november, 2);
  });

  it('pays the second purchase from the deposit account, five months back', () => {
    const { snapshots, trades } = build();
    const second = trades.filter((trade) => trade.data.linkedCashAssetId === 'demo-conto-deposito');
    expect(second.length).toBeGreaterThan(10);
    const cost = second.reduce((sum, trade) => sum + (trade.data.quantity as number) * (trade.data.priceEur as number), 0);
    const deposit = (index: number) => (snapshots[index].data.byAsset as Array<{ assetId: string; totalValue: number }>).find((row) => row.assetId === 'demo-conto-deposito')!.totalValue;
    // July 2026 is five months back: June's month-end still holds the money, July's no longer.
    const july = snapshots.findIndex((snapshot) => snapshot.id === 'demo-uid-2026-7');
    expect(deposit(july - 1) - deposit(july)).toBeCloseTo(cost, 1);
  });

  it('records no row after today, each in a category that exists, under an id of its own', () => {
    const { expenses, categories } = build();
    const known = new Set(categories.map((category) => category.id));
    for (const row of expenses) {
      expect((row.data.date as Date).getTime()).toBeLessThanOrEqual(NOW.getTime());
      expect(known.has(row.data.categoryId as string)).toBe(true);
    }
    expect(new Set(expenses.map((row) => row.id)).size).toBe(expenses.length);
    // A month saves: the salary is more than what it spends.
    const saved = expenses.filter((row) => (row.data.date as Date).toISOString().startsWith('2026-10')).reduce((sum, row) => sum + (row.data.amount as number), 0);
    expect(saved).toBeGreaterThan(500);
  });

  it('is the same document for the same day', () => {
    expect(build()).toEqual(build());
  });

  it('carries the account’s uid on every row, and nothing else of anyone', () => {
    const account = build();
    for (const row of [...account.assets, ...account.trades, ...account.categories, ...account.expenses, ...account.snapshots, ...account.dividends]) expect(row.data.userId).toBe('demo-uid');
    expect(account.settings.userId).toBe('demo-uid');
    expect(account.user).toEqual({ email: 'demo@example.com', displayName: 'Demo', createdAt: expect.any(Date) });
  });
});

/**
 * The cashflow's types and the bonds' coupons (review of 2026-12-07): a demo that holds three BTPs for
 * thirteen months has cashed their coupons, and waits for the next one — the daily job only ADVANCES a
 * chain that exists (`runNextCouponScheduling`), so a seed that writes none leaves Dividendi empty for ever.
 */
describe('the demo cashflow and its coupons', () => {
  it('types its categories by necessity, not by cadence', () => {
    const { categories, expenses } = build();
    const typeOf = (key: string) => categories.find((category) => category.id === `demo-cat-${key}`)!.data.type;
    for (const key of ['affitto', 'bollette', 'spesa', 'trasporti']) expect(typeOf(key)).toBe('fixed');
    for (const key of ['abbonamenti', 'ristoranti', 'svago']) expect(typeOf(key)).toBe('variable');
    for (const key of ['stipendio', 'cedole']) expect(typeOf(key)).toBe('income');
    for (const row of expenses) expect(row.data.type).toBe(categories.find((category) => category.id === row.data.categoryId)!.data.type);
  });

  it('gives each BTP the coupons of the months it was held, on the bond’s own days, and exactly one to come', () => {
    const { dividends } = build();
    expect(dividends.map((row) => row.id)).toEqual([
      'demo-btp-fb29_2026-02-01_coupon', 'demo-btp-fb29_2026-08-01_coupon', 'demo-btp-fb29_2027-02-01_coupon',
      'demo-btp-nv30_2026-05-15_coupon', 'demo-btp-nv30_2026-11-15_coupon', 'demo-btp-nv30_2027-05-15_coupon',
      'demo-btp-nv33_2026-05-01_coupon', 'demo-btp-nv33_2026-11-01_coupon', 'demo-btp-nv33_2027-05-01_coupon',
    ]);
    for (const bond of ['demo-btp-fb29', 'demo-btp-nv30', 'demo-btp-nv33']) {
      const future = dividends.filter((row) => row.data.assetId === bond && (row.data.paymentDate as Date).getTime() > NOW.getTime());
      expect(future).toHaveLength(1);
      expect(future[0].data.expenseId).toBeUndefined();
    }
  });

  it('writes a coupon as the app’s own scheduler would: per euro of nominal, taxed at 12,5%', () => {
    const { dividends, assets } = build();
    for (const { data } of dividends) {
      const bond = assets.find((asset) => asset.id === data.assetId)!.data as { quantity: number; ticker: string; isin: string; averageCost: number; bondDetails: { couponRate: number } };
      expect(data).toMatchObject({ userId: 'demo-uid', assetTicker: bond.ticker, assetIsin: bond.isin, quantity: bond.quantity, currency: 'EUR', dividendType: 'coupon', isAutoGenerated: true, isProvisional: false, costPerShare: bond.averageCost });
      expect(data.dividendPerShare as number).toBeCloseTo(bond.bondDetails.couponRate / 200, 8);
      expect(data.grossAmount as number).toBeCloseTo((bond.quantity * bond.bondDetails.couponRate) / 200, 2);
      // To the cent: 15,375 is stored 15,38.
      expect(Math.abs((data.taxAmount as number) - (data.grossAmount as number) * 0.125)).toBeLessThanOrEqual(0.0051);
      expect(data.netAmount as number).toBeCloseTo((data.grossAmount as number) - (data.taxAmount as number), 2);
      expect(data.exDate).toEqual(data.paymentDate);
      expect(data.notes).toContain('Cedola semestrale');
    }
  });

  it('anchors each bond so that the app’s own walk lands on the same next coupon', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      const { dividends, assets } = build();
      for (const asset of assets.filter((row) => row.data.type === 'bond')) {
        const details = asset.data.bondDetails as { issueDate: Date; maturityDate: Date };
        const next = getNextCouponDate(details.issueDate, 'semiannual', details.maturityDate)!;
        const future = dividends.find((row) => row.data.assetId === asset.id && (row.data.paymentDate as Date).getTime() > NOW.getTime())!;
        expect(getItalyDateIso(next)).toBe(getItalyDateIso(future.data.paymentDate as Date));
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('books a cashed coupon as income, in the category the settings name for it', () => {
    const { dividends, expenses, settings } = build();
    expect(settings.dividendIncomeCategoryId).toBe('demo-cat-cedole');
    const cashed = dividends.filter((row) => (row.data.paymentDate as Date).getTime() <= NOW.getTime());
    expect(cashed).toHaveLength(6);
    for (const { data } of cashed) {
      const row = expenses.find((expense) => expense.id === data.expenseId)!;
      expect(row.data).toMatchObject({ type: 'income', categoryId: 'demo-cat-cedole', amount: data.netAmount, currency: 'EUR', date: data.paymentDate });
    }
  });
});

/**
 * The demo's password is public: a visitor signed in BEFORE the claim holds a token without it for up to
 * an hour, and the rules read the token. In production the data is replaced only once that hour is over.
 */
describe('readDemoDoor — when a production write may replace the data', () => {
  const now = new Date('2026-12-07T12:00:00.000Z');

  it('is closed on the emulators, whatever the account says: nobody else is signed in there', () => {
    expect(readDemoDoor({ production: false, hasClaim: false, now })).toEqual({ state: 'closed' });
  });

  it('is open while the account has no claim: the first write only closes it', () => {
    expect(readDemoDoor({ production: true, hasClaim: false, tokensValidAfterTime: 'Mon, 01 Jun 2026 08:00:00 GMT', now })).toEqual({ state: 'open' });
  });

  it('is closing for an hour and five minutes after the tokens were revoked, then closed', () => {
    const revoked = new Date('2026-12-07T11:30:00.000Z');
    expect(readDemoDoor({ production: true, hasClaim: true, tokensValidAfterTime: revoked.toUTCString(), now })).toEqual({
      state: 'closing',
      until: new Date('2026-12-07T12:35:00.000Z'),
    });
    expect(readDemoDoor({ production: true, hasClaim: true, tokensValidAfterTime: revoked.toUTCString(), now: new Date('2026-12-07T12:35:00.000Z') })).toEqual({ state: 'closed' });
  });

  it('is open when the claim is there but no revocation can be read: it is closed again, properly', () => {
    expect(readDemoDoor({ production: true, hasClaim: true, now })).toEqual({ state: 'open' });
    expect(readDemoDoor({ production: true, hasClaim: true, tokensValidAfterTime: 'non una data', now })).toEqual({ state: 'open' });
  });
});

/** The app's running month, its snapshot ids and its «oggi» are ITALIAN (review of 2026-12-07). */
describe('the demo calendar is the Italian one', () => {
  it('at half past midnight of the 1st in Italy the running month is the new one, and its salary is in', () => {
    // 23:30 UTC of 30 November is 00:30 of 1 December in Rome.
    const now = new Date('2026-11-30T23:30:00.000Z');
    const account = build(now);
    expect(account.snapshots.at(-1)!.id).toBe('demo-uid-2026-12');
    expect(account.snapshots).toHaveLength(DEMO_HISTORY_MONTHS + 1);
    const december = account.expenses.filter((row) => row.id.startsWith('demo-exp-2026-12-'));
    expect(december.map((row) => row.id)).toEqual(['demo-exp-2026-12-stipendio']);
    for (const row of account.expenses) expect((row.data.date as Date).getTime()).toBeLessThanOrEqual(now.getTime());
    expect(getItalyDateIso(december[0].data.date as Date)).toBe('2026-12-01');
  });

  it('keeps the last evening of a month in that month', () => {
    // 21:30 UTC of 30 November is 22:30 in Rome: still November.
    const account = build(new Date('2026-11-30T21:30:00.000Z'));
    expect(account.snapshots.at(-1)!.id).toBe('demo-uid-2026-11');
    expect(account.expenses.some((row) => row.id.startsWith('demo-exp-2026-12-'))).toBe(false);
  });
});
