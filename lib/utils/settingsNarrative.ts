/**
 * The words of Impostazioni: the one-line reading under each settings tile.
 *
 * The page has NO verdict — it is a form, not a measurement — but it keeps the tile cadence:
 * every group of settings states its CURRENT state in one rule-generated sentence, and every
 * reading declares the downstream effect of the group («guidano l'auto-calcolo dei target»,
 * «il salvataggio è bloccato»), because a setting the reader cannot place is a setting they
 * will not trust. Each phrasing is pinned by __tests__/settingsNarrative.test.ts.
 *
 * The Narrative Honesty Rule holds: a missing input drops its clause (no risk-free rate → no
 * rate clause, and the sentence says what stalls without it), the applicative INPS default is
 * NAMED as a default rather than shown as a choice, and the RITA unlock age is never derived
 * here — it comes from `resolveRitaUnlockAge`, the app's single unlock rule.
 *
 * Percentages go through chartService's it-IT formatter (comma decimals); currency through
 * `cachedFormatCurrencyEUR` (nbsp before €, four-digit amounts ungrouped).
 */

import type { Narrative, NarrativeSegment } from '@/lib/utils/narrative';
import { cachedFormatCurrencyEUR, formatNumberIt } from '@/lib/utils/formatters';
import { formatNumber, formatPercentage } from '@/lib/services/chartService';
import { resolveRitaUnlockAge, DEFAULT_INPS_RETIREMENT_AGE } from '@/lib/utils/pensionUnlock';
import { MONTH_NAMES } from '@/lib/constants/months';
import { CHECKING_ACCOUNT_STAMP_DUTY_EUR, CHECKING_ACCOUNT_STAMP_DUTY_THRESHOLD_EUR } from '@/lib/constants/stampDuty';
import type { ExpenseType } from '@/types/expenses';
import type { CategoryClassificationCounts } from '@/lib/utils/spendingRoles';
import type { AssetClass, IdealAllocationSettings, ObjectivePriority } from '@/types/assets';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import type { TargetProblem } from '@/lib/utils/allocationTargetValidation';
import type { RiskFreeMode, RiskFreeMonth } from '@/lib/utils/riskFreeRate';
import type { InstallState } from '@/lib/utils/installPrompt';
import { INSTRUMENT_CODE_INVALID } from '@/lib/utils/instrumentCodes';

// ─── Segment helpers ──────────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });

/** A whole euro figure, compact (no cents) — settings readings never need cents. */
const euro = (value: number) => cachedFormatCurrencyEUR(value, true);

/** A percentage with only the decimals the value carries: 100 → «100%», 3,5 → «3,5%». */
export function pctTrim(value: number): string {
  const decimals = value % 1 === 0 ? 0 : (value * 10) % 1 === 0 ? 1 : 2;
  return formatPercentage(value, decimals);
}

/** A plain number with only the decimals it carries («7,5», «34»). */
export function numTrim(value: number): string {
  const decimals = value % 1 === 0 ? 0 : (value * 10) % 1 === 0 ? 1 : 2;
  return formatNumber(value, decimals);
}

/** «X», «X e Y», «X, Y e Z» — the Italian list join. */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

/** 'YYYY-MM' → «novembre 2025». */
function monthYearInSentence(isoMonth: string): string {
  const [year, month] = isoMonth.split('-').map((part) => Number.parseInt(part, 10));
  return `${MONTH_NAMES[month - 1].toLowerCase()} ${year}`;
}

// ─── The page's save state ────────────────────────────────────────────────────

/**
 * The line of the unsaved-changes bar: WHICH tabs hold edits «Salva» has not written, in the
 * tabs' own labels and in the order the tab bar shows them. `null` when nothing is pending — the
 * bar leaves the page instead of saying «tutto salvato», which the absence already says.
 */
export function describeUnsavedChanges(tabLabels: string[]): string | null {
  if (tabLabels.length === 0) return null;
  return `Modifiche non salvate in ${joinNames(tabLabels)}`;
}

// ─── Preferenze ───────────────────────────────────────────────────────────────

export interface PerformanceBaseInput {
  includesPensionFunds: boolean;
  includesExcludedAssets: boolean;
  /** «Liquidità fuori dalla base»: the cash accounts leave the metrics, what they pay for is a measured flow. */
  excludesCash?: boolean;
  /** ISO 'YYYY-MM'; empty string = start from the first recorded contribution. */
  pensionReturnStartMonth: string;
}

/** Calcolo dei rendimenti — which capital the metrics measure, and since when the fund's return exists. */
export function describePerformanceBase({
  includesPensionFunds,
  includesExcludedAssets,
  excludesCash = false,
  pensionReturnStartMonth,
}: PerformanceBaseInput): Narrative {
  let base: string;
  if (!includesPensionFunds && !includesExcludedAssets) {
    base = 'Base gestita: fondi pensione e asset esclusi restano fuori';
  } else if (includesPensionFunds && !includesExcludedAssets) {
    base = 'Base allargata ai fondi pensione dal mese tracciato (i versamenti sono flussi, non rendimento); gli asset esclusi restano fuori';
  } else if (!includesPensionFunds && includesExcludedAssets) {
    base = 'Base allargata agli asset esclusi (la casa ferma abbassa la volatilità); i fondi pensione restano fuori';
  } else {
    base = 'Base completa: fondi pensione (dal mese tracciato) e asset esclusi contano nelle metriche';
  }
  const cashClause = excludesCash ? '; la liquidità resta fuori e gli acquisti pagati dai conti sono flussi misurati, non rendimento' : '';
  const monthClause = pensionReturnStartMonth
    ? `; il rendimento del fondo si misura da ${monthYearInSentence(pensionReturnStartMonth)}.`
    : '; il rendimento del fondo si misura dal primo versamento registrato.';
  return [prose(base), prose(cashClause), prose(monthClause)];
}

export interface CostsInput {
  stampDutyEnabled: boolean;
  stampDutyRate: number;
  /** Cash subcategory name, or the '__none__' sentinel / empty when unset. */
  checkingAccountSubCategory: string;
}

/**
 * Costi — the stamp duty, and the checking-account rule: a flat fee above the threshold, never
 * the rate (the rate is the securities'). The sentence names the fee since 2026-09-24, when the
 * calculation was found charging the rate on the balance while this line implied the threshold alone.
 */
export function describeCosts({ stampDutyEnabled, stampDutyRate, checkingAccountSubCategory }: CostsInput): Narrative {
  if (!stampDutyEnabled) {
    return [prose('Imposta di bollo spenta: non entra nel costo annuo del portafoglio.')];
  }
  const hasSubCategory = checkingAccountSubCategory !== '' && checkingAccountSubCategory !== '__none__';
  const head: Narrative = [
    prose('Bollo allo '),
    figure(pctTrim(stampDutyRate)),
    prose(' attivo: entra nel costo annuo del portafoglio; '),
  ];
  if (hasSubCategory) {
    return [
      ...head,
      prose(`per i conti in ${checkingAccountSubCategory} è fisso, `),
      figure(cachedFormatCurrencyEUR(CHECKING_ACCOUNT_STAMP_DUTY_EUR)),
      prose(" l'anno solo oltre "),
      figure(euro(CHECKING_ACCOUNT_STAMP_DUTY_THRESHOLD_EUR)),
      prose('.'),
    ];
  }
  return [
    ...head,
    prose('senza la sottocategoria dei conti correnti, la soglia dei '),
    figure(euro(CHECKING_ACCOUNT_STAMP_DUTY_THRESHOLD_EUR)),
    prose(' e il bollo fisso non si applicano.'),
  ];
}

export interface FireTogglesInput {
  includePrimaryResidenceInFIRE: boolean;
  goalBasedInvestingEnabled: boolean;
  goalDrivenAllocationEnabled: boolean;
}

/** FIRE e obiettivi — the three toggles this page owns. */
export function describeFireToggles({
  includePrimaryResidenceInFIRE,
  goalBasedInvestingEnabled,
  goalDrivenAllocationEnabled,
}: FireTogglesInput): Narrative {
  const house = includePrimaryResidenceInFIRE
    ? 'La casa è dentro il patrimonio FIRE'
    : 'La casa resta fuori dal patrimonio FIRE';
  const goals = !goalBasedInvestingEnabled
    ? '; obiettivi di investimento spenti.'
    : goalDrivenAllocationEnabled
      ? '; obiettivi attivi e target di allocazione derivati dagli obiettivi.'
      : '; obiettivi attivi, con target di allocazione manuali.';
  return [prose(house), prose(goals)];
}

export interface PlanParametersInput {
  withdrawalRate?: number;
  plannedAnnualExpenses?: number;
  pensionInpsRetirementAge?: number;
  pensionRitaLongUnemployment: boolean;
  respectPensionLockInFire: boolean;
}

/**
 * Parametri del piano — the read-only declaration of the FIRE parameters owned by the FIRE
 * pages. The INPS default is named as such; the RITA age comes from the app's one unlock rule.
 */
export function describePlanParameters(input: PlanParametersInput): Narrative {
  const { withdrawalRate, plannedAnnualExpenses, pensionInpsRetirementAge, pensionRitaLongUnemployment } = input;
  if (withdrawalRate === undefined && plannedAnnualExpenses === undefined) {
    return [
      prose('Nessun parametro salvato: SWR e spese si impostano da FIRE › Calcolatore, età INPS e RITA da Coast FIRE.'),
    ];
  }

  const segments: Narrative = [];
  if (withdrawalRate !== undefined) {
    segments.push(prose('SWR al '), figure(pctTrim(withdrawalRate)));
    if (plannedAnnualExpenses !== undefined) {
      segments.push(prose(' e spese per '), figure(euro(plannedAnnualExpenses)), prose(" l'anno"));
    }
  } else if (plannedAnnualExpenses !== undefined) {
    segments.push(prose('Spese per '), figure(euro(plannedAnnualExpenses)), prose(" l'anno"));
  }

  const inpsAge = pensionInpsRetirementAge ?? DEFAULT_INPS_RETIREMENT_AGE;
  const inpsIsDefault = pensionInpsRetirementAge === undefined;
  const ritaAge = resolveRitaUnlockAge({ pensionInpsRetirementAge, pensionRitaLongUnemployment });
  segments.push(
    prose('; pensione INPS a '),
    figure(String(inpsAge)),
    prose(` anni${inpsIsDefault ? ' (predefinita)' : ''}, RITA a `),
    figure(String(ritaAge)),
    prose(' anni')
  );

  if (input.respectPensionLockInFire) {
    segments.push(prose('; il fondo pensione vincolato resta fuori dal FIRE fino allo sblocco.'));
  } else {
    segments.push(prose('.'));
  }
  return segments;
}

export interface AssistantPreferencesInput {
  responseStyle?: 'balanced' | 'concise' | 'deep';
  memoryEnabled?: boolean;
  macroContextEnabled?: boolean;
}

const ASSISTANT_STYLE_WORDS: Record<'balanced' | 'concise' | 'deep', string> = {
  balanced: 'Risposte bilanciate',
  concise: 'Risposte concise',
  deep: 'Risposte approfondite',
};

/**
 * Assistente — the mirror the assistant syncs into the settings doc on every preference save.
 * A field never synced drops its clause; with nothing synced the reading says where the truth
 * lives instead of guessing defaults the memory document may contradict.
 */
export function describeAssistantPreferences({
  responseStyle,
  memoryEnabled,
  macroContextEnabled,
}: AssistantPreferencesInput): Narrative {
  const clauses: string[] = [];
  if (responseStyle !== undefined) clauses.push(ASSISTANT_STYLE_WORDS[responseStyle]);
  if (memoryEnabled !== undefined) clauses.push(memoryEnabled ? 'apprendimento attivo' : 'apprendimento spento');
  if (macroContextEnabled !== undefined) clauses.push(macroContextEnabled ? 'ricerca web attiva' : 'ricerca web spenta');
  if (clauses.length === 0) {
    return [prose("Preferenze non ancora sincronizzate: si leggono e modificano dall'Assistente, nel menu «⋯» → Preferenze.")];
  }
  const sentence = clauses.join(', ');
  return [prose(`${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`)];
}

export interface CashflowSettingsInput {
  laborCategoryNames: string[];
  historyStartYear: number;
  costCentersEnabled: boolean;
  expenseSplitEnabled: boolean;
  // How many people are configured under Famiglia. The split needs two: with fewer, the
  // toggle is on and nothing happens, so the reading has to say which input is missing
  // rather than promising a division the page cannot compute.
  familyMemberCount: number;
  /**
   * The expense categories were NOT read (a failed fetch): an empty `laborCategoryNames` then
   * means «unknown», not «none», and the labor clause says so instead of claiming no category
   * counts (DESIGN.md → The Absence-Has-Three-Names Rule).
   */
  categoriesUnread?: boolean;
}

/** Cashflow — labor income categories, the history floor, cost centers, the household split. */
export function describeCashflowSettings({
  laborCategoryNames,
  historyStartYear,
  costCentersEnabled,
  expenseSplitEnabled,
  familyMemberCount,
  categoriesUnread = false,
}: CashflowSettingsInput): Narrative {
  const segments: Narrative = [];
  if (categoriesUnread) {
    segments.push(prose('Le categorie non sono state lette: il reddito da lavoro scelto non si può mostrare'));
  } else if (laborCategoryNames.length === 0) {
    segments.push(prose('Nessuna categoria conta come reddito da lavoro'));
  } else if (laborCategoryNames.length === 1) {
    segments.push(prose(`${laborCategoryNames[0]} conta come reddito da lavoro`));
  } else if (laborCategoryNames.length === 2) {
    segments.push(prose(`${joinNames(laborCategoryNames)} contano come reddito da lavoro`));
  } else {
    const extra = laborCategoryNames.length - 2;
    segments.push(
      prose(`${laborCategoryNames[0]}, ${laborCategoryNames[1]} e `),
      figure(String(extra)),
      prose(` ${extra === 1 ? 'altra contano' : 'altre contano'} come reddito da lavoro`)
    );
  }
  segments.push(
    prose('; lo storico parte dal '),
    figure(String(historyStartYear)),
    prose(costCentersEnabled ? '; Centri di Costo attivi' : '; Centri di Costo spenti')
  );
  segments.push(...describeSplitClause(expenseSplitEnabled, familyMemberCount));
  return segments;
}

/**
 * The Divisione clause of the Cashflow reading.
 *
 * States the effect downstream — what the tab and the expense dialog will do — and, when the
 * feature is on without the two people it needs, names the missing input instead of promising
 * a division that cannot be computed (the Narrative Honesty Rule).
 */
function describeSplitClause(enabled: boolean, familyMemberCount: number): Narrative {
  if (!enabled) return [prose('; Divisione spenta.')];
  if (familyMemberCount === 0) {
    return [prose('; Divisione attiva, ma senza nessuno in Famiglia non riparte nulla.')];
  }
  if (familyMemberCount === 1) {
    return [prose('; Divisione attiva, ma in Famiglia c\'\u00e8 una persona sola: servono almeno due.')];
  }
  return [
    prose('; ogni voce si pu\u00f2 marcare come personale e la Divisione ripartisce le comuni fra '),
    figure(String(familyMemberCount)),
    prose(' persone.'),
  ];
}

export interface FamilyInput {
  members: { name: string; grossAnnualIncome?: number }[];
}

/** Famiglia — one clause per member, because the IRPEF ceiling is per taxpayer. */
export function describeFamily({ members }: FamilyInput): Narrative {
  if (members.length === 0) {
    return [prose('Nessun membro: i fondi pensione restano in Previdenza senza il calcolo del beneficio fiscale.')];
  }
  const segments: Narrative = [prose('Il beneficio fiscale di Previdenza si calcola per persona: ')];
  members.forEach((member, index) => {
    if (index > 0) segments.push(prose(index === members.length - 1 ? ' e ' : ', '));
    if (member.grossAnnualIncome !== undefined) {
      segments.push(prose(`${member.name} (RAL `), figure(euro(member.grossAnnualIncome)), prose(')'));
    } else {
      segments.push(prose(`${member.name} (senza RAL)`));
    }
  });
  segments.push(prose('.'));
  return segments;
}

export interface EmailsInput {
  monthly: boolean;
  yearly: boolean;
  spendingReview: boolean;
  recipientCount: number;
}

/** Email periodiche — which reports go out, to how many inboxes. */
export function describeEmails(input: EmailsInput): Narrative {
  const active: string[] = [];
  if (input.monthly) active.push('mensile');
  if (input.yearly) active.push('annuale');
  if (input.spendingReview) active.push('revisione delle spese');
  if (active.length === 0) {
    return [prose('Nessun report attivo: nessuna email in partenza.')];
  }
  const head = `Report ${joinNames(active)} ${active.length === 1 ? 'attivo' : 'attivi'}`;
  if (input.recipientCount === 0) {
    return [prose(`${head}, ma senza destinatari: aggiungi un indirizzo o non parte nulla.`)];
  }
  return [
    prose(`${head}, verso `),
    figure(String(input.recipientCount)),
    prose(` ${input.recipientCount === 1 ? 'destinatario' : 'destinatari'}.`),
  ];
}

// ─── Allocazione ──────────────────────────────────────────────────────────────

export interface AllocationTotalInput {
  total: number;
  isValid: boolean;
  leverageRatio: number;
  hasLeverage: boolean;
  cashUseFixedAmount: boolean;
  cashFixedAmount: number;
}

/** Allocazione target — what the plan commits, whether it is leverage or a blocking gap. */
export function describeAllocationTotal(input: AllocationTotalInput): Narrative {
  const segments: Narrative = [prose('Il piano impegna il '), figure(pctTrim(input.total)), prose(' del capitale investito')];
  if (!input.isValid) {
    segments.push(
      prose(': mancano '),
      figure(numTrim(100 - input.total)),
      prose(' punti al '),
      figure('100%'),
      prose(' e il salvataggio è bloccato')
    );
  } else if (input.hasLeverage) {
    segments.push(prose(': leva target '), figure(`${formatNumber(input.leverageRatio, 2)}×`));
  } else {
    segments.push(prose(', senza leva'));
  }
  if (input.cashUseFixedAmount) {
    segments.push(
      prose('; la liquidità fissa ('),
      figure(euro(input.cashFixedAmount)),
      prose(') resta fuori dal budget percentuale.')
    );
  } else {
    segments.push(prose('.'));
  }
  return segments;
}

export interface AutoCalcInput {
  enabled: boolean;
  userAge?: number;
  riskFreeRate?: number;
  /** The RESOLVED equity target (formula minus the other classes), not the raw formula output. */
  equityPct?: number;
  bondsPct?: number;
  /** Sum of every class target outside the auto-calculated pair. */
  otherTotal?: number;
}

/** Auto-calcolo — what the formula does, or would do, with the profile's inputs. */
export function describeAutoCalc(input: AutoCalcInput): Narrative {
  const hasInputs =
    input.userAge !== undefined &&
    input.riskFreeRate !== undefined &&
    input.equityPct !== undefined &&
    input.bondsPct !== undefined;
  if (input.enabled && hasInputs) {
    const segments: Narrative = [
      prose('Formula su '),
      figure(String(input.userAge)),
      prose(' anni e '),
      figure(pctTrim(input.riskFreeRate!)),
      prose(': '),
      figure(pctTrim(input.equityPct!)),
      prose(' alle Azioni e '),
      figure(pctTrim(input.bondsPct!)),
      prose(' alle Obbligazioni'),
    ];
    if (input.otherTotal !== undefined && input.otherTotal > 0) {
      segments.push(prose('; le altre classi ('), figure(pctTrim(input.otherTotal)), prose(') scalano dalle Azioni.'));
    } else {
      segments.push(prose('.'));
    }
    return segments;
  }
  if (!input.enabled && hasInputs) {
    return [
      prose('Spento: i target sono manuali; con la formula su '),
      figure(String(input.userAge)),
      prose(' anni e '),
      figure(pctTrim(input.riskFreeRate!)),
      prose(' le Azioni andrebbero al '),
      figure(pctTrim(input.equityPct!)),
      prose('.'),
    ];
  }
  // The age and the rate are typed in THIS tile (2026-09-22: they used to live in Preferenze ›
  // Profilo, and the switch was disabled by a field on another tab), so the reading names the
  // missing one instead of sending the reader elsewhere.
  const missing =
    input.userAge === undefined && input.riskFreeRate === undefined
      ? "l'età e il risk-free rate"
      : input.userAge === undefined
        ? "l'età"
        : 'il risk-free rate';
  if (input.enabled) {
    return [prose(`Attivo, ma manca ${missing}, qui sotto: finché non c'è, i target restano quelli scritti a mano.`)];
  }
  return [prose(`Spento: i target sono manuali; per usare la formula manca ${missing}, qui sotto.`)];
}

/**
 * «Risk-free di riferimento» — what the choice does DOWNSTREAM, on Rendimenti (owner, 2026-12-07):
 * the BTP is read period by period, a value of one's own is the same for every period.
 */
export function describeRiskFreeMode(mode: RiskFreeMode): string {
  return mode === 'custom'
    ? 'Sharpe e Sortino leggono il tuo valore, lo stesso per ogni periodo'
    : 'Sharpe e Sortino di ogni periodo leggono il rendimento medio del BTP in quei mesi';
}

/**
 * The line under «Risk-free della formula» on the BTP: the last published yield with its month —
 * the figure «Aggiorna» would copy. `undefined` = not read yet (no line: a state that does not
 * exist yet has no reading), `null` = the series could not be read or holds no month.
 */
export function describeBtpNow(latest: RiskFreeMonth | null | undefined): string | null {
  if (latest === undefined) return null;
  if (latest === null) return 'Il rendimento del BTP non è leggibile ora: la formula resta sul valore salvato';
  return `BTP ora ${formatPercentage(latest.rate, 2)} (${MONTH_NAMES[latest.month - 1].toLowerCase()} ${latest.year})`;
}

const classLabel = (assetClass: AssetClass): string => ASSET_CLASS_LABELS[assetClass] ?? assetClass;

/**
 * The first rule the target tree breaks (`findTargetProblem`), as the sentence the reader acts
 * on: WHICH group, and what it adds up to — never «dati non validi». The same words go in the
 * Target per classe reading and in the toast «Salva» raises, so the two cannot disagree.
 */
export function describeTargetProblem(problem: TargetProblem): Narrative {
  switch (problem.kind) {
    case 'total-below-100':
      return [
        prose('Le classi sommano '),
        figure(pctTrim(problem.total)),
        prose(': mancano '),
        figure(numTrim(100 - problem.total)),
        prose(' punti al '),
        figure('100%'),
        prose('.'),
      ];
    case 'negative-target':
      if (problem.fixedAmount) return [prose(`L'importo fisso della ${classLabel(problem.assetClass)} è negativo: parte da zero.`)];
      return [
        prose(
          problem.subIndex === undefined
            ? `Il target di ${classLabel(problem.assetClass)} è negativo: un target parte da zero.`
            : `Una sottocategoria di ${classLabel(problem.assetClass)} ha un target negativo: un target parte da zero.`
        ),
      ];
    case 'sub-total':
      return [
        prose(`Le sottocategorie di ${classLabel(problem.assetClass)} sommano `),
        figure(pctTrim(problem.total)),
        prose(' invece del '),
        figure('100%'),
        prose('.'),
      ];
    case 'sub-name-duplicate':
      return [prose(`Due sottocategorie di ${classLabel(problem.assetClass)} si chiamano «${problem.name}»: i nomi devono essere diversi.`)];
    case 'specific-empty':
      return [
        prose(
          `«${problem.subName}» (${classLabel(problem.assetClass)}) traccia asset specifici ma non ne ha nessuno: aggiungine uno o spegni il tracciamento.`
        ),
      ];
    case 'specific-name-missing':
      return [prose(`Un asset specifico di «${problem.subName}» (${classLabel(problem.assetClass)}) non ha nome.`)];
    case 'specific-out-of-range':
      return [
        prose(`Un asset specifico di «${problem.subName}» (${classLabel(problem.assetClass)}) è fuori dall'intervallo `),
        figure('0–100%'),
        prose('.'),
      ];
    case 'specific-name-duplicate':
      return [
        prose(`Due asset specifici di «${problem.subName}» (${classLabel(problem.assetClass)}) si chiamano «${problem.name}».`),
      ];
    case 'instrument-invalid':
      return [prose(INSTRUMENT_CODE_INVALID)];
    case 'instrument-duplicate': {
      const { assetClass, subName, assetName } = problem.first;
      const where = assetName
        ? `«${assetName}» (${classLabel(assetClass)} › ${subName})`
        : subName
          ? `«${subName}» (${classLabel(assetClass)})`
          : classLabel(assetClass);
      return [prose(`${problem.code} è già su ${where}: un codice sta su una sola riga dei target.`)];
    }
    case 'specific-total':
      return [
        prose(`Gli asset specifici di «${problem.subName}» (${classLabel(problem.assetClass)}) sommano `),
        figure(pctTrim(problem.total)),
        prose(' invece del '),
        figure('100%'),
        prose('.'),
      ];
  }
}

export interface ClassTargetsInput {
  classCount: number;
  withSubcategories: number;
  /** The first broken rule of the tree, or null — it replaces the inventory line while it lasts. */
  problem: TargetProblem | null;
}

/** Target per classe — the inventory line over the editable list, or the one thing blocking «Salva». */
export function describeClassTargets({ classCount, withSubcategories, problem }: ClassTargetsInput): Narrative {
  if (problem) {
    return [...describeTargetProblem(problem), prose(' «Salva» ti porta lì e non scrive nulla finché non è corretto.')];
  }
  const segments: Narrative = [figure(String(classCount)), prose(' classi, ')];
  if (withSubcategories === 0) {
    segments.push(prose('nessuna con sottocategorie'));
  } else {
    segments.push(figure(String(withSubcategories)), prose(' con sottocategorie'));
  }
  segments.push(prose('; un totale sopra il '), figure('100%'), prose(' è la leva target.'));
  return segments;
}

export const OBJECTIVE_PRIORITY_LABELS: Record<ObjectivePriority, string> = {
  essential: 'essenziale',
  high: 'alta',
  medium: 'media',
  low: 'bassa',
};

export interface IdealAllocationFactorInput {
  /** Italian asset-class label (ASSET_CLASS_LABELS), already resolved by the caller. */
  classLabel: string;
  priority: ObjectivePriority;
}

export interface IdealAllocationInput {
  enabled: boolean;
  classPriority: ObjectivePriority;
  leveragePriority: ObjectivePriority | 'off';
  /** deriveTargetLeverageRatio(targets), the leva target the leverage objective aims at. */
  targetLeverageRatio: number;
  factorObjectives: IdealAllocationFactorInput[];
}

/**
 * The ONE translation of a saved `IdealAllocationSettings` into the words the readings print: class
 * labels from `ASSET_CLASS_LABELS`. Every surface that reads the criteria calls it (among them
 * Impostazioni, the criteria tile, the PAC's Ottimizzato step, the model portfolio's dialog and the tab's
 * criteria count), and each would otherwise build this by hand.
 */
export function buildIdealAllocationInput(value: IdealAllocationSettings, targetLeverageRatio: number): IdealAllocationInput {
  return {
    enabled: value.enabled,
    classPriority: value.classPriority,
    leveragePriority: value.leveragePriority,
    targetLeverageRatio,
    factorObjectives: value.factorObjectives.map((f) => ({
      classLabel: ASSET_CLASS_LABELS[f.assetClass] ?? f.assetClass,
      priority: f.priority,
    })),
  };
}

// The criteria rows name what is respected, the select its priority: «Leva · Alta» read as a high leverage
// (owner, 2026-11-17).
export const IDEAL_CLASS_ROW_LABEL = 'Rispetto dei target di classe';
export const IDEAL_PRIORITY_PREFIX = 'Priorità';
export function describeLeverageRowLabel(targetLeverageRatio: number): string {
  return `Rispetto della leva ${formatNumberIt(targetLeverageRatio, 2)}×`;
}

/** «classi (priorità essenziale)», «leva 1,3× (priorità alta)», … — one entry per objective that is on. */
export function listIdealObjectives({ classPriority, leveragePriority, targetLeverageRatio, factorObjectives }: IdealAllocationInput): string[] {
  const objectiveTexts: string[] = [`classi (priorità ${OBJECTIVE_PRIORITY_LABELS[classPriority]})`];

  if (leveragePriority !== 'off') {
    objectiveTexts.push(
      `leva ${numTrim(targetLeverageRatio)}× (priorità ${OBJECTIVE_PRIORITY_LABELS[leveragePriority]})`
    );
  }

  if (factorObjectives.length > 0) {
    const factorText = factorObjectives
      .map((f) => `${f.classLabel} (priorità ${OBJECTIVE_PRIORITY_LABELS[f.priority]})`)
      .join(', ');
    objectiveTexts.push(`secondo livello di ${factorText}`);
  }

  return objectiveTexts;
}

/**
 * Allocazione ideale — which objectives the weight optimizer can
 * propose the model's weights from, and their priority. Spenta: the model's weights stay manual.
 */
export function describeIdealAllocation(input: IdealAllocationInput): Narrative {
  if (!input.enabled) {
    return [prose('Spenta: nel portafoglio modello e nel PAC i pesi si inseriscono solo a mano.')];
  }
  const objectiveTexts = listIdealObjectives(input);
  const count = objectiveTexts.length;
  return [
    prose(
      `Il portafoglio modello e il PAC possono proporre i pesi da ${count} ${count === 1 ? 'criterio' : 'criteri'}: ${objectiveTexts.join(', ')}.`
    ),
  ];
}

/**
 * Composizione ideale (Allocazione, and its dialog) — the same objectives read as the tile's own
 * answer, «com'è fatto il mio portafoglio ideale, strumento per strumento?», not as what the PAC
 * can do: the tool stands on its own, with or without a plan (owner's wording, 2026-09-25).
 * Called only with the objectives on; the tile says «spenta» with its own sentence.
 */
export function describeIdealComposition(input: IdealAllocationInput): Narrative {
  const objectiveTexts = listIdealObjectives(input);
  const whose = objectiveTexts.length === 1 ? 'il tuo criterio' : `i tuoi ${objectiveTexts.length} criteri`;
  return [prose(`Il portafoglio che rispetta meglio ${whose}, strumento per strumento: ${objectiveTexts.join(', ')}.`)];
}

/**
 * A class with a target > 0 but sub-categories still OFF cannot carry a second-level
 * objective yet; this guided hint (under the tile's "Secondo livello" row) says what to turn on,
 * one sentence per class, so the reader is not left guessing why the checkbox never appears.
 */
export function describeSecondLevelSetupHint(classLabels: string[]): string | null {
  if (classLabels.length === 0) return null;
  return (
    `Per usare un secondo livello su ${classLabels.join(', ')}, attiva le sue sottocategorie nei ` +
    `target qui sopra e assegna a ogni strumento la sua (Patrimonio → Modifica; nei compositi, ogni ` +
    `componente ha la sua).`
  );
}


// ─── Spese ────────────────────────────────────────────────────────────────────

export interface SpendingRolesSettingInput {
  enabled: boolean;
  // From summarizeCategoryClassification — the roles live on the categories, so the reading can
  // only be honest about the Flusso by saying how many of them carry one.
  classification: CategoryClassificationCounts;
  /** The categories were NOT read: their roles are unknown, never «0 classified». */
  categoriesUnread?: boolean;
}

/**
 * Ruoli 50/30/20 (Spese) — whether Analisi's Flusso can be read by role, and how far the
 * classification has got. Names what is still unclassified, because those categories land in
 * «Da classificare» on the Flusso rather than in any of the three roles.
 */
export function describeSpendingRolesSetting({ enabled, classification, categoriesUnread = false }: SpendingRolesSettingInput): Narrative {
  if (!enabled) {
    return [prose('Spenti: il flusso di Analisi si legge solo per tipo di spesa. I ruoli già assegnati restano sulle categorie.')];
  }
  if (categoriesUnread) {
    return [prose('Attivi; i ruoli delle categorie non sono stati letti.')];
  }
  const { spending, classified } = classification;
  if (spending === 0) {
    return [prose('Attivi, ma non c’è ancora nessuna categoria di spesa da classificare.')];
  }
  if (classified === spending) {
    if (spending === 1) return [prose('Attivi: l’unica categoria di spesa ha un ruolo.')];
    return [prose('Attivi: tutte le '), figure(String(spending)), prose(' categorie di spesa hanno un ruolo.')];
  }
  const missing = spending - classified;
  return [
    prose('Attivi: '),
    figure(String(classified)),
    prose(classified === 1 ? ` categoria di spesa su ${spending} ha un ruolo; ` : ` categorie di spesa su ${spending} hanno un ruolo; `),
    figure(String(missing)),
    prose(missing === 1 ? ' finisce in «Da classificare».' : ' finiscono in «Da classificare».'),
  ];
}

export interface DefaultAccountsInput {
  debitName?: string;
  creditName?: string;
  /** «Conto per gli investimenti»: the account a plan of accumulation draws from by default. */
  investmentName?: string;
}

/** Conti di default — where expenses and income land without a choice. */
/** The two defaults of the expense form, then the plan of accumulation's account when one is set (2026-11-19). */
export function describeDefaultAccounts({ debitName, creditName, investmentName }: DefaultAccountsInput): Narrative {
  const reading = describeExpenseDefaults(debitName, creditName);
  return investmentName ? [...reading, prose(` Il piano di accumulo attinge da ${investmentName}.`)] : reading;
}

function describeExpenseDefaults(debitName: string | undefined, creditName: string | undefined): Narrative {
  if (debitName && creditName) {
    if (debitName === creditName) {
      return [prose(`Spese ed entrate passano entrambe da ${debitName}.`)];
    }
    return [prose(`Le spese scalano da ${debitName}, le entrate arrivano su ${creditName}.`)];
  }
  if (debitName) {
    return [prose(`Le spese scalano da ${debitName}; nessun conto di accredito predefinito.`)];
  }
  if (creditName) {
    return [prose(`Le entrate arrivano su ${creditName}; nessun conto di prelievo predefinito.`)];
  }
  return [prose('Nessun conto predefinito: il modulo delle spese parte senza conto.')];
}

export interface TransferFeeCategoryInput {
  /** The chosen category's name; absent when none is chosen (or it no longer exists). */
  categoryName?: string;
  subCategoryName?: string;
}

/**
 * Commissioni bancarie — where the fee typed on any row lands (a transfer's alone until 2026-10-10). Without a category the
 * form's field stays off, and the sentence says so: that is what stalls without the input.
 */
export function describeTransferFeeCategory({ categoryName, subCategoryName }: TransferFeeCategoryInput): Narrative {
  if (!categoryName) {
    return [prose('Senza una categoria, il campo «Commissione» del form spesa resta spento.')];
  }
  const target = subCategoryName ? `${categoryName} › ${subCategoryName}` : categoryName;
  return [prose(`La commissione scritta su una voce diventa una spesa in ${target}, addebitata sul suo conto alla sua data; su una serie, una per ogni voce.`)];
}

/**
 * Compravendita (2026-10-21) — how many kinds of cost of a house's purchase or sale start on a saved
 * category; the others start on the category whose name answers them (`suggestCategory`).
 */
export function describeRealEstateCategoriesSetting(saved: number, total: number): Narrative {
  if (saved === 0) return [prose('Nessuna categoria predefinita: la compravendita propone ogni volta quella dal nome più simile.')];
  if (saved === total) return [prose('Ogni voce della compravendita parte dalla sua categoria predefinita.')];
  return [prose(`${saved} voci su ${total} della compravendita partono dalla loro categoria predefinita; le altre da quella dal nome più simile.`)];
}

export interface ExpenseCategoryCounts {
  income: number;
  fixed: number;
  variable: number;
  debt: number;
  withSubcategories: number;
}

/** Counts the categories by type and how many carry subcategories — the reading's numbers. */
export function summarizeExpenseCategories(
  categories: { type: ExpenseType; subCategories: unknown[] }[]
): ExpenseCategoryCounts {
  const counts: ExpenseCategoryCounts = { income: 0, fixed: 0, variable: 0, debt: 0, withSubcategories: 0 };
  for (const category of categories) {
    // The union carries types the management list does not show (transfers): count only the four.
    if (
      category.type !== 'income' &&
      category.type !== 'fixed' &&
      category.type !== 'variable' &&
      category.type !== 'debt'
    ) {
      continue;
    }
    counts[category.type] += 1;
    if (category.subCategories.length > 0) counts.withSubcategories += 1;
  }
  return counts;
}

/** Categorie — the inventory line over the management list. */
export function describeExpenseCategories(counts: ExpenseCategoryCounts): Narrative {
  const total = counts.income + counts.fixed + counts.variable + counts.debt;
  if (total === 0) {
    return [prose('Nessuna categoria: creane una per dare un nome ai movimenti.')];
  }
  const parts: Narrative[] = [];
  if (counts.income > 0) parts.push([figure(String(counts.income)), prose(' di entrate')]);
  if (counts.fixed > 0) parts.push([figure(String(counts.fixed)), prose(counts.fixed === 1 ? ' necessaria' : ' necessarie')]);
  if (counts.variable > 0)
    parts.push([figure(String(counts.variable)), prose(counts.variable === 1 ? ' non necessaria' : ' non necessarie')]);
  if (counts.debt > 0) parts.push([figure(String(counts.debt)), prose(' di debito')]);

  const segments: Narrative = [figure(String(total)), prose(total === 1 ? ' categoria: ' : ' categorie: ')];
  parts.forEach((part, index) => {
    if (index > 0) segments.push(prose(index === parts.length - 1 ? ' e ' : ', '));
    segments.push(...part);
  });
  if (counts.withSubcategories > 0) {
    segments.push(prose('; '), figure(String(counts.withSubcategories)), prose(' con sottocategorie.'));
  } else {
    segments.push(prose('.'));
  }
  return segments;
}

export type ImportReadingInput =
  | { phase: 'idle' }
  | { phase: 'preview'; fileName: string; validCount: number; skippedCount: number; newCategoriesCount: number }
  | { phase: 'done'; created: number }
  /** Refused half way, and its rows could not be taken back. */
  | { phase: 'interrupted' };

/** Import CSV — the promise, the preview's three counts, the undoable outcome. */
export function describeImport(input: ImportReadingInput): Narrative {
  if (input.phase === 'idle') {
    return [
      prose(
        'Carichi un CSV e vedi cosa verrà importato, saltato e creato prima di confermare; ogni import si annulla in un tocco.'
      ),
    ];
  }
  if (input.phase === 'preview') {
    const segments: Narrative = [prose(`Da ${input.fileName}: `)];
    segments.push(
      figure(String(input.validCount)),
      prose(input.validCount === 1 ? ' voce da importare, ' : ' voci da importare, ')
    );
    if (input.skippedCount === 0) {
      segments.push(prose('nessuna riga scartata, '));
    } else {
      segments.push(
        figure(String(input.skippedCount)),
        prose(input.skippedCount === 1 ? ' riga scartata, ' : ' righe scartate, ')
      );
    }
    if (input.newCategoriesCount === 0) {
      segments.push(prose('nessuna categoria da creare.'));
    } else {
      segments.push(
        figure(String(input.newCategoriesCount)),
        prose(input.newCategoriesCount === 1 ? ' categoria da creare.' : ' categorie da creare.')
      );
    }
    return segments;
  }
  if (input.phase === 'interrupted') {
    return [prose('Importazione interrotta: alcune transazioni sono rimaste scritte. Premi «Annulla import» prima di lasciare la pagina, poi ricarica il file.')];
  }
  if (input.created === 1) {
    return [
      prose('Importata '),
      figure('1'),
      prose(' transazione: la trovi in Cashflow e Analisi; «Annulla import» la rimuove.'),
    ];
  }
  return [
    prose('Importate '),
    figure(String(input.created)),
    prose(' transazioni: le trovi in Cashflow e Analisi; «Annulla import» le rimuove tutte insieme.'),
  ];
}

// ─── Dividendi ────────────────────────────────────────────────────────────────

export interface DividendCategoryInput {
  categoryName?: string;
  subCategoryName?: string;
  /** The default account a payment credits; an instrument's own account wins over it. */
  accountName?: string;
}

/** Entrate da dividendi — where a received dividend lands in the cashflow. */
export function describeDividendCategory({ categoryName, subCategoryName, accountName }: DividendCategoryInput): Narrative {
  if (!categoryName) {
    return [prose('Senza una categoria, gli incassi non diventano entrate nel cashflow.')];
  }
  const target = subCategoryName ? `${categoryName} › ${subCategoryName}` : categoryName;
  const landing = `Ogni incasso registrato diventa un'entrata in ${target}, senza doppioni`;
  // The account clause is dropped without an account (Narrative Honesty Rule): an instrument may
  // still carry its own, so «nessun conto si muove» would be a claim this tile cannot make.
  if (!accountName) return [prose(`${landing}.`)];
  return [prose(`${landing}; dal giorno del pagamento accredita ${accountName}, salvo un conto scelto sullo strumento.`)];
}

/** BTP Italia — the FOI is announced per coupon, from the Dividendi calendar. */
export function describeBtpItalia(): Narrative {
  return [
    prose('Le cedole indicizzate attendono il FOI del periodo: lo annunci dal calendario di Dividendi, cedola per cedola.'),
  ];
}

// ─── Condivisione e Aspetto ───────────────────────────────────────────────────

export interface SharingInput {
  memberNames: string[];
}

/** Condivisione account — who sees what, in words. */
export function describeSharing({ memberNames }: SharingInput): Narrative {
  if (memberNames.length === 0) {
    return [prose('Nessun accesso condiviso: il tuo account lo vedi solo tu.')];
  }
  if (memberNames.length === 1) {
    return [prose(`${memberNames[0]} vede e modifica tutto — spese, asset, dividendi — con le sue credenziali.`)];
  }
  return [
    prose(`${joinNames(memberNames)} vedono e modificano tutto — spese, asset, dividendi — con le loro credenziali.`),
  ];
}

export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * Modalità — next-themes is per device, and before hydration the theme is unknown: the reading
 * is dropped (null) rather than guessed, the same guard ThemePicker uses for its highlight.
 */
export function describeThemeMode(mode: ThemeMode | undefined): Narrative | null {
  if (mode === undefined) return null;
  if (mode === 'system') {
    return [prose('Il tema segue il dispositivo; la scelta vale solo su questo browser.')];
  }
  return [
    prose(
      `Tema ${mode === 'dark' ? 'scuro' : 'chiaro'} su questo dispositivo; «Sistema» segue le impostazioni del dispositivo.`
    ),
  ];
}

/** Tema colori — the active palette, synced on the account. */
export function describeColorTheme(themeName: string): Narrative {
  return [prose(`${themeName} attivo, sincronizzato su tutti i dispositivi.`)];
}

/** App — whether this device runs the installed app, or what installing it gives. */
export function describeInstallState(state: InstallState): Narrative {
  if (state === 'installed') return [prose("Stai usando l'app installata su questo dispositivo.")];
  if (state === 'installedHere') return [prose("L'app è installata su questo dispositivo: aprila dalla schermata Home, dal Dock o dal menu Start.")];
  const promise = "puoi installare l'app: si apre in una finestra sua, senza la barra del browser.";
  // `manual` is what is left when nothing was offered: that browser may not install web apps at all.
  if (state === 'manual') return [prose(`Se il browser lo permette, ${promise}`)];
  return [prose(`P${promise.slice(1)}`)];
}
