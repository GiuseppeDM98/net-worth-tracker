/**
 * The operating plan's reconcile (lib/utils/operatingPlan.ts, 2026-11-19): the seventeen rules that
 * turn what the «Piano» stage wrote into a plan the app can create — the quotas back to 100, the
 * money-market fund never bought, the «da tenere» never sold, the quantities held, the limits of
 * «Criteri del modello» — each correction said in one sentence; idempotent. Invented instruments,
 * round figures.
 */

import { describe, expect, it } from 'vitest';
import {
  operatingPlanOf,
  reconcileOperatingPlan,
  type OperatingPlanFacts,
  type OperatingPlanInstrument,
  type RawOperatingPlan,
} from '@/lib/utils/operatingPlan';
import type { AllocationAdviceDocument } from '@/types/allocationAdvice';

type Held = OperatingPlanFacts['held'][string];

function instrument(ref: string, kind: OperatingPlanInstrument['kind'], name: string): OperatingPlanInstrument {
  return { ref, kind, name, assetClass: kind === 'cashFund' ? 'cash' : 'equity', ...(kind === 'new' ? {} : { assetId: `asset-${ref}` }) };
}

function held(overrides: Partial<Held> = {}): Held {
  return { quantity: 100, priceEur: 10, valueEur: 1000, keep: false, tax: { kind: 'taxed', perEuro: 0.1 }, ...overrides };
}

/** Three held ETFs, a money-market fund and a new instrument from the report. */
function facts(overrides: Partial<Record<string, Partial<Held>>> = {}): OperatingPlanFacts {
  return {
    instruments: [
      instrument('S1', 'held', 'ETF ornitorinco'),
      instrument('S2', 'held', 'ETF fenicottero'),
      instrument('S3', 'held', 'ETF pellicano'),
      instrument('N1', 'new', 'ETF airone'),
      instrument('M1', 'cashFund', 'Fondo lontra'),
    ],
    held: {
      S1: held(overrides.S1),
      S2: held(overrides.S2),
      S3: held(overrides.S3),
      M1: held({ quantity: 300, priceEur: 10, valueEur: 3000, tax: { kind: 'exempt' }, ...overrides.M1 }),
    },
  };
}

type RawRow = RawOperatingPlan['rows'][number];
const buy = (ref: string, targetPercentage: number): RawRow => ({ ref, action: 'buy', targetPercentage, reason: 'perché sì' });
const hold = (ref: string): RawRow => ({ ref, action: 'hold', targetPercentage: 0, reason: 'basta così' });
const sell = (ref: string, extra: Partial<RawRow> = {}): RawRow => ({ ref, action: 'sell', targetPercentage: 0, reason: 'esce', ...extra });

function raw(rows: RawRow[], extra: Partial<RawOperatingPlan> = {}): RawOperatingPlan {
  return { summary: 'Un piano.', monthlyInflowEur: 500, months: 12, rows, reviewReason: 'A metà strada.', departures: [], ...extra };
}

const rowOf = (plan: { rows: { ref: string }[] }, ref: string) => plan.rows.find((row) => row.ref === ref) as ReturnType<typeof reconcileOperatingPlan>['rows'][number] | undefined;

describe('reconcileOperatingPlan — the quotas and the money-market fund', () => {
  it('scales quotas that sum to 110 back to 100 in proportion, the missing cent to the largest, and says so', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 50), buy('S2', 30), buy('S3', 30)]), facts());
    expect(plan.rows.map((row) => row.targetPercentage)).toEqual([45.46, 27.27, 27.27]);
    expect(plan.corrections).toEqual(['Le quote sommavano a 110%: riportate a 100 in proporzione.']);
    expect(plan.usable).toBe(true);
  });

  it('leaves quotas that sum to 100 untouched, with no sentence', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 40), hold('S3')]), facts());
    expect(plan.rows.map((row) => [row.ref, row.action, row.targetPercentage])).toEqual([['S1', 'buy', 60], ['S2', 'buy', 40], ['S3', 'hold', 0]]);
    expect(plan.corrections).toEqual([]);
  });

  it('never buys a money-market fund: a buy at 10 becomes a hold at 0', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 30), hold('S3'), buy('M1', 10)]), facts());
    expect(rowOf(plan, 'M1')).toMatchObject({ action: 'hold', targetPercentage: 0 });
    expect(plan.rows.filter((row) => row.action === 'buy').map((row) => [row.ref, row.targetPercentage])).toEqual([['S1', 66.67], ['S2', 33.33]]);
    expect(plan.corrections[0]).toBe('Fondo lontra è un fondo monetario: il piano non lo compra.');
  });
});

describe('reconcileOperatingPlan — the sales', () => {
  it('removes the sale of an instrument the answers keep', () => {
    const plan = reconcileOperatingPlan(raw([sell('S1', { sellQuantity: 50 }), buy('S2', 50), buy('S3', 50)]), facts({ S1: { keep: true } }));
    const row = rowOf(plan, 'S1');
    expect(row).toMatchObject({ action: 'hold', targetPercentage: 0 });
    expect(row?.sellQuantity).toBeUndefined();
    expect(row?.sellMonth).toBeUndefined();
    expect(plan.corrections).toContain('Hai indicato di tenere ETF ornitorinco: la vendita non entra nel piano.');
  });

  it('sells every share when the plan asks more than are held, and says so', () => {
    const plan = reconcileOperatingPlan(raw([sell('S1', { sellQuantity: 40 }), buy('S2', 50), buy('S3', 50)]), facts({ S1: { quantity: 38, valueEur: 380 } }));
    const row = rowOf(plan, 'S1');
    expect(row?.action).toBe('sell');
    expect(row?.sellQuantity).toBeUndefined();
    expect(plan.corrections).toContain('Il Consulente indicava 40 quote di ETF ornitorinco: il piano ne vende 38, quelle che possiedi.');
  });

  it('removes a sale of 0 shares silently', () => {
    const plan = reconcileOperatingPlan(raw([sell('S1', { sellQuantity: 0 }), buy('S2', 50), buy('S3', 50)]), facts());
    expect(rowOf(plan, 'S1')).toMatchObject({ action: 'hold', targetPercentage: 0 });
    expect(rowOf(plan, 'S1')?.sellQuantity).toBeUndefined();
    expect(plan.corrections).toEqual([]);
  });

  it('carries a partial sale at quota 0: the rest stays where it is', () => {
    const plan = reconcileOperatingPlan(raw([sell('S1', { sellQuantity: 50, targetPercentage: 20 }), buy('S2', 50), buy('S3', 50)]), facts());
    expect(rowOf(plan, 'S1')).toMatchObject({ action: 'sell', targetPercentage: 0, sellQuantity: 50 });
  });

  it('brings a sale fixed after the last month back to the last month', () => {
    const plan = reconcileOperatingPlan(raw([sell('S1', { sellMonth: 14 }), buy('S2', 50), buy('S3', 50)]), facts());
    expect(rowOf(plan, 'S1')?.sellMonth).toBe(12);
    expect(plan.corrections).toContain('La vendita di ETF ornitorinco era fissata fuori dal piano: va al mese 12.');
  });
});

describe('reconcileOperatingPlan — the rows the plan forgets or invents', () => {
  it('gives a forgotten held instrument a hold row at 0 and names it', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 50), buy('S3', 50)]), facts());
    expect(rowOf(plan, 'S2')).toEqual({ ref: 'S2', action: 'hold', targetPercentage: 0, reason: '' });
    expect(plan.corrections).toEqual(["ETF fenicottero: il piano non lo cita. Resta dov'è e il piano non lo compra."]);
  });

  it('names two forgotten instruments in one plural sentence', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100)]), facts());
    expect(plan.corrections).toEqual(['ETF fenicottero e ETF pellicano: il piano non li cita. Restano dove sono e il piano non li compra.']);
  });

  it('drops a key the facts do not know, and a second row for a key, with one sentence', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 50), buy('S1', 20), buy('S2', 50), hold('S3'), buy('X9', 10)]), facts());
    expect(plan.rows.map((row) => row.ref)).toEqual(['S1', 'S2', 'S3']);
    expect(plan.corrections).toEqual(['Il piano citava uno strumento che non è fra i tuoi né fra quelli del report: la riga non entra.']);
  });

  it('drops a new instrument bought at 0, and one the plan holds or sells', () => {
    const atZero = reconcileOperatingPlan(raw([buy('S1', 50), buy('S2', 50), hold('S3'), buy('N1', 0)]), facts());
    expect(rowOf(atZero, 'N1')).toBeUndefined();
    const held = reconcileOperatingPlan(raw([buy('S1', 50), buy('S2', 50), hold('S3'), hold('N1')]), facts());
    expect(rowOf(held, 'N1')).toBeUndefined();
  });

  it('keeps the rows in the order of the facts, S then N then M', () => {
    const plan = reconcileOperatingPlan(raw([sell('M1'), buy('N1', 20), hold('S3'), buy('S2', 40), buy('S1', 40)]), facts());
    expect(plan.rows.map((row) => row.ref)).toEqual(['S1', 'S2', 'S3', 'N1', 'M1']);
  });
});

describe('reconcileOperatingPlan — the limits of «Criteri del modello»', () => {
  it('lowers a quota above its maximum and gives the difference to the others', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 40), buy('S2', 60), hold('S3')]), facts({ S1: { maxPct: 15 } }));
    expect(plan.rows.filter((row) => row.action === 'buy').map((row) => row.targetPercentage)).toEqual([15, 85]);
    expect(plan.corrections).toEqual(['ETF ornitorinco: quota portata dal 40% al 15%, il limite dei tuoi Criteri del modello.']);
  });

  it('scales BEFORE the limits, so a second reconcile leaves the limited quota where it is', () => {
    const facts15 = facts({ S1: { maxPct: 15 } });
    const once = reconcileOperatingPlan(raw([buy('S1', 36), buy('S2', 54), hold('S3')]), facts15);
    expect(once.rows.filter((row) => row.action === 'buy').map((row) => row.targetPercentage)).toEqual([15, 85]);
    const twice = reconcileOperatingPlan(once, facts15);
    expect(rowOf(twice, 'S1')?.targetPercentage).toBe(15);
    expect(twice.corrections).toEqual([]);
  });

  it('is unusable when the limits cannot reach 100', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 50), buy('S2', 50), hold('S3')]), facts({ S1: { maxPct: 40 }, S2: { maxPct: 40 } }));
    expect(plan.usable).toBe(false);
    expect(plan.corrections.at(-1)).toBe('I limiti dei tuoi Criteri del modello non lasciano arrivare al 100%: il piano non può diventare un piano di accumulo.');
  });

  it('never raises a hold to its minimum', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 50), buy('S2', 50), hold('S3')]), facts({ S3: { minPct: 10 } }));
    expect(rowOf(plan, 'S3')).toMatchObject({ action: 'hold', targetPercentage: 0 });
  });

  it('is unusable when nothing is bought', () => {
    const plan = reconcileOperatingPlan(raw([hold('S1'), hold('S2'), hold('S3')]), facts());
    expect(plan.usable).toBe(false);
    expect(plan.corrections).toEqual(['Il piano non compra niente: non può diventare un piano di accumulo.']);
  });
});

describe('reconcileOperatingPlan — idempotence and the sales’ figures', () => {
  it('adds no sentence and changes nothing on a second pass', () => {
    const first = reconcileOperatingPlan(
      raw([buy('S1', 50), buy('N1', 30), sell('S2', { sellQuantity: 120, sellMonth: 20 }), buy('M1', 30), buy('X9', 5)], { months: 90, reviewMonth: 70, monthlyInflowEur: -5 }),
      facts({ S1: { maxPct: 50 } })
    );
    expect(first.corrections.length).toBeGreaterThan(3);
    const second = reconcileOperatingPlan(first, facts({ S1: { maxPct: 50 } }));
    expect(second.corrections).toEqual([]);
    expect({ ...second, corrections: first.corrections }).toEqual(first);
    expect(first.months).toBe(60);
    expect(first.monthlyInflowEur).toBe(0);
    expect(first.reviewMonth).toBeUndefined();
  });

  it('prices every sale on the quantity it really sells, with the tax taxed, exempt or not estimable', () => {
    const plan = reconcileOperatingPlan(
      raw([sell('S1', { sellQuantity: 40 }), sell('S2', { sellQuantity: 50 }), sell('S3'), buy('N1', 100), sell('M1')]),
      facts({ S1: { quantity: 38, valueEur: 380 }, S2: { tax: { kind: 'exempt' } }, S3: { tax: { kind: 'unknown', reason: 'rate' } } })
    );
    expect(rowOf(plan, 'S1')).toMatchObject({ estimatedProceedsEur: 380, estimatedTaxEur: 38 });
    expect(rowOf(plan, 'S2')).toMatchObject({ estimatedProceedsEur: 500, estimatedTaxEur: 0 });
    expect(rowOf(plan, 'S3')).toMatchObject({ estimatedProceedsEur: 1000, estimatedTaxEur: null, taxUnknownReason: 'rate' });
    expect(rowOf(plan, 'M1')).toMatchObject({ estimatedProceedsEur: 3000, estimatedTaxEur: 0 });
  });
});

describe('operatingPlanOf', () => {
  const finishedAt = new Date('2026-11-19T11:00:00.000Z');
  const plan = reconcileOperatingPlan(raw([buy('S1', 100), hold('S2'), hold('S3')]), facts());
  const doc = (overrides: Partial<NonNullable<AllocationAdviceDocument['operatingPlan']>> = {}, reportAt = finishedAt) =>
    ({
      report: { markdown: '', proposal: null, model: 'm', finishedAt: reportAt },
      operatingPlan: { status: 'ready', plan, error: null, model: 'm', startedAt: finishedAt, finishedAt, reportFinishedAt: finishedAt, ...overrides },
    }) as Pick<AllocationAdviceDocument, 'operatingPlan' | 'report'>;

  it('is the plan of this report when ready and usable', () => {
    expect(operatingPlanOf(doc())).toBe(plan);
  });

  it('is null for a plan written on another report, a failed or running one, an unusable one, or none', () => {
    expect(operatingPlanOf(doc({}, new Date('2026-11-20T11:00:00.000Z')))).toBeNull();
    expect(operatingPlanOf(doc({ status: 'failed', plan: null }))).toBeNull();
    expect(operatingPlanOf(doc({ status: 'running', plan: null }))).toBeNull();
    expect(operatingPlanOf(doc({ plan: { ...plan, usable: false } }))).toBeNull();
    expect(operatingPlanOf({ report: null, operatingPlan: null })).toBeNull();
    expect(operatingPlanOf(null)).toBeNull();
  });
});

// ── The swap (owner, 2026-11-20): a sale whose proceeds buy one instrument of the plan in the sale's month.
describe('reconcileOperatingPlan — the swap', () => {
  // Mutation that turns it red: a buy at 0 funded by a swap dropped (a new instrument) or turned to hold.
  it('keeps the swap on the sale and the bought row as a buy, even at quota 0', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100), sell('S2', { reinvestInto: 'N1' }), sell('S3', { reinvestInto: 'N1' }), buy('N1', 0)]), facts());
    expect(rowOf(plan, 'S2')).toMatchObject({ action: 'sell', reinvestInto: 'N1' });
    expect(rowOf(plan, 'S3')).toMatchObject({ action: 'sell', reinvestInto: 'N1' });
    expect(rowOf(plan, 'N1')).toMatchObject({ action: 'buy', targetPercentage: 0 });
    expect(rowOf(plan, 'S1')).toMatchObject({ action: 'buy', targetPercentage: 100 });
    expect(plan.corrections).toEqual([]);
    expect(plan.usable).toBe(true);
  });

  // Mutation that turns it red: the check on the bought row left out.
  it('drops a swap toward a row the plan does not buy, or toward itself, and says so', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100), sell('S2', { reinvestInto: 'S3' }), hold('S3')]), facts());
    expect(rowOf(plan, 'S2')).not.toHaveProperty('reinvestInto');
    expect(plan.corrections).toEqual(['La vendita di ETF fenicottero reinvestiva in uno strumento che il piano non compra: il ricavato entra nel piano come le altre vendite.']);
    const self = reconcileOperatingPlan(raw([buy('S1', 100), sell('S2', { reinvestInto: 'S2' })]), facts());
    expect(rowOf(self, 'S2')).not.toHaveProperty('reinvestInto');
  });

  it('a row that is no sale carries no swap', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100), { ...hold('S2'), reinvestInto: 'S1' }]), facts());
    expect(rowOf(plan, 'S2')).not.toHaveProperty('reinvestInto');
    // Nor does it keep a new instrument at quota 0 alive: only a sale's swap funds one.
    const stale = reconcileOperatingPlan(raw([buy('S1', 100), { ...hold('S2'), reinvestInto: 'N1' }, buy('N1', 0)]), facts());
    expect(rowOf(stale, 'N1')).toBeUndefined();
  });
});

// ── The user's specific assets (2026-11-23) ──────────────────────────────────────────────────
describe("reconcileOperatingPlan — the user's weights and what stays out", () => {
  const TEMATICI = 'equity|Tematici';
  const SENTENCE = 'Tematici: le quote degli asset specifici seguono i pesi che hai dato in Impostazioni.';
  const withWanted = (wanted: Record<string, number>, base = facts()): OperatingPlanFacts => ({
    ...base,
    instruments: base.instruments.map((item) => (wanted[item.ref] === undefined ? item : { ...item, wanted: { pct: wanted[item.ref], group: TEMATICI } })),
  });
  const quotas = (plan: ReturnType<typeof reconcileOperatingPlan>) => Object.fromEntries(plan.rows.map((row) => [row.ref, row.targetPercentage]));

  // Mutation that turned it red: the sentences pushed again on the stored plan's own output.
  it('one sentence per instrument out of the plan, last; none when the facts carry none', () => {
    const own = { ...facts(), outOfPlan: ['Gamma', 'Delta'] };
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 50)]), own);
    expect(plan.corrections.slice(-2)).toEqual(['Gamma non ha un ticker né un ISIN: il piano non lo compra.', 'Delta non ha un ticker né un ISIN: il piano non lo compra.']);
    expect(plan.corrections).toHaveLength(4);
    expect(reconcileOperatingPlan(plan, facts()).corrections).toEqual([]);
  });

  // «Applica» shows an unusable plan's LAST correction as the reason. Mutation: the sentences always last.
  it('an unusable plan keeps its reason last', () => {
    const plan = reconcileOperatingPlan(raw([hold('S1'), hold('S2'), hold('S3')]), { ...facts(), outOfPlan: ['Gamma'] });
    expect(plan.usable).toBe(false);
    expect(plan.corrections).toEqual(['Gamma non ha un ticker né un ISIN: il piano non lo compra.', 'Il piano non compra niente: non può diventare un piano di accumulo.']);
  });

  // Mutation that turned it red: each row kept at the quota the model wrote.
  it('two bought ones split what the plan gives them by their weights, the other rows untouched', () => {
    const own = withWanted({ S1: 60, N1: 40 });
    const plan = reconcileOperatingPlan(raw([buy('S1', 30), buy('N1', 10), buy('S2', 60), hold('S3')]), own);
    expect(quotas(plan)).toEqual({ S1: 24, S2: 60, S3: 0, N1: 16 });
    expect(plan.corrections).toEqual([SENTENCE]);
    expect(reconcileOperatingPlan(raw([buy('S1', 24), buy('N1', 16), buy('S2', 60), hold('S3')]), own).corrections).toEqual([]);
  });

  // Mutation that turned it red: every row of the group counted, bought or not.
  it('one the plan holds keeps out; a single bought one is left alone; a second pass moves nothing', () => {
    const own = withWanted({ S1: 50, N1: 30, S3: 20 });
    const plan = reconcileOperatingPlan(raw([buy('S1', 32), buy('N1', 32), buy('S2', 36), hold('S3')]), own);
    expect(quotas(plan)).toEqual({ S1: 40, S2: 36, S3: 0, N1: 24 });
    expect(reconcileOperatingPlan(plan, own)).toEqual({ ...plan, corrections: [] });
    const single = reconcileOperatingPlan(raw([buy('S1', 70), buy('S2', 30), hold('S3')]), own);
    expect(quotas(single)).toEqual({ S1: 70, S2: 30, S3: 0 });
    expect(single.corrections).toEqual([]);
  });

  it('the limits of «Criteri del modello» come after and win', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 30), buy('N1', 10), buy('S2', 60), hold('S3')]), withWanted({ S1: 60, N1: 40 }, facts({ S1: { maxPct: 10 } })));
    expect(rowOf(plan, 'S1')?.targetPercentage).toBe(10);
    expect(plan.corrections[0]).toBe(SENTENCE);
    expect(plan.corrections[1]).toContain('il limite dei tuoi Criteri del modello');
  });
});

// Owner, 2026-11-23: a partial sale of a single bond keeps its lot. Mutation that turns it red: the `lot &&` branch dropped.
describe('reconcileOperatingPlan — a single bond sells in lots', () => {
  const withLot = (units: number, quantity: number) => {
    const base = facts({ S2: { quantity } });
    base.instruments[1] = { ...base.instruments[1], name: 'BTP Alfa', assetClass: 'bonds', lot: { minUnits: units, stepUnits: units, minNominal: 1000, stepNominal: 1000 } };
    return base;
  };
  const reconcile = (sellQuantity: number, units = 1000, quantity = 5000) =>
    reconcileOperatingPlan(raw([buy('S1', 100), sell('S2', { sellQuantity }), hold('S3')]), withLot(units, quantity));

  it('brings a quantity the lot does not allow down to one it allows, and says so', () => {
    const plan = reconcile(2500);
    expect(rowOf(plan, 'S2')).toMatchObject({ action: 'sell', sellQuantity: 2000 });
    expect(plan.corrections).toEqual(['Il Consulente indicava 2500 quote di BTP Alfa: il piano ne vende 2000, quanto il suo taglio minimo permette.']);
  });

  it('removes a sale no lot allows, and says so', () => {
    const plan = reconcile(800);
    expect(rowOf(plan, 'S2')).toMatchObject({ action: 'hold' });
    expect(plan.corrections).toEqual(['La vendita parziale di BTP Alfa non rispetta il suo taglio minimo: non entra nel piano.']);
  });

  it('sells the whole position as it is, and a bond of one quote a lot by the quote', () => {
    const whole = reconcile(5000);
    expect(rowOf(whole, 'S2')?.sellQuantity).toBeUndefined();
    expect(rowOf(whole, 'S2')?.action).toBe('sell');
    expect(whole.corrections).toEqual([]);
    const single = reconcile(2, 1, 5);
    expect(rowOf(single, 'S2')?.sellQuantity).toBe(2);
    expect(single.corrections).toEqual([]);
  });
});

// Owner, 2026-11-23: a sale that stays names the final premium it gives up. Mutation that turned it red: a sale with no
// quantity leaving the loop before the premium is counted — the one that loses the most.
describe('reconcileOperatingPlan — the final premium a sale gives up', () => {
  const withPremium = (units: number, quantity: number, lotUnits?: number) => {
    const base = facts({ S2: { quantity, premium: { units, perUnitEur: 0.01 } } });
    const lot = lotUnits ? { minUnits: lotUnits, stepUnits: lotUnits, minNominal: lotUnits, stepNominal: lotUnits } : undefined;
    base.instruments[1] = { ...base.instruments[1], name: 'BTP Prova', assetClass: 'bonds', ...(lot ? { lot } : {}) };
    return base;
  };
  const reconcile = (extra: Partial<RawRow>, own = withPremium(600, 1000)) => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100), sell('S2', extra), hold('S3')]), own);
    return { row: rowOf(plan, 'S2'), corrections: plan.corrections.map((text) => text.replace(/\u00a0/g, ' ')) };
  };
  const lost = (units: number, euro: string) => `Vendendo BTP Prova perdi il premio finale su ${units} quote: ${euro} lordi a scadenza.`;

  it('counts only the units sold beyond those without a premium, and leaves the quantity as asked', () => {
    const partial = reconcile({ sellQuantity: 500 });
    expect(partial.row).toMatchObject({ action: 'sell', sellQuantity: 500 });
    expect(partial.corrections).toEqual([lost(100, '1,00 €')]);
    expect(reconcile({ sellQuantity: 300 }).corrections).toEqual([]);
  });

  it('counts every entitled unit when the row names no quantity, the sale of the whole position', () => {
    const whole = reconcile({});
    expect(whole.row?.sellQuantity).toBeUndefined();
    expect(whole.corrections).toEqual([lost(600, '6,00 €')]);
  });

  it('counts the quantity the lot left, not the one asked; a sale the lot removes loses nothing', () => {
    const own = () => withPremium(5000, 5000, 1000);
    expect(reconcile({ sellQuantity: 2500 }, own()).corrections).toEqual([expect.stringContaining('il piano ne vende 2000'), lost(2000, '20,00 €')]);
    expect(reconcile({ sellQuantity: 800 }, own()).corrections).toEqual([expect.stringContaining('non entra nel piano')]);
  });
});

// ── The keys stay out of the sentences (2026-12-08): a real plan showed «(N2)» in a departure.
describe('reconcileOperatingPlan — the keys never reach a sentence', () => {
  // Mutation that turns it red: `departures: raw.departures` passed through as written.
  it('drops a key in brackets beside its name, and names the instrument where the key stood alone', () => {
    const plan = reconcileOperatingPlan(
      raw([{ ...buy('S1', 60), reason: 'Con S2 copre il mondo.' }, buy('S2', 40), hold('S3')], {
        summary: 'Il piano compra ETF ornitorinco (S1) e (S2).',
        reviewReason: 'Quando N1 avrà un prezzo.',
        departures: ['ETF airone (N1) resta fuori: il report lo indicava.', 'Le chiavi S1, S2 pesano più del report.', 'Uno strumento (N7) non esiste.'],
      }),
      facts()
    );
    expect(plan.summary).toBe('Il piano compra ETF ornitorinco e (ETF fenicottero).');
    expect(plan.reviewReason).toBe('Quando ETF airone avrà un prezzo.');
    expect(plan.departures).toEqual(['ETF airone resta fuori: il report lo indicava.', 'Le chiavi ETF ornitorinco, ETF fenicottero pesano più del report.', 'Uno strumento non esiste.']);
    expect(rowOf(plan, 'S1')?.reason).toBe('Con ETF fenicottero copre il mondo.');
    expect(plan.corrections).toEqual([]);
  });
});

// ── The reserve comes first (2026-12-08): the months that only refill it are the app's count, not the model's.
describe('reconcileOperatingPlan — the instalments that only refill the reserve', () => {
  const withCash = (cash: NonNullable<OperatingPlanFacts['cash']>, base = facts()): OperatingPlanFacts => ({ ...base, cash });

  it('counts them from the cash, the reserve and the instalment, and stores the count on the plan', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 40), hold('S3')]), withCash({ sourceEur: 2000, reserveEur: 5000, heldAside: [] }));
    expect(plan.reserveMonths).toBe(6);
    expect(plan.corrections).toEqual([]);
    expect(plan.usable).toBe(true);
  });

  it('stores nothing with the cash above the reserve, nor without the cash facts (the click)', () => {
    expect(reconcileOperatingPlan(raw([buy('S1', 100), hold('S2'), hold('S3')]), withCash({ sourceEur: 9000, reserveEur: 5000, heldAside: [] }))).not.toHaveProperty('reserveMonths');
    expect(reconcileOperatingPlan(raw([buy('S1', 100), hold('S2'), hold('S3')]), facts())).not.toHaveProperty('reserveMonths');
  });

  it('lets a sale of the first month refill before the instalments', () => {
    // S3 sold whole gives 1.000 at once: 2.000 are left to refill, four instalments of 500.
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 40), sell('S3')]), withCash({ sourceEur: 2000, reserveEur: 5000, heldAside: [] }));
    expect(plan.reserveMonths).toBe(4);
  });

  // The outflow the user told with a date and an amount is held aside on top of the reserve.
  it('holds a certain outflow aside on top of the reserve, and carries it on the plan', () => {
    const outflow = { label: 'Spese del rogito', amountEur: 12_000, dateIso: '2027-01-15' };
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 40), hold('S3')]), withCash({ sourceEur: 15_000, reserveEur: 5000, heldAside: [outflow] }));
    expect(plan.reserveMonths).toBe(4);
    expect(plan.heldAside).toEqual([outflow]);
  });

  // Mutation that turns it red: the review month only range-checked.
  it('moves a review month that falls before the first purchase to the first month the plan buys', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 60), buy('S2', 40), hold('S3')], { reviewMonth: 3 }), withCash({ sourceEur: 2000, reserveEur: 5000, heldAside: [] }));
    expect(plan.reviewMonth).toBe(7);
    expect(plan.corrections).toEqual(['Il Consulente fissava la revisione al mese 3, quando il piano sta ancora ricostituendo la riserva: va al mese 7, il primo in cui compra.']);
    const again = reconcileOperatingPlan(plan, withCash({ sourceEur: 2000, reserveEur: 5000, heldAside: [] }));
    expect(again.corrections).toEqual([]);
    expect(again.reviewMonth).toBe(7);
  });

  it('is unusable when every instalment only refills the reserve', () => {
    const plan = reconcileOperatingPlan(raw([buy('S1', 100), hold('S2'), hold('S3')], { months: 4, reviewMonth: 2 }), withCash({ sourceEur: 0, reserveEur: 5000, heldAside: [] }));
    expect(plan.usable).toBe(false);
    expect(plan.reserveMonths).toBe(4);
    expect(plan.reviewMonth).toBeUndefined();
    expect(plan.corrections.at(-1)).toBe('Le rate del piano bastano solo a ricostituire la riserva: il piano non compra niente e non può diventare un piano di accumulo.');
  });
});

// ── A bond is bought in lots (2026-12-08): the quota is measured on the money the plan really spends.
describe('reconcileOperatingPlan — a bond whose quota never reaches its lot', () => {
  const LOT = { minUnits: 1000, stepUnits: 1000, minNominal: 1000, stepNominal: 1000 };
  const bonds = (cash: NonNullable<OperatingPlanFacts['cash']>): OperatingPlanFacts => {
    const base = facts({ S3: { quantity: 0, priceEur: 0.98, valueEur: 0 } });
    base.instruments[2] = { ...base.instruments[2], name: 'BTP pellicano', assetClass: 'bonds', lot: LOT };
    base.instruments[3] = { ...base.instruments[3], name: 'BTP airone', assetClass: 'bonds', lot: LOT };
    return { ...base, cash };
  };
  const SENTENCE = (name: string, quota: string, lot: string) =>
    `${name}: la sua parte del piano (${quota}) non arriva al taglio minimo (circa ${lot}): il piano non lo compra e le altre quote salgono in proporzione.`;
  const clean = (plan: ReturnType<typeof reconcileOperatingPlan>) => plan.corrections.map((text) => text.replace(/\u00a0/g, ' '));

  it('keeps a bond whose share of the instalments reaches the lot', () => {
    // 12 × 500 = 6.000, 20% = 1.200: above the 980 a lot of BTP pellicano costs.
    const plan = reconcileOperatingPlan(raw([buy('S1', 80), hold('S2'), buy('S3', 20)]), bonds({ sourceEur: 5000, reserveEur: 5000, heldAside: [] }));
    expect(rowOf(plan, 'S3')).toMatchObject({ action: 'buy', targetPercentage: 20 });
    expect(plan.corrections).toEqual([]);
  });

  // Mutation that turns it red: the «solo riserva» instalments counted among the money the plan spends.
  it('stops buying it when the instalments that refill the reserve leave it under the lot', () => {
    // 3.000 go to the reserve: 3.000 are spent, 20% = 600.
    const plan = reconcileOperatingPlan(raw([buy('S1', 80), hold('S2'), buy('S3', 20)]), bonds({ sourceEur: 2000, reserveEur: 5000, heldAside: [] }));
    expect(rowOf(plan, 'S3')).toMatchObject({ action: 'hold', targetPercentage: 0 });
    expect(rowOf(plan, 'S1')).toMatchObject({ action: 'buy', targetPercentage: 100 });
    expect(clean(plan)).toEqual([SENTENCE('BTP pellicano', '600,00 €', '980,00 €')]);
    expect(reconcileOperatingPlan(plan, bonds({ sourceEur: 2000, reserveEur: 5000, heldAside: [] })).corrections).toEqual([]);
  });

  it('drops a new bond the same way, at par, and counts the cash above the reserve', () => {
    const under = reconcileOperatingPlan(raw([buy('S1', 90), hold('S2'), hold('S3'), buy('N1', 10)]), bonds({ sourceEur: 5000, reserveEur: 5000, heldAside: [] }));
    expect(rowOf(under, 'N1')).toBeUndefined();
    expect(clean(under)).toEqual([SENTENCE('BTP airone', '600,00 €', '1000,00 €')]);
    // 4.000 above the reserve: 10.000 are spent, 10% = 1.000.
    const reached = reconcileOperatingPlan(raw([buy('S1', 90), hold('S2'), hold('S3'), buy('N1', 10)]), bonds({ sourceEur: 9000, reserveEur: 5000, heldAside: [] }));
    expect(rowOf(reached, 'N1')).toMatchObject({ action: 'buy', targetPercentage: 10 });
  });

  it('leaves the lot to the click when the facts carry no cash', () => {
    const base = bonds({ sourceEur: 0, reserveEur: 0, heldAside: [] });
    const plan = reconcileOperatingPlan(raw([buy('S1', 99), hold('S2'), buy('S3', 1)]), { instruments: base.instruments, held: base.held });
    expect(rowOf(plan, 'S3')).toMatchObject({ action: 'buy', targetPercentage: 1 });
  });
});
