/**
 * The calendar's open month says why its instalment is under or over the monthly amount (2026-12-08): the plan buys
 * whole units (a bond, whole lots), so a position whose share does not reach one waits in the carry
 * (`Installment.carryInEur`) and is spent in a later month. Every figure is read from the plan document, never recomputed.
 */
import { describe, expect, it } from 'vitest';
import type { AccumulationPlan, Installment, InstallmentLine } from '@/types/accumulationPlan';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { CALENDAR_CARRY_MIN_EUR, describeInstalmentCarry, planCarryPositionKinds } from '@/lib/utils/accumulationCalendarNarrative';
import { scheduleInstallments, type PositionState } from '@/lib/utils/accumulationPlanUtils';

const eur = (value: number) => cachedFormatCurrencyEUR(value);

const line = (positionId: string, amount: number, extra: Partial<InstallmentLine> = {}): InstallmentLine => ({
  positionId, assetId: positionId.replace('p-', ''), plannedQuantity: 1, priceEurAtPlan: amount, plannedAmountEur: amount, status: 'planned', ...extra,
});

const instalment = (index: number, month: string, lines: InstallmentLine[], carryInEur: Record<string, number>): Installment =>
  ({ index, month, lines, carryInEur });

type PlanFields = Pick<AccumulationPlan, 'installments' | 'residualEur' | 'revisions'>;
const plan = (installments: Installment[], residualEur?: number, revisionFromIndexes: number[] = []): PlanFields => ({
  installments,
  residualEur,
  revisions: revisionFromIndexes.map((fromIndex) => ({
    at: new Date(2027, 0, 15, 12),
    fromIndex,
    before: { months: 12, monthlyInflowEur: 1000, reserveEur: 0 },
  })),
});

const NO_CARRY = { 'p-a': 0, 'p-b': 0, 'p-c': 0 };

describe('describeInstalmentCarry — the money that waits', () => {
  // The owner's January (2026-12-08): two positions whose share is under one unit buy nothing, their money waits.
  // Mutations that turn it red: the next month's carry not read; the idle positions counted with the ones that bought.
  it('says how many euros pass to the next month and that the share of N instruments is under one unit', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000), line('p-b', 400)], { 'p-a': 0, 'p-b': 200, 'p-c': 100 }),
      instalment(3, '2027-03', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-c': 200 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`${eur(300)} passano a febbraio: la quota di 2 strumenti non arriva a una quota intera.`);
  });

  // «a aprile», «a agosto»: the preposition takes its d before the same vowel, and only there («a ottobre»).
  // Mutation that turns it red: the bare «a» before every month.
  it('writes «ad» before aprile and agosto', () => {
    const months = (first: string, second: string) => plan([
      instalment(1, first, [line('p-a', 1000)], NO_CARRY),
      instalment(2, second, [line('p-a', 1000)], { 'p-a': 0, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(months('2027-03', '2027-04'), 1)).toMatch(/ passano ad aprile: /);
    expect(describeInstalmentCarry(months('2027-07', '2027-08'), 1)).toMatch(/ passano ad agosto: /);
    expect(describeInstalmentCarry(months('2027-09', '2027-10'), 1)).toMatch(/ passano a ottobre: /);
  });

  it('says one instrument in the singular', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`${eur(300)} passano a febbraio: la quota di uno strumento non arriva a una quota intera.`);
  });

  // A month whose positions all bought: what waits is the part of their share under one more unit.
  it('names whole units as the reason when every position that waits bought something', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 40, 'p-b': 0, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`${eur(40)} passano a febbraio: si comprano solo quote intere.`);
  });

  it('adds the year when the next month is in the next year', () => {
    const doc = plan([
      instalment(1, '2027-12', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2028-01', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toMatch(/^.+ passano a gennaio 2028: /);
  });

  // The idle positions' rise goes with their reason; the buyers' remainders are a second figure (2026-12-08).
  // Mutations that turn it red: the two sums merged again; the buyers' part counted with the idle positions.
  it('separates what the idle positions pass on from the remainders of the ones that bought', () => {
    const idleIn = { 'p-1': 0, 'p-2': 0, 'p-3': 0, 'p-4': 0, 'p-5': 0, 'p-6': 0 };
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000), line('p-b', 1000)], { 'p-a': 0, 'p-b': 0, ...idleIn }),
      instalment(2, '2027-02', [line('p-a', 1000)], {
        'p-a': 70, 'p-b': 70, 'p-1': 80, 'p-2': 80, 'p-3': 80, 'p-4': 80, 'p-5': 80, 'p-6': 66,
      }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(
      `${eur(466)} passano a febbraio: la quota di 6 strumenti non arriva a una quota intera. ` +
        `Altri ${eur(140)} sono i resti degli acquisti: si comprano solo quote intere.`,
    );
  });

  // Each part has its own threshold: buyers' cents beside an idle position say nothing of themselves.
  it('keeps silent on the buyers remainders under the threshold', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0.5, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`${eur(300)} passano a febbraio: la quota di uno strumento non arriva a una quota intera.`);
  });

  // An idle position's cents do not borrow the buyers' euros: the buyers' figure keeps the plain form.
  it('uses the plain form when the idle positions pass on less than the threshold', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 40, 'p-b': 0.5, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`${eur(40)} passano a febbraio: si comprano solo quote intere.`);
  });
});

describe('describeInstalmentCarry — a revised plan', () => {
  // A revision from month k keeps the instalments before k and schedules k on with a carry of 0: the money that
  // waited was folded into the revision's liquidity, not spent. Mutations that turn it red: `revisions` not read.
  it('says nothing on the last kept month before a revision', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000), line('p-b', 400)], { 'p-a': 0, 'p-b': 200, 'p-c': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], NO_CARRY),
      instalment(3, '2027-03', [line('p-a', 1000)], NO_CARRY),
    ], undefined, [2]);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });

  it('keeps the sentence on the first month of the revision', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000), line('p-b', 400)], { 'p-a': 0, 'p-b': 200, 'p-c': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], NO_CARRY),
      instalment(3, '2027-03', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-c': 100 }),
    ], undefined, [2]);
    expect(describeInstalmentCarry(doc, 2)).toBe(`${eur(100)} passano a marzo: la quota di uno strumento non arriva a una quota intera.`);
  });
});

describe('describeInstalmentCarry — the money that had waited', () => {
  // Mutations that turn it red: a falling carry ignored; the rise and the fall netted into one figure.
  it('says the part that waited and is spent now, beside the part that starts waiting', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000), line('p-b', 400)], { 'p-a': 0, 'p-b': 200, 'p-c': 0 }),
      instalment(3, '2027-03', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-c': 100 }),
      instalment(4, '2027-04', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-c': 100 }),
    ]);
    expect(describeInstalmentCarry(doc, 2)).toBe(
      `${eur(100)} passano a marzo: la quota di uno strumento non arriva a una quota intera. Entrano anche ${eur(200)} rimasti dai mesi prima.`,
    );
  });

  it('says the spent part alone when nothing starts waiting', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000), line('p-b', 400)], { 'p-a': 0, 'p-b': 200, 'p-c': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], NO_CARRY),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBe(`Entrano ${eur(200)} rimasti dai mesi prima.`);
  });
});

describe('describeInstalmentCarry — the months with nothing to say', () => {
  it('is null on a month that only refills the reserve', () => {
    const doc = plan([
      instalment(1, '2027-01', [], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], NO_CARRY),
      instalment(3, '2027-03', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });

  // Mutations that turn it red: `isRegularLine` dropped — a swap's purchase read as an instalment.
  it('is null on a month of a swap alone, even when the carry moves', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000, { swap: true })], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 300, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });

  // A sale's proceeds raise the month's lines, not its carry: nothing waits, nothing to explain.
  it('is null on a month a sale raises while the carry stays', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 3000, { plannedQuantity: 3 })], { 'p-a': 50, 'p-b': 0, 'p-c': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 50, 'p-b': 0, 'p-c': 0 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });

  // The engine records each position's carry in cents: under the threshold the sentence would explain a rounding.
  it(`is null when what waits and what is spent are both under ${CALENDAR_CARRY_MIN_EUR} €`, () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], { 'p-a': 0.3, 'p-b': 0, 'p-c': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0.4, 'p-c': 0.5 }),
    ]);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });

  it('is null for an index the plan does not have', () => {
    expect(describeInstalmentCarry(plan([instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY)]), 7)).toBeNull();
  });
});

describe('describeInstalmentCarry — a bond bought in lots', () => {
  // Mutations that turn it red: the lot positions counted as units.
  it('says that its money waits for a lot, not a unit', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], { 'p-a': 0, 'p-bond': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-bond': 500 }),
    ]);
    expect(describeInstalmentCarry(doc, 1, { lots: new Set(['p-bond']) })).toBe(`${eur(500)} passano a febbraio: la quota di un titolo non arriva a un taglio.`);
  });

  it('names both reasons when units and a lot wait in the same month', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-bond': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 100, 'p-bond': 500 }),
    ]);
    expect(describeInstalmentCarry(doc, 1, { lots: new Set(['p-bond']) })).toBe(
      `${eur(600)} passano a febbraio: la quota di uno strumento non arriva a una quota intera e quella di un titolo non arriva a un taglio.`,
    );
  });

  it('names all three reasons, the instrument not known last', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 0, 'p-bond': 0, 'p-gone': 0 }),
      instalment(2, '2027-02', [line('p-a', 1000)], { 'p-a': 0, 'p-b': 100, 'p-bond': 500, 'p-gone': 200 }),
    ]);
    expect(describeInstalmentCarry(doc, 1, { lots: new Set(['p-bond']), unresolved: new Set(['p-gone']) })).toBe(
      `${eur(800)} passano a febbraio: la quota di uno strumento non arriva a una quota intera, quella di un titolo non arriva a un taglio ` +
        'e quella di un altro strumento non arriva a un acquisto intero.',
    );
  });

  it('lists the positions whose buying asset a lot binds', () => {
    const positions = [
      { id: 'p-a', label: 'ETF', targetPercentage: 50, memberAssetIds: ['etf'], buyAssetId: 'etf' },
      { id: 'p-bond', label: 'BTP', targetPercentage: 50, memberAssetIds: ['btp'], buyAssetId: 'btp' },
    ];
    const assets = [
      { id: 'etf', type: 'etf', assetClass: 'equity' },
      { id: 'btp', type: 'bond', assetClass: 'bonds', isin: 'IT0000000001', bondDetails: { nominalValue: 1 } },
    ];
    const kinds = planCarryPositionKinds({ positions, installments: [instalment(1, '2027-01', [], { 'p-a': 0, 'p-bond': 0 })] }, assets);
    expect([...kinds.lots]).toEqual(['p-bond']);
    expect([...kinds.unresolved]).toEqual([]);
  });
});

// A revision replaces the positions, while the months before it keep their carry keyed by the OLD ids (2026-12-08):
// a bond that waited for a lot in January, whose position a revision from March dropped, is still a bond's lot.
// The plans come from the real engine: an ETF at 100 € (100 € a month), a BTP of 1.000 € of nominal, revised to
// the ETF alone. Mutations that turn it red: the carried ids read from today's positions only (the bond counted as
// a unit); an id with no asset given the unit's or the lot's reason.
describe('describeInstalmentCarry — a position a revision dropped', () => {
  const etf: PositionState = { positionId: 'p-etf', label: 'ETF', targetPercentage: 20, currentValueEur: 0, buyAssetId: 'etf', buyPriceEur: 100, unpriced: false, lot: null };
  const btp: PositionState = {
    positionId: 'p-btp', label: 'BTP', targetPercentage: 80, currentValueEur: 0, buyAssetId: 'btp', buyPriceEur: 1000, unpriced: false,
    lot: { minUnits: 1, stepUnits: 1, minNominal: 1000, stepNominal: 1000, heldUnits: 0 },
  };
  const assets = [
    { id: 'etf', type: 'etf', assetClass: 'equity' },
    { id: 'btp', type: 'bond', assetClass: 'bonds', bondDetails: { nominalValue: 1000 } },
  ];
  /** Six months at `btpTotalEur` for the bond, revised from `fromIndex` to the ETF alone. */
  const revisedDoc = (btpTotalEur: number, fromIndex: number) => {
    const before = scheduleInstallments({ 'p-etf': 600, 'p-btp': btpTotalEur }, [etf, btp], 6, '2027-01');
    const after = scheduleInstallments({ 'p-etf': 100 * (7 - fromIndex) }, [etf], 7 - fromIndex, `2027-0${fromIndex}`, fromIndex);
    return {
      ...plan([...before.installments.filter((installment) => installment.index < fromIndex), ...after.installments], after.residualEur, [fromIndex]),
      positions: [{ id: 'p-etf', label: 'ETF', targetPercentage: 100, memberAssetIds: ['etf'], buyAssetId: 'etf' }],
    };
  };

  // 500 € a month: January waits, February buys the first lot, April the second; revised from May.
  it('reads the bond of a dropped position from its last line', () => {
    const doc = revisedDoc(3000, 5);
    expect(describeInstalmentCarry(doc, 1, planCarryPositionKinds(doc, assets))).toBe(
      `${eur(500)} passano a febbraio: la quota di un titolo non arriva a un taglio.`,
    );
  });

  // 400 € a month, revised from March before the bond ever bought: no line names its asset, the plan no longer holds
  // the position — the reason is the one true of a unit and of a lot.
  it('gives a dropped position that never bought the reason true of both', () => {
    const doc = revisedDoc(2400, 3);
    expect(describeInstalmentCarry(doc, 1, planCarryPositionKinds(doc, assets))).toBe(
      `${eur(400)} passano a febbraio: la quota di uno strumento non arriva a un acquisto intero.`,
    );
  });
});

// The carry is the SCHEDULE's trace (2026-12-08): nothing rewrites it when a line is skipped, executed at another
// quantity or recalibrated, so the sentence is said only of a month whose regular lines are still the schedule's.
// The plan comes from the real engine: A at 120 €, B at 100 €, 600 € each over six months — March buys A×1 and B×1
// and spends 20 € of A's carry (80 → 60).
describe('describeInstalmentCarry — a month that is no longer the schedule', () => {
  const states: PositionState[] = [
    { positionId: 'p-a', label: 'A', targetPercentage: 50, currentValueEur: 0, buyAssetId: 'a', buyPriceEur: 120, unpriced: false, lot: null },
    { positionId: 'p-b', label: 'B', targetPercentage: 50, currentValueEur: 0, buyAssetId: 'b', buyPriceEur: 100, unpriced: false, lot: null },
  ];
  const schedule = scheduleInstallments({ 'p-a': 600, 'p-b': 600 }, states, 6, '2027-01');
  const baseline = { pricesEur: { a: 120, b: 100 } } as unknown as AccumulationPlan['baseline'];
  const MARCH = 3;
  const engineDoc = (patch: (lines: InstallmentLine[]) => InstallmentLine[] = (lines) => lines) => ({
    installments: schedule.installments.map((installment) =>
      installment.index === MARCH ? { ...installment, lines: patch(installment.lines) } : installment),
    residualEur: schedule.residualEur,
    baseline,
  });
  const MARCH_SENTENCE = `Entrano ${eur(20)} rimasti dai mesi prima.`;

  it('keeps the sentence on the intact month', () => {
    expect(describeInstalmentCarry(engineDoc(), MARCH)).toBe(MARCH_SENTENCE);
  });

  // Mutations that turn it red: the lines' status not read.
  it('is null when every line of the month is skipped', () => {
    expect(describeInstalmentCarry(engineDoc((lines) => lines.map((l) => ({ ...l, status: 'skipped' as const }))), MARCH)).toBeNull();
  });

  it('is null when one of two lines is skipped', () => {
    const doc = engineDoc((lines) => lines.map((l) => (l.positionId === 'p-a' ? { ...l, status: 'skipped' as const } : l)));
    expect(describeInstalmentCarry(doc, MARCH)).toBeNull();
  });

  it('keeps the sentence when a line is executed at its planned quantity', () => {
    const doc = engineDoc((lines) => lines.map((l) => ({ ...l, status: 'executed' as const, executedQuantity: l.plannedQuantity, executedAmountEur: l.plannedAmountEur + 3 })));
    expect(describeInstalmentCarry(doc, MARCH)).toBe(MARCH_SENTENCE);
  });

  // Mutations that turn it red: `executedQuantity` not compared with `plannedQuantity`.
  it('is null when a line is executed at another quantity', () => {
    const doc = engineDoc((lines) => lines.map((l) => (l.positionId === 'p-a' ? { ...l, status: 'executed' as const, executedQuantity: 2, executedAmountEur: 240 } : l)));
    expect(describeInstalmentCarry(doc, MARCH)).toBeNull();
  });

  // `applyRecalibration` marks every line of the month it rewrites. Mutation that turns it red: `recalibrated` not read.
  it('is null on a month the recalibration rewrote', () => {
    const doc = engineDoc((lines) => lines.map((l) => ({ ...l, recalibrated: true as const })));
    expect(describeInstalmentCarry(doc, MARCH)).toBeNull();
  });

  // A month recalibrated before the mark existed: its planned lines carry today's price, not the activation's.
  // Mutation that turns it red: the line's price not compared with `baseline.pricesEur`.
  it('is null on a month recalibrated before the mark, read by its price', () => {
    const doc = engineDoc((lines) => lines.map((l) => (l.positionId === 'p-b' ? { ...l, priceEurAtPlan: 104, plannedAmountEur: 104 } : l)));
    expect(describeInstalmentCarry(doc, MARCH)).toBeNull();
  });

  // Skipping March rewrites nothing after it: April's lines were sized on April's saved carry, which stays true of them.
  it('keeps the next month sentence when the month before is skipped', () => {
    const intact = describeInstalmentCarry(engineDoc(), MARCH + 1);
    const doc = engineDoc((lines) => lines.map((l) => ({ ...l, status: 'skipped' as const })));
    expect(describeInstalmentCarry(doc, MARCH + 1)).toBe(intact);
  });
});

describe('describeInstalmentCarry — the last month', () => {
  // The last month spends what waited (the leftovers) and keeps the plan's residual: no next carry exists.
  it('says the waited money enters and what stays as liquidity', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000), line('p-c', 200)], { 'p-a': 0, 'p-b': 0, 'p-c': 200 }),
    ], 12);
    expect(describeInstalmentCarry(doc, 2)).toBe(
      // No cause: `residualEur` also holds a swap's whole proceeds, which may well buy another unit.
      `Ultima rata: entrano ${eur(200)} rimasti dai mesi prima. Restano ${eur(12)} di liquidità.`,
    );
  });

  it('keeps silent on a residual of cents', () => {
    const doc = plan([
      instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY),
      instalment(2, '2027-02', [line('p-a', 1000), line('p-c', 200)], { 'p-a': 0, 'p-b': 0, 'p-c': 200 }),
    ], 0.4);
    expect(describeInstalmentCarry(doc, 2)).toBe(`Ultima rata: entrano ${eur(200)} rimasti dai mesi prima.`);
  });

  it('is null when nothing waited and the residual is cents', () => {
    const doc = plan([instalment(1, '2027-01', [line('p-a', 1000)], NO_CARRY)], 0.2);
    expect(describeInstalmentCarry(doc, 1)).toBeNull();
  });
});
