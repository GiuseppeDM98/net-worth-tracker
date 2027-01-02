/**
 * Storico's words: the verdict that answers «come sono arrivato qui?» before any number, and
 * the reading line under each tile of that page.
 *
 * Same design as the other `*Narrative.ts` modules: every function is pure and returns a
 * `Narrative` (segments flagged `mono`/`sign`) rendered by `NarrativeText`; the phrasings are
 * pinned by tests, and a sentence never claims what the data cannot support — a missing input
 * drops its clause, never a placeholder (DESIGN.md → The Narrative Honesty Rule).
 *
 * The one thing this page must never confuse: its growth rate is WEALTH growth, contributions
 * included, and the sentence says so («il 19,4% l'anno, versamenti inclusi»); Rendimenti's
 * CAGR is an investment return. Both are honest; naming the basis is what keeps them apart.
 *
 * Percentages go through chartService's it-IT formatter (comma decimals), currency through
 * `cachedFormatCurrencyEUR` (no-break space before €) — AGENTS.md → Italian Localization.
 */

import { cachedFormatCurrencyEUR, formatEuroMinus } from '@/lib/utils/formatters';
import { formatPercentage } from '@/lib/services/chartService';
import { MONTH_NAMES } from '@/lib/constants/months';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { articleForPercent, atThePercent, monthWithPrepositionA } from '@/lib/utils/patrimonioNarrative';
import { cutOnlyWhenLong, restLabelOf } from '@/lib/utils/closedVerdict';
import type { Narrative, NarrativeSegment, PageVerdictModel, VerdictTone } from '@/lib/utils/narrative';
import type { DoublingMode, DoublingTimeSummary } from '@/types/assets';
import type { CompositionCut, CompositionSeries } from '@/lib/utils/historyComposition';
import type { RowAnswerMap } from '@/components/ui/row-answers';
import { runningSinceMonth, STORICO_SECTION_IDS, type AllTimeHigh, type DoublingProjection, type DriverYear, type GrowthPace, type GrowthSummary, type LaborMetrics, type MonthlyMoves, type OtherIncomeCategory, type PeriodMonth } from '@/lib/utils/storicoSummary';
import type { MonthAssetBreakdown } from '@/lib/utils/snapshotAssetBreakdown';
import type { GrowthDrivers, MonthlyGrowthDrivers } from '@/lib/utils/growthDrivers';
import { isMaterialOtherChange } from '@/lib/utils/salesNarrative';
import { describeMonthNoteName, type MonthNoteView } from '@/lib/utils/monthNoteView';

// ─── Formatting helpers ───────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });
const MINUS = '−';

/** True when a formatted figure is a zero («0 €», «0,0%», «0,0 pp»): the sign is decided on the text the screen prints (The Comma Rule). */
function isPrintedZero(text: string): boolean {
  return !/[1-9]/.test(text);
}

/** A mono segment signed and coloured on the PRINTED value; a printed zero gets neither. */
function signedOn(unsigned: string, value: number, coloured: boolean): NarrativeSegment {
  if (isPrintedZero(unsigned) || value === 0) return { text: unsigned, mono: true };
  const negative = value < 0;
  const text = `${negative ? MINUS : '+'}${unsigned}`;
  return coloured ? { text, mono: true, sign: negative ? 'negative' : 'positive' } : { text, mono: true };
}

/** «+4930 €», «−130 €», «0 €» — signed and coloured on the printed amount; a printed zero has neither. */
function signedCurrency(value: number): NarrativeSegment {
  return signedOn(cachedFormatCurrencyEUR(Math.abs(value), true), value, true);
}

/** «+4930 €» set in mono with a typographic sign but NO colour: a flow (a buy, a deposit) is neither a gain nor a loss. */
function signedFlow(value: number): NarrativeSegment {
  return signedOn(cachedFormatCurrencyEUR(Math.abs(value), true), value, false);
}

/** An unsigned euro amount without cents, coloured by the sign of the printed value. */
function currencyWithSign(value: number): NarrativeSegment {
  const text = cachedFormatCurrencyEUR(Math.abs(value), true);
  if (isPrintedZero(text) || value === 0) return { text, mono: true };
  return { text, mono: true, sign: value < 0 ? 'negative' : 'positive' };
}

function amount(value: number): NarrativeSegment {
  return figure(cachedFormatCurrencyEUR(Math.abs(value), true));
}

/** «+236,4%», «−4,1%», «0,0%» — a printed zero has no sign and no colour. */
function signedPercent(value: number, decimals = 1): NarrativeSegment {
  return signedOn(formatPercentage(Math.abs(value), decimals), value, true);
}

/** «+2,4 pp», «0,0 pp» — a share drift is neither a gain nor a loss, so it stays uncoloured. */
function points(deltaPp: number): NarrativeSegment {
  return signedOn(`${formatPercentage(Math.abs(deltaPp), 1).replace('%', '')} pp`, deltaPp, false);
}

/** «ottobre 2022» */
export function formatPeriodMonth(period: PeriodMonth): string {
  return `${MONTH_NAMES[period.month - 1].toLowerCase()} ${period.year}`;
}

/** «ott 2022» */
export function formatPeriodMonthShort(period: PeriodMonth): string {
  return `${MONTH_NAMES_SHORT[period.month - 1].toLowerCase()} ${period.year}`;
}

/** «a ottobre 2022» / «ad agosto 2024» */
export function atPeriodMonth(period: PeriodMonth): string {
  return `${monthWithPrepositionA(period.month)} ${period.year}`;
}

/** «3 anni e 1 mese», «1 anno», «5 mesi», «meno di un mese». */
export function formatDurationLong(months: number): string {
  const whole = Math.max(0, Math.round(months));
  if (whole === 0) return 'meno di un mese';
  const years = Math.floor(whole / 12);
  const rest = whole % 12;
  const yearPart = years === 0 ? '' : years === 1 ? '1 anno' : `${years} anni`;
  const monthPart = rest === 0 ? '' : rest === 1 ? '1 mese' : `${rest} mesi`;
  if (yearPart && monthPart) return `${yearPart} e ${monthPart}`;
  return yearPart || monthPart;
}

/** «3a 1m», «2a», «5m» — the row form. */
export function formatDurationShort(months: number): string {
  const whole = Math.max(0, Math.round(months));
  const years = Math.floor(whole / 12);
  const rest = whole % 12;
  if (years === 0) return `${rest}m`;
  return rest === 0 ? `${years}a` : `${years}a ${rest}m`;
}

function joinClauses(parts: Narrative[], separator: string): Narrative {
  return parts.flatMap((part, i) => (i === 0 ? part : [prose(separator), ...part]));
}

// ─── Verdict ──────────────────────────────────────────────────────────────────

export interface StoricoVerdictInput {
  growth: GrowthSummary | null;
  moves: MonthlyMoves;
  pace: GrowthPace;
  /** When the last completed doubling closed; null without one. */
  lastDoubling: PeriodMonth | null;
}

function resolveHeadline(input: StoricoVerdictInput): { headline: string; tone: VerdictTone } {
  const { growth, pace } = input;
  if (!growth) return { headline: 'Lo storico comincia con il primo snapshot.', tone: 'neutral' };
  if (growth.snapshotCount === 1) return { headline: `Lo storico comincia da ${formatPeriodMonth(growth.first)}.`, tone: 'neutral' };
  if (growth.delta < 0) return { headline: 'Il patrimonio è sotto il punto di partenza.', tone: 'negative' };
  if (growth.delta === 0) return { headline: "Il patrimonio è dov'era al primo snapshot.", tone: 'neutral' };
  switch (pace.verdict) {
    case 'accelerating':
      return { headline: 'Il patrimonio è cresciuto, e sta accelerando.', tone: 'positive' };
    case 'steady':
      return { headline: 'Il patrimonio cresce al ritmo di sempre.', tone: 'positive' };
    case 'slowing':
      return { headline: 'Il patrimonio è cresciuto, ma ha rallentato.', tone: 'positive' };
    case 'losing':
      return { headline: "Il patrimonio è cresciuto, ma nell'ultimo anno ha perso.", tone: 'warning' };
    default:
      return { headline: 'Il patrimonio è cresciuto dal primo snapshot.', tone: 'positive' };
  }
}

/** «(+236,4%, il 19,4% l'anno, versamenti inclusi)» — the parenthesis after the growth amount. */
function growthParenthesis(growth: GrowthSummary): Narrative {
  if (growth.growthPct === null) return [];
  const inner: Narrative = [signedPercent(growth.growthPct, 1)];
  if (growth.cagr !== null) {
    const article = growth.cagr < 0 ? '' : articleForPercent(growth.cagr, 1);
    // «versamenti inclusi» is the base of the rate printed before it (The Binding-Clause Rule): it
    // sits in the first sentence anyway, and the flag keeps it there if the cut ever moves.
    inner.push(prose(`, ${article}`), growth.cagr < 0 ? signedPercent(growth.cagr, 1) : figure(formatPercentage(Math.abs(growth.cagr), 1)), { text: " l'anno, versamenti inclusi", binding: true });
  }
  return [prose(' ('), ...inner, prose(')')];
}

function paceSentence(pace: GrowthPace): Narrative {
  if (pace.trailingDelta === null) return [];
  if (pace.verdict === 'losing' || pace.trailingDelta < 0) {
    return [prose(" Nell'ultimo anno ha perso "), currencyWithSign(pace.trailingDelta), prose('.')];
  }
  const head: Narrative = [prose(" Nell'ultimo anno è salito di "), currencyWithSign(pace.trailingDelta)];
  // «sopra la media di una perdita» says nothing honest: the growth clause already says the history fell.
  if (pace.verdict === null || pace.lifetimeMonthly === null || pace.lifetimeMonthly <= 0) return [...head, prose('.')];
  const comparison = pace.verdict === 'accelerating' ? 'sopra la media di ' : pace.verdict === 'slowing' ? 'sotto la media di ' : 'in linea con la media di ';
  return [...head, prose(`, ${comparison}`), amount(pace.lifetimeMonthly * 12), prose(" l'anno.")];
}

export function buildStoricoVerdict(input: StoricoVerdictInput): PageVerdictModel {
  const { headline, tone } = resolveHeadline(input);
  const { growth, moves, pace, lastDoubling } = input;

  if (!growth) {
    return {
      headline,
      tone,
      sentence: [prose('Ogni snapshot è la fotografia di fine mese del patrimonio: se hai almeno uno strumento ne viene salvato uno da solo ogni sera, oppure creane uno dalla Panoramica o aggiungi un mese passato da qui.')],
    };
  }
  if (growth.snapshotCount === 1) {
    return { headline, tone, sentence: [prose('Un solo snapshot ('), amount(growth.first.value), prose('): la crescita si misura dal secondo.')] };
  }

  const verb = growth.delta < 0 ? 'è sceso di ' : growth.delta === 0 ? 'è rimasto a ' : 'è cresciuto di ';
  const sentence: Narrative = [
    prose(`Dal primo snapshot (${formatPeriodMonth(growth.first)}) il patrimonio ${verb}`),
    growth.delta === 0 ? amount(growth.latest.value) : currencyWithSign(growth.delta),
    ...growthParenthesis(growth),
    prose('.'),
  ];
  // Where a phone cuts (2026-12; The Binding-Clause Rule): after the growth and its yearly rate, whose
  // base «versamenti inclusi» stays in view. The best month, the last doubling and the last year's
  // pace go behind «Il perché».
  const leadLength = sentence.length;

  const milestones: Narrative[] = [];
  if (moves.best) milestones.push([prose(`Il mese migliore è stato ${formatPeriodMonth(moves.best)} (`), signedCurrency(moves.best.delta), prose(')')]);
  if (lastDoubling) milestones.push([prose(`${moves.best ? "l'ultimo" : "L'ultimo"} raddoppio ${atPeriodMonth(lastDoubling)}`)]);
  const pacePart = paceSentence(pace);
  const rest: Narrative = [...(milestones.length > 0 ? [prose(' '), ...joinClauses(milestones, ', '), prose('.')] : []), ...pacePart];

  const behind = [moves.best && STORICO_BEST_MONTH_LABEL, lastDoubling && STORICO_DOUBLING_LABEL, pacePart.length > 0 && STORICO_REST_LABEL];
  const titleOnlyRestLabel = restLabelOf([STORICO_GROWTH_LABEL, ...behind]) ?? undefined;
  if (rest.length === 0) return { headline, tone, sentence, titleOnlyRestLabel };
  const cut: PageVerdictModel = {
    headline,
    tone,
    sentence: [...sentence, ...rest],
    leadLength,
    restLabel: restLabelOf(behind) ?? undefined,
    titleOnlyRestLabel,
  };
  // The last year always waits behind «Il perché»: the strip's «Ultimi 12 mesi» opens it.
  if (pacePart.length > 0) return cut;
  // A history shorter than a year is two or three lines in all: the button would take more room than the
  // line it hides, so the paragraph stays whole (owner, 2026-12-24).
  const whole = cutOnlyWhenLong(cut);
  return whole === cut ? cut : { ...whole, titleOnlyRestLabel };
}

/** What «Il perché» opens on Storico: the last year's pace… */
export const STORICO_REST_LABEL = "l'ultimo anno";
/** …the best month and the last doubling, each by its name (owner, 2026-12-24)… */
const STORICO_BEST_MONTH_LABEL = 'il mese migliore';
const STORICO_DOUBLING_LABEL = "l'ultimo raddoppio";
/** …and, when the strip prints the growth too, the first sentence. */
const STORICO_GROWTH_LABEL = 'la crescita';

/** What a closed row of Storico says beside its eyebrow (The Closed-Row Rule): words, never an amount. */
export const STORICO_CLOSED_ASIDES = {
  composizione: 'per classe',
  valore: 'per strumento',
} as const;

// ─── Evoluzione ───────────────────────────────────────────────────────────────

/**
 * «Al massimo storico: 68 mesi su 82 in crescita, il peggiore marzo 2020 (−8300 €).» The
 * verdict already names the best month, so this tile names the worst — no row twice. The month still
 * running is the worst «finora» (owner, 2026-12-29): its snapshot is rewritten every evening.
 */
export function describeEvolution({ ath, moves, currentMonth }: { ath: AllTimeHigh | null; moves: MonthlyMoves; currentMonth: { year: number; month: number } }): Narrative | null {
  if (!ath || moves.measuredMonths === 0) return null;
  const opening: Narrative = ath.isAtHigh
    ? [prose('Al massimo storico')]
    : [
        amount(ath.gap),
        ...(ath.gapPct === null ? [] : [prose(' ('), figure(formatPercentage(Math.abs(ath.gapPct), 1)), prose(')')]),
        prose(` sotto il massimo di ${formatPeriodMonth(ath.peak)}`),
      ];
  const isWorstRunning = moves.worst?.year === currentMonth.year && moves.worst.month === currentMonth.month;
  const worst: Narrative = moves.worst
    ? [prose(`il peggiore ${isWorstRunning ? 'finora ' : ''}${formatPeriodMonth(moves.worst)} (`), signedCurrency(moves.worst.delta), prose(')')]
    : [prose('nessun mese in calo')];
  return [...opening, prose(': '), figure(String(moves.risingMonths)), prose(' mesi su '), figure(String(moves.measuredMonths)), prose(' in crescita, '), ...worst, prose('.')];
}

/** «set 2019 → lug 2026» — the Evoluzione tile's aside. */
export function describeEvolutionAside(growth: GrowthSummary): string {
  return `${formatPeriodMonthShort(growth.first)} → ${formatPeriodMonthShort(growth.latest)}`;
}

/** «dal set 2019 · 83 rilevazioni» — the compact header's description. */
export function describeStoricoHeader(growth: GrowthSummary | null): string | undefined {
  if (!growth) return undefined;
  if (growth.snapshotCount === 1) return `${formatPeriodMonthShort(growth.first)} · 1 rilevazione`;
  return `dal ${formatPeriodMonthShort(growth.first)} · ${growth.snapshotCount} rilevazioni`;
}

// ─── Raddoppi ─────────────────────────────────────────────────────────────────

export interface DoublingsInput {
  summary: DoublingTimeSummary;
  mode: DoublingMode;
  projection: DoublingProjection | null;
}

/**
 * «Raddoppiato una volta, ad ottobre 2022 in 3 anni e 1 mese; il prossimo raddoppio è al 66% e
 * al ritmo dell'ultimo anno arriva a gennaio 2028.» In threshold mode the amounts are named.
 */
export function describeDoublings({ summary, mode, projection }: DoublingsInput): Narrative {
  const completed = summary.milestones.filter((m) => m.isComplete);
  const current = summary.currentDoublingInProgress;
  const isThreshold = mode === 'threshold';
  const last = completed[completed.length - 1] ?? null;

  const progress: Narrative = [];
  if (current && current.progressPercentage !== undefined) {
    const subject = completed.length === 0 ? 'il primo' : 'il prossimo';
    // «Nessun raddoppio ancora: il primo è al 45%» — the noun was just said.
    const noun = isThreshold || completed.length === 0 ? '' : ' raddoppio';
    const target = isThreshold && current.thresholdValue ? [prose(' ('), amount(current.thresholdValue), prose(')')] : [];
    const pct = Math.round(current.progressPercentage);
    progress.push(prose(`${subject}${noun}`), ...target);
    if (pct <= 0) {
      // chartService caps the progress at 99 but never floors it: below the start the row's track is
      // empty, and the sentence says what is true instead of printing a negative progress.
      progress.push(prose(current.progressPercentage < 0 ? ' è sotto il punto di partenza' : ' non è ancora iniziato'));
    } else {
      progress.push(prose(` è ${atThePercent(pct, 0)}`), figure(`${pct}%`));
    }
    if (projection) progress.push(prose(` e al ritmo dell'ultimo anno arriva ${atPeriodMonth(projection.eta)}`));
  }

  if (!last) {
    const head = isThreshold ? 'Nessun traguardo ancora' : 'Nessun raddoppio ancora';
    return progress.length > 0 ? [prose(`${head}: `), ...progress, prose('.')] : [prose(`${head}.`)];
  }

  const head: Narrative = [];
  if (isThreshold) {
    const n = completed.length;
    head.push(prose(n === 1 ? 'Superato un traguardo (' : `Superati ${n} traguardi, l'ultimo (`), amount(last.thresholdValue ?? last.endValue), prose(`) ${atPeriodMonth(last.endDate)} in ${formatDurationLong(last.durationMonths)}`));
  } else {
    const n = completed.length;
    head.push(prose(n === 1 ? `Raddoppiato una volta, ${atPeriodMonth(last.endDate)}` : `Raddoppiato ${n} volte, l'ultima ${atPeriodMonth(last.endDate)}`), prose(` in ${formatDurationLong(last.durationMonths)}`));
  }
  return progress.length > 0 ? [...head, prose('; '), ...progress, prose('.')] : [...head, prose('.')];
}

// ─── Composizione ─────────────────────────────────────────────────────────────

/** The subject of each band as it reads in a sentence, with the verb «pesare» agreeing with it. */
const BAND_SUBJECTS: Record<string, { subject: string; plural: boolean }> = {
  equity: { subject: 'le azioni', plural: true },
  bonds: { subject: 'le obbligazioni', plural: true },
  crypto: { subject: 'le criptovalute', plural: true },
  realestate: { subject: 'gli immobili', plural: true },
  cash: { subject: 'la liquidità', plural: false },
  commodity: { subject: 'le materie prime', plural: true },
  trendFollowing: { subject: 'il Trend Following', plural: false },
  carry: { subject: 'il Carry', plural: false },
  pension: { subject: 'la Previdenza', plural: false },
  residual: { subject: 'il non attribuito', plural: false },
};

function bandSubject(key: string, label: string): { subject: string; plural: boolean } {
  return BAND_SUBJECTS[key] ?? { subject: label.toLowerCase(), plural: false };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function driftClause(deltaPp: number | null): Narrative {
  return deltaPp === null ? [] : [prose(' ('), points(deltaPp), prose(' in un anno)')];
}

/**
 * Asset-class cut: «Le azioni pesano il 57,0% del patrimonio (+2,4 pp in un anno) e le
 * obbligazioni il 17,0%; la Previdenza è il 7,5%.» Liquidity cut: «Il 71,2% del patrimonio è
 * liquido (+1,2 pp in un anno), il 28,8% illiquido.» Reads the series' own breakdown — the
 * maths stays in `historyComposition.ts`.
 */
export function describeComposition(series: CompositionSeries, cut: CompositionCut): Narrative | null {
  const breakdown = series.breakdown;
  if (breakdown.length === 0) return null;

  if (cut === 'liquidity') {
    const liquid = breakdown.find((b) => b.key === 'liquid');
    const illiquid = breakdown.find((b) => b.key === 'illiquid');
    const residual = breakdown.find((b) => b.key === 'residual');
    const parts: Narrative = [];
    if (liquid) {
      parts.push(prose(capitalize(articleForPercent(liquid.sharePct, 1))), figure(formatPercentage(liquid.sharePct, 1)), prose(' del patrimonio è liquido'), ...driftClause(liquid.deltaPp));
      if (illiquid) parts.push(prose(`, ${articleForPercent(illiquid.sharePct, 1)}`), figure(formatPercentage(illiquid.sharePct, 1)), prose(' illiquido'));
    } else if (illiquid) {
      parts.push(prose(capitalize(articleForPercent(illiquid.sharePct, 1))), figure(formatPercentage(illiquid.sharePct, 1)), prose(' del patrimonio è illiquido'), ...driftClause(illiquid.deltaPp));
    }
    if (residual) parts.push(prose(`; ${articleForPercent(residual.sharePct, 1)}`), figure(formatPercentage(residual.sharePct, 1)), prose(' non è attribuito'));
    parts.push(prose('.'));
    return parts;
  }

  const [top, second] = breakdown;
  const topSubject = bandSubject(top.key, top.label);
  const parts: Narrative = [
    prose(`${capitalize(topSubject.subject)} ${topSubject.plural ? 'pesano' : 'pesa'} ${articleForPercent(top.sharePct, 1)}`),
    figure(formatPercentage(top.sharePct, 1)),
    prose(' del patrimonio'),
    ...driftClause(top.deltaPp),
  ];
  if (second) {
    parts.push(prose(` e ${bandSubject(second.key, second.label).subject} ${articleForPercent(second.sharePct, 1)}`), figure(formatPercentage(second.sharePct, 1)));
  }
  const pension = breakdown.find((b) => b.key === 'pension');
  if (pension && pension !== top && pension !== second) {
    parts.push(prose(`; la Previdenza è ${articleForPercent(pension.sharePct, 1)}`), figure(formatPercentage(pension.sharePct, 1)));
  }
  parts.push(prose('.'));
  return parts;
}

// ─── Driver ───────────────────────────────────────────────────────────────────

/**
 * «Nel 2025 il patrimonio è cresciuto di 44.966 € (+18,2%): 23.678 € dal risparmio e 21.288 €
 * dal mercato.» — the growth, then the two ENGINES with the heavier one first. A running year
 * names its window — «Da gennaio ad agosto 2026» — because its savings are counted on the same
 * months as its growth. A negative half is said in words («mentre il mercato ha tolto», «hai
 * speso … più di quanto hai incassato»). The sentence carries no share: a percentage of the two
 * engines has no referent once four more parts follow, and the tile's split bar draws it. What
 * else moved the growth closes the sentence as ONE figure (`describeDriverRest`); the parts are
 * the tile's ledger (`buildDriverLedger`), where they add up in sight.
 */
export function describeDrivers(input: { row: DriverYear; isRunning: boolean } | null): Narrative | null {
  if (!input) return null;
  const { row, isRunning } = input;
  const total = row.netWorthGrowth;
  const opening = isRunning ? `${describeRunningWindow(row)} il patrimonio ` : `Nel ${row.year} il patrimonio `;
  const verb = total > 0 ? 'è cresciuto di ' : total < 0 ? 'è sceso di ' : "è rimasto dov'era";
  const pct: Narrative = total !== 0 && typeof row.growthPct === 'number' ? [prose(' ('), signedPercent(row.growthPct, 1), prose(')')] : [];
  const head: Narrative = total === 0 ? [prose(`${opening}${verb}`)] : [prose(`${opening}${verb}`), currencyWithSign(total), ...pct];

  const savingsPositive = row.netSavings >= 0;
  const marketPositive = row.market >= 0;
  let tail: Narrative;
  if (savingsPositive && marketPositive) {
    const savings: Narrative = [amount(row.netSavings), prose(' dal risparmio')];
    const market: Narrative = [amount(row.market), prose(' dal mercato')];
    const [first, second] = row.market > row.netSavings ? [market, savings] : [savings, market];
    tail = [...first, prose(' e '), ...second];
  } else if (savingsPositive) {
    tail = [amount(row.netSavings), prose(' dal risparmio, mentre il mercato ha tolto '), amount(row.market)];
  } else if (marketPositive) {
    tail = [amount(row.market), prose(' dal mercato, ma hai speso '), amount(row.netSavings), prose(' più di quanto hai incassato')];
  } else {
    tail = [prose('il mercato ha tolto '), amount(row.market), prose(' e hai speso '), amount(row.netSavings), prose(' più di quanto hai incassato')];
  }
  return [...head, prose(': '), ...tail, prose('.'), ...describeDriverRest(row)];
}

/**
 * The causes inside «altre», by the ledger's labels, the ones printed as zero dropped. Every cause
 * is named when they are the whole rest (owner, 2026-12-16; «di altre variazioni» with two or more
 * until then): the reading says what the ledger under it says.
 */
function otherCauses(row: Pick<GrowthDrivers, 'otherProperties' | 'otherPension' | 'otherHoldings' | 'otherAccounts'>): Array<{ value: number; label: string }> {
  return [
    { value: row.otherProperties, label: 'di valore degli immobili' },
    { value: row.otherPension, label: 'di fondo pensione non tracciato' },
    { value: row.otherHoldings, label: 'di quantità fuori dal registro' },
    { value: row.otherAccounts, label: 'di saldi dei conti' },
  ].filter((part) => !isPrintedZero(signedFlow(part.value).text));
}

/**
 * What moved the growth besides the two engines, as ONE clause, so the sentence adds up without
 * listing four signed figures (it carried eight until 2026-09-20; the parts are the ledger's):
 * - a single part is named: « Il resto: −4091 € di tasse stimate sulle vendite.» — the tax a loss
 *   (signed and coloured), a mortgage, a contribution or the other changes a FLOW (uncoloured);
 * - «altre» alone is named cause by cause: « Il resto: +2000 € di valore degli immobili e −300 € di
 *   saldi dei conti.», said only when one of them is material (`isMaterialOtherChange`: mostly
 *   timing — a card debited next month); two that cancel out are still two facts;
 * - several parts are netted: « Il resto, voce per voce qui sotto, vale +4638 €.» — a flow, since
 *   it mixes a loss with flows.
 * A part printed as zero does not count.
 */
export function describeDriverRest(row: Omit<GrowthDrivers, 'isMarketMeasured'>): Narrative {
  const named: Array<{ segment: NarrativeSegment; label: string }> = [
    { segment: signedCurrency(-row.taxes), label: 'di tasse stimate sulle vendite' },
    { segment: signedFlow(row.debtRepaid), label: 'di mutuo rimborsato' },
    { segment: signedFlow(row.pensionContributions), label: 'di versamenti al fondo pensione' },
  ].filter((part) => !isPrintedZero(part.segment.text));
  const hasOther = !isPrintedZero(signedFlow(row.other).text);
  if (named.length === 0) {
    const causes = otherCauses(row);
    if (!causes.some((cause) => isMaterialOtherChange(cause.value, row.netWorthGrowth))) return [];
    const list = causes.flatMap((cause, i): Narrative => [
      ...(i === 0 ? [] : [prose(i === causes.length - 1 ? ' e ' : ', ')]),
      signedFlow(cause.value),
      prose(` ${cause.label}`),
    ]);
    return [prose(' Il resto: '), ...list, prose('.')];
  }
  if (named.length === 1 && !hasOther) return [prose(' Il resto: '), named[0].segment, prose(` ${named[0].label}.`)];
  const net = signedFlow(-row.taxes + row.debtRepaid + row.pensionContributions + row.other);
  if (isPrintedZero(net.text)) return [prose(' Il resto, voce per voce qui sotto, si compensa.')];
  return [prose(' Il resto, voce per voce qui sotto, vale '), net, prose('.')];
}

/**
 * The remainder row of a list that must add up ON SCREEN: the printed total minus the printed
 * parts, in whole euros. Rounding each figure on its own drifts by a euro or two; the remainder
 * row is a residual by definition, so the drift is its to carry («Saldi dei conti», in the Driver
 * and in «Lavoro e investimenti»).
 */
export function reconcileRemainder(total: number, parts: number[]): number {
  return Math.round(total) - parts.reduce((sum, part) => sum + Math.round(part), 0);
}

/**
 * «+5364 €», «−130 €», «0 €» — a Driver figure in whole euros, signed, a printed zero bare: the
 * ledger's rows, the bars' hover and their table (`DriverTile`). The strip's «Risparmio {anno}» cell
 * prints the same text (`__tests__/storicoSummary.test.ts` holds the identity, since 2026-10-14).
 */
export function formatDriverEuro(value: number): string {
  if (Math.abs(Math.round(value)) < 1) return cachedFormatCurrencyEUR(0, true);
  return `${value >= 0 ? '+' : MINUS}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;
}

/** How a ledger row is printed: a `flow` signed and uncoloured, the `market` and the `total` coloured by their sign, a `loss` always in the loss token. */
export type DriverLedgerKind = 'flow' | 'market' | 'loss' | 'total';

export interface DriverLedgerRow {
  key: 'savings' | 'market' | 'taxes' | 'debtRepaid' | 'pensionContributions' | 'otherProperties' | 'otherPension' | 'otherHoldings' | 'otherAccounts' | 'total';
  label: string;
  value: number;
  kind: DriverLedgerKind;
}

/** The named parts of «altre», in whole euros; the accounts are not here, they are the remainder (`accountsRow`). */
function namedOtherRows(row: Pick<GrowthDrivers, 'otherProperties' | 'otherPension' | 'otherHoldings'>): DriverLedgerRow[] {
  return [
    { key: 'otherProperties', label: 'Valore degli immobili', value: Math.round(row.otherProperties), kind: 'flow' },
    { key: 'otherPension', label: 'Fondo pensione non tracciato', value: Math.round(row.otherPension), kind: 'flow' },
    { key: 'otherHoldings', label: 'Quantità fuori dal registro', value: Math.round(row.otherHoldings), kind: 'flow' },
  ];
}

/** «Saldi dei conti», the remainder of the rows above it; no row for a zero. */
function accountsRow(remainder: number): DriverLedgerRow[] {
  return remainder === 0 ? [] : [{ key: 'otherAccounts', label: 'Saldi dei conti', value: remainder, kind: 'flow' }];
}

/** What each part of «altre» is, in the few words a row's caption holds. */
export const OTHER_ROW_CAPTIONS: Partial<Record<DriverLedgerRow['key'], string>> = {
  otherProperties: 'ciò che né il prezzo né i trasferimenti spiegano: la parte di casa pagata dal mutuo, un valore corretto a mano',
  otherPension: 'crescita del fondo che non è né rendimento misurato né versamento registrato',
  otherHoldings: 'quote comparse o sparite senza un acquisto o una vendita',
  otherAccounts: 'ciò che resta: saldi aggiornati in giorni diversi dalle spese',
};

/**
 * «Altre variazioni» of «Lavoro e investimenti» under the Driver's own names (owner, 2026-12-16; one
 * row until then): the parts printed non-zero, the accounts taking what is left, so the tile's rows
 * add up to its closing one on the printed figures.
 */
export function buildLaborOtherRows(
  metrics: Pick<LaborMetrics, 'netWorthGrowth' | 'totalSavedFromWork' | 'otherIncome' | 'totalInvestmentGrowthGross' | 'saleTaxes' | 'debtRepaid' | 'pensionContributions' | 'otherProperties' | 'otherPension' | 'otherHoldings'>,
): DriverLedgerRow[] {
  const named = namedOtherRows(metrics);
  const remainder = reconcileRemainder(metrics.netWorthGrowth, [
    metrics.totalSavedFromWork,
    metrics.otherIncome,
    metrics.totalInvestmentGrowthGross,
    -metrics.saleTaxes,
    metrics.debtRepaid,
    metrics.pensionContributions,
    ...named.map((part) => part.value),
  ]);
  return [...named.filter((part) => part.value !== 0), ...accountsRow(remainder)];
}

/**
 * The Driver's identity as rows that add up in sight — `Δ = risparmio + mercato − tasse + mutuo +
 * fondo pensione + altre`, «altre» in its four parts — closed by the growth they sum to
 * (DESIGN.md → Ranked Rows with Residual). The two engines are always printed, a zero included:
 * a year with no market is a fact. Every other part printed as zero has no row. The labels are
 * «Lavoro e investimenti»'s too (`buildLaborOtherRows`), so the page names each part once.
 *
 * The values are WHOLE EUROS and the printed rows add up to the printed total, to the euro: a
 * reader who adds them by hand is the reader this list is for, and the figures rounded one by one
 * drift by a euro (44.967 against 44.966 on the real 2025). The drift goes where it belongs by
 * definition — «Saldi dei conti» IS the remainder — so that row is the growth minus the rows above.
 */
export function buildDriverLedger(row: Omit<GrowthDrivers, 'isMarketMeasured'>): DriverLedgerRow[] {
  const total = Math.round(row.netWorthGrowth);
  const measured: DriverLedgerRow[] = [
    { key: 'savings', label: 'Risparmio', value: Math.round(row.netSavings), kind: 'flow' },
    { key: 'market', label: 'Mercato', value: Math.round(row.market), kind: 'market' },
    { key: 'taxes', label: 'Tasse sulle vendite', value: -Math.round(row.taxes), kind: 'loss' },
    { key: 'debtRepaid', label: 'Mutuo rimborsato', value: Math.round(row.debtRepaid), kind: 'flow' },
    { key: 'pensionContributions', label: 'Versamenti al fondo pensione', value: Math.round(row.pensionContributions), kind: 'flow' },
    ...namedOtherRows(row),
  ];
  const remainder = reconcileRemainder(total, measured.map((part) => part.value));
  const isEngine = (part: DriverLedgerRow) => part.key === 'savings' || part.key === 'market';
  return [
    ...measured.filter((part) => isEngine(part) || part.value !== 0),
    ...accountsRow(remainder),
    { key: 'total', label: 'Crescita del patrimonio', value: total, kind: 'total' },
  ];
}

/**
 * The parts after the two engines, for the bars' hover and each month's `<title>`; a part printed
 * as zero is dropped. The tax is a loss (coloured); the rest are flows (uncoloured, DESIGN → The
 * Comma Rule). The words are the ledger's, shortened for a tooltip.
 */
export function driverRestParts(row: Omit<GrowthDrivers, 'isMarketMeasured'>): Array<{ label: string; value: number; isLoss: boolean }> {
  return [
    { label: 'tasse', value: -row.taxes, isLoss: true },
    { label: 'mutuo', value: row.debtRepaid, isLoss: false },
    { label: 'fondo pensione', value: row.pensionContributions, isLoss: false },
    { label: 'immobili', value: row.otherProperties, isLoss: false },
    { label: 'fondo non tracciato', value: row.otherPension, isLoss: false },
    { label: 'fuori registro', value: row.otherHoldings, isLoss: false },
    { label: 'saldi dei conti', value: row.otherAccounts, isLoss: false },
  ].filter((part) => Math.abs(Math.round(part.value)) >= 1);
}

/** The note under «Risparmio e mercato per mese» on the parts with no bar (they are in each month's tooltip, under the same labels). */
export const DRIVER_MONTHLY_NO_BAR_NOTE = 'Mutuo rimborsato, versamenti al fondo pensione, valore degli immobili, fondo pensione non tracciato, quantità fuori dal registro e saldi dei conti non hanno una barra: sono nel dettaglio di ogni mese, passando sul grafico.';

/** The method note's four sentences on «altre»; `text` follows the term and its colon. */
export const DRIVER_METHOD_OTHER: ReadonlyArray<{ term: string; text: string }> = [
  {
    term: 'Valore degli immobili',
    text: 'la variazione di un immobile che né il suo prezzo né i trasferimenti dai conti spiegano: la parte di casa pagata direttamente dal mutuo (il nuovo debito è in «Mutuo rimborsato», con il segno meno), un immobile aggiunto o un valore corretto a mano.',
  },
  {
    term: 'Fondo pensione non tracciato',
    text: 'la variazione dei fondi che non è né rendimento misurato né un versamento registrato — tutta la loro crescita, prima del mese da cui Previdenza tiene i versamenti.',
  },
  {
    term: 'Quantità fuori dal registro',
    text: 'la variazione di uno strumento che né il prezzo né gli acquisti e le vendite del registro spiegano: quote comparse o sparite senza un acquisto o una vendita (uno strumento aggiunto o corretto a mano, una rettifica che non sia un frazionamento, l\'apertura del registro), o il valore aggiornato a mano di uno strumento senza quotazione (private equity).',
  },
  {
    term: 'Saldi dei conti',
    text: 'ciò che resta — saldi aggiornati in giorni diversi dalle spese (la carta di credito si addebita il mese dopo, quindi un mese sale e il successivo scende), lo scarto fra tassa stimata e trattenuta, gli strumenti eliminati nel frattempo.',
  },
];

/**
 * «Da gennaio ad agosto 2026» — the running year's window, from the month after its baseline
 * to its last snapshot; «Ad agosto 2026» when the two coincide.
 */
export function describeRunningWindow(row: Pick<DriverYear, 'year' | 'baseline' | 'latest'>): string {
  const since = runningSinceMonth(row);
  const until = row.latest.month;
  if (since === until) return `${capitalize(monthWithPrepositionA(until))} ${row.year}`;
  return `Da ${MONTH_NAMES[since - 1].toLowerCase()} ${monthWithPrepositionA(until)} ${row.year}`;
}

/** «gen–ago» — the running year's window, as the Driver row prints it. */
export function describeRunningWindowShort(row: Pick<DriverYear, 'baseline' | 'latest'>): string {
  const since = runningSinceMonth(row);
  const until = row.latest.month;
  const short = (m: number) => MONTH_NAMES_SHORT[m - 1].toLowerCase();
  return since === until ? short(until) : `${short(since)}–${short(until)}`;
}

// ─── Valore per strumento ─────────────────────────────────────────────────────

/**
 * «A luglio 2026 il portafoglio valeva 248.900 € su 11 voci e 1 debito: +4800 € su giugno, di cui
 * +4930 € dai prezzi e −130 € dalle quantità (acquisti, vendite e versamenti).» The quantity
 * effect is a flow — a deposit on a cash account lands there too — so it is neither coloured nor
 * called a trade.
 */
export function describeMonthBreakdown(breakdown: MonthAssetBreakdown | null): Narrative | null {
  if (!breakdown) return null;
  const { month, previous, change } = breakdown;
  const { entryCount, debtCount } = breakdown;
  const head: Narrative = [
    prose(`${capitalize(monthWithPrepositionA(month.month))} ${month.year} il portafoglio valeva `),
    amount(breakdown.total),
    prose(' su '),
    ...(entryCount > 0 || debtCount === 0 ? [figure(String(entryCount)), prose(entryCount === 1 ? ' voce' : ' voci')] : []),
    ...(debtCount > 0 ? [prose(entryCount > 0 ? ' e ' : ''), figure(String(debtCount)), prose(debtCount === 1 ? ' debito' : ' debiti')] : []),
  ];
  if (!previous || !change) return [...head, prose('; è il primo mese con il dettaglio.')];
  const previousLabel = previous.year === month.year ? MONTH_NAMES[previous.month - 1].toLowerCase() : formatPeriodMonth(previous);
  return [
    ...head,
    prose(': '),
    signedCurrency(change.delta),
    prose(` su ${previousLabel}, di cui `),
    signedCurrency(change.priceEffect),
    prose(' dai prezzi e '),
    signedFlow(change.quantityEffect),
    prose(' dalle quantità (acquisti, vendite e versamenti).'),
  ];
}

/** «giu» when the previous month is in the same year as the read one, «dic 2025» otherwise — the Δ column's header. */
export function describePreviousMonthShort(breakdown: MonthAssetBreakdown | null): string | null {
  if (!breakdown?.previous) return null;
  const { previous, month } = breakdown;
  return previous.year === month.year ? MONTH_NAMES_SHORT[previous.month - 1].toLowerCase() : formatPeriodMonthShort(previous);
}

/**
 * The selection panel when instruments are ticked but none of them exists in the month being
 * read (ticked in another month, sold since): the trend line under it still draws them.
 */
export function describeEmptySelection(month: PeriodMonth): Narrative {
  return [prose(`Nessuno degli strumenti selezionati è presente ${atPeriodMonth(month)}; l'andamento qui sotto li segue negli altri mesi.`)];
}

// ─── Dettaglio ────────────────────────────────────────────────────────────────

export interface YearlyVariationRow {
  year: string;
  variation: number;
  /** `null` from a snapshot at or below zero: no percentage to print. */
  variationPercentage: number | null;
  /** The snapshot the year is measured FROM; absent means «December of the previous year». */
  baseline?: PeriodMonth;
}

/** «Il 2025 è stato l'anno migliore (+29.700 €, +15,0%); il 2026 è a +21.400 € da gennaio.» */
export function describeYearlyVariation(rows: YearlyVariationRow[], currentYear: number): Narrative | null {
  if (rows.length === 0) return null;
  const running = rows.find((r) => Number(r.year) === currentYear) ?? null;
  const closed = rows.filter((r) => Number(r.year) !== currentYear);
  const parts: Narrative[] = [];
  if (closed.length > 0) {
    const best = closed.reduce((a, b) => (b.variation > a.variation ? b : a));
    if (best.variation > 0) {
      parts.push([prose(`Il ${best.year} è stato l'anno migliore (`), signedCurrency(best.variation), ...(best.variationPercentage === null ? [] : [prose(', '), signedPercent(best.variationPercentage, 1)]), prose(')')]);
    } else {
      const worst = closed.reduce((a, b) => (b.variation < a.variation ? b : a));
      parts.push([prose(`Nessun anno chiuso in crescita; il peggiore è stato il ${worst.year} (`), signedCurrency(worst.variation), prose(')')]);
    }
  }
  if (running) {
    const clause: Narrative = [prose(`${parts.length === 0 ? 'Il' : 'il'} ${running.year} è a `), signedCurrency(running.variation), prose(` da ${MONTH_NAMES[runningSinceMonth(running) - 1].toLowerCase()}`)];
    parts.push(clause);
  }
  return [...joinClauses(parts, '; '), prose('.')];
}

/** A month of the Driver: every part of its growth (`buildMonthlyGrowthDrivers`). */
export type MonthlyDriverRow = MonthlyGrowthDrivers;

/** «Il risparmio non è mai mancato (12 mesi su 12); il mercato ha tolto in 4 mesi, al massimo −1400 € a febbraio 2026.» */
export function describeMonthlyDrivers(rows: Array<Pick<MonthlyDriverRow, 'year' | 'month' | 'netSavings' | 'market'>>): Narrative | null {
  if (rows.length === 0) return null;
  const saved = rows.filter((r) => r.netSavings > 0).length;
  const negative = rows.filter((r) => r.market < 0);
  const savings: Narrative =
    saved === rows.length
      ? [prose('Il risparmio non è mai mancato ('), figure(String(saved)), prose(' mesi su '), figure(String(rows.length)), prose(')')]
      : [prose('Hai risparmiato in '), figure(String(saved)), prose(' mesi su '), figure(String(rows.length))];
  if (negative.length === 0) return [...savings, prose('; il mercato non ha mai tolto.')];
  const worst = negative.reduce((a, b) => (b.market < a.market ? b : a));
  return [...savings, prose('; il mercato ha tolto in '), figure(String(negative.length)), prose(negative.length === 1 ? ' mese, ' : ' mesi, al massimo '), signedCurrency(worst.market), prose(` ${atPeriodMonth(worst)}.`)];
}

export type LaborMetricsInput = LaborMetrics;

/**
 * «Da gennaio 2025 a settembre 2026», «Da gennaio a settembre 2026», «A settembre 2026» — the
 * months the recap counts, named so the closing month is said (DESIGN.md → The Same-Basis Rule:
 * the window closes on a snapshot, never on «oggi»).
 */
export function describeLaborWindow(metrics: Pick<LaborMetrics, 'since' | 'until'>): string {
  const { since, until } = metrics;
  const untilText = `${monthWithPrepositionA(until.month)} ${until.year}`;
  if (since.year === until.year && since.month === until.month) return capitalize(untilText);
  const sinceMonth = MONTH_NAMES[since.month - 1].toLowerCase();
  if (since.year === until.year) return `Da ${sinceMonth} ${untilText}`;
  return `Da ${sinceMonth} ${since.year} ${untilText}`;
}

/**
 * «Da gennaio 2025 a settembre 2026 il lavoro ha coperto il 121% delle spese: 90.183 € guadagnati
 * lavorando contro 74.736 € spesi; il mercato ha aggiunto 49.295 €.» The coverage leads because
 * it answers «il lavoro mi mantiene?» without knowing the amounts — above 100% the work alone
 * pays the bills and everything else is accumulation. It needs both sides: without spending or
 * without labor income the sentence says which is missing instead of a ratio. The taxes are a
 * footer, not a clause: an estimate on latent gains is not a fact of the window.
 */
export function describeLabor(metrics: LaborMetricsInput): Narrative {
  const window = describeLaborWindow(metrics);
  const market: Narrative =
    metrics.totalInvestmentGrowthGross < 0
      ? [prose('; il mercato ha tolto '), currencyWithSign(metrics.totalInvestmentGrowthGross), prose('.')]
      : [prose('; il mercato ha aggiunto '), currencyWithSign(metrics.totalInvestmentGrowthGross), prose('.')];
  if (metrics.coverage !== null) {
    return [
      prose(`${window} il lavoro ha coperto il `),
      figure(formatPercentage(metrics.coverage * 100, 0)),
      prose(' delle spese: '),
      amount(metrics.totalLaborIncome),
      prose(' guadagnati lavorando contro '),
      amount(metrics.totalExpensesSum),
      prose(' spesi'),
      ...market,
    ];
  }
  if (metrics.totalLaborIncome > 0) {
    return [prose(`${window} hai guadagnato `), amount(metrics.totalLaborIncome), prose(' lavorando e non risulta nessuna spesa'), ...market];
  }
  const spent: Narrative = metrics.totalExpensesSum < 0 ? [prose(' e hai speso '), amount(metrics.totalExpensesSum)] : [];
  return [prose(`${window} non risulta reddito nelle categorie «reddito da lavoro»`), ...spent, ...market];
}

/**
 * «Rimborsi 3468 € · Assegno Unico 2100 € e altre 2» — the caption under «Altre entrate»,
 * heaviest first, three named; «nessuna entrata fuori dal lavoro» when the window has none.
 */
export function describeOtherIncome(categories: OtherIncomeCategory[], max = 3): string {
  if (categories.length === 0) return 'nessuna entrata fuori dalle categorie «reddito da lavoro»';
  const shown = categories.slice(0, max).map((c) => `${c.name} ${formatEuroMinus(c.amount)}`);
  const rest = categories.length - shown.length;
  if (rest === 0) return shown.join(' · ');
  return `${shown.join(' · ')} e ${rest === 1 ? "un'altra" : `altre ${rest}`}`;
}

/**
 * «Al netto di 2300 € di tasse stimate sulle plusvalenze latenti, il mercato vale +11.900 €.» —
 * the Patrimonio's estimate on ALL latent gains, so a positive gross can turn negative net and the
 * minus is in the figure. `null` when nothing is estimated: the sentence must not print a zero.
 */
export function describeLaborTaxes(metrics: Pick<LaborMetrics, 'totalInvestmentGrowthGross' | 'totalInvestmentGrowthNet'>): Narrative | null {
  const taxes = metrics.totalInvestmentGrowthGross - metrics.totalInvestmentGrowthNet;
  if (isPrintedZero(cachedFormatCurrencyEUR(Math.abs(taxes), true)) || taxes <= 0) return null;
  return [prose('Al netto di '), amount(taxes), prose(' di tasse stimate sulle plusvalenze latenti, il mercato vale '), signedCurrency(metrics.totalInvestmentGrowthNet), prose('.')];
}

/** Said only when the settings carry no dividend category: those receipts never become a cashflow row, so they stay inside «Mercato». */
export const DIVIDENDS_OUTSIDE_CASHFLOW = 'Senza una categoria «dividendi» nelle Impostazioni gli incassi non passano dal cashflow e restano dentro «Mercato».';

/** «4 note su 83 rilevazioni; l'ultima a febbraio 2025.» — counted on snapshots, since a gappy history has fewer of them than months. `appNotes`: every note the app wrote; `allRecorded` false when some month of theirs has no snapshot, and then no ratio is claimed. */
export function describeNotes(count: number, snapshotCount: number, last: PeriodMonth | null, appNotes = 0, allRecorded = true): Narrative {
  if (count === 0 || !last) {
    if (appNotes === 0) return [prose('Nessuna nota: segna qui un evento che spiega un salto del grafico.')];
    if (!allRecorded) {
      return appNotes === 1
        ? [prose("Nessuna nota tua; l'app ne ha scritta una.")]
        : [prose("Nessuna nota tua; l'app ne ha scritte "), figure(String(appNotes)), prose('.')];
    }
    return appNotes === 1
      ? [prose("Nessuna nota tua; una nota dell'app su "), figure(String(snapshotCount)), prose(' rilevazioni.')]
      : [prose('Nessuna nota tua; '), figure(String(appNotes)), prose(" note dell'app su "), figure(String(snapshotCount)), prose(' rilevazioni.')];
  }
  const own: Narrative =
    count === 1
      ? [prose('Una nota su '), figure(String(snapshotCount)), prose(` rilevazioni, ${atPeriodMonth(last)}.`)]
      : [figure(String(count)), prose(' note su '), figure(String(snapshotCount)), prose(` rilevazioni; l'ultima ${atPeriodMonth(last)}.`)];
  if (appNotes === 1) return [...own, prose(" L'app ne ha scritta una.")];
  return appNotes > 1 ? [...own, prose(" L'app ne ha scritte "), figure(String(appNotes)), prose('.')] : own;
}

/** One legend entry per ink of ring the curve draws. */
export interface MonthNoteLegendEntry {
  label: string;
  accented: boolean;
}

/**
 * The legend's entries for the app's rings: the accented one («nota dell'AI», a model's untouched
 * text) and the muted one — «nota riscritta» while every muted ring is a model's note someone
 * rewrote, «nota dell'app» as soon as one never carried a model's text. Empty with none.
 */
export function describeMonthNoteLegend(views: readonly Pick<MonthNoteView, 'accented' | 'origin'>[]): MonthNoteLegendEntry[] {
  const entries: MonthNoteLegendEntry[] = [];
  if (views.some((view) => view.accented)) entries.push({ label: "nota dell'AI", accented: true });
  const muted = views.filter((view) => !view.accented);
  if (muted.length > 0) entries.push({ label: muted.every((view) => view.origin === 'ai') ? 'nota riscritta' : "nota dell'app", accented: false });
  return entries;
}

/** The row's accessible name in Dettaglio › Note: «Nota dell'AI su novembre 2024: <headline>». */
export function describeMonthNoteRow(view: Pick<MonthNoteView, 'origin' | 'period' | 'headline'>): string {
  return describeMonthNoteName(view) + ': ' + view.headline;
}

// ─── The closed rows' answers (landscape index) ───────────────────────────────

export interface StoricoClosedAnswersInput {
  /** The asset-class cut, always: the closed row's scope says «per classe» whatever the tile's toggle shows. */
  composition: CompositionSeries;
  doublings: { summary: DoublingTimeSummary; mode: DoublingMode };
  featuredDriverYear: { row: DriverYear; isRunning: boolean } | null;
  breakdown: MonthAssetBreakdown | null;
}

/** «Immobili 83,1%» — the heaviest band of the latest month, the first line of the tile's list. */
function composizioneAnswer(series: CompositionSeries): Narrative | null {
  const [top] = series.breakdown;
  if (!top) return null;
  return [prose(top.label), figure(formatPercentage(top.sharePct, 1))];
}

/**
 * «raddoppio al 66%» / «traguardo al 13%» — how far the doubling (or the milestone) in progress
 * is, rounded as the tile's row and the reading round it; it follows the tile's mode. Null with
 * nothing in progress or a progress that prints as zero or below (the reading says why). The
 * article is its own segment: the index binds an elided one to the figure («all'11%»), never «all' 11%».
 */
function raddoppiAnswer({ summary, mode }: StoricoClosedAnswersInput['doublings']): Narrative | null {
  const current = summary.currentDoublingInProgress;
  if (!current || current.progressPercentage === undefined) return null;
  const pct = Math.round(current.progressPercentage);
  if (pct <= 0) return null;
  const noun = mode === 'threshold' ? 'traguardo' : 'raddoppio';
  const article = atThePercent(pct, 0);
  return [prose(noun), prose(article.trim()), figure(`${pct}%`)];
}

/**
 * «mercato +3660 €» — the Mercato row of the featured year's ledger, as the ledger prints it. The
 * complement of the strip's «Risparmio {anno}» cell, whose year it shares: so no year here.
 */
function driverAnswer(featured: StoricoClosedAnswersInput['featuredDriverYear']): Narrative | null {
  if (!featured) return null;
  const market = buildDriverLedger(featured.row).find((row) => row.key === 'market');
  if (!market) return null;
  const text = formatDriverEuro(market.value);
  return [prose('mercato'), isPrintedZero(text) ? figure(text) : { text, mono: true, sign: market.value < 0 ? 'negative' : 'positive' }];
}

/**
 * «su ago +660 €» — the read month's change on the month before, named as the Δ column's header
 * names it. Not the portfolio's value: it is THE tile's hero.
 */
function valoreAnswer(breakdown: MonthAssetBreakdown | null): Narrative | null {
  const previous = describePreviousMonthShort(breakdown);
  if (!breakdown?.change || !previous) return null;
  return [prose(`su ${previous}`), signedCurrency(breakdown.change.delta)];
}

/**
 * What each closed row of Storico answers in the landscape index (2026-10-16): one figure per row
 * that the strip, THE tile and the verdict's first sentence do not print, read from what the page
 * already computed; null where the row keeps its scope. Keyed by `STORICO_SECTION_IDS`.
 */
export function describeStoricoClosedAnswers(input: StoricoClosedAnswersInput): RowAnswerMap {
  return {
    [STORICO_SECTION_IDS.composizione]: composizioneAnswer(input.composition),
    [STORICO_SECTION_IDS.raddoppi]: raddoppiAnswer(input.doublings),
    [STORICO_SECTION_IDS.driver]: driverAnswer(input.featuredDriverYear),
    [STORICO_SECTION_IDS.valore]: valoreAnswer(input.breakdown),
  };
}
