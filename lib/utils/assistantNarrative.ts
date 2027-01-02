/**
 * The Assistente page's words: the verdict that states the CONTEXT the assistant answers on
 * («Luglio è andato bene.») before any number, and the reading line under each tile of that
 * page — the period's net worth, its cashflow, what the memory holds, the conversation, the
 * compact header's description.
 *
 * Same design as the other `*Narrative.ts` modules: every function is pure and returns a
 * `Narrative` (segments flagged `mono`/`sign`) rendered by `NarrativeText`; the phrasings are
 * pinned by tests, and a sentence never claims what the data cannot support — a missing input
 * drops its clause, never a placeholder (DESIGN.md → The Narrative Honesty Rule).
 *
 * Two things this page must never confuse. A period bundle carries NO market attribution
 * (its allocation changes are purchases and prices together), so a falling period is «in
 * calo», never «il mercato ha pesato» — that clause exists only where the Panoramica's payload
 * can measure it. And the tense follows the period: a closed month «è andato», the running
 * year «finora va», the history «è cresciuto». The one case with no period at all — a free
 * question on today's numbers — reuses `buildOverviewVerdict` verbatim: the Panoramica already
 * answers «come va?» on the same payload, and a second phrasing of it would drift.
 *
 * Percentages go through chartService's it-IT formatter (comma decimals), currency through
 * `cachedFormatCurrencyEUR` (no-break space before €) — AGENTS.md → Italian Localization.
 */

import { cachedFormatCurrencyEUR, formatDate, formatEuroMinus } from '@/lib/utils/formatters';
import { formatPercentage } from '@/lib/services/chartService';
import { MONTH_NAMES } from '@/lib/constants/months';
import {
  buildOverviewVerdict,
  describeCashflow,
  resolveLivedCashflow,
  type OverviewVerdictInput,
} from '@/lib/utils/overviewNarrative';
import { monthSavingsRate } from '@/lib/utils/overviewSummary';
import { resolvePrimiPassi } from '@/lib/utils/primiPassi';
import { articleForPercent } from '@/lib/utils/patrimonioNarrative';
import { isDeficitOfIncome, meaningfulSavingsRate, readSavings, type SavingsReading } from '@/lib/utils/savingsRate';
import type { Narrative, NarrativeSegment, PageVerdictModel, VerdictTone } from '@/lib/utils/narrative';
import type { AssistantGoalEvaluationResult, AssistantMode, AssistantMonthContextBundle, AssistantRegisterSummary } from '@/types/assistant';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

// ─── Inputs ─────────────────────────────────────────────────────────────────

/** The slice of a context bundle the words depend on — the rest of the bundle is the model's. */
export type AssistantPeriodInput = Pick<AssistantMonthContextBundle, 'selector' | 'netWorth'> & {
  cashflow: Pick<AssistantMonthContextBundle['cashflow'], 'totalIncome' | 'totalDividends' | 'totalExpenses' | 'netCashFlow'>;
  dataQuality: Pick<AssistantMonthContextBundle['dataQuality'], 'hasSnapshot' | 'hasCashflowData' | 'isPartialMonth'>;
};

/** Today in the Italian calendar — a parameter, never `new Date()` inside the module. */
export interface AssistantToday {
  year: number;
  month: number;
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });
const MINUS = '−';

/** True when a formatted figure prints as a zero: the sign is decided on the TEXT (The Comma Rule). */
function isPrintedZero(text: string): boolean {
  return !/[1-9]/.test(text);
}

/** «+4180 €», «−7350 €», «0 €» — signed and coloured on the printed amount. */
function signedCurrency(value: number): NarrativeSegment {
  const unsigned = cachedFormatCurrencyEUR(Math.abs(value), true);
  if (isPrintedZero(unsigned) || value === 0) return figure(unsigned);
  const negative = value < 0;
  return { text: `${negative ? MINUS : '+'}${unsigned}`, mono: true, sign: negative ? 'negative' : 'positive' };
}

/** «+1,36%», «−2,35%» — signed and coloured on the printed figure. */
function signedPercent(value: number, decimals = 2): NarrativeSegment {
  const unsigned = formatPercentage(Math.abs(value), decimals);
  if (isPrintedZero(unsigned) || value === 0) return figure(unsigned);
  const negative = value < 0;
  return { text: `${negative ? MINUS : '+'}${unsigned}`, mono: true, sign: negative ? 'negative' : 'positive' };
}

/** An unsigned amount in the numeric face, with no colour. */
const amount = (value: number): NarrativeSegment => figure(cachedFormatCurrencyEUR(Math.abs(value), true));

/** Lower-case month name for use inside a sentence («a fine luglio»). */
function monthInSentence(month: number): string {
  return MONTH_NAMES[month - 1].toLowerCase();
}

function previousMonthIndex(month: number): number {
  return month === 1 ? 12 : month - 1;
}

/** «a maggio» but «ad agosto» — the euphonic d before a vowel. */
function withPrepositionA(monthName: string): string {
  return /^[aeiou]/i.test(monthName) ? `ad ${monthName}` : `a ${monthName}`;
}

const plural = (n: number, singular: string, pluralForm: string): string => (n === 1 ? singular : pluralForm);

// ─── Period kinds ─────────────────────────────────────────────────────────────

type PeriodKind = 'month' | 'year' | 'ytd' | 'history';

/** The `selector.month` encoding of the bundle: >0 a month, 0 a year, −1 the year to date, −2 the history. */
function periodKind(selector: AssistantPeriodInput['selector']): PeriodKind {
  if (selector.month > 0) return 'month';
  if (selector.month === 0) return 'year';
  if (selector.month === -1) return 'ytd';
  return 'history';
}

/** «luglio», or «dicembre 2025» when the month is not in the running year. */
function monthSubject(selector: AssistantPeriodInput['selector'], today: AssistantToday, capitalised: boolean): string {
  const name = capitalised ? MONTH_NAMES[selector.month - 1] : monthInSentence(selector.month);
  return selector.year === today.year ? name : `${name} ${selector.year}`;
}

// ─── Savings rate ─────────────────────────────────────────────────────────────

/**
 * What came in (income and dividends) against what went out — `readSavings` of the inflows and
 * of the spending the net cash flow implies (`totalExpenses` is signed negative).
 */
function periodSavings(cashflow: AssistantPeriodInput['cashflow']): SavingsReading {
  const inflows = cashflow.totalIncome + cashflow.totalDividends;
  return readSavings(inflows, inflows - cashflow.netCashFlow);
}

/** Spending above the inflows: a negative rate, or a deficit beyond the savings floor. */
function spentMoreThanCameIn(reading: SavingsReading): boolean {
  return reading.kind === 'deficit' || (reading.kind === 'rate' && reading.rate < 0);
}

/**
 * The share of what came in (income and dividends) that stayed: the net cash flow over the
 * inflows, in percent. Null when it is not a rate (`meaningfulSavingsRate`: no inflows, or a
 * deficit beyond the floor).
 */
export function resolveSavingsRate(cashflow: AssistantPeriodInput['cashflow']): number | null {
  const inflows = cashflow.totalIncome + cashflow.totalDividends;
  return meaningfulSavingsRate(inflows, inflows - cashflow.netCashFlow);
}

/**
 * « Hai messo da parte il 31% delle entrate.» / « Hai speso più di quanto è entrato.» — or nothing.
 * A deficit beyond the floor reads as words, as any deficit: this clause never prints a negative
 * percentage.
 */
function savingsClause(reading: SavingsReading): Narrative {
  if (isDeficitOfIncome(reading)) return [prose(' Le entrate sono sotto zero.')];
  if (spentMoreThanCameIn(reading)) return [prose(' Hai speso più di quanto è entrato.')];
  if (reading.kind !== 'rate') return [];
  // The article follows the figure as printed (The Comma Rule): «il 31%», «l'81%».
  return [prose(` Hai messo da parte ${articleForPercent(Math.round(reading.rate), 0)}`), figure(`${Math.round(reading.rate)}%`), prose(' delle entrate.')];
}

/** «entrate 3900 €, uscite 2690 €: hai messo da parte il 31%.» — the cashflow-only sentence body. */
function cashflowOnlyClause(cashflow: AssistantPeriodInput['cashflow']): Narrative {
  const reading = periodSavings(cashflow);
  const inflows = cashflow.totalIncome + cashflow.totalDividends;
  if (reading.kind === 'none' || reading.kind === 'no-income') return [prose('uscite '), amount(cashflow.totalExpenses), prose('.')];
  const clause: Narrative = [prose('entrate '), figure(formatEuroMinus(inflows)), prose(', uscite '), amount(cashflow.totalExpenses)];
  if (isDeficitOfIncome(reading)) clause.push(prose('.'));
  else if (reading.kind === 'deficit' || reading.rate < 0) clause.push(prose(': hai speso più di quanto è entrato.'));
  else clause.push(prose(`: hai messo da parte ${articleForPercent(Math.round(reading.rate), 0)}`), figure(`${Math.round(reading.rate)}%`), prose('.'));
  return clause;
}

// ─── The verdict on a period ─────────────────────────────────────────────────

/** Tone of a measured change: a fall is a fall, growth with spending over income is a warning. */
function resolveTone(delta: number, reading: SavingsReading): VerdictTone {
  if (delta < 0) return 'negative';
  return spentMoreThanCameIn(reading) ? 'warning' : 'positive';
}

/** The headline for each period kind and tone; `subject` is «Luglio» / «Dicembre 2025» / the year. */
function resolveHeadline(kind: PeriodKind, tone: VerdictTone, subject: string, partial: boolean, reading: SavingsReading): string {
  const [exceeded, exceed] = isDeficitOfIncome(reading)
    ? ['le entrate sono state sotto zero', 'le entrate sono sotto zero']
    : ['le spese hanno superato le entrate', 'le spese superano le entrate'];
  if (kind === 'month') {
    if (tone === 'negative') return `${subject} è andato in calo.`;
    if (tone === 'warning') return `${subject} è cresciuto, ma ${exceeded}.`;
    return `${subject} è andato bene.`;
  }
  if (kind === 'history') {
    if (tone === 'negative') return `Dal ${subject} il patrimonio è diminuito.`;
    if (tone === 'warning') return `Dal ${subject} il patrimonio cresce, ma ${exceed}.`;
    return `Dal ${subject} il patrimonio è cresciuto.`;
  }
  // A closed year is read in the past; the running year and the year to date in the present.
  if (kind === 'year' && !partial) {
    if (tone === 'negative') return `Il ${subject} è stato un anno in calo.`;
    if (tone === 'warning') return `Il ${subject} è cresciuto, ma ${exceeded}.`;
    return `Il ${subject} è stato un anno in crescita.`;
  }
  if (tone === 'negative') return `Il ${subject} finora è in calo.`;
  if (tone === 'warning') return `Il ${subject} cresce, ma ${exceed}.`;
  return `Il ${subject} finora va bene.`;
}

/** «Nessun dato per febbraio 2023.» — the period, named the way the picker names it. */
function noDataHeadline(kind: PeriodKind, selector: AssistantPeriodInput['selector']): string {
  if (kind === 'month') return `Nessun dato per ${monthInSentence(selector.month)} ${selector.year}.`;
  if (kind === 'year') return `Nessun dato per il ${selector.year}.`;
  if (kind === 'ytd') return 'Nessun dato da inizio anno.';
  return 'Nessun dato nello storico.';
}

/**
 * The verdict on a period bundle: headline, tone and the sentence under it, assembled clause
 * by clause so that a missing input drops its clause — no snapshot at the end of the period →
 * the cashflow alone; no baseline → the value alone; no inflows → no savings clause.
 */
export function buildAssistantPeriodVerdict(input: AssistantPeriodInput, today: AssistantToday): PageVerdictModel {
  const { selector, netWorth, cashflow, dataQuality } = input;
  const kind = periodKind(selector);
  const savings = periodSavings(cashflow);

  if (!dataQuality.hasSnapshot && !dataQuality.hasCashflowData) {
    return {
      headline: noDataHeadline(kind, selector),
      tone: 'neutral',
      sentence: [prose('Scegli un altro periodo, oppure fai una domanda libera.')],
    };
  }

  // No snapshot closes the period: the numbers the assistant has are the cashflow's.
  if (netWorth.end === null) {
    if (kind === 'month' && dataQuality.isPartialMonth) {
      return {
        headline: `${MONTH_NAMES[selector.month - 1]} è ancora in corso.`,
        tone: 'neutral',
        sentence: [prose('Nessuna rilevazione di fine mese ancora; finora '), ...cashflowOnlyClause(cashflow)],
      };
    }
    const headline =
      kind === 'month'
        ? `Di ${monthSubject(selector, today, false)} conosco solo il cashflow.`
        : kind === 'year'
          ? `Del ${selector.year} conosco solo il cashflow.`
          : kind === 'ytd'
            ? 'Da inizio anno conosco solo il cashflow.'
            : 'Dello storico conosco solo il cashflow.';
    const where = kind === 'month' ? ` a fine ${monthSubject(selector, today, false)}` : kind === 'year' ? ` a fine ${selector.year}` : '';
    return {
      headline,
      tone: 'neutral',
      sentence: [prose(`Nessuna rilevazione del patrimonio${where}; `), ...cashflowOnlyClause(cashflow)],
    };
  }

  const partial = dataQuality.isPartialMonth;
  const running = kind === 'ytd' || (kind === 'year' && partial);

  // The value alone: there is no earlier snapshot to measure the change against.
  if (netWorth.delta === null) {
    if (kind === 'month') {
      const monthName = monthSubject(selector, today, false);
      return {
        headline: `Il tuo patrimonio ${withPrepositionA(monthName)}.`,
        tone: 'neutral',
        sentence: [
          prose(`A fine ${monthName} il patrimonio valeva `),
          amount(netWorth.end),
          prose('; nessun mese precedente con cui misurare la variazione.'),
          ...savingsClause(savings),
        ],
      };
    }
    const headline = kind === 'history' ? `Il tuo patrimonio dal ${selector.year}.` : `Il tuo patrimonio nel ${selector.year}.`;
    const missing = kind === 'history' ? 'nessuna rilevazione precedente nel periodo' : running ? 'nessuna rilevazione a inizio anno' : "nessuna rilevazione dell'anno prima";
    return {
      headline,
      tone: 'neutral',
      sentence: [
        prose(running || kind === 'history' ? 'Il patrimonio vale ' : `A fine ${selector.year} il patrimonio valeva `),
        amount(netWorth.end),
        prose(`; ${missing} con cui misurare la variazione.`),
        ...savingsClause(savings),
      ],
    };
  }

  const tone = resolveTone(netWorth.delta, savings);
  const subject = kind === 'month' ? monthSubject(selector, today, true) : String(selector.year);
  const headline = resolveHeadline(kind, tone, subject, partial, savings);
  const change: Narrative = [prose(': '), signedCurrency(netWorth.delta), prose(' ('), netWorth.deltaPct === null ? prose('—') : signedPercent(netWorth.deltaPct), prose(')')];

  let sentence: Narrative;
  if (kind === 'month') {
    sentence = [
      prose(`A fine ${monthSubject(selector, today, false)} il patrimonio valeva `),
      amount(netWorth.end),
      ...change,
      prose(` su ${monthInSentence(previousMonthIndex(selector.month))}.`),
    ];
  } else if (kind === 'year' && !partial) {
    sentence = [prose(`A fine ${selector.year} il patrimonio valeva `), amount(netWorth.end), ...change, prose(" sull'anno.")];
  } else {
    const opening = kind === 'history' ? `Dal ${selector.year} a oggi il patrimonio è passato da ` : 'Da inizio anno il patrimonio è passato da ';
    sentence =
      netWorth.start !== null
        ? [prose(opening), amount(netWorth.start), prose(' a '), amount(netWorth.end), ...change, prose('.')]
        : [prose('Il patrimonio vale '), amount(netWorth.end), ...change, prose('.')];
  }

  return { headline, tone, sentence: [...sentence, ...savingsClause(savings)] };
}

/**
 * The Panoramica's verdict input from its payload, for the free question with no period: the
 * same fields the Panoramica page assembles, with the savings rate as that page computes it —
 * the cashflow ALREADY happened (`resolveLivedCashflow`), the whole month on a payload older than
 * source version 19, null without income.
 */
export function toNoContextVerdictInput(overview: DashboardOverviewPayload, month: number, yearWords: string): OverviewVerdictInput {
  const cashflow = resolveLivedCashflow(overview.expenseStats);
  const savingsRate = cashflow ? cashflow.savingsRate : monthSavingsRate(overview.expenseStats);
  return {
    month,
    totalValue: overview.metrics.totalValue,
    monthlyVariation: overview.variations.monthly,
    yearlyVariation: overview.variations.yearly,
    yearWords,
    isNewATH: overview.ath?.isNewATH ?? false,
    savingsRate,
    cashflow,
    marketEffect: overview.marketEffect ?? null,
    monthFlows: overview.monthFlows ?? null,
    topMover: overview.topMovers?.[0] ?? null,
    sales: overview.monthSales ?? null,
    nothingRecorded: resolvePrimiPassi(overview.flags)?.nothingRecorded ?? false,
  };
}

/**
 * The verdict of a free question with no period attached: the Panoramica's own verdict on the
 * live payload, reused verbatim — the assistant reasons on today's numbers, and «come va?» has
 * one answer per account. Without the payload the page says what it is answering on instead.
 */
export function buildNoContextVerdict(overview: OverviewVerdictInput | null): PageVerdictModel {
  if (overview) return buildOverviewVerdict(overview);
  return {
    headline: 'Una domanda libera, senza un periodo.',
    tone: 'neutral',
    sentence: [prose("L'assistente risponde sui dati di oggi; nomina un periodo nella domanda per ragionare sui suoi numeri.")],
  };
}

/**
 * The verdict of the Registra mode (2026-11): not a judgement on a period — there is none — but
 * what the assistant knows to propose a row with. Computed by code from the summary (the browser's
 * before the first message, the server's after it, with the rows it read), so it is never the
 * skeleton and never wears the AI accent. Without a summary yet it says what the mode does.
 */
export function buildRegisterVerdict(summary: AssistantRegisterSummary | null): PageVerdictModel {
  const headline = 'Registra un movimento.';
  if (!summary) {
    return {
      headline,
      tone: 'neutral',
      sentence: [prose('Scrivila come la diresti: te la propongo come riga e la scrivi tu con Conferma.')],
    };
  }

  const categories = summary.categories === 0
    ? [prose('nessuna categoria')]
    : [figure(String(summary.categories)), prose(plural(summary.categories, ' categoria', ' categorie'))];
  const accounts = summary.accounts.length === 0
    ? [prose('nessun conto')]
    : [figure(String(summary.accounts.length)), prose(plural(summary.accounts.length, ' conto', ' conti'))];
  const rows = summary.recent && summary.recent.rows > 0
    ? summary.recent.rows === 1
      ? [prose("l'ultima riga")]
      : [prose('le ultime '), figure(String(summary.recent.rows)), prose(' righe')]
    : null;

  return {
    headline,
    tone: 'neutral',
    sentence: [
      prose('Conosco '),
      ...categories,
      prose(rows ? ', ' : ' e '),
      ...accounts,
      ...(rows ? [prose(' e '), ...rows] : []),
      prose(": scrivi la spesa o l'entrata come la diresti."),
    ],
  };
}

/** The facts of the «Cosa conosce l'Assistente» tile under the accounts, one line each. */
export function describeRegisterFacts(summary: AssistantRegisterSummary): string[] {
  const facts = [
    summary.categories === 0
      ? 'nessuna categoria configurata'
      : `${summary.categories} ${plural(summary.categories, 'categoria', 'categorie')}`,
    `centri di costo ${summary.costCentersEnabled ? 'attivi' : 'non attivi'}`,
    `Divisione ${summary.membersEnabled ? 'attiva' : 'non attiva'}`,
  ];
  if (summary.recent) {
    const cut = summary.recent.cut > 0 ? ` (${summary.recent.cut} ${plural(summary.recent.cut, 'più vecchia omessa', 'più vecchie omesse')})` : '';
    facts.push(
      summary.recent.rows === 0
        ? 'nessuna riga negli ultimi dodici mesi'
        : `${plural(summary.recent.rows, 'ultima', 'ultime')} ${summary.recent.rows} ${plural(summary.recent.rows, 'riga letta', 'righe lette')}${cut}`,
    );
  }
  return facts;
}

/** The reading of the same tile: what the list under it is for. */
export function describeRegisterContext(summary: AssistantRegisterSummary | null): Narrative {
  if (!summary) return [prose('Sto leggendo conti e categorie.')];
  if (summary.accounts.length === 0) {
    return [prose('Nessun conto configurato: una riga registrata da qui non muove alcun saldo.')];
  }
  return [prose('I conti che una riga può muovere, con il saldo di oggi; il predefinito è quello usato se non ne nomini uno.')];
}

// ─── Tile readings ────────────────────────────────────────────────────────────

/**
 * «Da 308.270 € a 312.450 € tra fine giugno e fine luglio.» — the journey the hero figure does
 * not state (the start), on the window of the period. Absent without a closing snapshot.
 */
export function describePeriodNetWorth(input: AssistantPeriodInput, today: AssistantToday): Narrative | null {
  const { selector, netWorth, dataQuality } = input;
  if (netWorth.end === null) return null;
  const kind = periodKind(selector);
  const running = kind === 'ytd' || (kind === 'year' && dataQuality.isPartialMonth);

  if (netWorth.start === null) {
    if (kind === 'month') {
      return [amount(netWorth.end), prose(` a fine ${monthSubject(selector, today, false)}; nessuna rilevazione del mese prima.`)];
    }
    if (kind === 'history') return [amount(netWorth.end), prose(' oggi; nessuna rilevazione precedente nel periodo.')];
    if (running) return [amount(netWorth.end), prose(' oggi; nessuna rilevazione a inizio anno.')];
    return [amount(netWorth.end), prose(` a fine ${selector.year}; nessuna rilevazione dell'anno prima.`)];
  }

  const window =
    kind === 'month'
      ? ` tra fine ${monthInSentence(previousMonthIndex(selector.month))} e fine ${monthSubject(selector, today, false)}.`
      : kind === 'history'
        ? ` dal ${selector.year} a oggi.`
        : running
          ? ' da inizio anno.'
          : ` nel corso del ${selector.year}.`;
  return [prose('Da '), amount(netWorth.start), prose(' a '), amount(netWorth.end), prose(window)];
}

/** «Vale 312.450 € a prezzi correnti, 16 asset in portafoglio.» — the basis of today's figure. */
export function describeNetWorthToday(totalValue: number | null, assetCount: number): Narrative | null {
  if (totalValue === null) return null;
  const tail =
    assetCount > 0
      ? [prose(' a prezzi correnti, '), figure(String(assetCount)), prose(` asset in portafoglio.`)]
      : [prose(' a prezzi correnti; nessun asset in portafoglio.')];
  return [prose('Vale '), amount(totalValue), ...tail];
}

/**
 * The Cashflow tile's reading — the Panoramica's `describeCashflow` on the period's savings rate
 * (no month-over-month delta: the bundle carries one period), with the no-income case said
 * instead of dropped, since the tile still shows the spending.
 */
export function describeAssistantCashflow(cashflow: AssistantPeriodInput['cashflow']): Narrative | null {
  const reading = periodSavings(cashflow);
  if (reading.kind === 'none' || reading.kind === 'no-income') {
    if (cashflow.totalExpenses === 0) return [prose('Nessun movimento registrato.')];
    return [prose('Nessuna entrata registrata; uscite '), amount(cashflow.totalExpenses), prose('.')];
  }
  return describeCashflow(reading, 0, 1);
}

/** «3 obiettivi attivi, 1 raggiunto; 3 altri fatti guidano le risposte.» */
export function describeMemory(counts: { activeGoals: number; reachedGoals: number; otherFacts: number; failed?: boolean; loading?: boolean }): Narrative {
  const { activeGoals, reachedGoals, otherFacts, failed, loading } = counts;
  if (loading) return [prose('Sto leggendo la memoria.')];
  // A read that failed is not an empty memory (The Absence-Has-Three-Names Rule).
  if (failed) return [prose('Non riesco a leggere la memoria.')];
  if (activeGoals === 0 && otherFacts === 0) {
    return [prose("Nessun fatto in memoria: l'assistente impara dagli obiettivi e dalle preferenze che dichiari.")];
  }
  const narrative: Narrative = [];
  if (activeGoals > 0) {
    narrative.push(figure(String(activeGoals)), prose(plural(activeGoals, ' obiettivo attivo', ' obiettivi attivi')));
    if (reachedGoals > 0) narrative.push(prose(', '), figure(String(reachedGoals)), prose(plural(reachedGoals, ' raggiunto', ' raggiunti')));
  } else {
    narrative.push(prose('Nessun obiettivo'));
  }
  if (otherFacts > 0) {
    const noun = activeGoals > 0 ? plural(otherFacts, ' altro fatto guida', ' altri fatti guidano') : plural(otherFacts, ' fatto guida', ' fatti guidano');
    narrative.push(prose('; '), figure(String(otherFacts)), prose(`${noun} le risposte.`));
  } else {
    narrative.push(prose('.'));
  }
  return narrative;
}

export interface GoalProgressReading {
  kind: 'reached' | 'progress' | 'untracked';
  text: string;
}

/**
 * How a goal stands at its last check: «Raggiunto», «14.300 € / 20.000 €» in the goal's own
 * unit (a null metric is an absence, not a zero), or «Non tracciato» for a goal with no
 * structure — a legitimate state the row states out loud.
 */
export function describeGoalProgress(
  evaluation: Pick<AssistantGoalEvaluationResult, 'matched' | 'metricValue' | 'targetValue' | 'unit'> | undefined,
): GoalProgressReading {
  if (!evaluation) return { kind: 'untracked', text: 'Non tracciato' };
  if (evaluation.matched) return { kind: 'reached', text: 'Raggiunto' };
  const fmt = (value: number) => (evaluation.unit === 'percent' ? formatPercentage(value, 1) : cachedFormatCurrencyEUR(value, true));
  const current = evaluation.metricValue === null ? '—' : fmt(evaluation.metricValue);
  return { kind: 'progress', text: `${current} / ${fmt(evaluation.targetValue)}` };
}

/** «1 obiettivo su 2 tracciati è raggiunto; l'ultima verifica è del 27/08/2026.» */
export function describeGoalsTile(counts: { tracked: number; reached: number; lastEvaluationAt: Date | null }): Narrative {
  const { tracked, reached, lastEvaluationAt } = counts;
  if (tracked === 0) return [prose('Nessun obiettivo tracciabile automaticamente.')];
  const trackedNoun = plural(tracked, ' tracciato', ' tracciati');
  const narrative: Narrative =
    reached === 0
      ? [prose(`Nessuno ${tracked === 1 ? "dell'obiettivo tracciato" : `dei ${tracked} obiettivi tracciati`} è raggiunto`)]
      : [
          figure(String(reached)),
          prose(`${plural(reached, ' obiettivo', ' obiettivi')} su `),
          figure(String(tracked)),
          prose(`${trackedNoun} ${plural(reached, 'è raggiunto', 'sono raggiunti')}`),
        ];
  if (lastEvaluationAt) narrative.push(prose("; l'ultima verifica è del "), figure(formatDate(lastEvaluationAt)), prose('.'));
  else narrative.push(prose('.'));
  return narrative;
}

/** «3 fatti che ogni risposta tiene presenti: 1 sul rischio, 2 preferenze.» */
export function describeFactsTile(counts: { risk: number; preference: number; fact: number }): Narrative | null {
  const total = counts.risk + counts.preference + counts.fact;
  if (total === 0) return null;
  const parts: Narrative[] = [];
  if (counts.risk > 0) parts.push([figure(String(counts.risk)), prose(' sul rischio')]);
  if (counts.preference > 0) parts.push([figure(String(counts.preference)), prose(plural(counts.preference, ' preferenza', ' preferenze'))]);
  if (counts.fact > 0) parts.push([figure(String(counts.fact)), prose(plural(counts.fact, ' fatto utile', ' fatti utili'))]);
  const narrative: Narrative = [
    figure(String(total)),
    prose(plural(total, ' fatto che ogni risposta tiene presente: ', ' fatti che ogni risposta tiene presenti: ')),
  ];
  parts.forEach((part, i) => {
    if (i > 0) narrative.push(prose(', '));
    narrative.push(...part);
  });
  narrative.push(prose('.'));
  return narrative;
}

/** «di luglio 2026», «del 2025», «da inizio anno», «dello storico» — the period inside a sentence. */
export function formatPeriodInSentence(selector: AssistantPeriodInput['selector']): string {
  const kind = periodKind(selector);
  if (kind === 'month') return `di ${monthInSentence(selector.month)} ${selector.year}`;
  if (kind === 'year') return `del ${selector.year}`;
  if (kind === 'ytd') return 'da inizio anno';
  return 'dello storico';
}

/**
 * The Conversazione tile's reading: the chat's question while the thread is empty, then the
 * count of messages and what the answer rests on (the period's numbers, a web search).
 */
export function describeConversation(input: {
  messageCount: number;
  /** The question of the empty chat (`EMPTY_CHAT_QUESTION`, lib/utils/assistantChatNarrative.ts). */
  question: string;
  /** The period the answer's numbers come from, with its preposition (`formatPeriodInSentence`); null for a free question. */
  periodLabel: string | null;
  webSearchUsed: boolean;
  /** The mode the conversation is shown in (its last answer's): a registration's two sentences say what happens to a row. */
  mode?: AssistantMode;
}): Narrative {
  const { messageCount, question, periodLabel, webSearchUsed, mode } = input;
  if (mode === 'register') {
    if (messageCount === 0) return [prose(`${question} Scrivi qui sotto la spesa o l'entrata.`)];
    return [
      figure(String(messageCount)),
      prose(plural(messageCount, ' messaggio; ', ' messaggi; ')),
      prose('le righe proposte si scrivono solo su Conferma.'),
    ];
  }
  if (mode === 'budget_review' && messageCount > 0) {
    return [figure(String(messageCount)), prose(plural(messageCount, ' messaggio; ', ' messaggi; ')), prose("la revisione usa le spese dell'anno chiuso.")];
  }

  if (messageCount === 0) return [prose(`${question} Scegli un suggerimento o scrivi qui sotto.`)];
  const narrative: Narrative = [figure(String(messageCount)), prose(plural(messageCount, ' messaggio; ', ' messaggi; '))];
  if (periodLabel) {
    narrative.push(prose(`la risposta usa i numeri ${periodLabel}${webSearchUsed ? ' e una ricerca web' : ''}.`));
  } else {
    narrative.push(prose(`una domanda libera, senza un periodo collegato${webSearchUsed ? ', con una ricerca web' : ''}.`));
  }
  return narrative;
}

/**
 * The reading of the Conversazioni modal: how many threads are saved and what pressing one does.
 * While the list is still loading the count is unknown, so the sentence claims none. With a page
 * still unread (`hasMore`) the count is of the most RECENT ones, and the sentence says
 * where the others are — a count that stopped at 50 in silence would hide the 51st.
 */
export function describeThreadsReading(input: { count: number; loading: boolean; hasMore?: boolean; failed?: boolean }): Narrative {
  if (input.loading) return [prose('Sto leggendo le conversazioni salvate.')];
  if (input.failed) return [prose('Non riesco a leggere le conversazioni salvate: chiudi e riapri per riprovare.')];
  if (input.hasMore) {
    return [
      prose('Le '),
      figure(String(input.count)),
      prose(' conversazioni più recenti: premine una per riprenderla; «Mostra altre» legge le precedenti.'),
    ];
  }
  if (input.count === 0) return [prose('Nessuna conversazione salvata: il primo messaggio ne apre una.')];
  if (input.count === 1) return [figure('1'), prose(' conversazione salvata: premila per riprenderla da dove era rimasta.')];
  return [figure(String(input.count)), prose(' conversazioni salvate: premine una per riprenderla da dove era rimasta.')];
}

/**
 * What the second press of an armed thread delete loses — printed in the row beside a compact
 * «Conferma». The messages go with the thread (`deleteAssistantThread` empties the subcollection
 * first); the memory does not, because a fact the assistant learned lives in its own document.
 */
export const THREAD_DELETE_CONSEQUENCE = 'Eliminando, la conversazione e i suoi messaggi spariscono; la memoria resta.';

/**
 * «6 conversazioni · 3 obiettivi e 3 fatti in memoria» — the compact header's description. With a
 * page of threads still unread (`moreThreads`) the count is a floor: «Più di 50 conversazioni».
 */
export function describeAssistantHeader(counts: {
  threads: number;
  moreThreads?: boolean;
  goals: number;
  facts: number;
  threadsFailed?: boolean;
  memoryFailed?: boolean;
  memoryLoading?: boolean;
  threadsLoading?: boolean;
}): string {
  const { threads, moreThreads, goals, facts, threadsFailed, memoryFailed, memoryLoading, threadsLoading } = counts;
  const conversations = threadsLoading
    ? 'Sto leggendo le conversazioni'
    : threadsFailed
    ? 'Conversazioni non lette'
    : moreThreads
    ? `Più di ${threads} conversazioni`
    : threads === 0
      ? 'Nessuna conversazione'
      : `${threads} ${plural(threads, 'conversazione', 'conversazioni')}`;
  // Still reading: the memory is not claimed empty, it is left out.
  if (memoryLoading) return conversations;
  if (memoryFailed) return `${conversations} · memoria non letta`;
  if (goals === 0 && facts === 0) return `${conversations} · memoria vuota`;
  const memory: string[] = [];
  if (goals > 0) memory.push(`${goals} ${plural(goals, 'obiettivo', 'obiettivi')}`);
  if (facts > 0) memory.push(`${facts} ${plural(facts, 'fatto', 'fatti')}`);
  return `${conversations} · ${memory.join(' e ')} in memoria`;
}
