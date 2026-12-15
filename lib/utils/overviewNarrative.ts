/**
 * The Panoramica's narrative layer: the verdict headline that answers "come va?" before any
 * number, the sentence under it, and the one-line reading under each tile.
 *
 * Design: every function is pure and returns a `Narrative` (a list of segments) rather than a
 * string, so the component can set figures in Geist Mono and colour them by sign while the
 * prose stays prose — the same split `PerformanceHero` makes between verdict and detail. The
 * words are chosen by rules, never free-form, and each rule is pinned by a test: the sentence
 * is what the user reads FIRST, so it must never claim something the data cannot support
 * (a month that fell while the market gained is not "the market's fault").
 *
 * Percentages go through chartService's it-IT formatter (comma decimals) like every other
 * pure module that feeds a screen — see AGENTS.md → Italian Localization.
 */

import { cachedFormatCurrencyEUR, formatEuroMinus } from '@/lib/utils/formatters';
import { readSavings, type SavingsReading } from '@/lib/utils/savingsRate';
import { projectMonthEndWithScheduled } from '@/lib/utils/spendingProjection';
import { formatPercentage } from '@/lib/services/chartService';
import { MONTH_NAMES } from '@/lib/constants/months';
import { articleForPercent, atThePercent } from '@/lib/utils/patrimonioNarrative';
import { PENSION_BAND_KEY } from '@/lib/utils/historyComposition';
import { isPrintedZero } from '@/lib/utils/verdictStrip';
import { resolveDeclineCause, resolveTaxedGrowth, type PeriodSalesSummary } from '@/lib/utils/periodSales';
import {
  declineHeadlineTail,
  describeMonthSplit,
  describePurchases,
  describeSales,
  taxedGrowthHeadline,
  saleCarriesMonthSplit,
} from '@/lib/utils/salesNarrative';

import type { Narrative, NarrativeSegment, VerdictTone } from '@/lib/utils/narrative';
import type { MonthFlows } from '@/lib/utils/marketEffect';
import type { CategoryRanking } from '@/lib/utils/tracciamentoSummary';
import type { DashboardOverviewCategoryAmount, DashboardOverviewExpenseStats } from '@/types/dashboardOverview';

// The segment shape and its plain-text rendering live in `narrative.ts` so every page's
// narrative module shares them; re-exported here for the Panoramica's existing importers.
export type { Narrative, VerdictTone } from '@/lib/utils/narrative';
export { narrativeToText } from '@/lib/utils/narrative';

export interface OverviewVerdictInput {
  /** Current calendar month, 1-12. */
  month: number;
  totalValue: number;
  monthlyVariation: { value: number; percentage: number } | null;
  yearlyVariation: { value: number; percentage: number } | null;
  isNewATH: boolean;
  /**
   * Current-month savings rate in percent; null when it is not a rate (`readSavings`: no income,
   * or a deficit larger than the income). The Panoramica passes the rate of what has ALREADY
   * happened (`resolveLivedCashflow`), the base of «risparmiati» and of Tracciamento's verdict.
   */
  savingsRate: number | null;
  /**
   * The month's cashflow already happened and the part still in the calendar; null or absent when
   * not known (no expense stats, or a payload older than source version 19). With it the savings
   * clause says «finora» and names the calendar, and the month's split names the savings.
   */
  cashflow?: LivedCashflow | null;
  /** Portfolio-wide market effect this month; null when not attributable. */
  marketEffect: number | null;
  /** The pension contributions and the debts repaid this month, named in the split; absent on an older payload. */
  monthFlows?: MonthFlows | null;
  /** The asset class whose market price moved the most; null when none. */
  topMover: { assetClass: string; delta: number } | null;
  /**
   * The month's sells from the trade ledger, with the estimated tax withheld on them; null when
   * nothing was sold, absent on a payload computed before the field existed.
   */
  sales?: PeriodSalesSummary | null;
  /**
   * The account holds no asset document (`resolvePrimiPassi(...).nothingRecorded`): the verdict says so
   * instead of «Il patrimonio vale 0,00 €». Absent or false keeps the sentence — an instrument created and
   * never bought is a measured zero, and an unknown is never an empty account.
   */
  nothingRecorded?: boolean;
}

/** The month's cashflow up to today, and what the calendar still holds after it. */
export interface LivedCashflow {
  /** Income − expenses dated up to today. */
  savings: number;
  /** `savings` over the income received so far, in percent; null when `reading` is not a rate. */
  savingsRate: number | null;
  scheduledExpenses: number;
  scheduledIncome: number;
  /** What can be said about the lived part (`readSavings` of the income and spending up to today). */
  reading: SavingsReading;
  /** The same reading of the WHOLE month, calendar included: how the month closes. */
  monthReading: SavingsReading;
}

/**
 * The payload's month totals minus their scheduled slice — the same subtraction Tracciamento's
 * `settleTotals` makes, so the Panoramica's «Hai messo da parte il 40% delle entrate finora» and
 * Tracciamento's verdict judge the same days (the old rate included rows dated after today: a
 * fraction of the rate already saved, mid-month on a lived account). Null when the payload
 * predates `incomeScheduled` (source version 19): a rate on half a subtraction would be wrong.
 */
export function resolveLivedCashflow(stats: DashboardOverviewExpenseStats | null | undefined): LivedCashflow | null {
  const current = stats?.currentMonth;
  if (!current || current.incomeScheduled === undefined) return null;
  const scheduledExpenses = current.expensesScheduled ?? 0;
  const scheduledIncome = current.incomeScheduled;
  const income = current.income - scheduledIncome;
  const spending = current.expenses - scheduledExpenses;
  const reading = readSavings(income, spending);
  return {
    savings: income - spending,
    savingsRate: reading.kind === 'rate' ? reading.rate : null,
    scheduledExpenses,
    scheduledIncome,
    reading,
    monthReading: readSavings(current.income, current.expenses),
  };
}

/**
 * The Panoramica's verdict: a `PageVerdictModel` (lib/utils/narrative.ts). `leadLength` and
 * `restLabel` are read only where a phone cuts it (`PageVerdict` with a `restCollapse`); the
 * Assistente renders the same object whole.
 */
export interface OverviewVerdict {
  headline: string;
  tone: VerdictTone;
  sentence: Narrative;
  /**
   * Where a phone cuts the sentence (since 2026-10-11; The Binding-Clause Rule, doc/guide/panoramica.md
   * § Composizione mobile): `0` — title only, the strip restates the first sentence — or, when the
   * headline names the tax on a sale, the end of the sale clause, so the tax stays on the first
   * screen. Absent when nothing would be left behind «Il perché».
   */
  leadLength?: number;
  /** What «Il perché» opens: «il patrimonio, il risparmio e il mercato del mese» (`overviewRestLabel`). */
  restLabel?: string;
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });

/**
 * A signed figure, or a bare one when it prints as zero: «0,00 €» and «0,00%» take no sign and no
 * colour whatever the sign of the raw value (−0,004 is a zero as printed; `isPrintedZero`, the
 * strip's rule — the printed-zero rule, AGENTS.md § Layout and Color Tokens, since 2026-10-11, at 1440 too).
 */
function signed(value: number, unsigned: string): NarrativeSegment {
  if (isPrintedZero(unsigned)) return { text: unsigned, mono: true };
  const negative = value < 0;
  return { text: `${negative ? '−' : '+'}${unsigned}`, mono: true, sign: negative ? 'negative' : 'positive' };
}

/** Signed euro figure with a typographic minus, coloured by sign; a printed zero unsigned. */
function signedCurrency(value: number, compact = false): NarrativeSegment {
  return signed(value, cachedFormatCurrencyEUR(Math.abs(value), compact));
}

function signedPercent(value: number, decimals = 2): NarrativeSegment {
  return signed(value, formatPercentage(Math.abs(value), decimals));
}

const figure = (text: string): NarrativeSegment => ({ text, mono: true });

/** Lower-case month name for use inside a sentence ("su luglio", "a maggio"). */
function monthInSentence(month: number): string {
  return MONTH_NAMES[month - 1].toLowerCase();
}

/** "a maggio" but "ad agosto" — the euphonic d before a vowel. */
function withPrepositionA(monthName: string): string {
  return /^[aeiou]/i.test(monthName) ? `ad ${monthName}` : `a ${monthName}`;
}

function previousMonthIndex(month: number): number {
  return month === 1 ? 12 : month - 1;
}

/**
 * «ad agosto» / «a luglio» for the month BEFORE `month` — the Cashflow tile's row label and its
 * flat-delta line read it from here so no component types the preposition (a tile printed
 * «A agosto» until 2026-09-13). `capitalised` for the start of a label.
 */
export function atPreviousMonth(month: number, capitalised = false): string {
  const phrase = withPrepositionA(monthInSentence(previousMonthIndex(month)));
  return capitalised ? capitalise(phrase) : phrase;
}

// ─── Asset classes as grammatical subjects ────────────────────────────────────

interface ClassSubject {
  subject: string;
  plural: boolean;
}

/**
 * How each class reads as the subject of a sentence. Gender and number decide the verb, so
 * they are stored with the noun rather than guessed from the label. The keys are the eight
 * asset classes AND the pension band: the market digest lists the pension funds as their own
 * «Previdenza» line (`PENSION_BAND_KEY`), so the top mover can be that key — on the real
 * account it was, and the verdict printed «e pension hanno fatto il grosso del lavoro» until
 * 2026-09-13. A key missing here is a missing input: the driver clause is DROPPED (the
 * Narrative Honesty Rule), never printed as a database key with a guessed verb.
 */
const CLASS_SUBJECTS: Record<string, ClassSubject> = {
  equity: { subject: 'le azioni', plural: true },
  bonds: { subject: 'le obbligazioni', plural: true },
  crypto: { subject: 'le criptovalute', plural: true },
  realestate: { subject: 'gli immobili', plural: true },
  cash: { subject: 'la liquidità', plural: false },
  commodity: { subject: 'le materie prime', plural: true },
  trendFollowing: { subject: 'il trend following', plural: false },
  carry: { subject: 'il carry', plural: false },
  [PENSION_BAND_KEY]: { subject: 'i fondi pensione', plural: true },
};

function classSubject(assetClass: string): ClassSubject | null {
  return CLASS_SUBJECTS[assetClass] ?? null;
}

/**
 * The class name without its article, for "in azioni" / "criptovalute al 2,7%". A class the
 * map does not know keeps its label here: a composition reading names what the bar shows.
 */
function classNoun(assetClass: string): string {
  const subject = classSubject(assetClass)?.subject ?? assetClass.toLowerCase();
  return subject.replace(/^(le|gli|la|il|lo|l') /, '');
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ─── Verdict ──────────────────────────────────────────────────────────────────

interface ResolvedHeadline {
  headline: string;
  tone: VerdictTone;
  /** The headline names the tax on a sale as the month's story, so the sale leads the sentence. */
  taxIsTheStory: boolean;
}

function resolveHeadline(input: OverviewVerdictInput): ResolvedHeadline {
  const month = MONTH_NAMES[input.month - 1];

  if (!input.monthlyVariation) {
    return { headline: `Il tuo patrimonio ${withPrepositionA(month.toLowerCase())}.`, tone: 'neutral', taxIsTheStory: false };
  }

  if (input.monthlyVariation.value >= 0) {
    // Grown only on paper: the tax on a sale took at least half of the growth, and «sta andando
    // bene» over +0,04% hid the month's one real event (`resolveTaxedGrowth`).
    const taxedGrowth = resolveTaxedGrowth({
      delta: input.monthlyVariation.value,
      deltaPct: input.monthlyVariation.percentage,
      salesTax: input.sales?.estimatedTax ?? null,
    });
    if (taxedGrowth) {
      return { headline: taxedGrowthHeadline(month, taxedGrowth, input.sales), tone: 'warning', taxIsTheStory: true };
    }
    if (spendingExceedsIncome(input)) {
      return { headline: `${month} cresce, ma le spese superano le entrate.`, tone: 'warning', taxIsTheStory: false };
    }
    return { headline: `${month} sta andando bene.`, tone: 'positive', taxIsTheStory: false };
  }

  // A falling month: name the market only when the market actually lost money, and never the
  // market ALONE when the ledger says the tax on a sale (or the user's own flows) weighed more —
  // ONE decision for the three verdicts (`resolveDeclineCause`). A tax that explains the drop
  // while the market gained is named in the headline, instrument included.
  const cause = resolveDeclineCause({
    marketEffect: input.marketEffect,
    ownFlows: input.marketEffect === null ? null : input.monthlyVariation.value - input.marketEffect,
    salesTax: input.sales?.estimatedTax ?? null,
  });
  return {
    headline: `${month} è in calo${declineHeadlineTail(cause, input.sales)}`,
    // The market did not lose: a tax withheld on a gain is worth attention, not alarm.
    tone: cause === 'despite-market' || cause === 'taxes-despite-market' ? 'warning' : 'negative',
    taxIsTheStory: cause === 'taxes-despite-market',
  };
}

/** A reading the headline warns about: spending above the income, in euros or as a negative rate. */
function isDeficit(reading: SavingsReading): boolean {
  return reading.kind === 'deficit' || reading.kind === 'no-income' || (reading.kind === 'rate' && reading.rate < 0);
}

/**
 * Whether «le spese superano le entrate» heads a growing month. A lived part that is not a rate
 * (no income yet, or a deficit beyond the floor) hands the judgement to the WHOLE month, calendar
 * included — the salary still to come must not turn a month that closes positive into a warning
 * (2026-11-12). A lived `none` (nothing happened yet) keeps the old reading: the sentence has
 * no clause to support a warning.
 */
function spendingExceedsIncome(input: OverviewVerdictInput): boolean {
  const lived = input.cashflow?.reading;
  if (lived && (lived.kind === 'no-income' || lived.kind === 'deficit')) return isDeficit(input.cashflow!.monthReading);
  return (input.savingsRate ?? 0) < 0;
}

/** «45%», «−30%»: a whole percentage with the typographic minus (The Comma Rule). */
function wholePercent(rate: number): string {
  const rounded = Math.round(rate);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}

/**
 * The savings clause. A lived part below the savings floor, or without income, is said in euros
 * (owner, 2026-11-12): «Nessuna entrata finora, 500 € di spese», or «Finora hai messo da parte
 * −497 €: le spese superano le entrate» — the signed figure of the strip's cell «Messo da parte
 * finora» —, then how the calendar closes the month. A rate keeps «Hai messo da parte il 45% delle
 * entrate finora», rounded once here (the strip's cell carries the same rounded value). Empty
 * with nothing to say.
 */
/**
 * The article before a whole-percent savings rate, from the figure as printed (The Comma Rule):
 * «il 45%», «l'81%», «lo 0%»; «il» before a negative one («il −12%», read «il meno dodici»).
 */
function savedArticle(rate: number): string {
  return rate < 0 && Math.round(rate) !== 0 ? 'il ' : articleForPercent(Math.round(rate), 0);
}

function describeSavedSoFar(rate: number | null, cashflow: LivedCashflow | null | undefined): Narrative {
  const reading = cashflow?.reading;
  if (cashflow && (reading?.kind === 'no-income' || reading?.kind === 'deficit')) {
    const lead: Narrative =
      reading.kind === 'no-income'
        ? [prose(' Nessuna entrata finora, '), figure(cachedFormatCurrencyEUR(reading.spending, true)), prose(' di spese')]
        : [prose(' Finora hai messo da parte '), figure(formatEuroMinus(-reading.deficit)), prose(': le spese superano le entrate')];
    return [...lead, ...describeCalendarClosing(cashflow)];
  }
  if (rate === null) return [];
  return [
    prose(` Hai messo da parte ${savedArticle(rate)}`),
    figure(wholePercent(rate)),
    prose(cashflow ? ' delle entrate finora' : ' delle entrate'),
    ...describeCalendarAside(cashflow),
  ];
}

/**
 * «; con il calendario (2600 € di entrate, 1500 € di spese) il mese chiude al 23%» — said only
 * when the lived part cannot be judged as a rate; the whole month's closing is a rate, or euros
 * below the floor. Empty with nothing scheduled.
 */
function describeCalendarClosing(cashflow: LivedCashflow): Narrative {
  const expenses = cashflow.scheduledExpenses >= 1 ? cashflow.scheduledExpenses : 0;
  const income = cashflow.scheduledIncome >= 1 ? cashflow.scheduledIncome : 0;
  if (!expenses && !income) return [];
  const euro = (value: number) => figure(cachedFormatCurrencyEUR(value, true));
  const parts: Narrative =
    income && expenses
      ? [euro(income), prose(' di entrate, '), euro(expenses), prose(' di spese')]
      : income
        ? [euro(income), prose(' di entrate')]
        : [euro(expenses), prose(' di spese')];
  const month = cashflow.monthReading;
  const closing: Narrative =
    month.kind === 'rate'
      ? // The article follows the figure as printed (The Comma Rule): «al 23%», «all'81%».
        [prose(` il mese chiude ${atThePercent(Math.round(month.rate), 0)}`), figure(wholePercent(month.rate))]
      : month.kind === 'deficit' || month.kind === 'no-income'
        ? [prose(' il mese chiude a '), figure(formatEuroMinus(-(month.kind === 'deficit' ? month.deficit : month.spending)))]
        : [];
  return closing.length ? [prose('; con il calendario ('), ...parts, prose(')'), ...closing] : [];
}

/**
 * « (altri 1297 € di spese in calendario)» after a savings rate that counts only what has
 * happened — the calendar is named, never folded into the rate. Empty when nothing is scheduled.
 */
function describeCalendarAside(cashflow: LivedCashflow | null | undefined): Narrative {
  if (!cashflow) return [];
  const expenses = cashflow.scheduledExpenses >= 1 ? cashflow.scheduledExpenses : 0;
  const income = cashflow.scheduledIncome >= 1 ? cashflow.scheduledIncome : 0;
  const euro = (value: number) => figure(cachedFormatCurrencyEUR(value, true));
  if (expenses && income) {
    return [prose(' (in calendario altri '), euro(expenses), prose(' di spese e '), euro(income), prose(' di entrate)')];
  }
  if (expenses) return [prose(' (altri '), euro(expenses), prose(' di spese in calendario)')];
  if (income) return [prose(' (altri '), euro(income), prose(' di entrate in calendario)')];
  return [];
}

/**
 * «sul mercato hanno spinto soprattutto le criptovalute (+700 €)». The top mover explains the
 * MARKET half, not the month: «hanno fatto il grosso del lavoro» read as the month's cause, and on
 * a lived account the mover's figure was several times the month's own change.
 * Null when the class has no subject in the map — the clause is dropped, never guessed.
 */
function buildDriverClause(topMover: { assetClass: string; delta: number }, leading: boolean): Narrative | null {
  const resolved = classSubject(topMover.assetClass);
  if (!resolved) return null;
  const { subject, plural } = resolved;
  const verb = `${plural ? 'hanno' : 'ha'} ${topMover.delta >= 0 ? 'spinto' : 'pesato'}`;
  return [
    prose(`${leading ? 'Sul' : 'sul'} mercato ${verb} soprattutto ${subject} (`),
    signedCurrency(topMover.delta, true),
    prose(')'),
  ];
}

/** The verdict of an account that recorded no instrument and no snapshot: «nothing recorded», never 0,00 €. */
export const NOTHING_RECORDED_HEADLINE = 'Non hai ancora registrato nessuno strumento.';
export const NOTHING_RECORDED_SENTENCE = 'Il patrimonio si conta dal primo: un conto, un investimento, una casa.';

/**
 * The headline + the sentence under it. The sentence is assembled clause by clause so that a
 * missing input drops its clause instead of printing a placeholder: no prior snapshot → no
 * monthly clause; no income → no savings clause; nothing attributable → no market driver.
 */
export function buildOverviewVerdict(input: OverviewVerdictInput): OverviewVerdict {
  if (input.nothingRecorded) {
    // No total, no variation, no market: only what was lived in the cashflow can still be said.
    const sentence: Narrative = [prose(NOTHING_RECORDED_SENTENCE)];
    const savedSoFar = describeSavedSoFar(input.savingsRate, input.cashflow);
    if (savedSoFar.length > 0) sentence.push(...savedSoFar, prose('.'));
    return { headline: NOTHING_RECORDED_HEADLINE, tone: 'neutral', sentence };
  }

  const { headline, tone, taxIsTheStory } = resolveHeadline(input);
  const sentence: Narrative = [prose('Il patrimonio vale '), figure(cachedFormatCurrencyEUR(input.totalValue))];

  if (input.monthlyVariation) {
    sentence.push(
      prose(': '),
      signedCurrency(input.monthlyVariation.value),
      prose(' ('),
      signedPercent(input.monthlyVariation.percentage),
      prose(`) su ${monthInSentence(previousMonthIndex(input.month))}`),
    );
  }
  if (input.yearlyVariation) {
    // The year's euro in brackets after its percentage (since 2026-10-11; DESIGN.md → The
    // Lifted-Figure Rule): on a phone the year's chip of THE tile is lifted whole — the
    // percentage is the strip's cell — and nothing else prints its euro; at 1440 it is a
    // declared addition to the sentence.
    sentence.push(
      prose(', '),
      signedPercent(input.yearlyVariation.percentage),
      prose(' da inizio anno ('),
      signedCurrency(input.yearlyVariation.value),
      prose(')'),
    );
  }
  if (input.isNewATH) {
    sentence.push(prose(', nuovo massimo storico'));
  }
  sentence.push(prose('.'));

  // A taxed sale closes on the month without the tax, in three exact parts, which replaces the
  // two-part market-vs-flows split (its «tuoi movimenti» mixed the savings with the tax); the
  // purchases beside it say whether the proceeds left or were rebalanced. When the headline
  // blames the tax, the sale is the month's story and comes right after the variation — before
  // the savings rate, which is the pleasantry.
  const split =
    input.monthlyVariation && input.marketEffect !== null
      ? {
          delta: input.monthlyVariation.value,
          marketEffect: input.marketEffect,
          savings: input.cashflow?.savings ?? null,
          flows: input.monthFlows ?? null,
        }
      : undefined;
  const saleCarriesSplit = saleCarriesMonthSplit(input.sales, split);
  const saleClause: Narrative = [];
  if (input.sales) {
    saleClause.push(prose(' '), ...describeSales(input.sales, split));
    const purchases = describePurchases(input.sales);
    if (purchases.length > 0) saleClause.push(prose(' '), ...purchases);
  }
  if (taxIsTheStory) sentence.push(...saleClause);
  // Where a phone cuts (doc/guide/panoramica.md § Composizione mobile): after the sale when the
  // headline names its tax — the tax is binding, and a cut before it would be cancelled by
  // `splitVerdict` — otherwise under the title (The Binding-Clause Rule: the first sentence would
  // restate the strip's euro and percentage).
  const leadLength = taxIsTheStory ? sentence.length : 0;

  // The strip's cell «Messo da parte finora» carries the same figure, rounded the same way
  // (doc/guide/panoramica.md § Composizione mobile).
  const savedSoFar = describeSavedSoFar(input.savingsRate, input.cashflow);
  const hasSavingsClause = savedSoFar.length > 0;
  sentence.push(...savedSoFar);

  // The driver is only stated when a market effect was actually measured this month, and only
  // for a class the map can name as a subject.
  const driverClause =
    input.topMover && input.marketEffect !== null ? buildDriverClause(input.topMover, !hasSavingsClause) : null;
  if (driverClause) {
    sentence.push(prose(hasSavingsClause ? '; ' : ' '));
    sentence.push(...driverClause);
  }

  if (hasSavingsClause || driverClause) {
    sentence.push(prose('.'));
  }

  // The split between the market and everything the user did, then the sale that explains it:
  // a month that fell by 4.900 € with the market at −1.100 € must not read as a market month.
  const hasMonthSplit = !taxIsTheStory && split !== undefined && !saleCarriesSplit;
  if (!taxIsTheStory) {
    if (hasMonthSplit) {
      sentence.push(prose(' '), ...describeMonthSplit(split));
    }
    sentence.push(...saleClause);
  }

  // The cut exists only with something behind it (a sentence that ends at the lead has no
  // «Il perché»); in a taxed month that is not the story the sale's binding clause sits past
  // the cut and `splitVerdict` keeps the whole paragraph on the phone (The Binding-Clause Rule).
  if (sentence.length <= leadLength) return { headline, tone, sentence };
  const restLabel = overviewRestLabel({
    savings: hasSavingsClause,
    market: driverClause !== null || hasMonthSplit,
    sale: saleClause.length > 0 && !taxIsTheStory,
  });
  return { headline, tone, sentence, leadLength, restLabel };
}

/**
 * The subjects behind «Il perché» on a phone: always «il patrimonio», then, in this order, «il
 * risparmio» (the savings clause), «il mercato» (the driver or the month's split) and «la
 * vendita» (a sale clause past the cut), joined by commas and a final «e», closed by «del mese»
 * — «il patrimonio, il risparmio e il mercato del mese»; with none of the three «il patrimonio
 * del mese».
 */
export function overviewRestLabel(subjects: { savings: boolean; market: boolean; sale: boolean }): string {
  const names = ['il patrimonio'];
  if (subjects.savings) names.push('il risparmio');
  if (subjects.market) names.push('il mercato');
  if (subjects.sale) names.push('la vendita');
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  return `${list} del mese`;
}

// ─── The calendar under a figure ──────────────────────────────────────────────

/** Below one euro a scheduled slice is not worth a caption (the verdict's aside has the same floor). */
const SCHEDULED_CAPTION_MIN_EUR = 1;

/**
 * «di cui 350 € già in calendario, entro il 30» — the caption under ONE figure that contains
 * rows dated after today (The Scheduled-Is-Not-Spent Rule, at every width since
 * 2026-10-11): the Cashflow tile's Entrate and Spese,
 * the total of the two category tiles. The words «già in calendario» are `scheduledSentence`'s
 * (cashflowNarrative.ts); the short form is a caption, without a verb, and «di cui» says the
 * amount is INSIDE the figure above it. `null` under one euro: no caption, never «0 €».
 */
export function describeScheduledCaption(amount: number, daysInMonth: number): Narrative | null {
  if (amount < SCHEDULED_CAPTION_MIN_EUR) return null;
  return [prose('di cui '), figure(cachedFormatCurrencyEUR(amount, true)), prose(` già in calendario, entro il ${daysInMonth}`)];
}

/**
 * The same caption under the month's «Risparmio» (income − expenses, both sides whole): «di cui
 * 350 € di spese e 2456 € di entrate già in calendario, entro il 30», or one side alone when the
 * other is under one euro; `null` when both are.
 */
export function describeScheduledNetCaption(scheduledExpenses: number, scheduledIncome: number, daysInMonth: number): Narrative | null {
  const parts: Narrative[] = [];
  if (scheduledExpenses >= SCHEDULED_CAPTION_MIN_EUR) parts.push([figure(cachedFormatCurrencyEUR(scheduledExpenses, true)), prose(' di spese')]);
  if (scheduledIncome >= SCHEDULED_CAPTION_MIN_EUR) parts.push([figure(cachedFormatCurrencyEUR(scheduledIncome, true)), prose(' di entrate')]);
  if (parts.length === 0) return null;
  const narrative: Narrative = [prose('di cui ')];
  parts.forEach((part, index) => {
    if (index > 0) narrative.push(prose(' e '));
    narrative.push(...part);
  });
  narrative.push(prose(` già in calendario, entro il ${daysInMonth}`));
  return narrative;
}

// ─── Tile readings ────────────────────────────────────────────────────────────

/**
 * Cash plus liquid investments, and their share of the gross total in percent; null without a
 * total. One source for the Sintesi reading and its closed row's answer (2026-10-16).
 */
export function liquidityShare(
  cashNetWorth: number,
  liquidInvestmentsNetWorth: number,
  totalValue: number,
): { liquid: number; share: number } | null {
  if (totalValue <= 0) return null;
  const liquid = cashNetWorth + liquidInvestmentsNetWorth;
  return { liquid, share: (liquid / totalValue) * 100 };
}

/** "Il 72,9% è liquidabile: 300.380 €." — cash plus liquid investments over the gross total. */
export function describeLiquidity(
  cashNetWorth: number,
  liquidInvestmentsNetWorth: number,
  totalValue: number,
): Narrative | null {
  const measured = liquidityShare(cashNetWorth, liquidInvestmentsNetWorth, totalValue);
  if (!measured) return null;
  const { liquid, share } = measured;
  return [
    prose('Il '),
    figure(formatPercentage(share, 1)),
    prose(' è liquidabile: '),
    figure(cachedFormatCurrencyEUR(liquid, true)),
    prose('.'),
  ];
}

/**
 * "Messo da parte il 40%; spese in calo del 6,4% su luglio." — the WHOLE month's `SavingsReading`
 * (`readSavings` of its income and expenses). A deficit, as a negative rate or beyond the floor,
 * reads «Speso più di quanto è entrato.»; no income → null. The expense delta is the percentage
 * change against the previous month (negative = spent less, which is the good direction, hence
 * coloured positive).
 */
export function describeCashflow(
  reading: SavingsReading,
  expensesDeltaPercent: number,
  currentMonth: number,
): Narrative | null {
  if (reading.kind === 'none' || reading.kind === 'no-income') return null;
  if (reading.kind === 'deficit' || reading.rate < 0) return [prose('Speso più di quanto è entrato.')];

  const narrative: Narrative = [prose(`Messo da parte ${savedArticle(reading.rate)}`), figure(`${Math.round(reading.rate)}%`)];
  if (expensesDeltaPercent !== 0) {
    const direction = expensesDeltaPercent < 0 ? 'calo' : 'aumento';
    narrative.push(
      prose(`; spese in ${direction} del `),
      {
        text: formatPercentage(Math.abs(expensesDeltaPercent), 1),
        mono: true,
        sign: expensesDeltaPercent < 0 ? 'positive' : 'negative',
      },
      prose(` su ${monthInSentence(previousMonthIndex(currentMonth))}`),
    );
  }
  narrative.push(prose('.'));
  return narrative;
}

/**
 * "Più della metà in azioni; criptovalute al 2,7%." — the dominant class and the smallest
 * one, the two facts a composition bar does not state out loud.
 */
export function describeComposition(
  classes: Array<{ assetClass: string; percentage: number }>,
): Narrative | null {
  if (classes.length === 0) return null;
  const sorted = [...classes].sort((a, b) => b.percentage - a.percentage);
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];

  if (sorted.length === 1) {
    return [prose(`Tutto in ${classNoun(top.assetClass)}.`)];
  }

  // The article follows the figure AS PRINTED (`atThePercent`, the app's one rule): «allo 0,1%»
  // for a class rounding to zero, «all'8,5%» before a vowel-initial number name. A hard-coded
  // «al » printed «carry al 0,1%», which is not Italian.
  const lead: Narrative =
    top.percentage > 50
      ? [prose(`Più della metà in ${classNoun(top.assetClass)}`)]
      : [
          prose(`${capitalise(classNoun(top.assetClass))} ${atThePercent(top.percentage, 1)}`),
          figure(formatPercentage(top.percentage, 1)),
        ];

  return [
    ...lead,
    prose(`; ${classNoun(bottom.assetClass)} ${atThePercent(bottom.percentage, 1)}`),
    figure(formatPercentage(bottom.percentage, 1)),
    prose('.'),
  ];
}

/**
 * "Pesa 86 € al mese, lo 0,25% del patrimonio." — the annual portfolio cost as a monthly figure
 * and as a share of the gross total (TER and stamp duty together); the share is dropped when
 * there is no total to measure against.
 */
export function describeCosts(annualCost: number, totalValue = 0): Narrative | null {
  if (annualCost <= 0) return null;
  const narrative: Narrative = [prose('Pesa '), figure(cachedFormatCurrencyEUR(annualCost / 12, true)), prose(' al mese')];
  if (totalValue > 0) {
    narrative.push(prose(', lo '), figure(formatPercentage((annualCost / totalValue) * 100)), prose(' del patrimonio'));
  }
  narrative.push(prose('.'));
  return narrative;
}

/**
 * The overview payload's top categories as the ranking Tracciamento's reading understands
 * (`describeCategoryShare`): the same five rows, the period total, and the residual when the
 * five do not add up to it — so the Panoramica's two category tiles read «Il 29% va in Mutuo;
 * le prime tre fanno il 68%» with the words Tracciamento uses, never a second phrasing.
 */
export function rankingFromOverview(rows: DashboardOverviewCategoryAmount[], total: number): CategoryRanking {
  const shown = rows.reduce((sum, row) => sum + row.amount, 0);
  const remainderAmount = Math.max(0, total - shown);
  return {
    rows: rows.map((row) => ({
      category: row.category,
      categoryKey: row.categoryKey ?? row.category,
      amount: row.amount,
      percentage: row.percentage,
    })),
    total,
    remainder:
      remainderAmount >= 1 ? { amount: remainderAmount, percentage: total > 0 ? (remainderAmount / total) * 100 : 0 } : null,
  };
}

/** "Mancano 62.000 €." — the distance to the goal, or the fact that it is reached. */
export function describeGoal(currentValue: number, targetAmount: number): Narrative | null {
  if (targetAmount <= 0) return null;
  const missing = targetAmount - currentValue;
  if (missing <= 0) return [prose('Obiettivo raggiunto.')];
  return [prose('Mancano '), figure(cachedFormatCurrencyEUR(missing, true)), prose('.')];
}

// The projection rule lives in spendingProjection.ts (SDK-free, shared with the budget layer
// and the emails); re-exported here for the two tiles that read it from this module.
export { projectMonthEndSpending } from '@/lib/utils/spendingProjection';

/**
 * The Cashflow tile's «Al ritmo attuale»: the pace on what is booked up to today, plus the rows
 * already in the calendar as they are (`projectMonthEndWithScheduled`). Null on a calendar that
 * has not started. One source for the tile and its closed row's answer (2026-10-16).
 */
export function projectCashflowMonthEnd(
  currentMonth: { expenses: number; expensesScheduled?: number },
  dayOfMonth: number,
  daysInMonth: number,
): number | null {
  const scheduled = currentMonth.expensesScheduled ?? 0;
  return projectMonthEndWithScheduled(currentMonth.expenses - scheduled, scheduled, dayOfMonth, daysInMonth);
}

/** The Costi tile's «Costo annuo»: TER and stamp duty together (one source with the row's answer, 2026-10-16). */
export function annualPortfolioCostTotal(metrics: { annualPortfolioCost?: number | null; annualStampDuty?: number | null }): number {
  return (metrics.annualPortfolioCost ?? 0) + (metrics.annualStampDuty ?? 0);
}

/**
 * The first line of a composition legend as a closed row's answer — «Immobili 82,8%»: the class
 * name in words, its share as the one figure, as the legend prints it. `data` is the legend's own
 * order (largest first); null with no class or a first class at zero. Shared by the Panoramica's
 * «Composizione» and Patrimonio's «Classi» (2026-10-16).
 */
export function describeLeadingClass(data: ReadonlyArray<{ name: string; percentage: number }>): Narrative | null {
  const top = data[0];
  if (!top || top.percentage <= 0) return null;
  return [prose(`${top.name} `), figure(formatPercentage(top.percentage, 1))];
}
