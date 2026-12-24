/**
 * The words of Rendimenti: the verdict that answers «quanto rende il portafoglio, e rispetto a
 * cosa?» before any number, and the one-line reading under each tile.
 *
 * Same design as `overviewNarrative.ts` and `dividendiNarrative.ts`: every function is pure and
 * returns a `Narrative` (segments flagged `mono`/`sign`), so the component sets figures in Geist
 * Mono and colours them by sign while the prose stays prose; no component writes copy, and each
 * phrasing is pinned by a test.
 *
 * The honesty rules that shape these sentences (DESIGN.md → The Narrative Honesty Rule):
 *
 *   1. **The figure says what it is, and the gap next to it is on the same basis.** Below six
 *      months the hero is the period return and the sentence prints the qualifier
 *      `resolveHeroReturn` chose («nei 4 mesi»); the gap against the model is then the gap of the
 *      PERIOD (both rates compounded to the same months), never the annualised one beside a
 *      period figure.
 *   2. **A window shorter than its name is named by what it measured.** «Negli ultimi 3 anni» on
 *      fourteen months of history would be a lie in three words: the subject becomes «Negli ultimi
 *      14 mesi», and a year-to-date that starts in April says «Da aprile».
 *   3. **A missing input drops its clause.** No benchmark yet → no benchmark clause; no Sharpe →
 *      no Sharpe; a portfolio that never fell → «mai sotto il massimo», never a fake drawdown; a
 *      ranking with no portfolio return → no reading at all.
 *   4. **Direction follows the figure AS PRINTED.** A return that prints as 0,0% is neither a gain
 *      nor a loss, a gap that prints as 0,0 punti is «in linea» — the same rule as `printedDelta`
 *      on the cashflow pages.
 *   5. **«Oggi» only when the window ends at the latest snapshot.** A custom range that closes in
 *      December 2024 says «a fine dicembre 2024», never «oggi».
 *
 * Percentages go through chartService's it-IT formatter (comma decimals), currency through
 * `cachedFormatCurrencyEUR` (no-break space before €, four-digit amounts ungrouped), and every
 * minus is the typographic U+2212.
 */

import type { Narrative, NarrativeSegment, PageVerdictModel, VerdictTone } from '@/lib/utils/narrative';
import type { PeriodMonth, TimePeriod } from '@/types/performance';
import type { RiskFreeSource } from '@/lib/utils/riskFreeRate';
import type { PerformanceBaseResolution } from '@/lib/utils/performanceBase';
import { RESIDUAL_ALERT_SHARE, type ResidualMonth, type ReturnAttribution } from '@/lib/utils/performanceAttribution';
import type {
  BenchmarkRanking,
  CapitalEnteredChannel,
  CapitalEnteredSummary,
  DrawdownStatus,
  DrawdownStory,
  HeroReturn,
  PerformanceVerdict,
  RealizedGainsState,
  RealizedGainsSummary,
  ReturnConsistency,
} from '@/lib/utils/performanceSummary';
import { deannualizeReturn, inMonths, PERFORMANCE_SECTION_IDS, printedGap } from '@/lib/utils/performanceSummary';
import { cachedFormatCurrencyEUR, formatSignedEuro, isPrintedZero } from '@/lib/utils/formatters';
import type { RowAnswerMap } from '@/components/ui/row-answers';
import { formatNumber, formatPercentage } from '@/lib/services/chartService';
import { articleForPercent, monthWithPrepositionA, ofThePercent, startsWithVowel } from '@/lib/utils/patrimonioNarrative';
import { MONTH_NAMES } from '@/lib/constants/months';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { computeDailyRisk, DAILY_RISK_MIN_RETURNS, type DailyRisk, type DailyRiskWindow } from '@/lib/utils/dailyRisk';
import type { DailySnapshotsResult } from '@/lib/hooks/useDailySnapshots';

// ─── Segment helpers ──────────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });
const signed = (text: string, value: number): NarrativeSegment =>
  value > 0 ? { text, mono: true, sign: 'positive' } : value < 0 ? { text, mono: true, sign: 'negative' } : { text, mono: true };

const MINUS = '−';

/** The value rounded to the decimals the screen prints, so sign and words follow the figure. */
function printed(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/** A signed percentage as the screen prints it: «+7,3%», «−4,1%», «0,0%» (a rounded zero has no sign). */
export function signedPercent(value: number, decimals = 1): string {
  const shown = printed(value, decimals);
  const abs = formatPercentage(Math.abs(shown), decimals);
  return shown > 0 ? `+${abs}` : shown < 0 ? `${MINUS}${abs}` : abs;
}

/** A percentage segment signed and coloured on the PRINTED value. */
function percentSegment(value: number, decimals = 1): NarrativeSegment {
  return signed(signedPercent(value, decimals), printed(value, decimals));
}

/** A signed whole-euro amount: «+3745 €», «−412 €». */
function signedEuro(value: number): string {
  const abs = cachedFormatCurrencyEUR(Math.abs(value), true);
  return value > 0 ? `+${abs}` : value < 0 ? `${MINUS}${abs}` : abs;
}

/** A whole-euro figure — a reading never needs cents. */
const euro = (value: number) => cachedFormatCurrencyEUR(Math.abs(value), true);

/** A ratio with two decimals and a typographic minus: «1,08», «−0,30». */
function ratio(value: number): string {
  return formatNumber(value, 2).replace('-', MINUS);
}

/** «107,3 €» — an index value read as money, one decimal. */
function indexedEuro(value: number): string {
  return `${formatNumber(value, 1)} €`;
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

function monthInSentence(month: number): string {
  return MONTH_NAMES[month - 1].toLowerCase();
}

/** «marzo 2026» — a month named with its year, for stories that may span years. */
function monthAndYear(m: PeriodMonth): string {
  return `${monthInSentence(m.month)} ${m.year}`;
}

/** «ad aprile 2026» / «a maggio 2026». */
function toMonthAndYear(m: PeriodMonth): string {
  return `${monthWithPrepositionA(m.month)} ${m.year}`;
}

/**
 * The group an amount's name opens with: «199.600» → centonovantanove (199), «8000» → ottomila (8),
 * «18.000» → diciottomila (18), «1500» → millecinquecento (1 — but «mille», a consonant).
 */
function leadingGroup(amount: number): number {
  let group = Math.abs(Math.round(amount));
  while (group >= 1000) group = Math.floor(group / 1000);
  return group;
}

/** «dei 199.600 €» but «degli 8000 €», «degli 11.000 €», «degli 80.000 €»; «dei 1500 €» (mille). */
function ofThePlural(amount: number): string {
  const group = leadingGroup(amount);
  const isMille = group === 1 && Math.abs(amount) >= 1000;
  return !isMille && startsWithVowel(group) ? 'degli ' : 'dei ';
}

/** The article before a model portfolio's name: «il 90/10 Buffett», «l'All Weather». */
function nameWithArticle(name: string): string {
  return /^[aeiou]/i.test(name) ? `l'${name}` : `il ${name}`;
}

/** «del Portafoglio 60/40» / «dell'All Weather». */
function ofTheName(name: string): string {
  return /^[aeiou]/i.test(name) ? `dell'${name}` : `del ${name}`;
}

/** «nel Portafoglio 60/40» / «nell'All Weather». */
function inTheName(name: string): string {
  return /^[aeiou]/i.test(name) ? `nell'${name}` : `nel ${name}`;
}

/** «60/40» out of «Portafoglio 60/40» — the headline names the model, not its label; the phone's strip cell too («Sul 60/40»). */
export function shortBenchmarkName(name: string): string {
  return name.replace(/^Portafoglio\s+/i, '');
}

/**
 * What a CLOSED row says beside its eyebrow on a phone (The Closed-Row Rule), by section: words
 * only, never a figure — the asides of the open tiles carry the months, the risk-free rate and
 * the window, which the budget would count outside the verdict. Held by
 * `__tests__/performanceNarrative.test.ts` (no digit, no «€», no «%»).
 */
export const PERFORMANCE_CLOSED_ASIDES = {
  [PERFORMANCE_SECTION_IDS.benchmark]: 'contro i portafogli modello',
  [PERFORMANCE_SECTION_IDS.contributi]: 'capitale entrato nel periodo',
  [PERFORMANCE_SECTION_IDS.attribuzione]: 'per strumento',
  [PERFORMANCE_SECTION_IDS.capitale]: 'versato e mercato',
  [PERFORMANCE_SECTION_IDS.rischio]: 'volatilità, Sharpe e drawdown',
  [PERFORMANCE_SECTION_IDS.consistenza]: 'mese per mese',
  [PERFORMANCE_SECTION_IDS.plusvalenze]: 'per anno fiscale',
} as const;

// ─── The period as a grammatical subject ──────────────────────────────────────

export interface PerformancePeriodInput {
  period: TimePeriod;
  nominalPeriodStart: PeriodMonth | null;
  /** First month actually measured (the 1st of the month after the starting valuation). */
  startDate: Date;
  endDate: Date;
  numberOfMonths: number;
}

export interface PerformancePeriodSubject {
  /** The subject of a headline: «Da inizio anno», «Nell'ultimo anno», «Negli ultimi 14 mesi». */
  subject: string;
  /** The in-sentence form: «da inizio anno», «nell'ultimo anno». */
  inPeriod: string;
}

const NOMINAL_MONTHS: Partial<Record<TimePeriod, number>> = { '1Y': 12, '3Y': 36, '5Y': 60 };

function lastMonthsSubject(months: number): string {
  if (months === 1) return "Nell'ultimo mese";
  if (months === 12) return "Nell'ultimo anno";
  if (months > 12 && months % 12 === 0) return `Negli ultimi ${months / 12} anni`;
  return `Negli ultimi ${months} mesi`;
}

/**
 * How each period is named. A rolling window is named by its nominal length only when the history
 * fills it; otherwise by the months actually measured. A year-to-date whose first measured month
 * is not January says from which month it runs.
 */
export function describePerformancePeriod(input: PerformancePeriodInput): PerformancePeriodSubject {
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  switch (input.period) {
    case 'YTD': {
      const firstMonth = input.startDate.getMonth() + 1;
      const subject = firstMonth === 1 ? 'Da inizio anno' : `Da ${monthInSentence(firstMonth)}`;
      return { subject, inPeriod: lower(subject) };
    }
    case '1Y':
    case '3Y':
    case '5Y': {
      const nominal = NOMINAL_MONTHS[input.period] ?? input.numberOfMonths;
      const subject = lastMonthsSubject(Math.min(input.numberOfMonths, nominal) || nominal);
      return { subject, inPeriod: lower(subject) };
    }
    case 'ALL':
      return { subject: 'Da sempre', inPeriod: 'da sempre' };
    default:
      return { subject: 'Nel periodo scelto', inPeriod: 'nel periodo scelto' };
  }
}

const PERIOD_LABELS: Record<TimePeriod, string> = {
  YTD: 'YTD',
  '1Y': '1 anno',
  '3Y': '3 anni',
  '5Y': '5 anni',
  ALL: 'Storico',
  CUSTOM: 'Personalizzato',
  ROLLING_12M: '12 mesi',
};

/** «ago 2025 – lug 2026», or «gen – lug 2026» inside one year. */
export function describeWindow(startDate: Date, endDate: Date): string {
  const from = MONTH_NAMES_SHORT[startDate.getMonth()].toLowerCase();
  const to = MONTH_NAMES_SHORT[endDate.getMonth()].toLowerCase();
  if (startDate.getFullYear() === endDate.getFullYear()) return `${from} – ${to} ${endDate.getFullYear()}`;
  return `${from} ${startDate.getFullYear()} – ${to} ${endDate.getFullYear()}`;
}

/** «1 anno · ago 2025 – lug 2026» — the Rendimento tile's aside: the axis, then the window. */
export function describePeriodAside(input: PerformancePeriodInput): string {
  return `${PERIOD_LABELS[input.period]} · ${describeWindow(input.startDate, input.endDate)}`;
}

// ─── Verdict ──────────────────────────────────────────────────────────────────

export interface PerformanceVerdictInput extends PerformancePeriodInput {
  /** The hero figure — annualised, or the period return below a year (`resolveHeroReturn`). */
  heroReturn: HeroReturn;
  /** The annualised TWR the quality and the model are compared on; null without one. */
  annualizedReturn: number | null;
  /** The risk-adjusted quality from `summarizePerformance`; its tone is the verdict's tone. */
  quality: PerformanceVerdict;
  sharpeRatio: number | null;
  /** The reference model and ITS annualised return; null while its series is not loaded. */
  benchmark: { name: string; annualized: number } | null;
  /** The deepest drawdown of the period; null when the portfolio never fell. */
  drawdown: DrawdownStory | null;
  /**
   * Where the portfolio stands TODAY against the period's peak (`computeDrawdownStatus`): below
   * it, the figure joins the drawdown clause («…; oggi a −1,2% dal massimo del periodo») — the
   * Rendimento tile's «dal massimo del periodo» chip, which the phone hides (2026-10-10;
   * doc/guide/rendimenti.md § Composizione mobile; at 1440 a declared addition). Absent or at the
   * peak, no clause.
   */
  drawdownToday?: DrawdownStatus | null;
  consistency: ReturnConsistency;
}

/** The page's one de-annualisation (`performanceSummary.deannualizeReturn`) — the same step the hero and the period chip take. */
function deannualise(annualPct: number, months: number): number {
  return deannualizeReturn(annualPct, months);
}

/**
 * The gap against the model ON THE HERO'S BASIS: annualised when the hero is annualised, the
 * period's gap when the hero is the period return (rule 1 above). Null without both sides.
 */
export function resolveBenchmarkGap(
  input: Pick<PerformanceVerdictInput, 'benchmark' | 'annualizedReturn' | 'heroReturn' | 'numberOfMonths'>,
): number | null {
  if (!input.benchmark || input.annualizedReturn === null) return null;
  if (input.heroReturn.isPeriodReturn) {
    return deannualise(input.annualizedReturn, input.numberOfMonths) - deannualise(input.benchmark.annualized, input.numberOfMonths);
  }
  return input.annualizedReturn - input.benchmark.annualized;
}

function resolveHeadline(input: PerformanceVerdictInput, gap: number | null): { headline: string; tone: VerdictTone } {
  const { subject } = describePerformancePeriod(input);
  const lead = `${subject} il portafoglio`;
  const value = input.heroReturn.value;

  if (value === null || input.quality.tone === 'neutral') {
    return { headline: 'Servono più mesi per giudicare il rendimento.', tone: 'neutral' };
  }
  const shown = printed(value);
  if (input.quality.tone === 'weak') {
    return shown <= 0
      ? { headline: `${lead} perde.`, tone: 'negative' }
      : { headline: `${lead} rende, ma non compensa il rischio.`, tone: 'negative' };
  }
  if (input.quality.tone === 'fragile') {
    return input.sharpeRatio !== null
      ? { headline: `${lead} rende, ma il rischio pesa.`, tone: 'warning' }
      : { headline: `${lead} rende, ma meno del tasso privo di rischio.`, tone: 'warning' };
  }
  // solid / strong: the risk is paid — the model decides the rest of the sentence.
  if (!input.benchmark || gap === null) return { headline: `${lead} rende bene.`, tone: 'positive' };
  const model = shortBenchmarkName(input.benchmark.name);
  const points = printedGap(gap);
  if (points === 0) return { headline: `${lead} rende quanto il ${model}.`, tone: 'positive' };
  return points > 0
    ? { headline: `${lead} rende più ${ofTheName(model)}.`, tone: 'positive' }
    : { headline: `${lead} rende, ma meno ${ofTheName(model)}.`, tone: 'neutral' };
}

/** «a marzo», or «ad aprile 2025» when the window is longer than a year and a month name alone is ambiguous. */
function drawdownMonth(m: PeriodMonth, input: PerformancePeriodInput): string {
  return input.numberOfMonths > 12 ? `${monthWithPrepositionA(m.month)} ${m.year}` : monthWithPrepositionA(m.month);
}

/** «1,2 punti», «1 punto», «0,4 punti» — on the printed gap. */
function pointsLabel(gap: number): string {
  const points = Math.abs(printedGap(gap));
  return `${formatNumber(points, points === Math.round(points) ? 0 : 1)} ${pluralize(points, 'punto', 'punti')}`;
}

/** What the Sharpe MEANS, beside its figure: the same bands the headline is judged on (`summarizePerformance`). */
function riskClause(tone: PerformanceVerdict['tone']): string {
  if (tone === 'weak') return 'e il rendimento non compensa il rischio';
  if (tone === 'fragile') return 'e il rendimento compensa solo in parte il rischio';
  return 'e il rendimento compensa il rischio';
}

function buildSentence(input: PerformanceVerdictInput, gap: number | null): Narrative {
  const value = input.heroReturn.value;
  if (value === null) {
    return [prose('Il periodo non ha ancora un rendimento misurabile; il verdetto arriva con i prossimi snapshot mensili.')];
  }

  const out: Narrative = [
    prose(printed(value) < 0 ? 'Perde ' : 'Rende '),
    percentSegment(value),
    // «(TWR)» is the tile's eyebrow and its method note (owner, 2026-12-16: plain words in the
    // verdict, the acronyms where they are explained), and so is «annualizzato».
    prose(input.heroReturn.isPeriodReturn ? ` ${input.heroReturn.label}` : " all'anno"),
  ];

  if (input.benchmark && gap !== null) {
    const points = printedGap(gap);
    if (points === 0) {
      out.push(prose(`, in linea con il ${input.benchmark.name}`));
    } else {
      out.push(prose(', '), signed(pointsLabel(gap), points), prose(` ${points > 0 ? 'sopra' : 'sotto'} il ${input.benchmark.name}`));
    }
  }

  if (input.sharpeRatio !== null) {
    out.push(prose(`, ${riskClause(input.quality.tone)} (Sharpe `), figure(ratio(input.sharpeRatio)), prose(')'));
  }

  if (input.drawdown) {
    const d = input.drawdown;
    const recovery =
      d.monthsToRecover === null
        ? 'non ancora recuperato'
        : `recuperato in ${d.monthsToRecover} ${pluralize(d.monthsToRecover, 'mese', 'mesi')}`;
    out.push(prose('; il calo peggiore dal massimo è stato '), percentSegment(d.value), prose(` ${drawdownMonth(d.trough, input)}, ${recovery}`));
  } else {
    out.push(prose('; mai sotto il massimo del periodo'));
  }

  // Today's distance from the peak, where the sentence already speaks of the drawdown: the
  // tile's chip on a phone (doc/guide/rendimenti.md). Only a printed figure is a clause — at the peak, or a
  // dip that prints as zero, the chip has none and the sentence says nothing more.
  const today = input.drawdownToday;
  if (today && !today.atPeak && printed(today.current) < 0) {
    out.push(prose('; oggi a '), percentSegment(today.current), prose(' dal massimo del periodo'));
  }

  const c = input.consistency;
  if (c.totalMonths > 0) {
    out.push(prose('; '), figure(`${c.positiveMonths} ${pluralize(c.positiveMonths, 'mese', 'mesi')} su ${c.totalMonths}`), prose(` ${pluralize(c.positiveMonths, 'positivo', 'positivi')}.`));
  } else {
    out.push(prose('.'));
  }
  return out;
}

/** The segment a «; » clause opens with: a prose segment, never a figure. */
const CLAUSE_PREFIX = '; ';

/**
 * Where a phone cuts the paragraph (DESIGN.md → The Binding-Clause Rule),
 * on the strip's two cells — the return and the gap against the model:
 *
 *   - with the model, the first sentence would reprint BOTH cells («+2,1%», «0,4 punti»): title only,
 *     decided HERE (`leadLength: 0`) though the Sharpe is a figure the strip does not print, the whole paragraph behind «Il perché»;
 *   - without it, the paragraph is cut at its first «;»,
 *     which becomes a full stop — at 1440 too, so the two widths read one punctuation — and the
 *     clause after it opens with a capital («Il calo peggiore…», «Mai sotto il massimo…»; a
 *     clause that opens with a figure stays as it is). The Sharpe clause sits before that «;»
 *     and stays in sight, so the label names only the drawdown and the months (owner, 2026-10-14);
 *     without a Sharpe the first sentence is the strip's own cell, and the page sends it behind the tap;
 *   - without a return the builder cuts nothing: its one sentence prints no figure, and the page's strip
 *     sends it whole behind «Il perché · quando si misura» (`composeClosedVerdict`).
 *
 * No clause here is `binding`: the measured base is the verdict's `scope`, visible at every width.
 */
function cutSentence(sentence: Narrative, hasBenchmark: boolean): Pick<PageVerdictModel, 'sentence' | 'leadLength' | 'restLabel' | 'titleOnlyRestLabel'> {
  if (hasBenchmark) return { sentence, leadLength: 0, restLabel: 'rendimento, rischio, calo peggiore e mesi positivi' };

  const at = sentence.findIndex((segment) => !segment.mono && segment.text.startsWith(CLAUSE_PREFIX));
  if (at === -1) return { sentence };

  const clause = sentence[at].text.slice(CLAUSE_PREFIX.length);
  // The space after the full stop rides with the clause: the lead ends on «.», as every sentence does.
  const next: Narrative = clause.length > 0 ? [prose(` ${clause.charAt(0).toUpperCase()}${clause.slice(1)}`)] : [prose(' ')];
  return {
    sentence: [...sentence.slice(0, at), prose('.'), ...next, ...sentence.slice(at + 1)],
    leadLength: at + 1,
    restLabel: 'calo peggiore e mesi positivi',
    // Without a Sharpe the first sentence is the strip's own cell, and the page sends it behind the tap.
    titleOnlyRestLabel: 'rendimento, calo peggiore e mesi positivi',
  };
}

/** The page's opening: a headline whose tone is the risk-adjusted quality, then the facts, cut for a phone where a cut exists. */
export function buildPerformanceVerdict(input: PerformanceVerdictInput): PageVerdictModel {
  const gap = resolveBenchmarkGap(input);
  const { headline, tone } = resolveHeadline(input, gap);
  const sentence = buildSentence(input, gap);
  if (input.heroReturn.value === null) return { headline, tone, sentence, titleOnlyRestLabel: 'quando si misura' };
  return { headline, tone, ...cutSentence(sentence, !!input.benchmark && gap !== null) };
}

// ─── Tile readings ────────────────────────────────────────────────────────────

/** The month a window closes on, and whether that is the latest snapshot («oggi») or a past one. */
export interface WindowEnd {
  endMonth: PeriodMonth;
  /** True when the window ends at the latest snapshot — the only case the reading may say «oggi». */
  endsAtLatest: boolean;
}

/** «oggi» or «a fine dicembre 2024». */
function endLabel(end: WindowEnd): string {
  return end.endsAtLatest ? 'oggi' : `a fine ${monthAndYear(end.endMonth)}`;
}

/** «100 € a fine luglio 2025 oggi valgono 107,3 €; nel Portafoglio 60/40 varrebbero 106,1 €.» */
export function describeGrowthOfHundred(input: {
  baseMonth: PeriodMonth;
  end: WindowEnd;
  portfolioEnd: number;
  benchmarkEnd: number | null;
  benchmarkName: string;
}): Narrative {
  const out: Narrative = [
    figure('100 €'),
    prose(` a fine ${monthAndYear(input.baseMonth)} ${endLabel(input.end)} valgono `),
    signed(indexedEuro(input.portfolioEnd), printed(input.portfolioEnd - 100)),
  ];
  if (input.benchmarkEnd !== null) {
    out.push(prose(`; ${inTheName(input.benchmarkName)} varrebbero `), figure(indexedEuro(input.benchmarkEnd)));
  }
  out.push(prose('.'));
  return out;
}

/**
 * The Sharpe bands of `summarizePerformance`, read as a consequence AND as what the ratio compares:
 * the return above the risk-free rate against the volatility it took to get it.
 */
function sharpeReading(sharpe: number): string {
  if (sharpe >= 1) return 'Il rischio è pagato: il rendimento oltre il tasso privo di rischio supera la volatilità.';
  if (sharpe >= 0) return 'Il rendimento paga poco il rischio: oltre il tasso privo di rischio resta meno della volatilità.';
  return 'Il rischio non è pagato: il portafoglio rende meno del tasso privo di rischio.';
}

/**
 * The tile's reading is the CONSEQUENCE; the volatility and the Sharpe are its first two rows,
 * 40px below, and were printed twice until 2026-09-20. Without a Sharpe there is no consequence to
 * state, so the volatility is the sentence; below the three-month floor the tile says why there is
 * no number instead of printing one.
 */
export function describeRisk(input: { volatility: number | null; sharpeRatio: number | null; monthsMeasured: number }): Narrative {
  if (input.volatility === null) {
    return [prose(`Con ${input.monthsMeasured} ${pluralize(input.monthsMeasured, 'mese misurato', 'mesi misurati')} la volatilità non si calcola: servono almeno 3.`)];
  }
  if (input.sharpeRatio !== null) return [prose(sharpeReading(input.sharpeRatio))];
  return [prose(`Volatilità ${ofThePercent(input.volatility, 1)}`), figure(formatPercentage(input.volatility, 1)), prose(' annua; lo Sharpe non è ancora misurabile.')];
}

/** The block «Sui giorni» of the Rischio tile: its eyebrow names the day the window starts from. */
export interface DailyRiskReading {
  eyebrow: string;
  reading: Narrative;
}

/** «3 giugno 2026» — an Italian ISO day in a sentence. */
function isoDayInSentence(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${monthInSentence(Number(iso.slice(5, 7)))} ${iso.slice(0, 4)}`;
}

/** Below this distance from the peak the last day reads as AT the peak: −0,0% is not a fall. */
const DAILY_AT_PEAK_PCT = -0.05;

/**
 * The risk on the days, beside the monthly one (2026-11-23): under the minimum of returns the
 * sentence says how many there are and how many it takes, never a figure on too few days.
 */
export function describeDailyRisk(risk: DailyRisk): DailyRiskReading {
  const eyebrow = risk.fromIso ? `Sui giorni · dal ${isoDayInSentence(risk.fromIso)}` : 'Sui giorni';
  const floor = `Giorni insufficienti: il rischio sui giorni si accende con ${DAILY_RISK_MIN_RETURNS} rendimenti giornalieri nel periodo`;
  if (risk.returns === 0) return { eyebrow, reading: [prose(`${floor}, e l'archivio non ne ha ancora.`)] };
  if (risk.volatility === null) {
    return { eyebrow, reading: [prose(risk.returns === 1 ? `${floor}, oggi ce n'è uno.` : `${floor}, oggi sono ${risk.returns}.`)] };
  }
  const volatility = figure(formatPercentage(risk.volatility, 1));
  if (risk.maxDrawdown === null || risk.troughIso === null) {
    return { eyebrow, reading: [prose('Sui giorni la volatilità è '), volatility, prose(' annua e il portafoglio non è mai sceso sotto un massimo.')] };
  }
  const reading: Narrative = [
    prose('Sui giorni la volatilità è '),
    volatility,
    prose(' annua e la caduta più profonda da un massimo è '),
    { text: signedPercent(risk.maxDrawdown, 1), mono: true, sign: 'negative' },
    prose(` (il ${isoDayInSentence(risk.troughIso)}).`),
  ];
  if (risk.currentDrawdown !== null && risk.currentDrawdown < DAILY_AT_PEAK_PCT) {
    reading.push(prose(" L'ultimo giorno è a "), { text: signedPercent(risk.currentDrawdown, 1), mono: true, sign: 'negative' }, prose(' dal massimo.'));
  }
  return { eyebrow, reading };
}

/**
 * The tile's block, or null while the archive's read is pending, failed or never asked: the reading
 * is additive, and without its days the tile is the monthly one. A failed read must be asked by
 * `isError`: `useDailySnapshots` answers a month it could not read with no days, so a read that failed
 * whole comes back as `data: []` and would say «l'archivio non ne ha ancora» (collaudo, 2026-11-30).
 */
export function readDailyRisk(result: Pick<DailySnapshotsResult, 'data' | 'isError'>, window: DailyRiskWindow): DailyRiskReading | null {
  if (result.data === undefined || result.isError) return null;
  return describeDailyRisk(computeDailyRisk(result.data, window));
}

/** «9 mesi su 12 positivi (75%); il migliore aprile 2026 (+3,1%), il peggiore marzo 2026 (−3,0%).» */
export function describeConsistency(c: ReturnConsistency): Narrative {
  if (c.totalMonths === 0) return [prose('Nessun mese misurato nel periodo.')];
  const out: Narrative = [
    figure(`${c.positiveMonths} ${pluralize(c.positiveMonths, 'mese', 'mesi')} su ${c.totalMonths}`),
    prose(` ${pluralize(c.positiveMonths, 'positivo', 'positivi')}`),
  ];
  if (c.positiveShare !== null) out.push(prose(' ('), figure(formatPercentage(c.positiveShare, 0)), prose(')'));
  if (c.best && c.worst) {
    const single = c.best.year === c.worst.year && c.best.month === c.worst.month;
    if (single) {
      out.push(prose(`; ${monthAndYear(c.best)} (`), percentSegment(c.best.return), prose(').'));
    } else {
      out.push(
        prose(`; il migliore ${monthAndYear(c.best)} (`),
        percentSegment(c.best.return),
        prose(`), il peggiore ${monthAndYear(c.worst)} (`),
        percentSegment(c.worst.return),
        prose(').'),
      );
    }
  } else {
    out.push(prose('.'));
  }
  return out;
}

/**
 * «Nella base sono entrati 36.921 €, per la maggior parte con l'ingresso del fondo pensione nella
 * base a luglio 2026.»
 *
 * ONE answer (2026-09-20): the capital the return formulas neutralised, and the ONE fact that
 * explains its size. The channels, with their figures and coverage, are the rows under it — a
 * reading that lists them again prints every number of the tile twice. The tile used to open on
 * the ledger's buys minus sells and on the cashflow's savings: two figures no formula reads when
 * the base is a subset, the first of which counted the migration's opening positions as purchases.
 * Both are rows of the tile now, as terms of comparison.
 *
 * A figure is never sign-coloured here: capital coming in is a flow, not a gain.
 */
export function describeContributions(input: {
  capital: CapitalEnteredSummary;
  /** Months measured in the period, for the coverage of a channel that stands alone. */
  totalMonths: number;
  /** The funds' entry into the base, when the period holds it: it is what makes a total ten times the savings. */
  pensionEntry?: { flow: number; month: string | null };
}): Narrative {
  const { capital } = input;
  const out: Narrative = [prose(capital.total >= 0 ? 'Nella base sono entrati ' : 'Dalla base sono usciti '), figure(euro(capital.total))];

  // One channel: the total IS that channel, so it is qualified, not repeated.
  if (capital.channels.length <= 1) {
    const only = capital.channels[0];
    // Savings that went negative are not «entered from» anything: the cashflow spent more than it took in.
    const overspent = only?.key === 'cashflow' && capital.total < 0;
    out.push(prose(!only ? '.' : overspent ? ': il cashflow ha speso più di quanto è entrato.' : `, ${channelQualifier(only, input.totalMonths)}.`));
    return out;
  }

  const largest = capital.channels.reduce((a, b) => (Math.abs(b.amount) > Math.abs(a.amount) ? b : a));
  const entry = input.pensionEntry;
  const entryLeads = largest.key === 'pension' && !!entry && Math.round(entry.flow) > 0 && !!entry.month;
  out.push(
    prose(
      entryLeads
        ? `, per la maggior parte con l'ingresso del fondo pensione nella base a ${monthYearFromKey(entry.month as string)}.`
        : `, per la maggior parte ${channelQualifier(largest, input.totalMonths)}.`,
    ),
  );
  return out;
}

/**
 * What a channel IS, in the reader's words: the measured one names its coverage («in 8 mesi su 9»
 * — the months the cashflow covered are the other row), the others name themselves. «Sul confine»
 * was the module's word, not the reader's (critique 2026-09-20).
 */
function channelQualifier(channel: CapitalEnteredChannel, totalMonths: number): string {
  if (channel.key === 'pension') return 'attraverso i fondi pensione';
  if (channel.key === 'cashflow') return 'dal risparmio del cashflow';
  const coverage =
    channel.months >= totalMonths
      ? totalMonths === 1
        ? 'nel mese'
        : `in tutti i ${totalMonths} mesi`
      : `in ${channel.months} ${pluralize(channel.months, 'mese', 'mesi')} su ${totalMonths}`;
  return `misurati sugli strumenti ${coverage}`;
}

/** «luglio 2026» from a 'YYYY-MM' key. */
function monthYearFromKey(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${monthInSentence(month)} ${year}`;
}

/**
 * «Batte 4 portafogli modello su 6; solo il 90/10 Buffett ha reso di più.» Null while nothing is
 * measured or the portfolio has no return to compare (no comparison → no sentence). A model within
 * a tenth of a point is «alla pari», counted neither as beaten nor as above.
 */
export function describeBenchmarkRanking(ranking: BenchmarkRanking): Narrative | null {
  const compared = ranking.rows.filter((r) => r.annualized !== null && r.delta !== null);
  if (compared.length === 0) return null;
  const above = compared.filter((r) => printedGap(r.delta as number) < 0);
  const tied = compared.filter((r) => printedGap(r.delta as number) === 0);
  const tieClause = tied.length === 1 ? `, alla pari con ${nameWithArticle(tied[0].name)}` : tied.length > 1 ? `, alla pari con ${tied.length}` : '';

  if (above.length === 0 && ranking.beaten > 0) {
    const all = ranking.beaten === compared.length;
    if (compared.length === 1) return [prose(`Batte ${nameWithArticle(compared[0].name)}, l'unico portafoglio modello misurato.`)];
    return all
      ? [prose(`Batte tutti e ${compared.length} i portafogli modello.`)]
      : [prose('Batte '), figure(String(ranking.beaten)), prose(` ${pluralize(ranking.beaten, 'portafoglio modello', 'portafogli modello')} su ${compared.length}${tieClause}.`)];
  }
  if (ranking.beaten === 0) {
    const tail = above.length === 0 ? tieClause.replace(/^, /, '') : `il migliore è ${nameWithArticle(above[0].name)}`;
    return [prose(above.length === 0 ? `Alla pari con ${tied.length === 1 ? nameWithArticle(tied[0].name) : `${tied.length} portafogli modello`}.` : `Nessun portafoglio modello ha reso meno; ${tail}.`)];
  }
  const aboveClause =
    above.length === 1
      ? `solo ${nameWithArticle(above[0].name)} ha reso di più`
      : above.length === 2
        ? `${nameWithArticle(above[0].name)} e ${nameWithArticle(above[1].name)} hanno reso di più`
        : `${above.length} hanno reso di più`;
  return [
    prose('Batte '),
    figure(String(ranking.beaten)),
    prose(` ${pluralize(ranking.beaten, 'portafoglio modello', 'portafogli modello')} su ${compared.length}${tieClause}; ${aboveClause}.`),
  ];
}

/** «Dal registro operazioni hai realizzato +3745 € in totale; il 2026 chiude per ora in perdita (−412 €).» */
export function describeRealizedGains(summary: RealizedGainsSummary, currentYear: number): Narrative {
  const out: Narrative = [prose('Dal registro operazioni hai realizzato '), signed(signedEuro(summary.total), summary.total), prose(' in totale')];
  const latest = summary.years[0];
  // One fiscal year: the total IS that year, and the tile prints no list under it (2026-09-20 — the
  // same 15.743 € was on the tile four times). The running year says «per ora».
  if (summary.years.length === 1 && latest.year === currentYear) {
    return [prose(`Nel ${latest.year} hai realizzato per ora `), signed(signedEuro(latest.amount), latest.amount), prose(' dal registro operazioni.')];
  }
  if (latest.year === currentYear) {
    out.push(
      prose(latest.amount < 0 ? `; il ${latest.year} chiude per ora in perdita (` : `; il ${latest.year} è per ora a `),
      signed(signedEuro(latest.amount), latest.amount),
      prose(latest.amount < 0 ? ').' : '.'),
    );
    return out;
  }
  if (summary.years.length === 1) {
    out.push(prose(`, tutto nel ${latest.year}.`));
    return out;
  }
  const best = summary.years.reduce((a, b) => (b.amount > a.amount ? b : a));
  // A best year that still lost money is not «migliore»: every year lost, this one the least.
  out.push(
    prose(best.amount > 0 ? `; l'anno migliore è il ${best.year} (` : `; tutti gli anni in perdita, il meno pesante il ${best.year} (`),
    signed(signedEuro(best.amount), best.amount),
    prose(').'),
  );
  return out;
}

/** «Dei 199.600 € di oggi, 186.500 € sono capitale immesso e 13.100 € rendimento del mercato.» */
export function describeCapitalAndMarket(last: { netWorth: number; investedBase: number; returns: number }, end: WindowEnd): Narrative {
  const article = ofThePlural(last.netWorth);
  const when = end.endsAtLatest ? ' di oggi' : ` ${endLabel(end)}`;
  const out: Narrative = [
    prose(`${article.charAt(0).toUpperCase()}${article.slice(1)}`),
    figure(euro(last.netWorth)),
    prose(`${when}, `),
    figure(euro(last.investedBase)),
    prose(' sono capitale immesso'),
  ];
  if (last.returns >= 0) {
    out.push(prose(' e '), signed(euro(last.returns), last.returns), prose(' rendimento del mercato.'));
  } else {
    out.push(prose(': il mercato ha tolto '), signed(euro(last.returns), last.returns), prose('.'));
  }
  return out;
}

/**
 * The line under the verdict that names the measured base. It exists because the recurring
 * question is «perché il drawdown non torna con Storico?» — the two pages measure different
 * capitals, and that must be said on the page, not left to deduce.
 *
 * With the pension toggle on the funds are in only from `pensionEntryMonth`, so the line names
 * that month and what a contribution is from then on; a toggle that is on with nothing trackable
 * says why the funds are still out (The Narrative Honesty Rule).
 */
export function describeMeasurementBase(base: Pick<PerformanceBaseResolution, 'options' | 'pensionEntryMonth' | 'pensionFundIds'>): string {
  const { options } = base;
  const hasFunds = base.pensionFundIds.length > 0;
  const excluded = [
    options.includePensionFunds ? null : 'dei fondi pensione',
    options.includeExcludedAssets ? null : "degli asset esclusi dall'allocazione",
    // The liquidity toggle: the cash accounts are out, and what they pay for is a measured flow.
    options.excludeCash ? 'della liquidità (gli acquisti pagati dai conti sono flussi)' : null,
  ].filter((x): x is string => x !== null);
  const fundsIn = options.includePensionFunds && base.pensionEntryMonth !== null;
  const fundsClause = fundsIn ? `i fondi pensione da ${monthYearFromKey(base.pensionEntryMonth!)} (i versamenti sono flussi, non rendimento)` : null;
  const notYet =
    options.includePensionFunds && hasFunds && !fundsIn
      ? ' I fondi pensione restano fuori finché non c’è un versamento registrato o un mese di partenza in Impostazioni.'
      : '';

  if (excluded.length === 0) {
    return fundsClause ? `Base: patrimonio totale, con ${fundsClause}.` : `Base: patrimonio totale.${notYet}`;
  }
  const head = fundsClause ? `Base: portafoglio gestito più ${fundsClause}` : 'Base: portafoglio gestito';
  const list = excluded.length <= 2 ? excluded.join(' e ') : `${excluded.slice(0, -1).join(', ')} e ${excluded[excluded.length - 1]}`;
  return `${head}, al netto ${list}.${notYet}`;
}

// ─── Da dove viene il rendimento ─────────────────────────────────────────────

/** «2%» — the guard's threshold as the screen prints it. */
const residualThreshold = () => formatPercentage(RESIDUAL_ALERT_SHARE * 100, 0);

/** «marzo 2026 (−1850 €, il 4% della base)», the months of the residual guard, at most three, joined. */
function residualMonthsList(months: ResidualMonth[]): Narrative {
  const shown = months.slice(0, 3);
  const out: Narrative = [];
  shown.forEach((m, index) => {
    if (index > 0) out.push(prose(index === shown.length - 1 ? ' e ' : ', '));
    out.push(prose(`${monthAndYear(m.month)} (`), figure(signedEuro(m.unattributed)), prose(`, il ${formatPercentage(m.share * 100, 0)} della base)`));
  });
  if (months.length > shown.length) out.push(prose(` e altri ${months.length - shown.length} mesi`));
  return out;
}

/**
 * The Dettaglio's reading over the full table: «10 strumenti attribuiti su 9 mesi (da gennaio a
 * settembre 2026); −2269 € non attribuibili a uno strumento. In marzo 2026 (−1850 €, il 4% della
 * base) il non attribuito supera il 2% della base di inizio mese: qualcosa ha mosso il totale
 * senza passare dal prezzo di uno strumento — un dividendo incassato, un saldo corretto a mano, una
 * spesa pagata da un conto fuori dal tracciamento.» When the breakdown covers only part of the
 * period, the measured count is named beside the attributed one; the second sentence exists only
 * when the residual guard named a month (`residualMonths`).
 */
export function describeAttributionCoverage(attribution: ReturnAttribution): Narrative {
  const { coverage, rows, unattributed, residualMonths } = attribution;
  if (coverage.attributedMonths === 0 || !coverage.firstAttributed || !coverage.lastAttributed) {
    return [prose('Nessun mese del periodo ha il dettaglio per strumento.')];
  }
  const sameMonth = coverage.attributedMonths === 1;
  const window = sameMonth
    ? monthAndYear(coverage.firstAttributed)
    : `da ${monthInSentence(coverage.firstAttributed.month)}${coverage.firstAttributed.year !== coverage.lastAttributed.year ? ` ${coverage.firstAttributed.year}` : ''} a ${monthAndYear(coverage.lastAttributed)}`;
  const out: Narrative = [
    figure(`${rows.length} ${pluralize(rows.length, 'strumento', 'strumenti')}`),
    prose(` ${pluralize(rows.length, 'attribuito', 'attribuiti')} su `),
    figure(`${coverage.attributedMonths} ${pluralize(coverage.attributedMonths, 'mese', 'mesi')}`),
    prose(` (${window})`),
  ];
  if (coverage.attributedMonths < coverage.measuredMonths) out.push(prose(` dei ${coverage.measuredMonths} misurati`));
  if (Math.abs(Math.round(unattributed)) >= 1) {
    // Uncoloured, like its row in the tile: the residual is a measurement, not a gain or a loss of anything.
    out.push(prose('; '), figure(signedEuro(unattributed)), prose(' non attribuibili a uno strumento'));
  }
  out.push(prose('.'));
  if (residualMonths.length > 0) {
    out.push(
      prose(' In '),
      ...residualMonthsList(residualMonths),
      prose(
        ` il non attribuito supera il ${residualThreshold()} della base di inizio mese: qualcosa ha mosso il totale senza passare dal prezzo di uno strumento — un dividendo incassato, un saldo corretto a mano, una spesa pagata da un conto fuori dal tracciamento.`,
      ),
    );
  }
  return out;
}

/**
 * «Il mercato ha reso +16.836 € da gennaio: Vanguard All-World ne ha portati +16.569 €, MSCI World
 * +2977 €; −2269 € non sono attribuibili a uno strumento (in marzo 2026 oltre il 2% della base).»
 * The gain is the page's own (the TWR numerator over the attributed months), the top instruments
 * are named with their euro effect, and the residual is said, never spread — with the month(s)
 * the residual guard flagged in brackets, so the reader knows WHERE the sum comes from. When only
 * part of the period has a per-instrument breakdown the sentence names the covered window instead
 * of pretending the sum is the period's.
 */
export function describeAttribution(attribution: ReturnAttribution): Narrative {
  const { coverage, rows, gain, unattributed, residualMonths } = attribution;
  if (coverage.attributedMonths === 0) {
    return [prose('Nessun mese del periodo ha il dettaglio per strumento: l’attribuzione parte dagli snapshot che lo registrano.')];
  }

  const partial = coverage.attributedMonths < coverage.measuredMonths && coverage.firstAttributed;
  const window = partial
    ? ` ${inMonths(coverage.attributedMonths)} ${coverage.attributedMonths} ${pluralize(coverage.attributedMonths, 'mese', 'mesi')} con il dettaglio per strumento (da ${monthAndYear(coverage.firstAttributed!)})`
    : '';
  const shownGain = Math.round(gain);
  const lead: Narrative =
    shownGain > 0
      ? [prose('Il mercato ha reso '), signed(signedEuro(gain), gain), prose(window)]
      : shownGain < 0
        ? [prose('Il mercato ha tolto '), signed(signedEuro(gain), gain), prose(window)]
        : [prose(`Il mercato ha chiuso in pari${window}`)];

  if (rows.length === 0) {
    return [...lead, prose(': nessuno strumento ha mosso il rendimento.')];
  }

  const [first, second] = rows;
  const out: Narrative = [...lead, prose(': '), prose(`${first.name} `), prose(first.total >= 0 ? 'ne ha portati ' : 'ne ha tolti '), signed(signedEuro(first.total), first.total)];
  if (second) out.push(prose(`, ${second.name} `), signed(signedEuro(second.total), second.total));
  if (Math.abs(Math.round(unattributed)) >= 1) {
    // Uncoloured, like its row in the tile: the residual is a measurement, not a gain or a loss of anything.
    out.push(prose('; '), figure(signedEuro(unattributed)), prose(' non sono attribuibili a uno strumento'));
    if (residualMonths.length > 0) {
      const named = residualMonths.slice(0, 2).map((m) => monthAndYear(m.month));
      const tail = residualMonths.length > 2 ? ` e altri ${residualMonths.length - 2} mesi` : '';
      out.push(prose(` (in ${named.join(' e ')}${tail} oltre il ${residualThreshold()} della base)`));
    }
  }
  out.push(prose('.'));
  return out;
}

// ─── Dettaglio readings ───────────────────────────────────────────────────────

/**
 * «ROI del 9,8% sul capitale iniziale e CAGR del 7,6%; il tuo timing ha reso l'8,9% (IRR).» A
 * negative value takes a direction word and the absolute figure («ROI negativo dell'8,1%», «ha
 * perso il 2,3%»): an elided article never lands on a minus sign. The ROI names its denominator
 * because that is what it is — a gain over the FIRST month's capital, never the period's return
 * (the cumulative TWR is the Rendimento tile's chip).
 */
export function describeReturnMetrics(m: { roi: number | null; cagr: number | null; moneyWeightedReturn: number | null }): Narrative {
  const absPercent = (value: number) => signed(formatPercentage(Math.abs(printed(value)), 1), printed(value));
  const parts: Narrative[] = [];
  if (m.roi !== null) {
    parts.push([prose(`ROI ${printed(m.roi) < 0 ? 'negativo ' : ''}${ofThePercent(m.roi, 1)}`), absPercent(m.roi), prose(' sul capitale iniziale')]);
  }
  if (m.cagr !== null) {
    parts.push([prose(`CAGR ${printed(m.cagr) < 0 ? 'negativo ' : ''}${ofThePercent(m.cagr, 1)}`), absPercent(m.cagr)]);
  }
  if (parts.length === 0 && m.moneyWeightedReturn === null) return [prose('ROI, CAGR e IRR non sono calcolabili su questo periodo.')];
  const out: Narrative = parts.flatMap((p, i) => (i === 0 ? p : [prose(' e '), ...p]));
  if (m.moneyWeightedReturn !== null) {
    const irr = m.moneyWeightedReturn;
    const verb = printed(irr) < 0 ? 'ha perso' : 'ha reso';
    out.push(prose(`${out.length ? '; il' : 'Il'} tuo timing ${verb} ${articleForPercent(irr, 1)}`), absPercent(irr), prose(' (IRR)'));
  }
  out.push(prose('.'));
  return out;
}

/** «Dal picco di febbraio 2026 alla valle di marzo 2026, poi 2 mesi di risalita fino a maggio 2026.» */
export function describeDrawdownDetail(story: DrawdownStory | null): Narrative {
  if (!story) return [prose('Il portafoglio non è mai sceso sotto un massimo nel periodo.')];
  const head = `Dal picco di ${monthAndYear(story.peak)} alla valle di ${monthAndYear(story.trough)}`;
  if (story.recovery === null || story.monthsToRecover === null) return [prose(`${head}; il recupero non è ancora arrivato.`)];
  return [
    prose(`${head}, poi `),
    figure(`${story.monthsToRecover} ${pluralize(story.monthsToRecover, 'mese', 'mesi')}`),
    prose(` di risalita fino ${toMonthAndYear(story.recovery)}.`),
  ];
}

/** «I dividendi rendono il 3,1% netto sul costo e il 2,6% sul prezzo di oggi.» Null without either. */
export function describeYields(y: { yocNet: number | null; currentYieldNet: number | null }): Narrative | null {
  if (y.yocNet === null && y.currentYieldNet === null) return null;
  if (y.yocNet !== null && y.currentYieldNet !== null) {
    return [
      prose(`I dividendi rendono ${articleForPercent(y.yocNet, 1)}`),
      figure(formatPercentage(y.yocNet, 1)),
      prose(` netto sul costo e ${articleForPercent(y.currentYieldNet, 1)}`),
      figure(formatPercentage(y.currentYieldNet, 1)),
      prose(' sul prezzo di oggi.'),
    ];
  }
  if (y.yocNet !== null) {
    return [prose(`I dividendi rendono ${articleForPercent(y.yocNet, 1)}`), figure(formatPercentage(y.yocNet, 1)), prose(' netto sul costo.')];
  }
  return [
    prose(`I dividendi rendono ${articleForPercent(y.currentYieldNet as number, 1)}`),
    figure(formatPercentage(y.currentYieldNet as number, 1)),
    prose(' netto sul prezzo di oggi; nessun costo medio per lo YOC.'),
  ];
}

/**
 * «31 mesi di storico, con 18.400 € versati nel periodo.» — what the figures beside it are
 * measured ON, for the tile of the AI analysis that answers exactly that.
 *
 * The contribution clause disappears when nothing moved in or out: «con 0 € versati» is a
 * sentence about an absence, and the reading already says how long the window is.
 */
export function describeAnalysisBase(input: { monthsMeasured: number; netCashFlow: number | null }): Narrative {
  const out: Narrative = [
    figure(`${input.monthsMeasured} ${pluralize(input.monthsMeasured, 'mese', 'mesi')}`),
    prose(' di storico'),
  ];
  if (input.netCashFlow !== null && Math.round(input.netCashFlow) !== 0) {
    // The cashflow's savings, named as such: «versati» read as the capital paid into the portfolio,
    // which on a subset base is a different figure (the Contributi tile's).
    const verb = input.netCashFlow > 0 ? 'messi da parte' : 'spesi oltre le entrate';
    out.push(prose(', con '), figure(euro(input.netCashFlow)), prose(` ${verb} nel periodo`));
  }
  out.push(prose('.'));
  return out;
}

/**
 * Who wrote the AI report, for the dialog's «scritto da …» (2026-10-12). The route runs with the
 * server-side fallback: after a decline the report is written — in part or whole — by the
 * fallback model, and the stream names it. Printing the REQUESTED model then would be the claim
 * typed into the copy that `lib/constants/aiModels.ts` exists to prevent. `servedModel` is null
 * until the stream names one (a report from before the stream said so reads as the requested).
 */
export function describeReportAuthor(servedModel: string | null, requestedModel: string): string {
  if (servedModel === null || servedModel === requestedModel) return requestedModel;
  return `${servedModel} (${requestedModel} aveva rifiutato la richiesta)`;
}

// ─── The closed rows' answers (landscape index) ───────────────────────────────

/**
 * The longest answer the landscape index holds whole (2026-10-16): past it the words would be
 * cut beside a figure that is never cut, and a name cut to «Vanguard FTSE…» answers nothing.
 */
const ANSWER_MAX_CHARS = 22;

/** The answer as the index lays it out: each segment trimmed, one gap between them. */
function answerLength(answer: Narrative): number {
  return answer.map((segment) => segment.text.trim()).join(' ').length;
}

/** A signed whole-euro figure, coloured on the PRINTED value; a printed zero has neither sign nor colour. */
function signedEuroAnswer(value: number): NarrativeSegment {
  const text = formatSignedEuro(value, true);
  if (isPrintedZero(text)) return figure(text);
  return { text, mono: true, sign: value < 0 ? 'negative' : 'positive' };
}

export interface PerformanceClosedAnswersInput {
  ranking: BenchmarkRanking;
  capitalEntered: CapitalEnteredSummary;
  /** Null when the row is absent (no base, no snapshot). */
  attribution: ReturnAttribution | null;
  /** The capital chart's last point; null with no chart. */
  lastChartPoint: { returns: number } | null;
  volatility: number | null;
  consistency: ReturnConsistency;
  realizedState: RealizedGainsState;
  realizedSummary: RealizedGainsSummary | null;
}

/**
 * «batte 4 su 6» — the models beaten over the models compared, the count of the reading
 * (`describeBenchmarkRanking`); «batte tutti e 6» when none is above or tied. A tie is counted
 * neither way, as in the reading. Null while nothing is compared (the series still arriving, a
 * portfolio without a TWR): the reading is null then too.
 */
function benchmarkAnswer(ranking: BenchmarkRanking): Narrative | null {
  const compared = ranking.rows.filter((r) => r.annualized !== null && r.delta !== null).length;
  if (compared === 0) return null;
  if (compared > 1 && ranking.beaten === compared) return [prose('batte tutti e'), figure(String(compared))];
  return [prose('batte'), figure(String(ranking.beaten)), prose(`su ${compared}`)];
}

/**
 * «entrati 13.200 €» / «usciti 2300 €» — the capital the return formulas neutralised, in the
 * reading's own verbs (`describeContributions`). A flow, so never coloured.
 */
function contributiAnswer(capital: CapitalEnteredSummary): Narrative {
  return [prose(capital.total >= 0 ? 'entrati' : 'usciti'), figure(euro(capital.total))];
}

/**
 * «Bitcoin +12.400 €» — the instrument that moved the return most, the attribution's first row
 * (largest |total| first). The name is the one the user typed: past `ANSWER_MAX_CHARS` the row
 * keeps its scope rather than print a cut name. Never «mercato +X €» here: Capitale e mercato
 * answers with its own «mercato», on another measure.
 */
function attribuzioneAnswer(attribution: ReturnAttribution | null): Narrative | null {
  if (!attribution || attribution.coverage.attributedMonths === 0) return null;
  const [first] = attribution.rows;
  if (!first) return null;
  const answer: Narrative = [prose(first.name), signedEuroAnswer(first.total)];
  return answerLength(answer) <= ANSWER_MAX_CHARS ? answer : null;
}

/** «mercato +13.100 €» — the net worth minus the capital put in, at the window's end (`describeCapitalAndMarket`). */
function capitaleAnswer(last: { returns: number } | null): Narrative | null {
  if (!last) return null;
  return [prose('mercato'), signedEuroAnswer(last.returns)];
}

/**
 * «volatilità 12,4%» — the Rischio tile's first row. Not the Sharpe (without the AI model the
 * verdict's first sentence prints it) nor the drawdown (the verdict's sequel and THE tile's chip).
 */
function rischioAnswer(volatility: number | null): Narrative | null {
  if (volatility === null) return null;
  return [prose('volatilità'), figure(formatPercentage(volatility, 1))];
}

/**
 * «peggiore −3,0%» — the worst month of the period, as the reading prints it. Not the share of
 * positive months: the verdict's sequel says it as «9 mesi su 12 positivi».
 */
function consistenzaAnswer(consistency: ReturnConsistency): Narrative | null {
  if (consistency.totalMonths === 0 || !consistency.worst) return null;
  return [prose('peggiore'), percentSegment(consistency.worst.return)];
}

/** «totale +3745 €» — every realised gain of the ledger, all-time like the tile. Null on a failed read or nothing to show. */
function plusvalenzeAnswer(state: RealizedGainsState, summary: RealizedGainsSummary | null): Narrative | null {
  if (state !== 'ready' || !summary) return null;
  return [prose('totale'), signedEuroAnswer(summary.total)];
}

/**
 * What each closed row of Rendimenti answers in the landscape index (2026-10-16): one figure per
 * row that the strip, THE tile and the verdict's first sentence do not print, read from what the
 * page already computed; null where the row keeps its scope. Keyed by `PERFORMANCE_SECTION_IDS`.
 */
export function describePerformanceClosedAnswers(input: PerformanceClosedAnswersInput): RowAnswerMap {
  return {
    [PERFORMANCE_SECTION_IDS.benchmark]: benchmarkAnswer(input.ranking),
    [PERFORMANCE_SECTION_IDS.contributi]: contributiAnswer(input.capitalEntered),
    [PERFORMANCE_SECTION_IDS.attribuzione]: attribuzioneAnswer(input.attribution),
    [PERFORMANCE_SECTION_IDS.capitale]: capitaleAnswer(input.lastChartPoint),
    [PERFORMANCE_SECTION_IDS.rischio]: rischioAnswer(input.volatility),
    [PERFORMANCE_SECTION_IDS.consistenza]: consistenzaAnswer(input.consistency),
    [PERFORMANCE_SECTION_IDS.plusvalenze]: plusvalenzeAnswer(input.realizedState, input.realizedSummary),
  };
}

/** The Rischio tile's words about the risk-free rate its ratios read (lib/utils/riskFreeRate.ts). */
export interface RiskFreeBasis {
  /** Before the rate in the aside: «BTP medio 4,10%», «RF 2,5%». */
  asideLabel: string;
  /** Decimals of the rate in the aside: a yield is quoted to two, the fixed value keeps its one. */
  asideDecimals: number;
  /** After the rate, when the reference could not be read. */
  asideNote: string | null;
  /** The sentence of «Come si calcola». */
  method: string;
  /** The months of the period the series has not published yet, in words; `null` without any. */
  carried: string | null;
}

/**
 * Which risk-free rate the period's Sharpe and Sortino read, said three ways: the BTP averaged
 * over the measured months, the account's fixed value, or that value because the BTP could not be
 * read — declared, never a silent default. An absent source is a payload computed before the BTP
 * existed (a restored copy): the fixed value, as it was.
 */
export function describeRiskFreeBasis(source: RiskFreeSource | undefined, carriedMonths = 0): RiskFreeBasis {
  if (source === 'btp10y') {
    return {
      asideLabel: 'BTP medio',
      asideDecimals: 2,
      asideNote: null,
      method:
        'Sharpe e Sortino usano il tasso privo di rischio del periodo: il rendimento medio del BTP a 10 anni nei mesi misurati (serie mensile della BCE); il Sortino conta solo i mesi negativi.',
      carried:
        carriedMonths <= 0
          ? null
          : carriedMonths === 1
            ? "L'ultimo mese non è ancora pubblicato: vale l'ultimo rendimento noto."
            : `Gli ultimi ${carriedMonths} mesi non sono ancora pubblicati: valgono l'ultimo rendimento noto.`,
    };
  }
  if (source === 'fallback') {
    return {
      asideLabel: 'RF',
      asideDecimals: 1,
      asideNote: 'BTP non letto',
      method:
        'Il rendimento del BTP non è stato letto: Sharpe e Sortino usano il valore fisso delle Impostazioni (RF); il Sortino conta solo i mesi negativi.',
      carried: null,
    };
  }
  return {
    asideLabel: 'RF',
    asideDecimals: 1,
    asideNote: null,
    method: 'Sharpe e Sortino usano il tasso privo di rischio (RF) delle Impostazioni; il Sortino conta solo i mesi negativi.',
    carried: null,
  };
}
