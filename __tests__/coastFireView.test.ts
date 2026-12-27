import { describe, it, expect, vi } from 'vitest';

// The view layer formats through chartService, which top-level-imports the client Firebase SDK.
// Mocked away exactly like __tests__/fireService.test.ts does for the same reason.
vi.mock('@/lib/services/expenseService', () => ({}));
vi.mock('@/lib/services/snapshotService', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import {
  buildBaseScenarioInterpretation,
  buildCoastBasisParts,
  buildCoastCoverageSteps,
  buildCoastInflowEvents,
  buildCoastVerdict,
  buildPensionDraftIssues,
  COAST_SECTION_IDS,
  selectCoastStrip,
  buildPensionSnapshotKey,
  describeCoastDettaglio,
  describeCoastEmptyTiles,
  describeCoastInflows,
  describeCoastScenarios,
  describeCoastTarget,
  describeCoastTargetCaption,
  describeCoastTargetFooter,
  describeCoverage,
  describeIpotesi,
  describePensionImpact,
  describePensioniStatali,
  describeTargetAndSteadyState,
  getPensionConfigurationState,
  parsePensionDrafts,
  resolveCoastBridgeYears,
  resolveCoastEmptyKind,
  resolveCoastIncompleteReason,
  resolveCoastPace,
  summarizeCoastPensions,
  summarizeCoastScenarios,
  summarizeCoastTarget,
  toPensionDrafts,
  type CoastFirePensionDraft,
  type CoastTarget,
  type CoastInflowEvent,
  type CoastPensionCoverage,
  type CoastScenarioRow,
  COAST_CLOSED_ASIDES,
  describeCoastClosedAnswers,
} from '@/lib/utils/coastFireView';
import { INACTIVE_LOCK, type FireLock } from '@/lib/utils/fireSummary';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import { formatStripFigure, validateStrip, type StripFigure } from '@/lib/utils/verdictStrip';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import {
  calculateCoastFIREProjection,
  getDefaultCoastFireTaxBrackets,
  getDefaultScenarios,
} from '@/lib/services/fireService';
import { formatPercentage } from '@/lib/services/chartService';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';

/**
 * The fixture the Playwright suite runs on, with a FIXED reference date so every figure is
 * reproducible: age 35 → Coast target 60, two state pensions after the target, and a pension
 * fund unlocking at 22 years (the bridge model).
 */
const REFERENCE_DATE = new Date('2026-08-18T12:00:00Z');
const PENSIONS = [
  {
    id: 'inps',
    label: 'Pensione INPS',
    grossMonthlyAmount: 2200,
    monthsPerYear: 13,
    startDate: '2058-01-01',
  },
  {
    id: 'estera',
    label: 'Pensione estera',
    grossMonthlyAmount: 600,
    monthsPerYear: 12,
    startDate: '2052-06-01',
  },
];
const PENSION_FUND_INFLOWS = [{ yearsFromNow: 22, amountToday: 29_800 }];
const NET_WORTH = 51_955;

function buildProjection(currentNetWorth = NET_WORTH) {
  return calculateCoastFIREProjection(
    currentNetWorth,
    30_000,
    4,
    35,
    60,
    getDefaultScenarios(),
    PENSIONS,
    getDefaultCoastFireTaxBrackets(),
    REFERENCE_DATE,
    PENSION_FUND_INFLOWS
  );
}

/** The screen prints a no-break space before €; the expectations are written with a plain one. */
const plain = (narrative: Narrative) => narrativeToText(narrative).replace(/ /g, ' ');
const euro = (value: number) => cachedFormatCurrencyEUR(Math.round(value), true).replace(/ /g, ' ');

const LOCK: FireLock = {
  active: true,
  lockedValue: 29_800,
  unlockCalendarYear: 2048,
  unlockAge: 57,
  source: 'rita',
  lockedFundCount: 1,
  unmodellableCount: 0,
};

function buildTarget(currentNetWorth = NET_WORTH): { target: CoastTarget; base: ReturnType<typeof buildProjection>['scenarios']['base'] } {
  const projection = buildProjection(currentNetWorth);
  const base = projection.scenarios.base;
  return {
    base,
    target: summarizeCoastTarget(base, { currentNetWorth, liquidNetWorth: 30_000, currentAge: 35, retirementAge: 60, isBridge: true }),
  };
}

describe('coastFireView — the numbers', () => {
  it('should read the target off the base scenario and add only the liquid ratio and the surplus', () => {
    const { target, base } = buildTarget();

    expect(target.coastNumberToday).toBe(base.coastFireNumberToday);
    expect(target.gap).toBe(base.gapToCoastFI);
    expect(target.progressPct).toBe(base.progressToCoastFI);
    expect(target.futureValueAtRetirement).toBe(base.futureValueAtRetirementWithoutNewContributions);
    expect(target.retirementCapitalRequired).toBe(base.retirementCapitalRequired);
    expect(target.liquidProgressPct).toBeCloseTo((30_000 / base.coastFireNumberToday) * 100, 6);
    expect(target.surplus).toBe(0);
    expect(target.reached).toBe(false);
    expect(target.yearsToRetirement).toBe(25);
  });

  it('should carry the surplus once the Coast number is behind', () => {
    const { target, base } = buildTarget(base0().coastFireNumberToday + 10_000);
    expect(target.reached).toBe(true);
    expect(target.surplus).toBeCloseTo(10_000, 6);
    expect(target.gap).toBe(base.gapToCoastFI);
  });

  it('should list the scenarios as rows in Orso · Base · Toro order with their own Coast numbers', () => {
    const projection = buildProjection();
    const rows = summarizeCoastScenarios(projection.scenarios, getDefaultScenarios(), NET_WORTH);

    expect(rows.map((row) => row.key)).toEqual(['bear', 'base', 'bull']);
    expect(rows[0].coastNumberToday).toBe(projection.scenarios.bear.coastFireNumberToday);
    expect(rows[0].coastNumberToday).toBeGreaterThan(rows[1].coastNumberToday);
    expect(rows[2].coastNumberToday).toBeLessThan(rows[1].coastNumberToday);
    expect(rows[1].progressPct).toBe(projection.scenarios.base.progressToCoastFI);
  });

  it('should order the pensions by start and read their coverage off the scenario', () => {
    const base = buildProjection().scenarios.base;
    const pensions = summarizeCoastPensions(base, 2026);

    expect(pensions.count).toBe(2);
    expect(pensions.entries.map((entry) => entry.label)).toEqual(['Pensione estera', 'Pensione INPS']);
    expect(pensions.entries.map((entry) => entry.startYear)).toEqual([2052, 2058]);
    expect(pensions.annualNetReal).toBe(base.totalNetAnnualPensionAtSteadyState);
    expect(pensions.monthlyNetReal).toBeCloseTo(base.totalNetAnnualPensionAtSteadyState / 12, 6);
    expect(pensions.annualNetRealAtRetirement).toBe(0);
  });

  it('should count the bridge as whole years from the target to the last pension', () => {
    const base = buildProjection().scenarios.base;
    expect(resolveCoastBridgeYears(base, 60)).toBe(7);
    expect(resolveCoastBridgeYears({ ...base, latestPensionStartAge: 60 }, 60)).toBe(0);
  });
});

function base0() {
  return buildProjection().scenarios.base;
}

/** The Calcolatore's savings on the fixture: enough to cross the Coast curve well before 60. */
const ANNUAL_SAVINGS = 12_000;

function buildPace(annualSavings: number | undefined = ANNUAL_SAVINGS, currentNetWorth = NET_WORTH) {
  const projection = buildProjection(currentNetWorth);
  const base = projection.scenarios.base;
  return resolveCoastPace(projection.projectionData, annualSavings, base.realReturnRate, base.isCoastReached);
}

describe('coastFireView — the savings pace', () => {
  it('should name the first year the savings-fed capital clears the Coast number of that year, and no earlier', () => {
    const projection = buildProjection();
    const base = projection.scenarios.base;
    const pace = buildPace();
    expect(pace).not.toBeNull();
    expect(pace!.reached).not.toBeNull();
    const { yearOffset, calendarYear, age } = pace!.reached!;
    expect(yearOffset).toBeGreaterThan(0);
    expect(calendarYear).toBe(projection.projectionData[yearOffset].calendarYear);
    expect(age).toBe(35 + yearOffset);

    // The property the year is defined by: at that offset the capital clears the moving Coast
    // number, one year earlier it did not. Recomputed here from the projection's own series.
    const rate = base.realReturnRate / 100;
    const last = projection.projectionData.length - 1;
    const annuity = (years: number) => (ANNUAL_SAVINGS * (Math.pow(1 + rate, years) - 1)) / rate;
    const coastAt = (offset: number) => projection.projectionData[offset].fireNumberTarget / Math.pow(1 + rate, last - offset);
    const capitalAt = (offset: number) => projection.projectionData[offset].basePortfolioValue + annuity(offset);
    expect(capitalAt(yearOffset)).toBeGreaterThanOrEqual(coastAt(yearOffset));
    expect(capitalAt(yearOffset - 1)).toBeLessThan(coastAt(yearOffset - 1));
  });

  it('should coast from the reached year and land on the requirement at the target age', () => {
    const projection = buildProjection();
    const base = projection.scenarios.base;
    const pace = buildPace()!;
    const last = projection.projectionData.length - 1;
    expect(pace.series).toHaveLength(projection.projectionData.length);
    // Every point carries the base capital plus something saved: never below the base series.
    pace.series.forEach((value, index) => expect(value).toBeGreaterThanOrEqual(projection.projectionData[index].basePortfolioValue));
    // Coasting from the reached year, the capital clears the dashed line at the target age.
    expect(pace.series[last]).toBeGreaterThanOrEqual(projection.projectionData[last].fireNumberTarget);
    // COASTING is the point: past the reached year the series grows by the rate alone. The
    // landing assertion above stays green if the savings run to the end (falsified 2026-09-23),
    // so this is the line that holds the property — the last step is one year of growth, no
    // savings added (the fund's step is at offset 22, well before it).
    expect(pace.reached!.yearOffset).toBeLessThan(last - 1);
    expect(Math.abs(pace.series[last] - pace.series[last - 1] * (1 + base.realReturnRate / 100))).toBeLessThan(1);
    // And before it the savings are in: the step is growth PLUS a year of savings.
    const first = pace.reached!.yearOffset;
    expect(pace.series[first] - pace.series[first - 1] * (1 + base.realReturnRate / 100)).toBeCloseTo(ANNUAL_SAVINGS, 0);
  });

  it('should say when the pace does not get there before the target, and still draw the savings to the end', () => {
    const projection = buildProjection();
    const pace = buildPace(100)!;
    expect(pace.reached).toBeNull();
    expect(pace.series[projection.projectionData.length - 1]).toBeLessThan(projection.projectionData[projection.projectionData.length - 1].fireNumberTarget);
    expect(pace.series[1]).toBeGreaterThan(projection.projectionData[1].basePortfolioValue);
  });

  it('should be absent without savings, with a target already reached, or with nothing to plot', () => {
    const projection = buildProjection();
    expect(resolveCoastPace(projection.projectionData, undefined, projection.scenarios.base.realReturnRate, false)).toBeNull();
    expect(buildPace(0)).toBeNull();
    expect(buildPace(ANNUAL_SAVINGS, base0().coastFireNumberToday + 10_000)).toBeNull();
    expect(resolveCoastPace([], ANNUAL_SAVINGS, 4.5, false)).toBeNull();
  });
});

describe('coastFireView — the verdict', () => {
  it('should answer «non ancora» with the gap, the walk, the pace and the lock, all from the scenario', () => {
    const { target, base } = buildTarget();
    const pace = buildPace()!;
    const verdict = buildCoastVerdict({ target, incompleteReason: null, pace, lock: LOCK });

    expect(verdict.headline).toBe('Non ancora: continua a versare.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe(
      `Ti mancano ${euro(base.gapToCoastFI)} al numero Coast FIRE di oggi (${euro(base.coastFireNumberToday)}): smettendo di versare a 35 anni arriveresti a 60 anni con ${euro(base.futureValueAtRetirementWithoutNewContributions)} di oggi, contro i ${euro(base.retirementCapitalRequired)} richiesti. Al ritmo attuale, ${euro(ANNUAL_SAVINGS)} l'anno di risparmio, lo raggiungi nel ${pace.reached!.calendarYear}, a ${pace.reached!.age} anni. I ${euro(29_800)} nel fondo pensione sono esclusi da queste cifre perché restano bloccati fino al 2048; il calcolo li conta da quell'anno in poi.`
    );
    // A projection is neither a gain nor a loss: no segment wears a sign colour.
    expect(verdict.sentence.every((segment) => segment.sign === undefined)).toBe(true);
    // The state pensions are the Afflussi tile's (2026-09-23), not the verdict's.
    expect(plain(verdict.sentence)).not.toContain('Pensione');
  });

  it('should say the pace does not get there in time, and drop the clause without savings', () => {
    const { target } = buildTarget();
    const slow = buildCoastVerdict({ target, incompleteReason: null, pace: buildPace(100), lock: INACTIVE_LOCK });
    expect(plain(slow.sentence)).toMatch(/richiesti\. Al ritmo attuale, 100 € l'anno di risparmio, non lo raggiungi prima dei 60 anni\.$/);

    const none = buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: INACTIVE_LOCK });
    expect(plain(none.sentence)).toMatch(/richiesti\.$/);
    expect(plain(none.sentence)).not.toContain('ritmo');
  });

  it('should answer «sì» with the surplus and «oltre i richiesti» once the target is behind', () => {
    const { target, base } = buildTarget(base0().coastFireNumberToday + 10_000);
    const verdict = buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: INACTIVE_LOCK });

    expect(verdict.headline).toBe('Sì, puoi smettere di versare.');
    expect(verdict.tone).toBe('positive');
    const text = plain(verdict.sentence);
    expect(text).toContain(`supera il numero Coast FIRE di oggi (${euro(base.coastFireNumberToday)}) di ${euro(10_000)}`);
    expect(text).toContain(`oltre i ${euro(base.retirementCapitalRequired)} richiesti`);
    // No lock → no lock sentence.
    expect(text).not.toContain('fondo pensione');
  });

  it('should name only the missing input when the projection cannot run', () => {
    const verdict = buildCoastVerdict({ target: null, incompleteReason: 'Serve un patrimonio FIRE positivo.', pace: null, lock: INACTIVE_LOCK });
    expect(verdict.headline).toBe('Coast FIRE non calcolabile.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe('Serve un patrimonio FIRE positivo.');
  });

  it('should say «sei già all\'età target» instead of a walk of zero years', () => {
    const { target } = buildTarget();
    const verdict = buildCoastVerdict({ target: { ...target, yearsToRetirement: 0, retirementAge: 35 }, incompleteReason: null, pace: null, lock: INACTIVE_LOCK });
    expect(plain(verdict.sentence)).toContain("), e sei già all'età target di 35 anni.");
  });
});

describe('coastFireView — nothing recorded', () => {
  it('should name the first missing input and give the action to the Traguardo only', () => {
    expect(resolveCoastEmptyKind(0, 30_000, 35, 60)).toBe('no-net-worth');
    expect(resolveCoastEmptyKind(50_000, undefined, 35, 60)).toBe('no-expenses');
    expect(resolveCoastEmptyKind(50_000, 30_000, null, 60)).toBe('no-age');
    expect(resolveCoastEmptyKind(50_000, 30_000, 35, null)).toBe('no-retirement-age');
    expect(resolveCoastEmptyKind(50_000, 30_000, 35, 60)).toBeNull();

    const noNetWorth = describeCoastEmptyTiles('no-net-worth');
    expect(noNetWorth.action).toEqual({ label: 'Aggiungi il primo asset', href: '/dashboard/assets' });
    // What the form owns is reached in the form: the action names the field's own id.
    expect(describeCoastEmptyTiles('no-expenses').action).toEqual({ label: 'Indica le spese nelle Ipotesi', fieldId: 'coastUseCustomExpenses' });
    expect(describeCoastEmptyTiles('no-age').action).toEqual({ label: "Inserisci l'età nelle Ipotesi", fieldId: 'coastCurrentAge' });
    expect(describeCoastEmptyTiles('no-retirement-age').action).toEqual({ label: "Inserisci l'età target nelle Ipotesi", fieldId: 'coastRetirementAge' });
    // Every tile says why it cannot answer, and none prints a figure.
    for (const kind of ['no-net-worth', 'no-expenses', 'no-age', 'no-retirement-age'] as const) {
      const tiles = describeCoastEmptyTiles(kind);
      for (const sentence of [tiles.traguardo, tiles.afflussi, tiles.scenari]) {
        expect(sentence.length).toBeGreaterThan(40);
        expect(sentence).not.toMatch(/\d/);
      }
    }
  });
});

describe('coastFireView — the Traguardo tile', () => {
  it('should read the progress, the two amounts and the gap', () => {
    const { target, base } = buildTarget();
    expect(plain(describeCoastTarget(target))).toBe(
      `Sei al ${formatPercentage(base.progressToCoastFI, 1)} del numero Coast FIRE: ${euro(NET_WORTH)} su ${euro(base.coastFireNumberToday)}, ne mancano ${euro(base.gapToCoastFI)}.`
    );
  });

  it('should caption the chip with the liquid read and what the number discounts', () => {
    const { target, base } = buildTarget();
    expect(plain(describeCoastTargetCaption(target))).toBe(
      `${formatPercentage(target.liquidProgressPct, 1)} con i soli liquidi · ${euro(base.retirementCapitalRequired)} richiesti a 60 anni, scontati al 4,5% reale`
    );
    expect(plain(describeCoastTargetCaption({ ...target, liquidNetWorth: 0 }))).not.toContain('liquidi');
  });

  it('should name the step in the footer only when the unlock is on the plot', () => {
    const { base } = buildTarget();
    const onPlot = describeCoastTargetFooter({ retirementAge: 60, requiredNet: base.retirementCapitalRequired, lastTargetOnPlot: 400_000, lock: LOCK, lastProjectedYear: 2051, pace: null });
    expect(plain(onPlot)).toBe(
      `Linea tratteggiata: i ${euro(base.retirementCapitalRequired)} richiesti a 60 anni nello scenario base, in euro di oggi — ${euro(400_000)} con il fondo pensione dentro. Il gradino nel 2048 è il fondo che rientra, nelle serie e nella linea.`
    );
    const beyond = describeCoastTargetFooter({ retirementAge: 60, requiredNet: base.retirementCapitalRequired, lastTargetOnPlot: base.retirementCapitalRequired, lock: { ...LOCK, unlockCalendarYear: 2053 }, lastProjectedYear: 2051, pace: null });
    expect(plain(beyond)).toContain("Il fondo pensione rientra nel 2053, oltre l'età target: la linea è già al netto.");
    const unlocked = describeCoastTargetFooter({ retirementAge: 60, requiredNet: base.retirementCapitalRequired, lastTargetOnPlot: base.retirementCapitalRequired, lock: INACTIVE_LOCK, lastProjectedYear: 2051, pace: null });
    expect(plain(unlocked)).toMatch(/in euro di oggi\.$/);
  });

  it('should name the dotted series when the pace is drawn, with its year or up to the target', () => {
    const { base } = buildTarget();
    const pace = buildPace()!;
    const drawn = describeCoastTargetFooter({ retirementAge: 60, requiredNet: base.retirementCapitalRequired, lastTargetOnPlot: base.retirementCapitalRequired, lock: INACTIVE_LOCK, lastProjectedYear: 2051, pace });
    expect(plain(drawn)).toMatch(new RegExp(`in euro di oggi\\. Linea punteggiata: il base con il risparmio attuale fino al ${pace.reached!.calendarYear}, poi da solo\\.$`));
    const slow = describeCoastTargetFooter({ retirementAge: 60, requiredNet: base.retirementCapitalRequired, lastTargetOnPlot: base.retirementCapitalRequired, lock: INACTIVE_LOCK, lastProjectedYear: 2051, pace: buildPace(100) });
    expect(plain(slow)).toMatch(/Linea punteggiata: il base con il risparmio attuale fino al target\.$/);
  });
});

describe('coastFireView — the Afflussi tile', () => {
  it('should list state pensions and the fund unlock in calendar order, at today\'s value', () => {
    const base = base0();
    const events = buildCoastInflowEvents(base.pensionBreakdown, PENSION_FUND_INFLOWS, 2026, 35);
    const estera = base.pensionBreakdown.find((pension) => pension.id === 'estera')!;

    expect(events.map((event) => event.year)).toEqual([2048, 2052, 2058]);
    expect(events.map((event) => event.kind)).toEqual(['pensionFund', 'statePension', 'statePension']);
    expect(events[1].amount).toBe(cachedFormatCurrencyEUR(Math.round(estera.netAnnualRealAtStart), true));
    // The fund arrives at TODAY's value — the walk grows it, the timeline must not.
    expect(events[0].amountValue).toBe(29_800);
    expect(events[0].note).toBe('A 57 anni · rientra nel capitale e da lì compone');
  });

  it('should read the events as one sentence, funds first, then the pensions together', () => {
    const base = base0();
    const events = buildCoastInflowEvents(base.pensionBreakdown, PENSION_FUND_INFLOWS, 2026);
    const pensions = summarizeCoastPensions(base, 2026);
    expect(plain(describeCoastInflows(events, pensions, 60))).toBe(
      `3 afflussi già scontati: il fondo pensione rientra nel 2048 (${euro(29_800)}), poi dal 2052 la Pensione estera e dal 2058 la Pensione INPS coprono insieme ${euro(base.totalNetAnnualPensionAtSteadyState)} netti l'anno.`
    );
  });

  it('should say what no inflow means, never «nessun dato»', () => {
    expect(buildCoastInflowEvents([], [], 2026)).toEqual([]);
    expect(plain(describeCoastInflows([], { count: 0, entries: [], annualNetReal: 0, monthlyNetReal: 0, annualNetRealAtRetirement: 0 }, 60))).toBe(
      'Nessun afflusso dopo il target: il portafoglio deve sostenere per intero le spese anche dopo i 60 anni.'
    );
  });
});

describe('coastFireView — the Scenari tile', () => {
  it('should compare each scenario with the base number, verb by comparison', () => {
    const projection = buildProjection();
    const rows = summarizeCoastScenarios(projection.scenarios, getDefaultScenarios(), NET_WORTH);
    const { bear, base, bull } = projection.scenarios;
    expect(plain(describeCoastScenarios(rows))).toBe(
      // On this fixture the Toro number is already behind the net worth: the suffix says so.
      `Nel base ti mancano ${euro(base.gapToCoastFI)}; l'orso alza il numero Coast FIRE a ${euro(bear.coastFireNumberToday)}, il toro lo abbassa a ${euro(bull.coastFireNumberToday)} e lo hai già superato.`
    );
  });

  it('should say when a scenario is already past while the base is not, and the reverse', () => {
    const projection = buildProjection();
    const netWorth = projection.scenarios.bull.coastFireNumberToday + 1;
    const rows = summarizeCoastScenarios(buildProjection(netWorth).scenarios, getDefaultScenarios(), netWorth);
    expect(plain(describeCoastScenarios(rows))).toMatch(/il toro lo abbassa a .* e lo hai già superato\.$/);

    const reachedBase = summarizeCoastScenarios(buildProjection(projection.scenarios.base.coastFireNumberToday + 1).scenarios, getDefaultScenarios(), projection.scenarios.base.coastFireNumberToday + 1);
    const text = plain(describeCoastScenarios(reachedBase));
    expect(text).toMatch(/^Nel base hai superato il numero Coast FIRE \(/);
    expect(text).toContain("l'orso alza il numero Coast FIRE a");
    expect(text).toContain('e non ci sei ancora');
  });
});

describe('coastFireView — the Ipotesi disclosure', () => {
  it('should name every assumption, unlock year and pensions included', () => {
    const parts = buildCoastBasisParts({
      currentAge: 35,
      retirementAge: 60,
      annualExpenses: 30_000,
      usesCustomExpenses: true,
      withdrawalRate: 4,
      baseRealReturn: 4.5,
      respectPensionLockIn: true,
      pensionUnlockCalendarYear: 2048,
      pensionCount: 2,
    });

    expect(parts.map((part) => part.replace(/ /g, ' '))).toEqual([
      '35 anni → target 60',
      `spese ${euro(30_000)} (personalizzate)`,
      'SWR 4%',
      'rendimento reale base 4,5%',
      'fondo pensione bloccato fino al 2048',
      '2 pensioni statali',
    ]);
    expect(describeIpotesi({ currentAge: 35, retirementAge: 60, annualExpenses: 30_000, usesCustomExpenses: true, withdrawalRate: 4, baseRealReturn: 4.5, respectPensionLockIn: true, pensionUnlockCalendarYear: 2048, pensionCount: 2 })).toBe(parts.join(' · '));
  });

  it('declares the tax on withdrawals, in the number or out with its reason (2026-09-24)', () => {
    const common = { currentAge: 35, retirementAge: 60, annualExpenses: 30_000, usesCustomExpenses: false, withdrawalRate: 4, baseRealReturn: 4.5, respectPensionLockIn: false, pensionUnlockCalendarYear: null, pensionCount: 0 };
    expect(buildCoastBasisParts({ ...common, withdrawalTaxRate: 26 }).at(-1)).toBe('tasse sui prelievi comprese (26% sulla plusvalenza)');
    expect(buildCoastBasisParts({ ...common, withdrawalTaxRate: null }).at(-1)).toBe('tasse sui prelievi non stimate (nessun PMC in euro)');
    // Absent altogether (a caller that does not know): no part, the line of before.
    expect(buildCoastBasisParts(common).at(-1)).toBe('nessuna pensione statale');
  });

  it('should distinguish "toggle on but nothing locked" from "toggle off", and count zero or one pension', () => {
    const common = {
      currentAge: 35,
      retirementAge: 60,
      annualExpenses: 30_000,
      usesCustomExpenses: false,
      withdrawalRate: 4,
      baseRealReturn: null,
      pensionUnlockCalendarYear: null,
      pensionCount: 0,
    };

    expect(buildCoastBasisParts({ ...common, respectPensionLockIn: true })).toContain('vincolo fondo pensione attivo, nessun fondo bloccato');
    expect(buildCoastBasisParts({ ...common, respectPensionLockIn: false })).toContain('fondo pensione non vincolato');
    expect(buildCoastBasisParts({ ...common, respectPensionLockIn: false })).toContain('nessuna pensione statale');
    expect(buildCoastBasisParts({ ...common, respectPensionLockIn: false, pensionCount: 1 })).toContain('1 pensione statale');
  });

  it('should say the expenses are the detected ones when no custom figure is used', () => {
    const parts = buildCoastBasisParts({
      currentAge: null,
      retirementAge: null,
      annualExpenses: 24_000,
      usesCustomExpenses: false,
      cashflowBasis: { wholeYear: null, months: 3 },
      withdrawalRate: 3.5,
      baseRealReturn: null,
      respectPensionLockIn: false,
      pensionUnlockCalendarYear: null,
      pensionCount: 0,
    });

    expect(parts[0]).toBe('età da impostare');
    expect(parts[1].replace(/ /g, ' ')).toBe(`spese ${euro(24_000)} (cashflow di 3 mesi, annualizzato)`);
  });

  it('should read the pensions tile by count and name the incomplete rows', () => {
    expect(plain(describePensioniStatali(0, 0))).toMatch(/^Nessuna pensione: il portafoglio sostiene per intero/);
    expect(plain(describePensioniStatali(2, 0))).toBe('2 pensioni: ognuna riduce il fabbisogno del portafoglio solo dalla sua decorrenza, al netto IRPEF e deflazionata.');
    expect(plain(describePensioniStatali(2, 1))).toContain('; una riga è incompleta e non entra nel calcolo.');
  });
});

describe('coastFireView — the Dettaglio disclosure', () => {
  it('should describe the disclosure with the bridge and drop the impact without pensions', () => {
    expect(describeCoastDettaglio({ bridgeYears: 7, pensionCount: 2 })).toBe('Fasi di copertura (ponte di 7 anni) · Al target e a regime · Impatto delle pensioni · Come leggere il Coast FIRE');
    expect(describeCoastDettaglio({ bridgeYears: 0, pensionCount: 0 })).toBe('Fasi di copertura · Al target e a regime · Come leggere il Coast FIRE');
  });

  it('should read the coverage, the target/steady-state pair and the pension impact off the scenario', () => {
    const base = base0();
    const pensions = summarizeCoastPensions(base, 2026);
    expect(plain(describeCoverage(base, pensions, 60, 7))).toBe(
      `A 60 anni il portafoglio sostiene ${euro(base.annualPortfolioNeedAtRetirement)} l'anno; dal 2058 scende a ${euro(base.annualPortfolioNeedAtSteadyState)} a regime.`
    );
    expect(plain(describeTargetAndSteadyState(base, 60, 7, 4, true))).toBe(
      `Ponte di 7 anni: a 60 anni servono ${euro(base.retirementCapitalRequired)} (fondo pensione escluso); a regime il fabbisogno è ${euro(base.annualPortfolioNeedAtSteadyState)} l'anno, cioè ${euro(base.steadyStatePortfolioNeed)} al 4%.`
    );
    expect(plain(describePensionImpact(pensions))).toBe(`Dal lordo nominale al netto reale: le 2 pensioni valgono insieme ${euro(base.totalNetAnnualPensionAtSteadyState)} netti l'anno di oggi.`);
    expect(plain(describeCoverage({ ...base, pensionBreakdown: [] }, { count: 0, entries: [], annualNetReal: 0, monthlyNetReal: 0, annualNetRealAtRetirement: 0 }, 60, 0))).toContain(', anche a regime: nessuna pensione lo alleggerisce.');
  });
});

describe('coastFireView — coverage steps and interpretation', () => {
  it('should add the steady-state step only when a bridge exists', () => {
    const base = base0();
    const sorted = [...base.pensionBreakdown].sort((a, b) => a.startAge - b.startAge);

    const withBridge = buildCoastCoverageSteps(base, sorted, 60, 7);
    expect(withBridge.map((step) => step.id)).toEqual(['target', 'estera', 'inps', 'steady-state']);
    expect(withBridge[0].badge.replace(/ /g, ' ')).toBe(`${euro(base.retirementCapitalRequired)} richiesti`);

    const withoutBridge = buildCoastCoverageSteps(base, sorted, 60, 0);
    expect(withoutBridge.map((step) => step.id)).toEqual(['target', 'estera', 'inps']);
  });

  it('should explain the multi-pension case in terms of the phases, not of one number', () => {
    const base = base0();
    const lines = buildBaseScenarioInterpretation(base, 30_000, 7, 60);

    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('2 pensioni con decorrenze diverse');
    expect(lines[2]).toContain('ponte di 7 anni');
  });

  it('should state plainly that nothing reduces the need when no pension is configured', () => {
    const base = base0();
    const lines = buildBaseScenarioInterpretation({ ...base, pensionBreakdown: [] }, 30_000, 0, 60);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Nessuna pensione configurata');
  });
});

describe('coastFireView — the incomplete reason', () => {
  it('should name the first missing input in the order the calculation needs them', () => {
    expect(resolveCoastIncompleteReason(0, 30_000, 35, 60)).toContain('patrimonio FIRE positivo');
    expect(resolveCoastIncompleteReason(50_000, undefined, 35, 60)).toContain('spese annue');
    expect(resolveCoastIncompleteReason(50_000, 30_000, null, 60)).toContain('età attuale');
    expect(resolveCoastIncompleteReason(50_000, 30_000, 35, null)).toContain('età target');
    expect(resolveCoastIncompleteReason(50_000, 30_000, 35, 60)).toBeNull();
  });
});

describe('coastFireView — the configuration drafts', () => {
  it('should round-trip saved pensions through the form without marking them dirty', () => {
    const drafts = toPensionDrafts(PENSIONS, 35, REFERENCE_DATE);
    const parsed = parsePensionDrafts(drafts);

    expect(buildPensionSnapshotKey(parsed)).toBe(
      buildPensionSnapshotKey(parsePensionDrafts(toPensionDrafts(PENSIONS, 35, REFERENCE_DATE)))
    );
    expect(parsed.map((pension) => pension.label)).toEqual(['Pensione INPS', 'Pensione estera']);
  });

  it('should flag a started-but-incomplete row and leave an untouched row alone', () => {
    const drafts: CoastFirePensionDraft[] = [
      { id: 'a', label: '', grossMonthlyAmount: '', monthsPerYear: '', startDate: '' },
      { id: 'b', label: 'Estera', grossMonthlyAmount: '0', monthsPerYear: '12', startDate: '' },
    ];
    const issues = buildPensionDraftIssues(drafts, 35, 60, REFERENCE_DATE);

    expect(issues.every((issue) => issue.pensionId === 'b')).toBe(true);
    expect(issues.some((issue) => issue.message.includes('lordo mensile'))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('data di decorrenza'))).toBe(true);
  });

  /**
   * `normalizeCoastFirePensions` DROPS an unusable row, so a lone broken draft leaves the parsed
   * list empty and the state reads 'empty', not 'incomplete'. 'incomplete' is the mixed case: at
   * least one pension is in the calculation while another is still being typed. Pinned because
   * the tab reopens the settings panel on 'incomplete' and would otherwise reopen on nothing.
   */
  it('should report "empty" for a lone broken row and "incomplete" only alongside a valid one', () => {
    const brokenOnly: CoastFirePensionDraft[] = [
      { id: 'b', label: 'Estera', grossMonthlyAmount: '0', monthsPerYear: '12', startDate: '' },
    ];
    expect(
      getPensionConfigurationState(
        parsePensionDrafts(brokenOnly),
        buildPensionDraftIssues(brokenOnly, 35, 60, REFERENCE_DATE)
      )
    ).toBe('empty');

    const mixed: CoastFirePensionDraft[] = [
      {
        id: 'inps',
        label: 'Pensione INPS',
        grossMonthlyAmount: '2200',
        monthsPerYear: '13',
        startDate: '2058-01-01',
      },
      ...brokenOnly,
    ];
    expect(
      getPensionConfigurationState(
        parsePensionDrafts(mixed),
        buildPensionDraftIssues(mixed, 35, 60, REFERENCE_DATE)
      )
    ).toBe('incomplete');
  });

  it('should treat a decorrenza after the target as information, not as an error', () => {
    const drafts: CoastFirePensionDraft[] = [
      {
        id: 'inps',
        label: 'Pensione INPS',
        grossMonthlyAmount: '2200',
        monthsPerYear: '13',
        startDate: '2058-01-01',
      },
    ];
    const issues = buildPensionDraftIssues(drafts, 35, 60, REFERENCE_DATE);

    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('informational');
    expect(issues[0].message).toContain('dopo il target');
    expect(getPensionConfigurationState(parsePensionDrafts(drafts), issues)).toBe('informational');
  });
});

/**
 * Parity guard: every euro figure the verdict, the readings and the events print must be one of
 * the projection's own numbers (or the fund's today value). A new figure appearing here means the
 * view layer started computing instead of reading.
 */
describe('coastFireView — parity with the projection', () => {
  it('should surface only figures fireService produced', () => {
    const projection = buildProjection();
    const base = projection.scenarios.base;
    const target = summarizeCoastTarget(base, { currentNetWorth: projection.currentNetWorth, liquidNetWorth: 30_000, currentAge: 35, retirementAge: 60, isBridge: true });
    const pensions = summarizeCoastPensions(base, 2026);
    const verdict = buildCoastVerdict({ target, incompleteReason: null, pace: buildPace(), lock: LOCK });
    const events = buildCoastInflowEvents(base.pensionBreakdown, PENSION_FUND_INFLOWS, 2026);
    const rows = summarizeCoastScenarios(projection.scenarios, getDefaultScenarios(), projection.currentNetWorth);

    const rendered = [
      plain(verdict.sentence),
      plain(describeCoastTarget(target)),
      plain(describeCoastInflows(events, pensions, 60)),
      plain(describeCoastScenarios(rows)),
      ...events.map((event) => event.amount.replace(/ /g, ' ')),
    ].join(' | ');
    const allowed = [
      base.gapToCoastFI,
      base.coastFireNumberToday,
      base.retirementCapitalRequired,
      base.futureValueAtRetirementWithoutNewContributions,
      base.totalNetAnnualPensionAtSteadyState,
      base.totalNetAnnualPensionAtSteadyState / 12,
      projection.scenarios.bear.coastFireNumberToday,
      projection.scenarios.bull.coastFireNumberToday,
      projection.currentNetWorth,
      29_800,
      // The savings pace: the Calcolatore's figure, named as the pace's basis.
      ANNUAL_SAVINGS,
      ...base.pensionBreakdown.map((pension) => pension.netAnnualRealAtStart),
    ].map(euro);

    // Every euro amount printed must be one of the projection's own numbers.
    const printed = rendered.match(/\d[\d.]* €/g) ?? [];
    expect(printed.length).toBeGreaterThan(8);
    printed.forEach((printedAmount) => {
      expect(allowed).toContain(printedAmount);
    });
  });
});

// ─── The phone's cut and the strip (2026-10-15) ───────────────────────────────
// Seen red one at a time: «Margine» printed «0 €» at a surplus under 0,5 (the floor removed);
// the bear cell on the base scenario's number; `leadLength` left `undefined` with a pace. The
// promised «euro non compatto» falsification was never recorded here: the identity assertions
// below would catch it, and the retirement of 2026-10-16 says so instead of claiming a red.

describe('coastFireView — the cut (a full stop at 1440 too, the lock as the scope line)', () => {
  it('keeps the walk under the title, the pace and the lock behind «Il perché»', () => {
    const { target } = buildTarget();
    const verdict = buildCoastVerdict({ target, incompleteReason: null, pace: buildPace()!, lock: LOCK });
    const { lead, rest } = splitVerdict(verdict);
    expect(plain(lead)).toMatch(/^Ti mancano .* richiesti\.$/);
    expect(plain(rest)).toMatch(/^ Al ritmo attuale, .* I 29\.800 € nel fondo pensione sono esclusi .* in poi\.$/);
    expect(verdict.restLabel).toBe('il ritmo e il fondo pensione');
    expect(buildCoastVerdict({ target, incompleteReason: null, pace: buildPace()!, lock: INACTIVE_LOCK }).restLabel).toBe('il ritmo');
    expect(buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: LOCK }).restLabel).toBe('il fondo pensione');
    expect(buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: INACTIVE_LOCK }).leadLength).toBeUndefined();
  });

  it('cuts a reached target before the lock sentence, and never a verdict that cannot run', () => {
    const { target } = buildTarget(base0().coastFireNumberToday + 10_000);
    const reached = buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: LOCK });
    expect(plain(splitVerdict(reached).lead)).toMatch(/richiesti\.$/);
    expect(reached.restLabel).toBe('il fondo pensione');
    expect(buildCoastVerdict({ target: null, incompleteReason: 'Serve un patrimonio FIRE positivo.', pace: null, lock: LOCK }).leadLength).toBeUndefined();
  });
});

// Seen red on 2026-12-24 with `fireRestLabel(…)` spread in place of `cutAtFirstSentence(…)`.
describe("coastFireView — a phone's closed verdict, with the page's own strip", () => {
  const scenarios = () => summarizeCoastScenarios(buildProjection().scenarios, getDefaultScenarios(), NET_WORTH);
  const closed = (target: CoastTarget, pace: ReturnType<typeof buildPace>, lock: FireLock) => {
    const strip = selectCoastStrip({ target, scenarios: scenarios() });
    const verdict = buildCoastVerdict({ target, incompleteReason: null, pace, lock });
    const model = composeClosedVerdict(verdict, strip);
    expect(closedVerdictViolations(model, strip)).toEqual([]);
    return { verdict, model };
  };

  it('leaves the title alone past 160 characters, and the button names the numbers first', () => {
    const { target } = buildTarget();
    const notYet = closed(target, buildPace()!, LOCK).model;
    expect(notYet.leadLength).toBe(0);
    expect(notYet.restLabel).toBe('i numeri, il ritmo e il fondo pensione');
    expect(closed(target, buildPace()!, INACTIVE_LOCK).model.restLabel).toBe('i numeri e il ritmo');

    const { target: behind } = buildTarget(base0().coastFireNumberToday + 10_000);
    const reached = closed(behind, null, LOCK).model;
    expect(reached.leadLength).toBe(0);
    expect(reached.restLabel).toBe('i numeri e il fondo pensione');
    expect(closed(behind, null, INACTIVE_LOCK).model.restLabel).toBe('i numeri');
  });

  it('keeps the first sentence at the target age', () => {
    const { target } = buildTarget();
    const { verdict, model } = closed({ ...target, yearsToRetirement: 0, retirementAge: 35 }, null, INACTIVE_LOCK);
    expect(model).toBe(verdict);
  });
});

describe('selectCoastStrip — the two cells of the Coast tab', () => {
  const cellText = (figure: StripFigure) => narrativeToText([formatStripFigure(figure)!]).replace(/[\u00a0\u202f]/g, ' ');
  const KNOWN = [...Object.values(COAST_SECTION_IDS), VERDICT_REST_SECTION];

  it('prints the gap the verdict prints and the bear scenario\'s Coast number the row prints', () => {
    const { target } = buildTarget();
    const projection = buildProjection();
    const scenarios = summarizeCoastScenarios(projection.scenarios, getDefaultScenarios(), NET_WORTH);
    const strip = selectCoastStrip({ target, scenarios });
    expect(strip.map((figure) => figure.label)).toEqual(['Ti mancano', "Nell'orso"]);
    expect(strip.map((figure) => figure.opens)).toEqual([COAST_SECTION_IDS.afflussi, COAST_SECTION_IDS.scenari]);
    expect(validateStrip(strip, KNOWN)).toEqual([]);
    const verdict = plain(buildCoastVerdict({ target, incompleteReason: null, pace: null, lock: INACTIVE_LOCK }).sentence);
    expect(verdict).toContain(`Ti mancano ${cellText(strip[0])} al numero Coast FIRE`);
    expect(cellText(strip[1])).toBe(euro(scenarios.find((row) => row.key === 'bear')!.coastNumberToday));
    expect(plain(describeCoastScenarios(scenarios))).toContain(cellText(strip[1]));
  });

  it('reads the margin once the target is behind, and «raggiunto» when it is met to the euro', () => {
    const { target } = buildTarget(base0().coastFireNumberToday + 10_000);
    const [margin] = selectCoastStrip({ target, scenarios: [] });
    expect(margin.label).toBe('Margine');
    expect(cellText(margin)).toBe(euro(10_000));
    const [met] = selectCoastStrip({ target: { ...target, surplus: 0.2 }, scenarios: [] });
    expect(met.value).toBeNull();
    expect(met.reason).toBe('raggiunto');
    expect(validateStrip([met], KNOWN)).toEqual([]);
  });
});

// ─── One floor for the cell and the sentence, and the closed rows' words (2026-10-16, in the retirement) ──
// Seen red with the selector's floor moved to 0,3 while the sentence kept its own 0,5: at a
// surplus of 0,4 the cell printed «Margine 0 €» under a verdict that said «raggiunge».

describe('selectCoastStrip — «raggiunto» exactly where the verdict says «raggiunge»', () => {
  const cellText = (figure: StripFigure) => narrativeToText([formatStripFigure(figure)!]).replace(/[\u00a0\u202f]/g, ' ');

  it('decides the met-to-the-euro case from the one floor the sentence uses', () => {
    const { target } = buildTarget(base0().coastFireNumberToday + 10_000);
    for (const surplus of [0.4, 0.6]) {
      const reached = { ...target, surplus };
      const [cell] = selectCoastStrip({ target: reached, scenarios: [] });
      const verdict = plain(buildCoastVerdict({ target: reached, incompleteReason: null, pace: null, lock: INACTIVE_LOCK }).sentence);
      expect(cell.reason === 'raggiunto').toBe(verdict.includes('raggiunge il numero Coast FIRE'));
      if (cell.reason !== 'raggiunto') expect(verdict).toContain(cellText(cell));
    }
  });
});

describe('the closed rows\' asides — words, never a figure', () => {
  it('names Afflussi and Scenari without a digit', () => {
    expect(COAST_CLOSED_ASIDES).toEqual({ [COAST_SECTION_IDS.afflussi]: 'pensioni e fondo', [COAST_SECTION_IDS.scenari]: 'rendimento reale' });
    for (const aside of Object.values(COAST_CLOSED_ASIDES)) expect(aside).not.toMatch(/\d/);
  });
});

// ─── The closed rows' answers in the landscape index (2026-10-16) ─────────────
// Falsified on 2026-10-16, each in its own test: «the pensions win over the fund» went red with the
// fund branch moved first («fondo nel 2045» over 13.400 € of pensions); «Scenari answers the bull»
// went red reading the bear (the strip's «Nell'orso» figure, repeated).

describe('describeCoastClosedAnswers', () => {
  /** What the index shows: each segment trimmed, joined by the gap the row draws between them. */
  const visible = (answer: Narrative | null | undefined) =>
    answer ? answer.map((segment) => segment.text.trim()).join(' ').replace(/[  ]/g, ' ') : answer;

  const FUND: CoastInflowEvent = { id: 'pension-fund-0', kind: 'pensionFund', year: 2045, title: 'Sblocco fondo pensione', amount: '30.000 €', amountValue: 30_000, amountCaption: 'al valore di oggi', note: null };
  const INPS: CoastInflowEvent = { id: 'inps', kind: 'statePension', year: 2055, title: 'Pensione INPS', amount: '13.400 €', amountValue: 13_400, amountCaption: "netti reali l'anno", note: null };
  const NO_PENSIONS: CoastPensionCoverage = { count: 0, entries: [], annualNetReal: 0, monthlyNetReal: 0, annualNetRealAtRetirement: 0 };
  const ONE_PENSION: CoastPensionCoverage = {
    count: 1,
    entries: [{ label: 'Pensione INPS', startYear: 2055, startAge: 67, netAnnualReal: 13_400, isActiveAtRetirement: false }],
    annualNetReal: 13_400,
    monthlyNetReal: 13_400 / 12,
    annualNetRealAtRetirement: 0,
  };
  const row = (key: CoastScenarioRow['key'], coastNumberToday: number): CoastScenarioRow => ({
    key,
    label: key === 'bear' ? 'Orso' : key === 'base' ? 'Base' : 'Toro',
    realReturnRate: 4,
    growthRate: 6,
    inflationRate: 2,
    coastNumberToday,
    progressPct: 50,
    gap: 10_000,
    surplus: 0,
    reached: false,
  });
  const SCENARIOS = [row('bear', 700_000), row('base', 300_000), row('bull', 127_000)];

  it('answers Afflussi with the pensions, else the fund, else «nessun afflusso», in at most 22 characters', () => {
    const withPensions = describeCoastClosedAnswers({ events: [FUND, INPS], pensions: ONE_PENSION, scenarios: SCENARIOS });
    expect(visible(withPensions[COAST_SECTION_IDS.afflussi])).toBe("13.400 € netti l'anno");
    expect(visible(describeCoastClosedAnswers({ events: [FUND], pensions: NO_PENSIONS, scenarios: SCENARIOS })[COAST_SECTION_IDS.afflussi])).toBe('fondo nel 2045');
    expect(visible(describeCoastClosedAnswers({ events: [], pensions: NO_PENSIONS, scenarios: SCENARIOS })[COAST_SECTION_IDS.afflussi])).toBe('nessun afflusso');
    for (const answer of Object.values(withPensions)) expect([...(visible(answer) ?? '')].length).toBeLessThanOrEqual(22);
  });

  it('answers Scenari with the bull, unsigned, and keeps the scope without the rows', () => {
    const answers = describeCoastClosedAnswers({ events: [], pensions: NO_PENSIONS, scenarios: SCENARIOS });
    expect(visible(answers[COAST_SECTION_IDS.scenari])).toBe('nel toro 127.000 €');
    expect(answers[COAST_SECTION_IDS.scenari]?.some((segment) => segment.sign)).toBe(false);
    expect(describeCoastClosedAnswers({ events: [], pensions: NO_PENSIONS, scenarios: [] })[COAST_SECTION_IDS.scenari]).toBeNull();
  });
});
