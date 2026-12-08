/**
 * Tests for lib/utils/allocazioneSummary.ts — the numbers of Allocazione: what each tile
 * reads from the banded AllocationResult, the plans and the exposure payload. The domain rules
 * (band, roles, plans) stay in allocationUtils; this layer only derives what the page shows.
 */

import { describe, expect, it, vi } from 'vitest';

// `leverageAwareAllocationUtils` reaches the client SDK through the asset display helpers; mocked away as in every `*Narrative.test.ts`.
vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import {
  activeClassGaps,
  buildCompositionLegend,
  buildCompositionPair,
  buildPensionLookThrough,
  buildPlanView,
  effectiveTargetLeverage,
  collapseRepeatedLevels,
  estimatePlanSaleTax,
  findPacSubstitutions,
  listPlanBuyAssetIds,
  isDormantClass,
  largestGapByValue,
  offTargetGaps,
  planSaleNodes,
  summarizeClassGaps,
  summarizeExposure,
  summarizeExposureHighlights,
  summarizeHoldings,
  summarizeNextMoney,
  untargetedClassLabels,
  ALLOCAZIONE_SECTION_IDS,
  BILANCIAMENTO_MISALLOCATION_BLOCK,
  MIN_VISIBLE_AMOUNT,
  selectAllocazioneStrip,
  resolveAllocazioneSections,
} from '@/lib/utils/allocazioneSummary';
import { buildAllocazioneVerdict, describeBalance } from '@/lib/utils/allocazioneNarrative';
import { DEFAULT_REBALANCE_BAND } from '@/lib/utils/allocationUtils';
import { formatStripFigure, liftedBlocks, validateStrip, type StripFigure } from '@/lib/utils/verdictStrip';
import { narrativeToText } from '@/lib/utils/narrative';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import type { AllocationData, Asset } from '@/types/assets';
import type { ExposureBucket, ExposureCoverage, ExposureViewData, PortfolioExposure } from '@/types/exposure';
import { buildHoldings, sumTradableByClass, type AllocatableHolding, type PlanNode } from '@/lib/utils/allocationUtils';

function data({ currentValue, targetPercentage, ...rest }: Partial<AllocationData> & { currentValue: number; targetPercentage: number }): AllocationData {
  const total = 245000;
  const currentPercentage = (currentValue / total) * 100;
  const difference = currentPercentage - targetPercentage;
  return {
    currentPercentage,
    currentValue,
    targetPercentage,
    targetValue: (targetPercentage / 100) * total,
    difference,
    differenceValue: currentValue - (targetPercentage / 100) * total,
    action: Math.abs(difference) > 2 ? (difference > 0 ? 'VENDI' : 'COMPRA') : 'OK',
    ...rest,
  };
}

const BY_CLASS: Record<string, AllocationData> = {
  crypto: data({ currentValue: 11750, targetPercentage: 5 }),
  equity: data({ currentValue: 143000, targetPercentage: 55 }),
  bonds: data({ currentValue: 53500, targetPercentage: 25 }),
  cash: data({ currentValue: 23800, targetPercentage: 10 }),
  commodity: data({ currentValue: 12950, targetPercentage: 5 }),
};

const holding = (overrides: Partial<AllocatableHolding>): AllocatableHolding => ({
  id: 'h',
  label: 'Holding',
  assetClass: 'equity',
  value: 1000,
  tradable: true,
  taxableOnSale: true,
  ...overrides,
});

describe('summarizeClassGaps', () => {
  it('orders classes by the app-wide sequence and carries the rounded figures', () => {
    const gaps = summarizeClassGaps(BY_CLASS);
    expect(gaps.map((g) => g.assetClass)).toEqual(['equity', 'bonds', 'crypto', 'cash', 'commodity']);
    expect(gaps[0]).toMatchObject({ label: 'Azioni', action: 'VENDI', differenceValue: 8250 });
    expect(gaps[0].differencePp).toBeCloseTo(3.4, 1);
  });

  it('finds the largest gap by euro and the off-target ones by points', () => {
    const gaps = summarizeClassGaps(BY_CLASS);
    expect(largestGapByValue(gaps)?.assetClass).toBe('equity');
    expect(offTargetGaps(gaps).map((g) => g.assetClass)).toEqual(['equity', 'bonds']);
    expect(largestGapByValue([])).toBeNull();
  });
});

describe('isDormantClass / activeClassGaps', () => {
  // A real-estate class whose only house is `excluded`: the class holds nothing inside the
  // allocated total, and its target entry is 0% — it cannot be off target, so «OK» would be a
  // verdict on a void and it must not inflate the «N classi su M» denominator.
  const dormant = data({ currentValue: 0, targetPercentage: 0 });

  it('marks a class with neither allocated value nor a target', () => {
    expect(isDormantClass(dormant)).toBe(true);
  });

  it('does not mark a class that holds money, even with no target', () => {
    expect(isDormantClass(data({ currentValue: 60000, targetPercentage: 0 }))).toBe(false);
  });

  it('does not mark an unfunded target — new money is exactly how that one gets filled', () => {
    expect(isDormantClass(data({ currentValue: 0, targetPercentage: 15 }))).toBe(false);
  });

  it('drops only the dormant classes from the ones a verdict may speak about', () => {
    const gaps = summarizeClassGaps({ ...BY_CLASS, realestate: dormant, carry: dormant });
    expect(gaps).toHaveLength(7);
    expect(gaps.filter((g) => g.dormant).map((g) => g.assetClass)).toEqual(['realestate', 'carry']);
    expect(activeClassGaps(gaps).map((g) => g.assetClass)).toEqual(['equity', 'bonds', 'crypto', 'cash', 'commodity']);
  });
});

describe('buildCompositionPair', () => {
  it('draws the current mix on the notional total and the target on the effective percentages of the comparison', () => {
    const pair = buildCompositionPair(BY_CLASS, 245000, false);
    expect(pair.current[0]).toMatchObject({ key: 'equity', label: 'Azioni', chartIndex: 0 });
    expect(pair.current[0].pct).toBeCloseTo(58.4, 1);
    expect(pair.current.reduce((s, seg) => s + seg.pct, 0)).toBeCloseTo(100, 5);
    expect(pair.target.map((s) => [s.key, s.pct])).toEqual([
      ['equity', 55],
      ['bonds', 25],
      ['cash', 10],
      ['crypto', 5],
      ['commodity', 5],
    ]);
  });

  it('keeps the leveraged percentage as the label under leverage and skips empty targets', () => {
    const leveraged = { equity: { ...BY_CLASS.equity, currentPercentage: 87.5, targetPercentage: 150 }, bonds: data({ currentValue: 0, targetPercentage: 0 }) };
    const pair = buildCompositionPair(leveraged, 143000, true);
    expect(pair.current[0].pct).toBeCloseTo(100, 5);
    expect(pair.current[0].displayPct).toBe(87.5);
    expect(pair.target).toEqual([{ key: 'equity', label: 'Azioni', pct: 100, displayPct: 150, chartIndex: 0 }]);
  });
});

describe('buildCompositionLegend', () => {
  it('keeps the current order, appends target-only classes and leaves a gap where a side is missing', () => {
    // A targeted class that is not held reaches the pair as a comparison row at 0 (compareAllocations iterates the targets).
    const pair = buildCompositionPair({ equity: BY_CLASS.equity, crypto: { ...BY_CLASS.crypto, targetPercentage: 0 }, bonds: data({ currentValue: 0, targetPercentage: 45 }) }, 154750, false);
    const legend = buildCompositionLegend(pair);
    expect(legend.map((e) => [e.key, e.current === null ? null : Math.round(e.current), e.target])).toEqual([
      ['equity', 92, 55],
      ['crypto', 8, null],
      ['bonds', null, 45],
    ]);
    expect(legend[2].chartIndex).toBe(1);
  });
});

describe('buildPlanView / summarizeNextMoney', () => {
  const holdings = [
    holding({ id: 'e1', label: 'iShares World', ticker: 'IWDA', assetClass: 'equity', value: 143000 }),
    holding({ id: 'b1', label: 'Fondo Cometa', assetClass: 'bonds', value: 42000, tradable: false }),
    holding({ id: 'b2', label: 'Euro Govt', ticker: 'IBGL', assetClass: 'bonds', value: 11500 }),
    holding({ id: 'c1', label: 'Conto deposito', assetClass: 'cash', value: 23800 }),
    holding({ id: 'k1', label: 'Gold', ticker: 'SGLD', assetClass: 'commodity', value: 12950 }),
    holding({ id: 'x1', label: 'Bitcoin', assetClass: 'crypto', value: 11750 }),
  ];
  const inputs = { byAssetClass: BY_CLASS, bySubCategory: {}, bySpecificAsset: {}, holdings, tradableByClass: { equity: 143000, bonds: 11500, cash: 23800, commodity: 12950, crypto: 11750 } };

  it('builds the rebalance view from the banded moves', () => {
    const view = buildPlanView('rebalance', 0, inputs);
    expect(view.mode).toBe('rebalance');
    if (view.mode !== 'rebalance') throw new Error('mode');
    expect(view.moves.map((m) => [m.assetClass, m.action])).toEqual([
      ['equity', 'VENDI'],
      ['bonds', 'COMPRA'],
    ]);
    expect(view.trades).toBeNull();
  });

  it('breaks a rebalance SELL down to the instruments, summing back to the class amount', () => {
    const view = buildPlanView('rebalance', 0, inputs);
    if (view.mode !== 'rebalance') throw new Error('mode');
    const equity = view.moves.find((m) => m.assetClass === 'equity')!;
    const leaves = equity.children.flatMap((child) => (child.children.length > 0 ? child.children : [child]));
    expect(leaves.map((leaf) => leaf.key)).toEqual(['e1']);
    expect(leaves.reduce((sum, leaf) => sum + leaf.amount, 0)).toBeCloseTo(equity.amount, 2);
  });

  it('breaks a rebalance BUY down exactly as far as Versa does — no further', () => {
    // With no sub-targets configured, a contribution has no bucket to descend into, and the
    // rebalance reuses that very split: «ONE tree with the sign flipped» means the BUY leg of a
    // rebalance names what Versa would name for the same euros, including when that is nothing.
    const withoutSubs = buildPlanView('rebalance', 0, inputs);
    if (withoutSubs.mode !== 'rebalance') throw new Error('mode');
    expect(withoutSubs.moves.find((m) => m.assetClass === 'bonds')!.children).toEqual([]);

    const bySubCategory = { 'bonds:Governativi': data({ currentValue: 11500, targetPercentage: 100 }) };
    const classified = inputs.holdings.map((h) => (h.assetClass === 'bonds' ? { ...h, subCategory: 'Governativi' } : h));
    const withSubs = buildPlanView('rebalance', 0, { ...inputs, bySubCategory, holdings: classified });
    if (withSubs.mode !== 'rebalance') throw new Error('mode');
    const bonds = withSubs.moves.find((m) => m.assetClass === 'bonds')!;
    // «Governativi» receives the whole move and holds one instrument, so its level is a repetition
    // and `collapseRepeatedLevels` drops it: what is left is the instrument you would trade.
    expect(bonds.children.map((child) => child.key)).toEqual(['b2']);
    expect(bonds.children.reduce((sum, leg) => sum + leg.amount, 0)).toBeCloseTo(bonds.amount, 2);
    // The frozen Cometa sleeve is never a leg of the BUY: a plan may not name what it cannot move.
    expect(bonds.children.every((leg) => leg.key !== 'b1')).toBe(true);
  });

  it('builds the contribution view and names the classes over target that get nothing', () => {
    const view = buildPlanView('contribute', 1000, inputs);
    if (view.mode !== 'contribute') throw new Error('mode');
    expect(view.nodes.map((n) => n.key)).toEqual(['bonds', 'cash', 'crypto']);
    expect(view.nodes.reduce((sum, n) => sum + n.amount, 0)).toBeCloseTo(1000, 5);
    expect(view.overTarget).toEqual(['Azioni']);
    expect(view.nodes.every((n) => n.amount >= MIN_VISIBLE_AMOUNT)).toBe(true);
  });

  it('builds the withdrawal view with the tradable total and the overflow flag', () => {
    const view = buildPlanView('withdraw', 1000, inputs);
    if (view.mode !== 'withdraw') throw new Error('mode');
    expect(view.tradableTotal).toBe(203000);
    expect(view.exceedsPortfolio).toBe(false);
    expect(view.nodes[0].key).toBe('equity');
    expect(buildPlanView('withdraw', 300000, inputs)).toMatchObject({ exceedsPortfolio: true });
  });

  it('summarizes the next money as class slices, largest first', () => {
    const next = summarizeNextMoney(inputs, 1000);
    expect(next.amount).toBe(1000);
    expect(next.slices.map((s) => s.key)).toEqual(['bonds', 'cash', 'crypto']);
    expect(next.slices[0]).toMatchObject({ label: 'Obbligazioni', kind: 'class' });
    expect(summarizeNextMoney(inputs, 0).slices).toEqual([]);
  });
});

describe('collapseRepeatedLevels', () => {
  const node = (key: string, amount: number, children: PlanNode[] = []): PlanNode => ({
    key,
    label: key,
    amount,
    currentValue: 0,
    newValue: 0,
    newPercentage: 0,
    targetPercentage: 0,
    children,
  });

  // The callers hand it the children of a class, never the class itself: a class row carries the
  // chip, the drift and the action, and is never a repetition of anything.
  it('drops a level whose only child carries the same figure, keeping the CHILD', () => {
    // «Bitcoin −4151 €» over «WisdomTree Physical Bitcoin (WBIT) −4151 €»: the instrument is the
    // row you can act on, and its sub-category is still named in Per classe.
    const rows = collapseRepeatedLevels([node('Bitcoin', 4151, [node('WBIT', 4151)])]);
    expect(rows.map((row) => row.key)).toEqual(['WBIT']);
    expect(rows[0].children).toEqual([]);
  });

  it('keeps a level that really splits', () => {
    // «All World» carries the whole class move, but it has TWO instruments under it: dropping it
    // would leave two rows with no idea which sleeve they belong to.
    const rows = collapseRepeatedLevels([node('All World', 22409, [node('VWCE', 17428), node('SWDA', 4981)])]);
    expect(rows.map((row) => row.key)).toEqual(['All World']);
    expect(rows[0].children.map((child) => child.key)).toEqual(['VWCE', 'SWDA']);
  });

  it('collapses a level whose only child carries the same figure, however deep the chain', () => {
    const rows = collapseRepeatedLevels([node('DBMFE', 12006, [node('iMGP DBi (DBMFE)', 12006)])]);
    expect(rows.map((row) => row.key)).toEqual(['iMGP DBi (DBMFE)']);
  });

  it('keeps a level whose only child carries a DIFFERENT figure', () => {
    // The sleeve gets 3000 of a 5000 move: the two rows are two facts, not one printed twice.
    const rows = collapseRepeatedLevels([node('Governativi', 5000, [node('IBGS', 3000)])]);
    expect(rows.map((row) => row.key)).toEqual(['Governativi']);
    expect(rows[0].children.map((child) => child.key)).toEqual(['IBGS']);
  });

  it('ignores children below the visible floor when counting them', () => {
    const rows = collapseRepeatedLevels([node('Breve Termine', 4000, [node('ABCD', 4000), node('briciola', 0.2)])]);
    expect(rows.map((row) => row.key)).toEqual(['ABCD']);
  });

  it('carries the lifted node`s own kind, so a collapsed instrument stays an instrument', () => {
    // A row's caption follows `isInstrument`, not its depth: an ETF lifted out of the sub-category
    // that repeated it would otherwise print «→ 100,0%» — «you keep everything» — instead of the
    // position it leaves behind.
    const instrument = { ...node('ABCD', 4000), isInstrument: true };
    const [row] = collapseRepeatedLevels([node('Breve Termine', 4000, [instrument])]);
    expect(row.isInstrument).toBe(true);
    const [sleeve] = collapseRepeatedLevels([node('Breve Termine', 4000, [node('senza strumenti', 4000)])]);
    expect(sleeve.isInstrument).toBeUndefined();
  });
});

describe('il prelievo si lorda: «prelevare 1000 €» vuol dire 1000 € in mano', () => {
  // Una posizione da 100.000 € comprata a 60.000: il 40% di quel che vale è plusvalenza, quindi
  // ogni euro venduto ne porta 0,40 di guadagno e paga 0,104 di ritenuta al 26%.
  const gainer = holding({ id: 'g', label: 'Gainer', assetClass: 'equity', value: 100000, costBasisEur: 60000, taxRate: 26 });
  const byClass: Record<string, AllocationData> = { equity: data({ currentValue: 100000, targetPercentage: 50 }) };
  const inputs = { byAssetClass: byClass, bySubCategory: {}, bySpecificAsset: {}, holdings: [gainer], tradableByClass: { equity: 100000 } };

  const withdraw = (amount: number, overrides = {}) => {
    const view = buildPlanView('withdraw', amount, { ...inputs, ...overrides });
    if (view.mode !== 'withdraw') throw new Error('mode');
    return view;
  };

  it('vende più di quanto chiesto, e quel che resta dopo la ritenuta è la cifra chiesta', () => {
    const view = withdraw(1000);
    expect(view.amount).toBe(1000);
    expect(view.grossedUp).toBe(true);
    expect(view.grossAmount).toBeGreaterThan(1000);
    // La proprietà che conta: lordo − ritenuta sul lordo === il netto chiesto, al euro.
    const tax = estimatePlanSaleTax(planSaleNodes(view), [gainer])!.tax!;
    expect(view.grossAmount - tax).toBeCloseTo(1000, 0);
    // …e le righe sommano il LORDO, perché è quello che il piano vende davvero.
    expect(view.nodes.reduce((sum, node) => sum + node.amount, 0)).toBeCloseTo(view.grossAmount, 2);
  });

  it('non si lorda quando le posizioni da vendere non sono in guadagno', () => {
    const loser = holding({ id: 'g', label: 'Loser', assetClass: 'equity', value: 100000, costBasisEur: 140000, taxRate: 26 });
    const view = withdraw(1000, { holdings: [loser] });
    expect(view.grossedUp).toBe(false);
    expect(view.grossAmount).toBeCloseTo(1000, 2);
  });

  it('non si lorda quando la ritenuta non è stimabile, e non promette un netto', () => {
    const unknown = holding({ id: 'g', label: 'Senza base', assetClass: 'equity', value: 100000, taxRate: 26 });
    const view = withdraw(1000, { holdings: [unknown] });
    expect(view.grossedUp).toBe(false);
    expect(view.grossAmount).toBeCloseTo(1000, 2);
    expect(estimatePlanSaleTax(planSaleNodes(view), [unknown])!.unknownReason).toBe('cost-basis');
  });

  it('non vende mai più del negoziabile, e lo dichiara', () => {
    const small = holding({ id: 'g', label: 'Gainer', assetClass: 'equity', value: 1020, costBasisEur: 0, taxRate: 26 });
    const view = withdraw(1000, {
      holdings: [small],
      byAssetClass: { equity: data({ currentValue: 1020, targetPercentage: 0 }) },
      tradableByClass: { equity: 1020 },
    });
    // Servirebbero ~1352 € di vendite per incassarne 1000 netti; ce ne sono 1020.
    expect(view.grossAmount).toBeLessThanOrEqual(1020);
    expect(view.exceedsPortfolio).toBe(true);
  });

  it('un versamento non si lorda: non vende niente', () => {
    const view = buildPlanView('contribute', 1000, inputs);
    if (view.mode !== 'contribute') throw new Error('mode');
    expect(view.nodes.reduce((sum, node) => sum + node.amount, 0)).toBeCloseTo(1000, 2);
  });
});

describe('buildPlanView under leverage: the engine trades as the class → instrument tree', () => {
  // A real leveraged portfolio through the REAL engine and the REAL `buildHoldings`, because what
  // is under test is the wiring: engine trade → sleeves → class tree → withholding.
  //   VWCE  40.000 € equity 1×, bought for 30.000 (25% of its value is gain)
  //   CL2   10.000 € equity 2×
  //   NTSG  30.000 € 60% equity / 40% bonds at 1,5× — ONE order, two classes
  //   IBGL  20.000 € bonds 1×, at a loss
  // Market 100.000 €; notional equity 40 + 20 + 27 = 87.000, bonds 20 + 18 = 38.000 (1,25×).
  const leveragedAsset = (overrides: Partial<Asset>): Asset => ({
    id: 'x', userId: 'u1', ticker: 'X', name: 'X', type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 1, currentPrice: 1000, taxRate: 26,
    lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
    ...overrides,
  });
  const vwce = leveragedAsset({ id: 'vwce', ticker: 'VWCE', name: 'Vanguard All-World', currentPrice: 40000, averageCost: 30000 });
  const cl2 = leveragedAsset({ id: 'cl2', ticker: 'CL2', name: 'Amundi MSCI USA 2x', currentPrice: 10000, averageCost: 8000, leverageRatio: 2 });
  const ntsg = leveragedAsset({
    id: 'ntsg', ticker: 'NTSG', name: 'WisdomTree Efficient Core', currentPrice: 30000, averageCost: 20000, leverageRatio: 1.5,
    composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }],
  });
  const ibgl = leveragedAsset({ id: 'ibgl', ticker: 'IBGL', name: 'iShares Euro Govt', assetClass: 'bonds', currentPrice: 20000, averageCost: 21000, taxRate: 12.5 });

  const leveragedInputs = (assets: Asset[], targets: Record<string, number>) => {
    const notional: Record<string, number> = {};
    for (const asset of assets) {
      const legs = asset.composition ?? [{ assetClass: asset.assetClass, percentage: 100 }];
      for (const leg of legs) notional[leg.assetClass] = (notional[leg.assetClass] ?? 0) + (asset.currentPrice * leg.percentage * (asset.leverageRatio ?? 1)) / 100;
    }
    const market = assets.reduce((sum, asset) => sum + asset.currentPrice, 0);
    const notionalTotal = Object.values(notional).reduce((sum, value) => sum + value, 0);
    const byAssetClass: Record<string, AllocationData> = {};
    for (const [assetClass, targetPercentage] of Object.entries(targets)) {
      const currentValue = notional[assetClass] ?? 0;
      const currentPercentage = (currentValue / market) * 100;
      byAssetClass[assetClass] = {
        currentValue, currentPercentage, targetPercentage, targetValue: (targetPercentage / 100) * market,
        difference: currentPercentage - targetPercentage, differenceValue: currentValue - (targetPercentage / 100) * market,
        action: Math.abs(currentPercentage - targetPercentage) > 2 ? (currentPercentage > targetPercentage ? 'VENDI' : 'COMPRA') : 'OK',
      };
    }
    const holdings = buildHoldings(assets, (asset) => asset.quantity * asset.currentPrice);
    return {
      byAssetClass,
      bySubCategory: {},
      bySpecificAsset: {},
      holdings,
      tradableByClass: sumTradableByClass(holdings),
      leverage: {
        tradableAssets: assets,
        currentNotionalByAssetClass: notional,
        currentNotionalTotal: notionalTotal,
        currentMarketTotal: market,
        targetPercentageByAssetClass: targets,
        targetLeverageRatio: Object.values(targets).reduce((sum, value) => sum + value, 0) / 100,
      },
    };
  };
  const portfolio = [vwce, cl2, ntsg, ibgl];
  const leaves = (nodes: PlanNode[]): PlanNode[] => nodes.flatMap((node) => (node.children.length > 0 ? leaves(node.children) : [node]));
  const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + Math.abs(item.amount), 0);

  it('draws a contribution as classes with their sleeves, adding up to the engine orders', () => {
    const inputs = leveragedInputs(portfolio, { equity: 95, bonds: 45 });
    const view = buildPlanView('contribute', 10000, inputs);
    if (view.mode !== 'contribute') throw new Error('mode');

    expect(view.trades!.length).toBeGreaterThan(0); // the reading and the verdict still name the orders
    expect(view.nodes.length).toBeGreaterThan(0);
    for (const node of view.nodes) {
      expect(Object.keys(inputs.byAssetClass)).toContain(node.key);
      expect(sum(node.children)).toBeCloseTo(node.amount, 6);
      expect(node.children.every((child) => child.isInstrument)).toBe(true);
    }
    // Every euro of every order lands in exactly one sleeve.
    expect(sum(view.nodes)).toBeCloseTo(sum(view.trades!), 6);
  });

  it('splits a composite order across its classes by composition, naming the whole order on each sleeve', () => {
    // Bonds far under target and equity over it: the engine can only buy, and NTSG is the one
    // instrument that moves bonds by more than a euro per euro.
    const view = buildPlanView('contribute', 10000, leveragedInputs(portfolio, { equity: 87, bonds: 60 }));
    if (view.mode !== 'contribute') throw new Error('mode');
    const order = view.trades!.find((trade) => trade.assetId === 'ntsg');
    expect(order).toBeDefined();

    const sleeves = leaves(view.nodes).filter((leaf) => leaf.key.startsWith('ntsg:'));
    expect(sleeves.map((sleeve) => sleeve.key).sort()).toEqual(['ntsg:0', 'ntsg:1']);
    const equitySleeve = view.nodes.find((node) => node.key === 'equity')!.children.find((child) => child.key === 'ntsg:0')!;
    const bondSleeve = view.nodes.find((node) => node.key === 'bonds')!.children.find((child) => child.key === 'ntsg:1')!;
    expect(equitySleeve.amount).toBeCloseTo(order!.amount * 0.6, 6);
    expect(bondSleeve.amount).toBeCloseTo(order!.amount * 0.4, 6);
    expect(equitySleeve.order!.amount).toBeCloseTo(order!.amount, 6);
    expect(bondSleeve.order).toEqual({ amount: equitySleeve.order!.amount, label: 'NTSG' });
    // A plain instrument is its own order: no «parte di un ordine» under it.
    expect(leaves(view.nodes).filter((leaf) => !leaf.key.includes(':')).every((leaf) => leaf.order === undefined)).toBe(true);
  });

  it("prints a class's resulting share where the ENGINE leaves it, notional on the post-trade market", () => {
    const view = buildPlanView('contribute', 10000, leveragedInputs(portfolio, { equity: 87, bonds: 60 }));
    if (view.mode !== 'contribute') throw new Error('mode');
    const bonds = view.nodes.find((node) => node.key === 'bonds')!;
    // Rebuild it from the orders: bonds move by 1× per IBGL euro and 0,4 × 1,5 per NTSG euro.
    const bought = (id: string) => view.trades!.find((trade) => trade.assetId === id)?.amount ?? 0;
    const notionalAfter = 38000 + bought('ibgl') + bought('ntsg') * 0.4 * 1.5;
    expect(bonds.newPercentage).toBeCloseTo((notionalAfter / 110000) * 100, 6);
  });

  it('draws a never-bought fund in the classes it enters, starting from zero', () => {
    const fund = { ...ntsg, quantity: 0, createdEmpty: true as const, averageCost: undefined };
    const inputs = leveragedInputs([vwce, ibgl], { equity: 65, bonds: 45 });
    inputs.leverage.tradableAssets = [vwce, ibgl, fund];
    const view = buildPlanView('rebalance', 0, inputs);
    if (view.mode !== 'rebalance') throw new Error('mode');

    const order = view.trades!.find((trade) => trade.assetId === 'ntsg')!;
    const legs = view.moves.flatMap((move) => move.children.filter((child) => child.key.startsWith('ntsg')).map((child) => [move.assetClass, move.action, child] as const));
    expect(legs.map(([assetClass, action]) => [assetClass, action]).sort()).toEqual([['bonds', 'COMPRA'], ['equity', 'COMPRA']]);
    expect(sum(legs.map(([, , leg]) => leg))).toBeCloseTo(order.amount, 6);
    for (const [, , leg] of legs) {
      expect(leg.currentValue).toBe(0);
      expect(leg.newValue).toBeCloseTo(leg.amount, 6);
    }
    expect(view.moves.some((move) => move.assetClass === 'unmatched')).toBe(false);
  });

  it('hands the sub-categories to the engine in the three plans', () => {
    const core = { ...vwce, subCategory: 'Mondo', currentPrice: 40000 };
    const small = { ...vwce, id: 'small', ticker: 'SMALL', name: 'Small Cap', subCategory: 'Small', currentPrice: 10000 };
    const amountsOf = (equity: number, mode: 'rebalance' | 'contribute' | 'withdraw', weights: [number, number]) => {
      const inputs = leveragedInputs([core, small, ibgl], { equity, bonds: 100 - equity });
      const sub = (currentValue: number, targetPercentage: number) => ({ ...inputs.byAssetClass.equity, currentValue, targetPercentage });
      const view = buildPlanView(mode, 4000, { ...inputs, bySubCategory: { 'equity:Mondo': sub(40000, weights[0]), 'equity:Small': sub(10000, weights[1]) } });
      const of = (id: string) => view.trades!.find((trade) => trade.assetId === id)?.amount ?? 0;
      return { core: of('vwce'), small: of('small') };
    };
    const bought = amountsOf(75, 'contribute', [20, 80]);
    expect(bought.small).toBeGreaterThan(bought.core + 500);
    const moved = amountsOf(75, 'rebalance', [20, 80]);
    expect(moved.small).toBeGreaterThan(moved.core + 500);
    const sold = amountsOf(60, 'withdraw', [99, 1]);
    expect(sold.small).toBeLessThan(sold.core - 500);
  });

  it('grosses a withdrawal up like the class plan: what is left after the withholding is the request', () => {
    const inputs = leveragedInputs(portfolio, { equity: 80, bonds: 45 });
    const view = buildPlanView('withdraw', 5000, inputs);
    if (view.mode !== 'withdraw') throw new Error('mode');

    expect(view.grossedUp).toBe(true);
    const tax = estimatePlanSaleTax(planSaleNodes(view), inputs.holdings)!.tax!;
    expect(tax).toBeGreaterThan(0);
    // Within the fixed point's own stop (`GROSS_UP_TOLERANCE`, a euro), as on the class plan.
    expect(Math.abs(view.grossAmount - tax - 5000)).toBeLessThan(1);
    // The rows and the engine's orders both add up to the GROSS, the figure the head names.
    expect(sum(view.nodes)).toBeCloseTo(view.grossAmount, 0);
    expect(sum(view.trades!)).toBeCloseTo(view.grossAmount, 0);
  });

  it('does not gross up, and promises no net, when a sold instrument has no cost basis', () => {
    // No equity instrument carries a basis, so whichever the engine drains (it prefers CL2, which
    // takes two euros of equity exposure out per euro sold) the estimate cannot stand.
    const noBasis = [vwce, cl2, ntsg].map((asset) => ({ ...asset, averageCost: undefined }));
    const inputs = leveragedInputs([...noBasis, ibgl], { equity: 80, bonds: 45 });
    const view = buildPlanView('withdraw', 5000, inputs);
    if (view.mode !== 'withdraw') throw new Error('mode');
    const estimate = estimatePlanSaleTax(planSaleNodes(view), inputs.holdings)!;
    expect(leaves(view.nodes).some((leaf) => ['vwce', 'cl2', 'ntsg:0', 'ntsg:1'].includes(leaf.key))).toBe(true);
    expect(estimate.unknownReason).toBe('cost-basis');
    expect(view.grossedUp).toBe(false);
    expect(view.grossAmount).toBeCloseTo(5000, 2);
  });

  it('gives a rebalance that swaps inside one class TWO moves, one per action, and prices the sell', () => {
    // Same mix, more leverage: equity notional must rise by ~20.000 € at zero net cash — the only
    // way is to sell the 1× equity and buy the 2× one.
    const vwce50 = { ...vwce, currentPrice: 50000, averageCost: 40000 };
    const ibgl40 = { ...ibgl, currentPrice: 40000, averageCost: 40000 };
    const inputs = leveragedInputs([vwce50, cl2, ibgl40], { equity: 90, bonds: 40 });
    const view = buildPlanView('rebalance', 0, inputs);
    if (view.mode !== 'rebalance') throw new Error('mode');

    const sellEquity = view.moves.find((move) => move.assetClass === 'equity' && move.action === 'VENDI');
    const buyEquity = view.moves.find((move) => move.assetClass === 'equity' && move.action === 'COMPRA');
    expect(sellEquity?.children.map((child) => child.key)).toEqual(['vwce']);
    expect(buyEquity?.children.map((child) => child.key)).toEqual(['cl2']);
    // The moves partition the orders: no euro is netted away between the two rows of a class.
    const sells = view.trades!.filter((trade) => trade.amount < 0);
    const buys = view.trades!.filter((trade) => trade.amount > 0);
    expect(sum(view.moves.filter((move) => move.action === 'VENDI'))).toBeCloseTo(sum(sells), 6);
    expect(sum(view.moves.filter((move) => move.action === 'COMPRA'))).toBeCloseTo(sum(buys), 6);
    // The sell leg is now something the withholding can read: 20% of VWCE's value is gain.
    const estimate = estimatePlanSaleTax(planSaleNodes(view), inputs.holdings)!;
    expect(estimate.tax).toBeCloseTo(sellEquity!.amount * 0.2 * 0.26, 6);
  });

  // 2026-12-08 (owner: «perché non risolviamo anche i limiti già noti?»). With leverage Ribilancia was a trade at
  // zero net cash toward the exact percentages: no band, no cap on a sale, a class under its target sold to feed
  // one further under. The class plan now decides how much and which way here too; the engine chooses the
  // instruments, and between a 1× and a 2× of one class the one that takes the leverage toward its target.
  describe('Ribilancia with leverage follows the class plan', () => {
    const flat = (asset: Asset, value: number) => ({ ...asset, currentPrice: value, averageCost: value });
    /** `leveragedInputs` with exposure no order reaches added per class (frozen, at 1×) — the percentages re-read on the larger total. */
    const withOutOfReach = (base: ReturnType<typeof leveragedInputs>, outOfReach: Record<string, number>) => {
      const extra = Object.values(outOfReach).reduce((sum, value) => sum + value, 0);
      const total = base.leverage.currentMarketTotal + extra;
      const notional = { ...base.leverage.currentNotionalByAssetClass };
      for (const [assetClass, value] of Object.entries(outOfReach)) notional[assetClass] = (notional[assetClass] ?? 0) + value;
      const byAssetClass: Record<string, AllocationData> = {};
      for (const [key, data] of Object.entries(base.byAssetClass)) {
        const currentValue = notional[key] ?? 0;
        const targetValue = (data.targetPercentage / 100) * total;
        const currentPercentage = (currentValue / total) * 100;
        const difference = currentPercentage - data.targetPercentage;
        byAssetClass[key] = {
          ...data, currentValue, currentPercentage, targetValue, difference, differenceValue: currentValue - targetValue,
          action: Math.abs(difference) > 2 ? (difference > 0 ? 'VENDI' : 'COMPRA') : 'OK',
        };
      }
      return {
        ...base,
        byAssetClass,
        leverage: { ...base.leverage, currentNotionalByAssetClass: notional, currentNotionalTotal: base.leverage.currentNotionalTotal + extra, currentMarketTotal: total },
      };
    };
    const exposureMoved = (view: ReturnType<typeof buildPlanView>, assets: Asset[], assetClass: string) => {
      if (view.mode !== 'rebalance') throw new Error('mode');
      return view.trades!.reduce((total, trade) => {
        const asset = assets.find((candidate) => candidate.id === trade.assetId)!;
        const legs = asset.composition ?? [{ assetClass: asset.assetClass, percentage: 100 }];
        const share = legs.filter((leg) => leg.assetClass === assetClass).reduce((sum, leg) => sum + leg.percentage, 0) / 100;
        return total + trade.amount * share * (asset.leverageRatio ?? 1);
      }, 0);
    };

    // Mutation that turns it red: the band not handed to the engine on the leverage route.
    it('nothing moves while every class is inside the band, in the class plan’s own shape', () => {
      const view = buildPlanView('rebalance', 0, leveragedInputs([vwce, cl2, ibgl], { equity: 87, bonds: 28 }));
      // 70.000 €: equity 60.000 (85,7%), bonds 20.000 (28,6%).
      expect(view).toEqual({ mode: 'rebalance', moves: [], trades: null, resultingLeverageRatio: null });
    });

    // Mutation that turns it red: `classMoves` not handed to the engine with leverage — at zero net cash the
    // proceeds buy bonds too, a class the band calls in line.
    it('moves what the class plan moves and leaves the class in line alone; the leverage chooses the instruments', () => {
      const assets = [vwce, cl2, ibgl];
      // Equity 85,7% against 80: 4.000 € of exposure over. Bonds 28,6% against 30: in line. Exposure 80.000 on
      // 70.000 against 1,10×: 3.000 € of the 2× sold take 6.000 of equity and 3.000 of leverage away, and 2.000 €
      // of the 1× give 2.000 of equity back.
      const view = buildPlanView('rebalance', 0, leveragedInputs(assets, { equity: 80, bonds: 30 }));
      if (view.mode !== 'rebalance') throw new Error('mode');
      expect(view.trades!.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['cl2', -3000], ['vwce', 2000]]);
      expect(Math.abs(exposureMoved(view, assets, 'equity') + 4000)).toBeLessThan(100);
      expect(view.resultingLeverageRatio).toBeCloseTo(1.1, 2);
    });

    // Mutation that turns it red: the same — the rebalance is net-zero among the instruments again, and the coin
    // (8% against 10%) is sold to buy equity.
    it('never sells a class under its target to feed another when the surplus sits where no order reaches', () => {
      const coin = { ...flat(vwce, 8000), id: 'coin', ticker: 'COIN', name: 'Coin', assetClass: 'crypto' as const };
      const assets = [flat(vwce, 10000), flat(ibgl, 2000), coin, flat(ntsg, 10000)];
      // 100.000 € with 70.000 in an account no order reaches: equity 19.000, bonds 8.000, crypto 8.000.
      const inputs = withOutOfReach(leveragedInputs(assets, { equity: 60, bonds: 35, crypto: 10, cash: 0 }), { cash: 70000 });
      const view = buildPlanView('rebalance', 0, inputs);
      if (view.mode !== 'rebalance') throw new Error('mode');
      for (const trade of view.trades!) expect(trade.amount).toBeGreaterThan(0);
      expect(view.trades!.find((trade) => trade.assetId === 'coin')).toBeUndefined();
      expect(Math.abs(exposureMoved(view, assets, 'equity') - 41000)).toBeLessThan(400);
      expect(Math.abs(exposureMoved(view, assets, 'bonds') - 27000)).toBeLessThan(400);
      // No sale pays for it, and the account is frozen: it pays for nothing (fourth review of 2026-12-08). The
      // 68.000 € are new money, and the 5.000 € of borrowed exposure sit on 168.000.
      expect(view.resultingLeverageRatio).toBeCloseTo(173 / 168, 2);
      expect(view.liquidityUsed).toBe(0);
      expect(view.liquidityAvailable).toBe(0);
      expect(Math.abs(view.newMoney! - 68000)).toBeLessThan(400);
      // The class the plan could not sell stays whole, read on the larger capital: 41,7% against 0.
      const cash = view.classesAfter!.find((row) => row.assetClass === 'cash')!;
      expect(cash.percentage).toBeCloseTo((70000 / 168000) * 100, 0);
      expect(cash.targetPercentage).toBe(0);
    });

    // Mutation that turns it red: the class plan's cap read on the market value (`tradableByClass`) — 10.000 € of
    // the 2× would take away 10.000 € of exposure at most, and the plan would sell 5.000 € of it.
    it('caps a sale at the EXPOSURE the tradable instruments carry, not at their market value', () => {
      const assets = [flat(cl2, 10000), flat(ibgl, 30000)];
      // 70.000 € with 30.000 of equity no order reaches: equity 50.000 (71,4%) against 50% — 15.000 over, all of
      // it sellable through the 2× (20.000 € of exposure in 10.000 € of fund).
      const inputs = withOutOfReach(leveragedInputs(assets, { equity: 50, bonds: 43 }), { equity: 30000 });
      const view = buildPlanView('rebalance', 0, inputs);
      if (view.mode !== 'rebalance') throw new Error('mode');
      expect(view.trades!.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['cl2', -7500]]);
    });

    // Review of 2026-12-08. Mutation that turns it red: the early return without `leverageLeft`.
    it('every class in line and the leverage off its target: no order, and the leverage the band leaves', () => {
      // 70.000 €: equity 85,7% against 87,5, bonds 28,6% against 30,4 — both inside ±2. Leverage 1,143× against 1,179×.
      const view = buildPlanView('rebalance', 0, leveragedInputs([vwce, cl2, ibgl], { equity: 87.5, bonds: 30.4 }));
      if (view.mode !== 'rebalance') throw new Error('mode');
      expect(view.trades).toBeNull();
      expect(view.moves).toEqual([]);
      expect(view.leverageLeft!.current).toBeCloseTo(80 / 70, 4);
      expect(view.leverageLeft!.target).toBeCloseTo(1.179, 4);
      // A fund of several classes with no leverage in play has no leverage to name.
      const whole = leveragedInputs([vwce, cl2, ibgl], { equity: 87.5, bonds: 30.4 });
      const plain = buildPlanView('rebalance', 0, { ...whole, leverage: { ...whole.leverage, leverageInPlay: false } });
      expect(plain).toEqual({ mode: 'rebalance', moves: [], trades: null, resultingLeverageRatio: null });
    });

    // Review of 2026-12-08. Mutation that turns it red: `classesAfter` not carried to the view.
    it('carries where the orders leave every class, on the base the class plan measured them on', () => {
      const gold = { ...flat(vwce, 10000), id: 'gold', ticker: 'GOLD', name: 'Gold', assetClass: 'commodity' as const };
      // NTSG 30.000 € (equity 27.000, bonds 18.000) and 10.000 € of gold: 67,5 / 45 / 25 against 40 / 40 / 40. The
      // fund is the one instrument of equity and of bonds: sold for the equity, it takes the bonds through their target.
      const view = buildPlanView('rebalance', 0, leveragedInputs([flat(ntsg, 30000), gold], { equity: 40, bonds: 40, commodity: 40 }));
      if (view.mode !== 'rebalance') throw new Error('mode');
      const sold = -view.trades!.find((trade) => trade.assetId === 'ntsg')!.amount;
      expect(sold).toBeGreaterThan(5000);
      const after = Object.fromEntries(view.classesAfter!.map((row) => [row.assetClass, row]));
      expect(after.bonds.percentage).toBeCloseTo(((18000 - sold * 0.6) / 40000) * 100, 4);
      expect(after.bonds.percentage).toBeLessThan(38);
      expect(after.bonds.targetPercentage).toBe(40);
      expect(after.equity.percentage).toBeCloseTo(((27000 - sold * 0.9) / 40000) * 100, 4);
      expect(after.equity.label).toBe('Azioni');
    });

    // Second review of 2026-12-08. Mutation that turns it red: `classesAfter` read on today's capital when the
    // purchases need money from outside.
    it('reads the classes on the capital the orders leave: beyond the liquidity held, new money dilutes every class', () => {
      const assets = [flat(cl2, 5000), flat(ibgl, 10000)];
      // 100.000 € with 85.000 of equity no order reaches and no cash class: equity 95% against 80, bonds 10% against 30.
      // The 2× sold whole takes 10.000 away, 20.000 € of bonds are bought: 15.000 € no sale pays for, from outside.
      const inputs = withOutOfReach(leveragedInputs(assets, { equity: 80, bonds: 30 }), { equity: 85000 });
      const view = buildPlanView('rebalance', 0, inputs);
      if (view.mode !== 'rebalance') throw new Error('mode');
      expect(view.trades!.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['ibgl', 20000], ['cl2', -5000]]);
      expect(view.liquidityUsed).toBe(0);
      expect(Math.abs(view.newMoney! - 15000)).toBeLessThan(200);
      const after = Object.fromEntries(view.classesAfter!.map((row) => [row.assetClass, row.percentage]));
      // 85.000 and 30.000 on 115.000 — not the 85% and 30% of today's capital.
      expect(after.equity).toBeCloseTo((85000 / 115000) * 100, 0);
      expect(after.bonds).toBeCloseTo((30000 / 115000) * 100, 0);
      expect(view.resultingLeverageRatio).toBeCloseTo(1, 2);
    });

    // Second review of 2026-12-08: the verdict read the leverage against the Settings' sum (a fixed-amount cash
    // target left out), the Piano against the effective targets' — «in linea col target» above «La leva resta
    // 1,20× contro un target di 1,18×». Mutation that turns it red: the sum without the cash row.
    it('the target leverage is the sum of the effective targets, the one figure the verdict and the Piano read', () => {
      const row = (targetPercentage: number): AllocationData => ({
        currentValue: 0, currentPercentage: 0, targetPercentage, targetValue: 0, difference: 0, differenceValue: 0, action: 'OK',
      });
      // Equity 80% and bonds 40% of what a fixed 10.000 € of cash leaves of 100.000: 72 + 36 + 10.
      expect(effectiveTargetLeverage({ equity: row(72), bonds: row(36), cash: row(10) })).toBeCloseTo(1.18, 10);
      expect(effectiveTargetLeverage({})).toBe(0);
    });

    // Mutation that turns it red: `heldBack` not carried to the view.
    it('carries the fund the engine leaves where it is, for the reading to name', () => {
      // NTSG alone reaches equity (to buy) and bonds (to sell): 30.000 € → equity 27.000, bonds 18.000.
      const assets = [flat(ntsg, 30000)];
      const view = buildPlanView('rebalance', 0, leveragedInputs(assets, { equity: 110, bonds: 40 }));
      if (view.mode !== 'rebalance') throw new Error('mode');
      expect(view.trades).toEqual([]);
      expect(view.heldBack).toEqual([expect.objectContaining({ assetId: 'ntsg', toBuy: ['equity'], toSell: ['bonds'] })]);
    });
  });

  // Owner, 2026-12-07: a 60/40 fund WITHOUT leverage is one order at the broker too. The class plan read its two
  // legs as two holdings and could sell one and buy the other; the page now hands such a portfolio to the engine
  // (`planEngineFor` → 'composite', `leverageInPlay: false`), which names no leverage, respects the band and
  // shares a leaf's euros by what each instrument holds — the class plan's habits.
  describe('a fund of several classes WITHOUT leverage moves whole', () => {
    //   MIX   50.000 € 60% equity / 40% bonds at 1× — ONE order, two classes
    //   VWCE  30.000 € equity, IBGL 20.000 € bonds: equity 60.000 (60%), bonds 40.000 (40%).
    const mix = leveragedAsset({
      id: 'mix', ticker: 'MIX', name: 'Fondo 60/40', currentPrice: 50000, averageCost: 40000,
      composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }],
    });
    const world = { ...vwce, currentPrice: 30000, averageCost: 24000 };
    const wholeInputs = (assets: Asset[], targets: Record<string, number>) => {
      const inputs = leveragedInputs(assets, targets);
      return { ...inputs, leverage: { ...inputs.leverage, leverageInPlay: false } };
    };
    const fundLegs = (view: ReturnType<typeof buildPlanView>) =>
      view.mode === 'rebalance'
        ? view.moves.flatMap((move) => move.children.filter((child) => child.key.startsWith('mix:')).map((child) => ({ action: move.action as string, leg: child })))
        : leaves(view.nodes).filter((leaf) => leaf.key.startsWith('mix:')).map((leg) => ({ action: view.mode, leg }));

    // Mutation that turns it red: the composite route back on the class plan (`leverage` ignored when not in play).
    it('Ribilancia never sells one leg and buys the other: the fund is one order, in one direction, 60/40', () => {
      // The fund is the only holder of bonds: 80/20 held, 60/40 wanted. The class plan answered «vendi 20.000 € di
      // azioni, compra 20.000 € di obbligazioni» — among them the fund's own legs. The one real answer buys the fund.
      const inputs = wholeInputs([mix, { ...vwce, currentPrice: 50000, averageCost: 40000 }], { equity: 60, bonds: 40 });
      const view = buildPlanView('rebalance', 0, inputs);
      if (view.mode !== 'rebalance') throw new Error('mode');

      const order = view.trades!.find((trade) => trade.assetId === 'mix')!;
      expect(order.amount).toBeCloseTo(50000, -2);
      expect(view.trades!.find((trade) => trade.assetId === 'vwce')!.amount).toBeCloseTo(-50000, -2);
      const legs = fundLegs(view);
      expect(legs.map(({ action, leg }) => [action, leg.key]).sort()).toEqual([['COMPRA', 'mix:0'], ['COMPRA', 'mix:1']]);
      expect(legs.find(({ leg }) => leg.key === 'mix:0')!.leg.amount).toBeCloseTo(order.amount * 0.6, 6);
      expect(legs.find(({ leg }) => leg.key === 'mix:1')!.leg.amount).toBeCloseTo(order.amount * 0.4, 6);
      for (const { leg } of legs) expect(leg.order).toEqual({ amount: order.amount, label: 'MIX' });
      // No leverage is in play: none is named.
      expect(view.resultingLeverageRatio).toBeNull();
    });

    it('Versa and Preleva go through the plain instruments when the fund would move the wrong class too', () => {
      const assets = [mix, world, ibgl];
      // 10.000 € in, equity far under 70%: a euro of the fund would put 40 cents in bonds, already over.
      const bought = buildPlanView('contribute', 10000, wholeInputs(assets, { equity: 70, bonds: 30 }));
      if (bought.mode !== 'contribute') throw new Error('mode');
      expect(bought.trades!.map((trade) => [trade.assetId, Math.round(trade.amount)])).toEqual([['vwce', 10000]]);
      expect(fundLegs(bought)).toEqual([]);
      // 10.000 € out, equity over 50%: selling the fund would drain bonds, already under.
      const noTax = assets.map((asset) => ({ ...asset, averageCost: asset.currentPrice }));
      const sold = buildPlanView('withdraw', 10000, wholeInputs(noTax, { equity: 50, bonds: 50 }));
      if (sold.mode !== 'withdraw') throw new Error('mode');
      expect(sold.trades!.map((trade) => [trade.assetId, Math.round(trade.amount)])).toEqual([['vwce', -10000]]);
    });

    it('a fund sold in a withdrawal is one order on its two sleeves, and its withholding is priced', () => {
      // Only the fund and bonds: equity can leave through the fund alone.
      const inputs = wholeInputs([mix, ibgl], { equity: 30, bonds: 70 });
      const view = buildPlanView('withdraw', 5000, inputs);
      if (view.mode !== 'withdraw') throw new Error('mode');
      const order = view.trades!.find((trade) => trade.assetId === 'mix')!;
      const legs = fundLegs(view);
      expect(legs.map(({ leg }) => leg.key).sort()).toEqual(['mix:0', 'mix:1']);
      for (const { leg } of legs) expect(leg.order!.amount).toBeCloseTo(Math.abs(order.amount), 6);
      expect(view.grossedUp).toBe(true);
      const tax = estimatePlanSaleTax(planSaleNodes(view), inputs.holdings)!.tax!;
      expect(Math.abs(view.grossAmount - tax - 5000)).toBeLessThan(1);
    });

    // Mutation that turns it red: the band not handed to the engine — a portfolio «tutto in linea» lists trades.
    it('Ribilancia respects the band: nothing moves while every class is inside it, as on the class plan', () => {
      const assets = [mix, world, ibgl];
      const view = buildPlanView('rebalance', 0, wholeInputs(assets, { equity: 59, bonds: 41 }));
      expect(view).toEqual({ mode: 'rebalance', moves: [], trades: null, resultingLeverageRatio: null });
      // With leverage in play too, since 2026-12-08.
      expect(buildPlanView('rebalance', 0, leveragedInputs(assets, { equity: 59, bonds: 41 }))).toEqual(view);
    });

    // Found on the guided tour (2026-12-07). Mutation that turns it red: `classMoves` not handed to the engine — the
    // rebalance is net-zero among the instruments again, and the coin (8% against 10%) is sold to buy equity.
    it('Ribilancia never sells a class under its target to feed another: the class plan decides how much', () => {
      const flat = (asset: Asset, value: number) => ({ ...asset, currentPrice: value, averageCost: value });
      const coin = { ...flat(vwce, 8000), id: 'coin', ticker: 'COIN', name: 'Coin', assetClass: 'crypto' as const };
      const base = wholeInputs([flat(mix, 10000), flat(vwce, 10000), flat(ibgl, 2000), coin], { equity: 60, bonds: 30, crypto: 10 });
      // 100.000 € allocated, 70.000 of them where no target and no order reaches (a house): every class is under.
      const TOTAL = 100000;
      const byAssetClass: Record<string, AllocationData> = {};
      for (const [key, data] of Object.entries(base.byAssetClass)) {
        const targetValue = (data.targetPercentage / 100) * TOTAL;
        const currentPercentage = (data.currentValue / TOTAL) * 100;
        const difference = currentPercentage - data.targetPercentage;
        byAssetClass[key] = {
          ...data, currentPercentage, targetValue, difference, differenceValue: data.currentValue - targetValue,
          action: Math.abs(difference) > 2 ? (difference > 0 ? 'VENDI' : 'COMPRA') : 'OK',
        };
      }
      const view = buildPlanView('rebalance', 0, { ...base, byAssetClass, leverage: { ...base.leverage, currentMarketTotal: TOTAL } });
      if (view.mode !== 'rebalance') throw new Error('mode');

      // Azioni 16% → 60 (+44.000), Obbligazioni 6% → 30 (+24.000), Criptovalute 8% against 10: inside the band.
      for (const trade of view.trades!) expect(trade.amount).toBeGreaterThan(0);
      expect(view.trades!.find((trade) => trade.assetId === 'coin')).toBeUndefined();
      expect(view.moves.map((move) => [move.action, move.assetClass, Math.round(move.amount / 100) * 100])).toEqual([
        ['COMPRA', 'equity', 44000],
        ['COMPRA', 'bonds', 24000],
      ]);
    });

    // Mutation that turns it red: `byValue` not passed — two ETFs of one class buy the same euros whatever they hold.
    it('shares a class between its plain instruments by what each holds', () => {
      const small = { ...vwce, id: 'small', ticker: 'SMALL', name: 'Small', currentPrice: 10000, averageCost: 10000 };
      const big = { ...vwce, currentPrice: 40000, averageCost: 40000 };
      const view = buildPlanView('contribute', 5000, wholeInputs([mix, big, small, ibgl], { equity: 80, bonds: 20 }));
      if (view.mode !== 'contribute') throw new Error('mode');
      const of = (id: string) => view.trades!.find((trade) => trade.assetId === id)?.amount ?? 0;
      expect([of('vwce'), of('small')].map(Math.round)).toEqual([4000, 1000]);
    });
  });
});

describe('estimatePlanSaleTax / planSaleNodes', () => {
  // A €10.000 position bought for €6.000: 40% of what it is worth is gain, so selling €1.000 of it
  // realizes €400 and the broker withholds 26% of that — €104.
  const gainer = holding({ id: 'g', label: 'Gainer', value: 10000, costBasisEur: 6000, taxRate: 26 });
  const loser = holding({ id: 'l', label: 'Loser', value: 5000, costBasisEur: 8000, taxRate: 26 });
  const account = holding({ id: 'acct', label: 'Conto', assetClass: 'cash', value: 20000, taxableOnSale: false });
  const leaf = (key: string, amount: number) => ({ key, label: key, amount, currentValue: 0, newValue: 0, newPercentage: 0, targetPercentage: 0, children: [] });

  it('taxes the realized fraction of the unrealized gain, at the instrument rate', () => {
    const estimate = estimatePlanSaleTax([leaf('g', 1000)], [gainer])!;
    expect(estimate.gross).toBe(1000);
    expect(estimate.tax).toBeCloseTo(104, 6);
    expect(estimate.net).toBeCloseTo(896, 6);
    expect(estimate.unknownReason).toBeNull();
  });

  // REGRESSION GUARD, not a guard on the caller: falsifying `estimatePlanSaleTax`'s own
  // `Math.max(0, gainFraction)` leaves this green, because `estimateSaleTax` already floors a
  // negative gain at zero. What this pins is that floor — remove it there and the losing leg
  // starts paying a NEGATIVE tax, i.e. silently compensating the gain the app does not model.
  it('taxes nothing on a position at a loss, and does not net the loss against a gain', () => {
    const estimate = estimatePlanSaleTax([leaf('g', 1000), leaf('l', 1000)], [gainer, loser])!;
    expect(estimate.tax).toBeCloseTo(104, 6);
  });

  it('leaves cash out without making the estimate unknown', () => {
    const estimate = estimatePlanSaleTax([leaf('g', 1000), leaf('acct', 5000)], [gainer, account])!;
    expect(estimate.gross).toBe(6000);
    expect(estimate.tax).toBeCloseTo(104, 6);
  });

  it('is unknown WITH a reason when a taxable leg has no EUR cost basis', () => {
    const noBasis = holding({ id: 'g', value: 10000, taxRate: 26 });
    const estimate = estimatePlanSaleTax([leaf('g', 1000)], [noBasis])!;
    expect(estimate.tax).toBeNull();
    expect(estimate.net).toBeNull();
    expect(estimate.unknownReason).toBe('cost-basis');
  });

  it('is unknown WITH a reason when a taxable leg has no rate', () => {
    const noRate = holding({ id: 'g', value: 10000, costBasisEur: 6000 });
    expect(estimatePlanSaleTax([leaf('g', 1000)], [noRate])!.unknownReason).toBe('rate');
  });

  it('is null when the plan sells nothing', () => {
    expect(estimatePlanSaleTax([], [gainer])).toBeNull();
    expect(estimatePlanSaleTax([leaf('g', 0.2)], [gainer])).toBeNull();
  });

  it('reads the SELL legs of a rebalance and every leg of a withdrawal', () => {
    const rebalance = buildPlanView('rebalance', 0, { byAssetClass: BY_CLASS, bySubCategory: {}, bySpecificAsset: {}, holdings: [], tradableByClass: {} });
    expect(planSaleNodes(rebalance)).toEqual([]);
    const contribute = buildPlanView('contribute', 1000, { byAssetClass: BY_CLASS, bySubCategory: {}, bySpecificAsset: {}, holdings: [], tradableByClass: {} });
    // A contribution never sells, so it has no tax to estimate at all.
    expect(planSaleNodes(contribute)).toEqual([]);
  });
});

describe('untargetedClassLabels', () => {
  it('names the held classes the targets do not mention, in the app order', () => {
    const held = [holding({ assetClass: 'realestate', value: 250000 }), holding({ assetClass: 'cash', value: 8000 }), holding({ assetClass: 'equity', value: 100 }), holding({ assetClass: 'carry', value: 0 })];
    expect(untargetedClassLabels(held, BY_CLASS)).toEqual(['Immobili']);
    expect(untargetedClassLabels(held, { equity: BY_CLASS.equity })).toEqual(['Immobili', 'Liquidità']);
  });
});

describe('summarizeHoldings', () => {
  it('counts, sums and sorts the holdings largest first', () => {
    const group = summarizeHoldings([holding({ id: 'a', value: 100 }), holding({ id: 'b', value: 900 })]);
    expect(group).toMatchObject({ count: 2, total: 1000 });
    expect(group.holdings.map((h) => h.id)).toEqual(['b', 'a']);
    expect(summarizeHoldings([])).toEqual({ count: 0, total: 0, holdings: [], rows: [] });
    expect(group.rows.map((r) => Math.round(r.sharePct ?? -1))).toEqual([90, 10]);
  });

  it('counts a composite asset once, however many legs it has', () => {
    const legs = [holding({ id: 'fund:0', value: 29400 }), holding({ id: 'fund:1', value: 12600 }), holding({ id: 'house', value: 180000 })];
    expect(summarizeHoldings(legs)).toMatchObject({ count: 2, total: 222000 });
  });
});

describe('summarizeExposure', () => {
  const bucket = (amount: number, ...instruments: string[]): ExposureBucket => ({ amount, instruments });
  const coverage = (overrides: Partial<ExposureCoverage>): ExposureCoverage => ({
    measure: 'notional',
    base: 0,
    read: bucket(0),
    unread: bucket(0),
    notApplicable: { ...bucket(0), byClass: {}, unquoted: 0 },
    outOfView: bucket(0),
    named: 0,
    ...overrides,
  });
  const empty: ExposureViewData = { entries: [], coverage: coverage({}) };

  // Invented: 120.000 € of equity notional, of which 113.000 read (Yahoo named 27.930 of them),
  // 7000 unread; gold and a bond sleeve around it. Issuers on a 164.000 € market base.
  const exposure: PortfolioExposure = {
    holdings: {
      entries: [
        { key: 'AAPL', label: 'Apple', caption: 'AAPL', amount: 10045, sources: [{ ticker: 'IWDA', name: 'A', amount: 5000, weight: 0.05, baseValue: 100000 }, { ticker: 'CSPX', name: 'B', amount: 5045, weight: 0.07, baseValue: 72071 }] },
        { key: 'MSFT', label: 'Microsoft', caption: 'MSFT', amount: 9310, sources: [] },
        { key: 'NVDA', label: 'Nvidia', caption: 'NVDA', amount: 8575, sources: [] },
      ],
      coverage: coverage({ base: 120000, read: bucket(113000, 'A', 'B'), unread: bucket(7000, 'Swap'), notApplicable: { ...bucket(8000, 'Oro'), byClass: { commodity: 8000 }, unquoted: 0 }, outOfView: bucket(40000, 'BTP'), named: 27930 }),
    },
    sectors: {
      entries: [
        { key: 'technology', label: 'Tecnologia', amount: 59535, sources: [] },
        { key: 'financial_services', label: 'Finanza', amount: 30000, sources: [] },
      ],
      coverage: coverage({ base: 120000, read: bucket(113000, 'A', 'B'), unread: bucket(7000, 'Swap'), notApplicable: { ...bucket(8000, 'Oro'), byClass: { commodity: 8000 }, unquoted: 0 }, outOfView: bucket(40000, 'BTP'), named: 113000 }),
    },
    issuers: {
      entries: [
        { key: 'iShares', label: 'iShares', amount: 100000, sources: [] },
        { key: 'Vanguard', label: 'Vanguard', amount: 64000, sources: [] },
      ],
      coverage: coverage({ measure: 'market', base: 164000, read: bucket(164000, 'A', 'B'), notApplicable: { ...bucket(8000, 'Conto'), byClass: {}, unquoted: 8000 }, named: 164000 }),
    },
    quotedCount: 12,
  };

  const printedTotal = (view: ReturnType<typeof summarizeExposure>) => [...view.rows, ...view.remainders].reduce((sum, row) => sum + row.percentage, 0);

  it('ranks the rows in whole percents of the VIEW base, closed by «Resto letto» and «Non letto», adding up to 100', () => {
    const view = summarizeExposure(exposure, 'holdings', 2);
    // 10045 / 120000 = 8,37 → 8; 9310 → 7,76 → 8; the rest of the read euros 93.645 → 78; unread 7000 → 6.
    expect(view.rows.map((row) => [row.key, row.amount, row.percentage])).toEqual([
      ['AAPL', 10045, 8],
      ['MSFT', 9310, 8],
    ]);
    expect(view.remainders).toEqual([
      { key: 'read-rest', label: 'Resto letto', amount: 93645, percentage: 78 },
      { key: 'unread', label: 'Non letto', amount: 7000, percentage: 6 },
    ]);
    expect(printedTotal(view)).toBe(100);
    expect(summarizeExposure(exposure, 'sectors', 5).rows[0]).toMatchObject({ key: 'technology', label: 'Tecnologia', percentage: 50 });
  });

  it('hands the rounding drift to «Resto letto», the remainder by definition', () => {
    // 33,4% + 33,4% + a rest of 33,2% print 33 + 33 + 33 = 99: the rest takes the point.
    const custom: PortfolioExposure = {
      ...exposure,
      holdings: {
        entries: [
          { key: 'A', label: 'A', amount: 33400, sources: [] },
          { key: 'B', label: 'B', amount: 33400, sources: [] },
        ],
        coverage: coverage({ base: 100000, read: bucket(100000, 'X'), named: 66800 }),
      },
    };
    const view = summarizeExposure(custom, 'holdings', 2);
    expect(view.rows.map((row) => row.percentage)).toEqual([33, 33]);
    expect(view.remainders).toEqual([{ key: 'read-rest', label: 'Resto letto', amount: 33200, percentage: 34 }]);
    expect(printedTotal(view)).toBe(100);
  });

  it('without a «Resto letto» the largest row takes the drift', () => {
    const custom: PortfolioExposure = {
      ...exposure,
      issuers: {
        entries: ['X', 'Y', 'Z'].map((key) => ({ key, label: key, amount: 50000, sources: [] })),
        coverage: coverage({ measure: 'market', base: 150000, read: bucket(150000, 'X', 'Y', 'Z'), named: 150000 }),
      },
    };
    const view = summarizeExposure(custom, 'issuers', 6);
    expect(view.rows.map((row) => row.percentage)).toEqual([34, 33, 33]);
    expect(view.remainders).toEqual([]);
    expect(printedTotal(view)).toBe(100);
  });

  it('is empty on a view with nothing in it, and is only «Non letto» when nothing was read', () => {
    const nothing = summarizeExposure({ holdings: empty, sectors: empty, issuers: empty, quotedCount: 0 }, 'holdings', 6);
    expect(nothing.rows).toEqual([]);
    expect(nothing.remainders).toEqual([]);

    const unreadOnly = summarizeExposure(
      { holdings: { entries: [], coverage: coverage({ base: 5000, unread: bucket(5000, 'Swap') }) }, sectors: empty, issuers: empty, quotedCount: 1 },
      'holdings',
      6,
    );
    expect(unreadOnly.rows).toEqual([]);
    expect(unreadOnly.remainders).toEqual([{ key: 'unread', label: 'Non letto', amount: 5000, percentage: 100 }]);
  });

  it('keeps the drill-down sources and the coverage', () => {
    expect(summarizeExposure(exposure, 'holdings', 5).rows[0].sources).toHaveLength(2);
    expect(summarizeExposure(exposure, 'issuers', 5).coverage).toBe(exposure.issuers.coverage);
  });

  it('extracts the highlights the reading names, each on its own base, counting instruments and not sources', () => {
    expect(summarizeExposureHighlights(exposure)).toEqual({
      topHolding: { name: 'Apple', pct: 8.4, sourceCount: 2 },
      topSector: { label: 'Tecnologia', pct: 49.6 },
      topIssuer: { family: 'iShares', pct: 61 },
    });
    // Two sources from ONE instrument (a composite with two equity legs) are one instrument.
    const twoLegs: PortfolioExposure = {
      ...exposure,
      holdings: { ...exposure.holdings, entries: [{ key: 'AAPL', label: 'Apple', amount: 100, sources: [{ ticker: 'X', name: 'Same', amount: 60 }, { ticker: 'X', name: 'Same', amount: 40 }] }] },
    };
    expect(summarizeExposureHighlights(twoLegs).topHolding?.sourceCount).toBe(1);
    expect(summarizeExposureHighlights({ holdings: empty, sectors: empty, issuers: empty, quotedCount: 0 })).toEqual({ topHolding: null, topSector: null, topIssuer: null });
  });
});

describe('buildPensionLookThrough', () => {
  const asset = (overrides: Partial<Asset>): Asset => ({ id: 'x', userId: 'u', name: 'X', type: 'etf', assetClass: 'equity', quantity: 1, currentPrice: 1, ...overrides } as Asset);
  const fund = asset({ id: 'f', name: 'Cometa', type: 'pensionFund', assetClass: 'bonds', quantity: 42000, allocationRole: 'frozen', composition: [{ assetClass: 'bonds', percentage: 70 }, { assetClass: 'equity', percentage: 30 }] } as Partial<Asset>);
  const house = asset({ id: 'h', name: 'Casa', type: 'realestate', assetClass: 'realestate', quantity: 1, currentPrice: 180000, allocationRole: 'excluded' } as Partial<Asset>);
  const etf = asset({ id: 'e', name: 'World', quantity: 100, currentPrice: 1428.35 });
  const valueOf = (a: Asset) => a.quantity * a.currentPrice;

  it('is null without a pension fund', () => {
    expect(buildPensionLookThrough([etf, house], valueOf)).toBeNull();
  });

  it('splits the fund by its composition and the whole wealth by class', () => {
    const look = buildPensionLookThrough([fund, house, etf], valueOf);
    expect(look).not.toBeNull();
    expect(look!.fundCount).toBe(1);
    expect(look!.fundValue).toBe(42000);
    expect(look!.fundSlices.map((s) => [s.assetClass, s.value, Math.round(s.percentage)])).toEqual([
      ['bonds', 29400, 70],
      ['equity', 12600, 30],
    ]);
    expect(look!.combinedTotal).toBeCloseTo(364835, 2);
    expect(look!.combinedSlices[0].assetClass).toBe('realestate');
    expect(look!.hasExcluded).toBe(true);
    expect(look!.allFrozen).toBe(true);
  });

  // «Tutto il patrimonio» is the NET worth (owner, 2026-10-17): a mortgage lowers Immobili, a
  // personal loan Liquidità. Seen red with the non-positive skip put back (the house gross).
  it('nets a loan into the class of what it finances, in the whole-wealth mix', () => {
    const mortgage = asset({ id: 'm', name: 'Mutuo Casa', type: 'loan', assetClass: 'realestate', quantity: 80000, currentPrice: 1, financedAssetId: 'h' } as Partial<Asset>);
    const netValueOf = (a: Asset) => (a.type === 'loan' ? -a.quantity : a.quantity * a.currentPrice);
    const look = buildPensionLookThrough([fund, house, etf, mortgage], netValueOf)!;
    const realestate = look.combinedSlices.find((s) => s.assetClass === 'realestate')!;
    expect(realestate.value).toBe(100000);
    expect(look.combinedTotal).toBeCloseTo(284835, 2);
    expect(realestate.percentage).toBeCloseTo((100000 / 284835) * 100, 6);
    // The funds' own mix never sees a debt.
    expect(look.fundValue).toBe(42000);
  });
});

// ─── selectAllocazioneStrip — the phone's two cells (2026-10-15) ──────────────
// Seen red one at a time: the floor removed (a «0,0%» cell under 0,05); `decimals: 2` on the drift
// cell («3,30 pp» against the verdict's «3,3 pp»); the dormant filter dropped (a 0% class as the
// largest drift). On 2026-10-16: the cell deciding «nulla» on the floor alone (a reading that says
// «lo 0,0% è fuori posizione e …» beside a cell that says «nulla»).

describe('selectAllocazioneStrip', () => {
  const plain = (text: string) => text.replace(/[  ]/g, ' ');
  const cellText = (figure: StripFigure) => plain(narrativeToText([formatStripFigure(figure)!]));
  const KNOWN = [...Object.values(ALLOCAZIONE_SECTION_IDS), VERDICT_REST_SECTION];
  const gaps = summarizeClassGaps(BY_CLASS);
  const balance = { misallocationPct: 3.47, leverageGapPp: 0, score: 96.5 };

  it('should open the Piano and Per classe, lift only the KPI of Bilanciamento and pass the strip rules', () => {
    const strip = selectAllocazioneStrip({ balance, gaps });
    expect(strip.map((figure) => figure.label)).toEqual(['Fuori posizione', 'Azioni sopra']);
    expect(strip.map((figure) => figure.opens)).toEqual([ALLOCAZIONE_SECTION_IDS.piano, ALLOCAZIONE_SECTION_IDS.perClasse]);
    expect(strip.every((figure) => figure.tone === 'neutral')).toBe(true);
    expect(validateStrip(strip, KNOWN)).toEqual([]);
    expect(liftedBlocks(strip, ALLOCAZIONE_SECTION_IDS.bilanciamento)).toEqual([BILANCIAMENTO_MISALLOCATION_BLOCK]);
    expect(liftedBlocks(strip, ALLOCAZIONE_SECTION_IDS.perClasse)).toEqual([]);
  });

  it('should print exactly what the Bilanciamento reading and the verdict print', () => {
    const [outOfPosition, drift] = selectAllocazioneStrip({ balance, gaps });
    const reading = plain(narrativeToText(describeBalance({ marketValue: 245000, misallocationPct: balance.misallocationPct, leverageGapPp: 0, offTargetCount: 2, classCount: 5, band: DEFAULT_REBALANCE_BAND })));
    expect(reading).toContain(cellText(outOfPosition));
    expect(cellText(outOfPosition)).toBe('3,5%');
    const verdict = plain(
      narrativeToText(
        buildAllocazioneVerdict({ hasAssets: true, excludedValue: 0, score: 96.5, isBalanced: false, band: DEFAULT_REBALANCE_BAND, offTarget: offTargetGaps(activeClassGaps(gaps)), leverage: null, nextMoney: null, orphans: [] }).sentence,
      ),
    );
    expect(verdict).toContain(`Le azioni pesano ${cellText(drift)} più del target`);
    expect(cellText(drift)).toBe('3,4 pp');
  });

  it('should say «nulla» under the floor and «tutte in soglia» with every class in the band', () => {
    const inBand = Object.fromEntries(Object.entries(BY_CLASS).map(([key, value]) => [key, { ...value, action: 'OK' as const }]));
    const strip = selectAllocazioneStrip({ balance: { ...balance, misallocationPct: 0.04 }, gaps: summarizeClassGaps(inBand) });
    expect(strip[0].value).toBeNull();
    expect(strip[0].reason).toBe('nulla');
    expect(liftedBlocks(strip, ALLOCAZIONE_SECTION_IDS.bilanciamento)).toEqual([]);
    expect(strip[1].value).toBeNull();
    expect(strip[1].reason).toBe('tutte in soglia');
    expect(validateStrip(strip, KNOWN)).toEqual([]);
  });

  it('should print the KPI\'s «0,0%» under the floor when the reading does, and «nulla» only when the reading says so (2026-10-16)', () => {
    // Wealth in classes without a target (the base fixture's house and cash account): the reading
    // prints «lo 0,0% è fuori posizione e il 12% è in classi senza target», so the cell prints that
    // 0,0% too and lifts the KPI; «nulla» is the reading's word only when nothing qualifies it.
    const untargeted = { pct: 12, labels: ['Immobili'] };
    const balanceInput = { marketValue: 245000, misallocationPct: 0.04, leverageGapPp: 0, offTargetCount: 0, classCount: 5, band: DEFAULT_REBALANCE_BAND, untargeted };
    const [cell] = selectAllocazioneStrip({ balance: { ...balance, misallocationPct: 0.04 }, gaps, leverageGapPp: 0, untargeted });
    const reading = plain(narrativeToText(describeBalance(balanceInput)));
    expect(cellText(cell)).toBe('0,0%');
    expect(reading).toContain(`${cellText(cell)} è fuori posizione`);
    expect(liftedBlocks([cell], ALLOCAZIONE_SECTION_IDS.bilanciamento)).toEqual([BILANCIAMENTO_MISALLOCATION_BLOCK]);
    const [nothing] = selectAllocazioneStrip({ balance: { ...balance, misallocationPct: 0.04 }, gaps, leverageGapPp: 0, untargeted: null });
    expect(nothing.reason).toBe('nulla');
    expect(plain(narrativeToText(describeBalance({ ...balanceInput, untargeted: null })))).toContain('nulla è fuori posizione');
    const [leverage] = selectAllocazioneStrip({ balance: { ...balance, misallocationPct: 0.04 }, gaps, leverageGapPp: 3, untargeted: null });
    expect(cellText(leverage)).toBe('0,0%');
  });

  it('should name the class farthest in points, over or under, and never a dormant one', () => {
    const bonds = gaps.find((gap) => gap.assetClass === 'bonds')!;
    const dormant = { ...bonds, assetClass: 'realestate', label: 'Immobili', differencePp: -40, currentValue: 0, targetPercentage: 0, dormant: true, action: 'COMPRA' as const };
    const [, drift] = selectAllocazioneStrip({ balance, gaps: [...gaps, dormant] });
    expect(drift.label).toBe('Azioni sopra');
    const [, under] = selectAllocazioneStrip({ balance, gaps: [{ ...bonds, differencePp: -12.4, action: 'COMPRA' }] });
    expect(under.label).toBe('Obbligazioni sotto');
    expect(cellText(under)).toBe('12,4 pp');
  });
});

// ─── resolveAllocazioneSections — the rows present (2026-10-16, in the retirement) ───────────────
// Seen red with `hasRows` ignored (the four rows known to the controller on a page without an asset, which renders none).

describe('resolveAllocazioneSections', () => {
  const ids = (input: Parameters<typeof resolveAllocazioneSections>[0]) => resolveAllocazioneSections(input).map((section) => section.id);

  it('keeps Previdenza only with a fund, flags the Esposizione when its read failed, and knows no row without assets', () => {
    expect(ids({ hasRows: true, hasPension: true, exposureFailed: false })).toEqual([ALLOCAZIONE_SECTION_IDS.perClasse, ALLOCAZIONE_SECTION_IDS.piano, ALLOCAZIONE_SECTION_IDS.esposizione, ALLOCAZIONE_SECTION_IDS.previdenza]);
    expect(ids({ hasRows: true, hasPension: false, exposureFailed: false })).not.toContain(ALLOCAZIONE_SECTION_IDS.previdenza);
    expect(resolveAllocazioneSections({ hasRows: true, hasPension: false, exposureFailed: true }).find((section) => section.id === ALLOCAZIONE_SECTION_IDS.esposizione)?.failed).toBe(true);
    expect(resolveAllocazioneSections({ hasRows: true, hasPension: false, exposureFailed: false }).find((section) => section.id === ALLOCAZIONE_SECTION_IDS.esposizione)?.failed).toBe(false);
    expect(resolveAllocazioneSections({ hasRows: false, hasPension: true, exposureFailed: true })).toEqual([]);
  });
});

// The Piano buys an instrument the open plan replaced with another member of its group.
describe('listPlanBuyAssetIds / findPacSubstitutions', () => {
  const instrument = (key: string, amount = 100): PlanNode => ({
    key,
    label: key,
    amount,
    currentValue: 0,
    newValue: amount,
    newPercentage: 100,
    targetPercentage: 0,
    children: [],
    isInstrument: true,
  });
  const klass = (key: string, children: PlanNode[]): PlanNode => ({ ...instrument(key), isInstrument: false, children });
  const holdings = [holding({ id: 'etf-c', assetId: 'etf-c' }), holding({ id: 'etf-e-0', assetId: 'etf-e' })];
  const positions = [
    { id: 'p1', label: 'Managed futures', targetPercentage: 20, memberAssetIds: ['etf-c', 'etf-d'], buyAssetId: 'etf-d' },
    { id: 'p2', label: 'Mondo', targetPercentage: 80, memberAssetIds: ['etf-a'], buyAssetId: 'etf-a' },
  ];

  it('reads the instruments Versa buys, through classes, and maps a sleeve back to its asset', () => {
    const view = { mode: 'contribute', amount: 200, nodes: [klass('trendFollowing', [instrument('etf-c')]), klass('equity', [instrument('etf-e-0')])], trades: null, overTarget: [] } as never;
    expect(listPlanBuyAssetIds(view, holdings).sort()).toEqual(['etf-c', 'etf-e']);
  });

  it('reads only the COMPRA legs of a rebalance, and nothing from a withdrawal', () => {
    const rebalance = {
      mode: 'rebalance',
      moves: [
        { assetClass: 'trendFollowing', action: 'COMPRA', children: [instrument('etf-c')] },
        { assetClass: 'equity', action: 'VENDI', children: [instrument('etf-e-0')] },
      ],
      trades: null,
      resultingLeverageRatio: null,
    } as never;
    expect(listPlanBuyAssetIds(rebalance, holdings)).toEqual(['etf-c']);
    expect(listPlanBuyAssetIds({ mode: 'withdraw', nodes: [klass('equity', [instrument('etf-e-0')])], trades: null } as never, holdings)).toEqual([]);
  });

  it('uses the leverage engine\'s positive trades when it ran', () => {
    const view = { mode: 'contribute', amount: 100, nodes: [], trades: [{ assetId: 'etf-c', ticker: 'ETF-C', name: 'x', amount: 50 }, { assetId: 'etf-a', ticker: 'ETF-A', name: 'y', amount: 0 }], overTarget: [] } as never;
    expect(listPlanBuyAssetIds(view, holdings)).toEqual(['etf-c']);
  });

  it('flags a group member that the Piano buys although the plan buys another one', () => {
    expect(findPacSubstitutions(positions, ['etf-c'])).toEqual([{ replacedAssetId: 'etf-c', buyAssetId: 'etf-d' }]);
  });

  it('says nothing when the Piano buys the plan\'s own buyer, a single instrument or nothing', () => {
    expect(findPacSubstitutions(positions, ['etf-d', 'etf-a'])).toEqual([]);
    expect(findPacSubstitutions(positions, [])).toEqual([]);
  });
});