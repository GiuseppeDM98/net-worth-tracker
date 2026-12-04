/**
 * the PAC's partial sales, «Rivedi il piano» and the recalibration proposal,
 * on one invented plan, fixture F.
 */
import { describe, it, expect } from 'vitest';
import type { Asset } from '@/types/assets';
import type { AccumulationPlan, PlanDisposal, PlanLiquidity, PlanPosition } from '@/types/accumulationPlan';
import { unitPriceEur } from '@/lib/utils/costBasisEur';
import {
  buildRevisedPlan,
  computeTotalPurchases,
  computeUsableLiquidity,
  findFirstIntactInstallment,
  proceedsOfDisposal,
  recalibrateInstallment,
  resolvePositionStates,
  scheduleInstallments,
  shouldProposeRecalibration,
  recalibrationQuantities,
  revisedPlanGateDraft,
  type PlanDeps,
} from '@/lib/utils/accumulationPlanUtils';
import { describeDraftIssue } from '@/lib/utils/accumulationNarrative';
import { validateDraftAgainstAssets } from '@/lib/utils/accumulationPlanSchema';

let seq = 0;
function makeAsset(overrides: Partial<Asset> = {}): Asset {
  seq += 1;
  return {
    id: `a${seq}`, userId: 'u1', ticker: 'X', name: 'X', type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 0, currentPrice: 0, lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
    ...overrides,
  };
}

const deps: PlanDeps = { valueOf: (a) => a.quantity * unitPriceEur(a), priceOf: (a) => unitPriceEur(a) };
const byId = (...assets: Asset[]) => new Map(assets.map((a) => [a.id, a]));

const etfA = (quantity = 100) => makeAsset({ id: 'etf-a', name: 'ETF-A', quantity, currentPrice: 120 });
const etfB = (quantity = 200) => makeAsset({ id: 'etf-b', name: 'ETF-B', quantity, currentPrice: 60 });
const conto = (value = 30000) => makeAsset({ id: 'conto', name: 'CONTO', type: 'cash', assetClass: 'cash', quantity: value, currentPrice: 1 });

const positions: PlanPosition[] = [
  { id: 'pv', label: 'ETF-A', targetPercentage: 70, memberAssetIds: ['etf-a'], buyAssetId: 'etf-a' },
  { id: 'px', label: 'ETF-B', targetPercentage: 30, memberAssetIds: ['etf-b'], buyAssetId: 'etf-b' },
];
const liquidity: PlanLiquidity = { sourceCashAssetIds: ['conto'], reserveEur: 10000, monthlyInflowEur: 500 };
const sale = (overrides: Partial<PlanDisposal> = {}): PlanDisposal => ({
  assetId: 'etf-b', quantity: 100, monthIndex: 1, estimatedProceedsEur: 6000, status: 'planned', ...overrides,
});

function planOnF() {
  const assets = byId(etfA(), etfB(), conto());
  const disposals = [sale()];
  const liq = computeUsableLiquidity(liquidity, assets, disposals, 10, deps);
  const states = resolvePositionStates(positions, assets, deps, disposals);
  const totals = computeTotalPurchases(states, liq.L);
  const schedule = scheduleInstallments(totals, states, 10, '2026-11');
  const plan: AccumulationPlan = {
    id: 'p', userId: 'u1', name: 'PAC', status: 'active', startMonth: '2026-11', months: 10, liquidity, positions,
    disposals, installments: schedule.installments, residualEur: schedule.residualEur,
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  return { assets, liq, totals, schedule, plan };
}

const qty = (plan: AccumulationPlan, index: number, positionId: string) =>
  plan.installments.find((i) => i.index === index)?.lines.find((l) => l.positionId === positionId)?.plannedQuantity ?? 0;

describe('partial sales', () => {
  it('L0 26.000, L 31.000, purchases 22.300 / 8.700, the calendar and the 100 € residual', () => {
    const { liq, totals, schedule } = planOnF();
    expect(liq.L0).toBeCloseTo(26000, 2);
    expect(liq.L).toBeCloseTo(31000, 2);
    expect(totals.pv).toBeCloseTo(22300, 2);
    expect(totals.px).toBeCloseTo(8700, 2);
    const rows = (id: string) => schedule.installments.map((i) => i.lines.find((l) => l.positionId === id)?.plannedQuantity ?? 0);
    expect(rows('pv')).toEqual([18, 19, 18, 19, 18, 19, 19, 18, 19, 18]);
    expect(rows('px')).toEqual([14, 15, 14, 15, 14, 15, 14, 15, 14, 15]);
    expect(schedule.residualEur).toBeCloseTo(100, 2);
  });

  it('without the sale netted out, the purchases would be 26.500 / 4.500', () => {
    const assets = byId(etfA(), etfB(), conto());
    const liq = computeUsableLiquidity(liquidity, assets, [sale()], 10, deps);
    const totals = computeTotalPurchases(resolvePositionStates(positions, assets, deps), liq.L);
    expect(totals.pv).toBeCloseTo(26500, 2);
    expect(totals.px).toBeCloseTo(4500, 2);
  });

  it('an executed sale no longer comes off the position (it already left the ledger)', () => {
    const states = resolvePositionStates(positions, byId(etfA(), etfB(100), conto()), deps, [sale({ status: 'executed' })]);
    expect(states[1].currentValueEur).toBeCloseTo(6000, 2);
  });

  it('proceedsOfDisposal: quantity × price, capped at the held shares, whole value when absent', () => {
    expect(proceedsOfDisposal(sale(), etfB(), deps)).toBe(6000);
    expect(proceedsOfDisposal(sale({ quantity: 500 }), etfB(), deps)).toBe(12000);
    expect(proceedsOfDisposal(sale({ quantity: undefined }), etfB(), deps)).toBe(12000);
  });
});

describe('«Rivedi il piano»', () => {
  function afterThreeRates() {
    const { plan } = planOnF();
    for (const installment of plan.installments.filter((i) => i.index <= 3)) {
      installment.lines.forEach((l) => { l.status = 'executed'; l.transactionIds = ['t']; });
    }
    plan.disposals = [sale({ status: 'executed' })];
    const assets = byId(etfA(155), etfB(143), conto(28320));
    return { plan, assets };
  }
  const revision = (plan: AccumulationPlan, overrides = {}) => ({
    monthlyInflowEur: 800, reserveEur: 10000, remainingMonths: 7, positions: plan.positions, disposals: [], ...overrides,
  });

  it('k = 4, L0 18.320, L 23.920, purchases 17.170 / 6.750, calendar, residual 40, months 10, one revision', () => {
    const { plan, assets } = afterThreeRates();
    const before = JSON.stringify(plan.installments.filter((i) => i.index <= 3));
    const result = buildRevisedPlan(plan, revision(plan), assets, deps, new Date('2026-12-01'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.firstIndex).toBe(4);
    expect(result.liquidity.L0).toBeCloseTo(18320, 2);
    expect(result.liquidity.L).toBeCloseTo(23920, 2);
    const revised = result.plan;
    expect(JSON.stringify(revised.installments.filter((i) => i.index <= 3))).toBe(before);
    expect(revised.installments.map((i) => i.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(revised.installments[3].month).toBe('2027-02');
    expect([4, 5, 6, 7, 8, 9, 10].map((i) => qty(revised, i, 'pv'))).toEqual([20, 20, 21, 20, 21, 20, 21]);
    expect([4, 5, 6, 7, 8, 9, 10].map((i) => qty(revised, i, 'px'))).toEqual([16, 16, 16, 16, 16, 16, 16]);
    expect(revised.residualEur).toBeCloseTo(40, 2);
    expect(revised.months).toBe(10);
    expect(revised.revisions).toHaveLength(1);
    expect(revised.revisions![0]).toMatchObject({ fromIndex: 4, before: { monthlyInflowEur: 500, months: 10 } });
  });

  it('10 months remaining → 13; 58 → months_range', () => {
    const { plan, assets } = afterThreeRates();
    const ok = buildRevisedPlan(plan, revision(plan, { remainingMonths: 10 }), assets, deps, new Date());
    expect(ok.ok && ok.plan.months).toBe(13);
    const bad = buildRevisedPlan(plan, revision(plan, { remainingMonths: 58 }), assets, deps, new Date());
    expect(bad).toEqual({ ok: false, issue: 'months_range' });
  });

  it('an installment with an executed line is not revised, k moves to the next', () => {
    const { plan, assets } = afterThreeRates();
    plan.installments[3].lines[0].status = 'executed';
    expect(findFirstIntactInstallment(plan)?.index).toBe(5);
    const result = buildRevisedPlan(plan, revision(plan, { remainingMonths: 6 }), assets, deps, new Date());
    expect(result.ok && result.firstIndex).toBe(5);
  });

  it('nothing to revise when every installment is touched', () => {
    const { plan, assets } = afterThreeRates();
    for (const i of plan.installments) i.lines.forEach((l) => { l.status = 'skipped'; });
    expect(buildRevisedPlan(plan, revision(plan), assets, deps, new Date())).toEqual({ ok: false, issue: 'nothing_to_revise' });
  });
});

describe('validation and seeding from the targeted sale', () => {
  const draft = (disposals: PlanDisposal[]) => ({
    name: 'P', startMonth: '2026-11', months: 10, liquidity, positions, disposals,
  });

  it('a total sale of a position member is refused; a fractional quantity too', () => {
    const assets = byId(etfA(), etfB(), conto());
    const total = validateDraftAgainstAssets(draft([sale({ quantity: undefined })]), assets);
    expect(total.some((i) => i.code === 'disposal_full_on_position')).toBe(true);
    const all = validateDraftAgainstAssets(draft([sale({ quantity: 200 })]), assets);
    expect(all.some((i) => i.code === 'disposal_full_on_position')).toBe(true);
    const frac = validateDraftAgainstAssets(draft([sale({ quantity: 2.5 })]), assets);
    expect(frac.some((i) => i.code === 'disposal_quantity')).toBe(true);
    const partial = validateDraftAgainstAssets(draft([sale()]), assets);
    expect(partial).toEqual([]);
  });
});

describe('the recalibration proposal', () => {
  it('absent when nothing moves, present when a line goes 18 → 17, quiet after «Lascia così»', () => {
    const { plan, assets } = planOnF();
    const calm = recalibrateInstallment(plan, 1, assets, deps);
    expect(shouldProposeRecalibration(calm)).toBe(false);

    // A price rise on ETF-A moves the first line down by a share.
    const moved = recalibrateInstallment(plan, 1, byId({ ...etfA(), currentPrice: 130 }, etfB(), conto()), deps);
    const changed = moved.lines.some((l) => Math.abs(l.suggestedQuantity - l.plannedQuantity) >= 1);
    expect(changed).toBe(true);
    expect(shouldProposeRecalibration(moved)).toBe(true);

    const dismissed = { quantities: recalibrationQuantities(moved) };
    expect(shouldProposeRecalibration(moved, dismissed)).toBe(false);

    const again = recalibrateInstallment(plan, 1, byId({ ...etfA(), currentPrice: 140 }, etfB(), conto()), deps);
    expect(shouldProposeRecalibration(again, dismissed)).toBe(true);
  });
});

import {
  describeClosedPlanDrift,
  describeClosedPlanInstallments,
  describeClosedPlanInvested,
  describeClosedPlanPeriod,
} from '@/lib/utils/accumulationNarrative';
import { selectClosedPlans, summarizeClosedPlan } from '@/lib/utils/accumuloSummary';
import { buildRegisteredLinePatch } from '@/lib/utils/accumulationPlanUtils';
import type { AssetAllocationTarget } from '@/types/assets';

describe('«Registra»', () => {
  it('links the line with the returned id, quantity and quantity × EUR price', () => {
    expect(buildRegisteredLinePatch('tx1', 18, 120)).toEqual({
      status: 'executed',
      transactionIds: ['tx1'],
      executedQuantity: 18,
      executedAmountEur: 2160,
    });
  });
});

describe('Piani conclusi', () => {
  it('reads 6 / 6, 24.000 € su 24.500 €, the period and the largest final drift', () => {
    const { plan } = planOnF();
    const closed: AccumulationPlan = {
      ...plan,
      status: 'completed',
      name: 'PAC',
      startMonth: '2026-01',
      months: 6,
      liquidity: { sourceCashAssetIds: ['conto'], reserveEur: 10000, monthlyInflowEur: 500 },
      disposals: [],
      baseline: {
        capturedAt: new Date(0), positionValuesEur: {}, pricesEur: {}, sourceCashEur: 31500,
        measurement: { measuredAt: new Date(0), classNotionalEur: {}, marketBaseEur: 1 },
      },
      installments: Array.from({ length: 6 }, (_, k) => ({
        index: k + 1,
        month: `2026-0${k + 1}`,
        carryInEur: {},
        lines: [{ positionId: 'pv', assetId: 'etf-a', plannedQuantity: 1, priceEurAtPlan: 1, plannedAmountEur: 1, status: 'executed' as const, executedAmountEur: 24000 / 6 }],
        ...(k === 5 ? { measurement: { measuredAt: new Date(0), classNotionalEur: { equity: 60.6, bonds: 39.4 }, marketBaseEur: 100 } } : {}),
      })),
    };
    // 31.500 − 10.000 + 500 × 6 = 24.500
    const targets = { equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } } as unknown as AssetAllocationTarget;
    const row = summarizeClosedPlan(closed, targets);
    expect(describeClosedPlanPeriod(row.startMonth, row.endMonth)).toBe('gen 2026 – giu 2026');
    expect(describeClosedPlanInstallments(row.closedCount, row.totalMonths, row.interrupted)).toBe('6 / 6');
    expect(describeClosedPlanInvested(row.investedEur, row.plannedEur)).toBe('24.000 € su 24.500 €');
    expect(describeClosedPlanDrift(row.finalDrift)).toBe('+0,6 pp su Azioni');
    expect(describeClosedPlanDrift(summarizeClosedPlan({ ...closed, installments: closed.installments.map((i) => ({ ...i, measurement: undefined })) }, targets).finalDrift)).toBe('—');
  });

  it('a cancelled plan reads «2 / 3 · interrotto»; the list is newest closure first', () => {
    expect(describeClosedPlanInstallments(2, 3, true)).toBe('2 / 3 · interrotto');
    const { plan } = planOnF();
    const a = { ...plan, id: 'a', status: 'completed' as const, closedAt: new Date('2026-01-01') };
    const b = { ...plan, id: 'b', status: 'cancelled' as const, closedAt: new Date('2026-06-01') };
    const open = { ...plan, id: 'c' };
    expect(selectClosedPlans([a, open, b]).map((p) => p.id)).toEqual(['b', 'a']);
  });
});

import { applyWeightsToPositions, marketWeights, modelWeightMap } from '@/lib/utils/accumulationPlanUtils';
import type { ModelPortfolio } from '@/types/modelPortfolio';

describe('«Parti da»', () => {
  const weightMap = { 'etf-a': 60, 'etf-b': 40 };
  const ids = ['pv', 'px', 'pn'];
  const gen = () => ids.shift()!;
  const label = (id: string) => id.toUpperCase();

  it('a weight map ETF-A 60 / ETF-B 40 gives two positions at 60 and 40, even from empty seeds', () => {
    const seeded = applyWeightsToPositions([], weightMap, new Set(), label, gen);
    expect(seeded.map((p) => [p.buyAssetId, p.targetPercentage])).toEqual([['etf-a', 60], ['etf-b', 40]]);
  });

  it('seeds at 0 for held instruments are re-weighted; an instrument outside the map stays at 0', () => {
    const extra: PlanPosition = { id: 'pe', label: 'EXTRA', targetPercentage: 0, memberAssetIds: ['extra'], buyAssetId: 'extra' };
    const out = applyWeightsToPositions([...positions.map((p) => ({ ...p, targetPercentage: 0 })), extra], weightMap, new Set(), label);
    expect(out.map((p) => p.targetPercentage)).toEqual([60, 40, 0]);
  });

  it('«Pesi di oggi» on F gives 50 / 50 (before the sale)', () => {
    const weights = marketWeights([etfA(), etfB()], deps);
    expect(weights).toEqual({ 'etf-a': 50, 'etf-b': 50 });
    const thirds = marketWeights([etfA(100), etfB(100), makeAsset({ id: 'z', quantity: 100, currentPrice: 120 })], deps);
    expect(Object.values(thirds).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
  });

  it('a sold instrument never becomes a new position', () => {
    const out = applyWeightsToPositions([], { 'etf-a': 100 }, new Set(['etf-a']), label);
    expect(out).toEqual([]);
  });

  it('«Parti da: modello» reads the model\'s positive weights only', () => {
    const model: ModelPortfolio = {
      userId: 'u1',
      origin: 'manual',
      updatedAt: new Date(0),
      weights: [
        { assetId: 'etf-a', targetPercentage: 60 },
        { assetId: 'etf-b', targetPercentage: 40 },
        { assetId: 'etf-c', targetPercentage: 0 },
      ],
    };
    expect(modelWeightMap(model)).toEqual({ 'etf-a': 60, 'etf-b': 40 });
  });
});

// A month that only refills the reserve proposes no recalibration: the cash below the reserve is the
// plan working, not a price that moved (collaudo, 2026-11-17). Seen red with «La rata resta come pianificata».
describe('the recalibration proposal in a refill month', () => {
  const result = (refillMonths: number) =>
    ({
      index: 1,
      lines: [{ positionId: 'p', assetId: 'a', plannedQuantity: 0, suggestedQuantity: 0, priceEur: 100, suggestedAmountEur: 0 }],
      plannedTotalEur: 0,
      suggestedTotalEur: 0,
      liquidity: { sourceCashEur: 8000, availableNowEur: 0, disposalProceedsEur: 0, inflowTotalEur: 12000, L0: 0, L: 10000, belowReserve: true, shortfallEur: 2000, refillMonths },
    }) as Parameters<typeof shouldProposeRecalibration>[0];
  it('quiet while the reserve refills, as before otherwise', () => {
    expect(shouldProposeRecalibration(result(2))).toBe(false);
    expect(shouldProposeRecalibration(result(0))).toBe(true);
  });
});

// A closed plan's months and planned euros count only the months that buy (2026-11-17).
describe('summarizeClosedPlan after a refill', () => {
  it('two refill months: 1 / 2 instalments, the gap off the planned euros', () => {
    const plan = {
      id: 'c', userId: 'u', name: 'Piano', status: 'completed', startMonth: '2027-01', months: 4,
      liquidity: { sourceCashAssetIds: ['conto'], reserveEur: 10000, monthlyInflowEur: 1000 },
      positions: [], disposals: [],
      baseline: { capturedAt: new Date(0), positionValuesEur: {}, pricesEur: {}, sourceCashEur: 8000 },
      installments: [
        { index: 1, month: '2027-01', lines: [], carryInEur: {} },
        { index: 2, month: '2027-02', lines: [], carryInEur: {} },
        { index: 3, month: '2027-03', lines: [{ positionId: 'p', assetId: 'a', plannedQuantity: 10, priceEurAtPlan: 100, plannedAmountEur: 1000, status: 'executed' as const, executedAmountEur: 1000 }], carryInEur: {} },
        { index: 4, month: '2027-04', lines: [{ positionId: 'p', assetId: 'a', plannedQuantity: 10, priceEurAtPlan: 100, plannedAmountEur: 1000, status: 'planned' as const }], carryInEur: {} },
      ],
      createdAt: new Date(0), updatedAt: new Date(0),
    } as unknown as Parameters<typeof summarizeClosedPlan>[0];
    const row = summarizeClosedPlan(plan, null);
    expect([row.closedCount, row.totalMonths]).toEqual([1, 2]);
    expect(row.plannedEur).toBe(2000);
  });
});

// A revision keeps a new sale's month, never before the first revised one (2026-11-19), and carries the review
// month. Mutation that turns it red: `monthIndex: k` restored for every new sale.
describe('a revision and the months of its sales', () => {
  function afterThree() {
    const { plan } = planOnF();
    for (const installment of plan.installments.filter((i) => i.index <= 3)) {
      installment.lines.forEach((l) => { l.status = 'executed'; l.transactionIds = ['t']; });
    }
    plan.disposals = [sale({ status: 'executed' })];
    return { plan, assets: byId(etfA(155), etfB(143), conto(28320)) };
  }
  const input = (plan: AccumulationPlan, overrides = {}) => ({
    monthlyInflowEur: 800, reserveEur: 10000, remainingMonths: 7, positions: plan.positions, disposals: [], ...overrides,
  });
  const newSale = (monthIndex: number): PlanDisposal => ({ assetId: 'etf-a', quantity: 10, monthIndex, estimatedProceedsEur: 0, status: 'planned' });
  const monthOfNewSale = (result: ReturnType<typeof buildRevisedPlan>) =>
    result.ok ? result.plan.disposals.find((d) => d.assetId === 'etf-a')?.monthIndex : undefined;

  it('keeps a month after k, lifts one before it to k, refuses one past the plan', () => {
    const { plan, assets } = afterThree();
    expect(monthOfNewSale(buildRevisedPlan(plan, input(plan, { disposals: [newSale(6)] }), assets, deps, new Date()))).toBe(6);
    expect(monthOfNewSale(buildRevisedPlan(plan, input(plan, { disposals: [newSale(2)] }), assets, deps, new Date()))).toBe(4);
    expect(buildRevisedPlan(plan, input(plan, { disposals: [newSale(11)] }), assets, deps, new Date())).toEqual({ ok: false, issue: 'sale_month_range' });
  });

  it('the review month: absent keeps it, a number replaces it, null clears it', () => {
    const { plan, assets } = afterThree();
    plan.reviewMonthIndex = 8;
    const review = (overrides: object) => {
      const result = buildRevisedPlan(plan, input(plan, overrides), assets, deps, new Date());
      return result.ok ? result.plan.reviewMonthIndex : 'refused';
    };
    expect(review({})).toBe(8);
    expect(review({ reviewMonthIndex: 5 })).toBe(5);
    expect(review({ reviewMonthIndex: null })).toBeUndefined();
  });
});

describe('a revision built on a plan that moved meanwhile', () => {
  function afterFour() {
    const { plan } = planOnF();
    for (const installment of plan.installments.filter((i) => i.index <= 4)) {
      installment.lines.forEach((l) => { l.status = 'executed'; l.transactionIds = ['t']; });
    }
    plan.disposals = [sale({ status: 'executed' })];
    return { plan, assets: byId(etfA(155), etfB(143), conto(28320)) };
  }
  const input = (plan: AccumulationPlan, overrides = {}) => ({
    monthlyInflowEur: 800, reserveEur: 10000, remainingMonths: 6, positions: plan.positions, disposals: [], ...overrides,
  });

  it('expectedFirstIndex 5 on a plan whose first intact instalment is the 5th: revised; on the 6th: plan_moved', () => {
    const { plan, assets } = afterFour();
    expect(buildRevisedPlan(plan, input(plan, { expectedFirstIndex: 5 }), assets, deps, new Date()).ok).toBe(true);
    plan.installments[4].lines[0].status = 'executed';
    expect(buildRevisedPlan(plan, input(plan, { expectedFirstIndex: 5, remainingMonths: 5 }), assets, deps, new Date())).toEqual({ ok: false, issue: 'plan_moved' });
  });

  it('absent: revised from whatever instalment is first intact, as before', () => {
    const { plan, assets } = afterFour();
    plan.installments[4].lines[0].status = 'executed';
    const result = buildRevisedPlan(plan, input(plan, { remainingMonths: 5 }), assets, deps, new Date());
    expect(result.ok && result.firstIndex).toBe(6);
  });

  it('describeDraftIssue names the move and asks to reload', () => {
    expect(describeDraftIssue({ code: 'plan_moved' })).toBe('Il piano è cambiato mentre lo rivedevi: ricarica la pagina.');
  });

  it('revisedPlanGateDraft carries the plan fields and leaves the executed sales out', () => {
    const { plan } = afterFour();
    plan.disposals = [sale({ status: 'executed' }), sale({ assetId: 'etf-a', quantity: 10, monthIndex: 7, status: 'planned' })];
    const gate = revisedPlanGateDraft(plan);
    expect(gate).toEqual({
      name: plan.name, startMonth: plan.startMonth, months: plan.months, liquidity: plan.liquidity, positions: plan.positions,
      disposals: [plan.disposals[1]],
    });
  });

  // A sale skipped in Questo mese sells nothing (owner, 2026-11-21, found at the guided verification: a skipped sale of
  // every share of an instrument still held, which keeps its row, refused every revision with «… è una posizione del
  // piano»). Mutation that turns it red: the filter on `executed` alone.
  it('revisedPlanGateDraft leaves the skipped sales out too', () => {
    const { plan } = afterFour();
    plan.disposals = [sale({ status: 'skipped' }), sale({ assetId: 'etf-a', quantity: 10, monthIndex: 7, status: 'planned' })];
    expect(revisedPlanGateDraft(plan).disposals).toEqual([plan.disposals[1]]);
  });
});

// ── The recalibration and a bond's lot (owner, 2026-11-23): the month the calendar waited for buys the lot, with the
// carried money counted ONCE. Invented: a bond at 0,99 €, lot 1.000, and an ETF at 100 € beside it — alone, the bond's
// doubled carry would be stopped by the cash ceiling — with the account holding what the calendar carried.
describe('the recalibration of a position that waits for its lot', () => {
  const btp = (quantity: number) =>
    makeAsset({ id: 'btp', name: 'BTP Alfa', type: 'bond', assetClass: 'bonds', isin: 'IT0000000001', quantity, currentPrice: 0.99 });
  const both: PlanPosition[] = [
    { id: 'p-btp', label: 'BTP Alfa', targetPercentage: 50, memberAssetIds: ['btp'], buyAssetId: 'btp' },
    { id: 'p-etf', label: 'ETF X', targetPercentage: 50, memberAssetIds: ['etf-x'], buyAssetId: 'etf-x' },
  ];

  /** The recalibration at `index` of a plan that puts `shareEur` a month on each of the two positions. */
  function recalibrate(shareEur: number, index: number, { months = 6, etfPrice = 100 } = {}) {
    const etf = (quantity: number) => makeAsset({ id: 'etf-x', name: 'ETF X', quantity, currentPrice: etfPrice });
    const states = resolvePositionStates(both, byId(btp(0), etf(0)), deps);
    const schedule = scheduleInstallments({ 'p-btp': shareEur * months, 'p-etf': shareEur * months }, states, months, '2027-01');
    const plan: AccumulationPlan = {
      id: 'p', userId: 'u1', name: 'PAC', status: 'active', startMonth: '2027-01', months,
      liquidity: { sourceCashAssetIds: ['conto'], reserveEur: 0, monthlyInflowEur: shareEur * 2 },
      positions: both, disposals: [], installments: schedule.installments, residualEur: schedule.residualEur,
      createdAt: new Date(0), updatedAt: new Date(0),
    };
    const before = schedule.installments.filter((i) => i.index < index).flatMap((i) => i.lines);
    const spent = before.reduce((sum, l) => sum + l.plannedAmountEur, 0);
    const held = (id: string) => before.filter((l) => l.positionId === id).reduce((sum, l) => sum + l.plannedQuantity, 0);
    // This month's inflow is the engine's: the account holds the months before, less what they bought.
    return recalibrateInstallment(plan, index, byId(btp(held('p-btp')), etf(held('p-etf')), conto(shareEur * 2 * (index - 1) - spent)), deps);
  }

  it('proposes the lot the calendar planned, and none in a waiting month', () => {
    for (const index of [3, 5]) {
      const result = recalibrate(400, index);
      expect(result.lines[0]).toMatchObject({ plannedQuantity: 1000, suggestedQuantity: 1000 });
      expect(shouldProposeRecalibration(result)).toBe(false);
    }
    expect(recalibrate(400, 2).lines[0]).toMatchObject({ plannedQuantity: 0, suggestedQuantity: 0 });
    expect(recalibrate(400, 4).lines[0]).toMatchObject({ plannedQuantity: 0, suggestedQuantity: 0 });
  });

  it('counts the carried money once: not a month early, not a month late', () => {
    expect(recalibrate(320, 3).lines[0].suggestedQuantity).toBe(0);
    expect(recalibrate(320, 4).lines[0]).toMatchObject({ plannedQuantity: 1000, suggestedQuantity: 1000 });
  });

  // Found reading the code again (owner, 2026-12-04): the calendar's last month hands out what is left over, the
  // recalibration of that month did not. Seen red without its last-instalment step: 0 for the bond, 2 for the ETF.
  it('the last instalment proposes the order the calendar took from the leftovers', () => {
    // 600 € lacking of a 990 € lot, over half: the bond takes it from the ETF's 600 €, which buy no 1.500 € unit.
    const bond = recalibrate(300, 2, { months: 2, etfPrice: 1500 });
    expect(bond.lines[0]).toMatchObject({ plannedQuantity: 1000, suggestedQuantity: 1000 });
    expect(shouldProposeRecalibration(bond)).toBe(false);
    // A unit instrument too: the third unit is the leftovers'.
    const unit = recalibrate(270, 7, { months: 7, etfPrice: 130 });
    expect(unit.lines[1]).toMatchObject({ plannedQuantity: 3, suggestedQuantity: 3 });
    expect(shouldProposeRecalibration(unit)).toBe(false);
  });
});
