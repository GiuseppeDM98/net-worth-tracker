/**
 * Allocazione's words: the verdict that answers «sono allineato al piano, e cosa faccio con i
 * prossimi soldi?» before any number, and the reading line under each tile of that page.
 *
 * Same design as the other `*Narrative.ts` modules: every function is pure and returns a
 * `Narrative` (segments flagged `mono`/`sign`) rendered by `NarrativeText`; the phrasings are
 * pinned by tests, and a sentence never claims what the data cannot support — a missing input
 * drops its clause, never a placeholder (DESIGN.md → The Narrative Honesty Rule).
 *
 * Two things this page must keep straight. A drift is neither a gain nor a loss, so no figure
 * here carries a sign colour: the action colours (COMPRA/VENDI/OK) belong to the chips, never
 * to the prose. And the verdict's last clause is always the VERSA answer — «con 1000 € in più
 * compreresti…» — at the Piano tile's amount, whatever mode that tile is showing: the page's
 * question is about the next money, and a verdict that changed with a toggle would be that
 * tile's title, not the page's.
 *
 * Percentages go through chartService's it-IT formatter (comma decimals), currency through
 * `cachedFormatCurrencyEUR` (no-break space before €) — AGENTS.md → Italian Localization.
 */

import { cachedFormatCurrencyEUR, formatEuroMinus, formatSignedEuro } from '@/lib/utils/formatters';
import type { RowAnswerMap } from '@/components/ui/row-answers';
import { formatPercentage } from '@/lib/services/chartService';
import { articleForPercent, atThePercent } from '@/lib/utils/patrimonioNarrative';
import { BINDING_LINE_MAX_CHARS, restLabelOf } from '@/lib/utils/closedVerdict';
import { narrativeToText, type Narrative, type NarrativeSegment, type PageVerdictModel, type VerdictTone } from '@/lib/utils/narrative';
import type { ExposureBucket, ExposureCoverage, ExposureNotApplicable } from '@/types/exposure';
import { ASSET_CLASS_LABELS, bandForTarget, deriveAction } from '@/lib/utils/allocationUtils';
import type { OrphanedTarget, RebalanceBand, RebalanceMove } from '@/lib/utils/allocationUtils';
import type { HeldBackInstrument, InstrumentTrade } from '@/lib/utils/leverageAwareAllocationUtils';
import type { PacVerdictInput } from '@/types/accumulationPlan';
import {
  ALLOCAZIONE_SECTION_IDS,
  LEVERAGE_IN_LINE,
  isNothingOutOfPosition,
  largestGapByValue,
  type ClassAfterPlan,
  type ClassGap,
  type ClassSlice,
  type ExposureHighlights,
  type ExposureViewKey,
  type HoldingsGroup,
  type NextMoney,
  type PlanMode,
  type PlanView,
  type SaleTaxEstimate,
} from '@/lib/utils/allocazioneSummary';

// ─── Formatting helpers ───────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });

/** An euro amount without cents, set in mono and uncoloured: a drift is neither a gain nor a loss. */
function amount(value: number): NarrativeSegment {
  return figure(cachedFormatCurrencyEUR(Math.abs(value), true));
}

/** «3,3 pp» — points of drift, uncoloured. */
function points(pp: number, decimals = 1): NarrativeSegment {
  return figure(`${formatPercentage(Math.abs(pp), decimals).replace('%', '')} pp`);
}

function percent(value: number, decimals = 1): NarrativeSegment {
  return figure(formatPercentage(Math.abs(value), decimals));
}

/** Leverage the Italian way: 1.3 → «1,30×». */
export function formatLeverage(ratio: number): string {
  return `${ratio.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
}

/** The band as the pill prints it: «±2%», «±3,5%», «5/25». */
export function describeBand(band: RebalanceBand): string {
  if (band.type === 'rule525') return '5/25';
  return `±${band.pp.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`;
}

/** «entro la soglia del ±2%» / «con la regola 5/25» — the band as a clause. */
function bandClause(band: RebalanceBand): string {
  return band.type === 'rule525' ? 'con la regola 5/25' : `entro la soglia del ${describeBand(band)}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «a, b e c» — joins narratives the Italian way. */
function joinList(parts: Narrative[]): Narrative {
  return parts.flatMap((part, i) => {
    if (i === 0) return part;
    const separator = i === parts.length - 1 ? ' e ' : ', ';
    return [prose(separator), ...part];
  });
}

const NUMBER_WORDS: Record<number, string> = { 2: 'due', 3: 'tre', 4: 'quattro', 5: 'cinque', 6: 'sei', 7: 'sette', 8: 'otto' };

function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

/** Each asset class as it reads in a sentence: with its article, after «da», as a bare object. */
interface ClassSubject {
  subject: string;
  plural: boolean;
  feminine: boolean;
  from: string;
  object: string;
}

const CLASS_SUBJECTS: Record<string, ClassSubject> = {
  equity: { subject: 'le azioni', plural: true, feminine: true, from: 'dalle azioni', object: 'azioni' },
  bonds: { subject: 'le obbligazioni', plural: true, feminine: true, from: 'dalle obbligazioni', object: 'obbligazioni' },
  cash: { subject: 'la liquidità', plural: false, feminine: true, from: 'dalla liquidità', object: 'liquidità' },
  commodity: { subject: 'le materie prime', plural: true, feminine: true, from: 'dalle materie prime', object: 'materie prime' },
  crypto: { subject: 'le criptovalute', plural: true, feminine: true, from: 'dalle criptovalute', object: 'criptovalute' },
  realestate: { subject: 'gli immobili', plural: true, feminine: false, from: 'dagli immobili', object: 'immobili' },
  trendFollowing: { subject: 'il Trend Following', plural: false, feminine: false, from: 'dal Trend Following', object: 'Trend Following' },
  carry: { subject: 'il Carry', plural: false, feminine: false, from: 'dal Carry', object: 'Carry' },
};

function classSubject(key: string, label: string): ClassSubject {
  return CLASS_SUBJECTS[key] ?? { subject: label, plural: false, feminine: false, from: `da ${label}`, object: label };
}

/** A class as the object of «di»/«in»; an instrument keeps its ticker. */
function sliceObject(slice: { key: string; label: string; kind: 'class' | 'instrument' }): string {
  return slice.kind === 'class' ? classSubject(slice.key, slice.label).object : slice.label;
}

// ─── Verdict ──────────────────────────────────────────────────────────────────

export interface AllocazioneVerdictInput {
  hasAssets: boolean;
  /** Euro in `excluded` assets — the empty state says when everything is there. */
  excludedValue: number;
  /** The band-independent balance score, 0-100. */
  score: number;
  /** Whether every class is within the band. */
  isBalanced: boolean;
  band: RebalanceBand;
  /** The off-target classes, farthest in points first (`offTargetGaps`). */
  offTarget: ClassGap[];
  /** Present when the portfolio is leveraged or the target is. */
  leverage: { current: number; target: number } | null;
  /** The Versa answer at the Piano's amount; null when the page has no amount. */
  nextMoney: NextMoney | null;
  orphans: OrphanedTarget[];
}

/** «Le azioni pesano 3,3 pp più del target, le obbligazioni 9,1 pp meno e la liquidità 3,3 pp meno» */
function driftClause(offTarget: ClassGap[]): Narrative {
  const items = offTarget.map((gap, i) => {
    const subject = classSubject(gap.assetClass, gap.label);
    const direction = gap.differencePp > 0 ? 'più' : 'meno';
    if (i === 0) {
      return [prose(`${capitalize(subject.subject)} ${subject.plural ? 'pesano' : 'pesa'} `), points(gap.differencePp), prose(` ${direction} del target`)];
    }
    return [prose(`${subject.subject} `), points(gap.differencePp), prose(` ${direction}`)];
  });
  return joinList(items);
}

/** «con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità» */
function nextMoneyClause(nextMoney: NextMoney | null): Narrative {
  if (!nextMoney || nextMoney.amount <= 0 || nextMoney.slices.length === 0) return [];
  const slices = nextMoney.slices.map((slice) => [amount(slice.amount), prose(` di ${sliceObject(slice)}`)]);
  return [prose('con '), amount(nextMoney.amount), prose(' in più compreresti '), ...joinList(slices)];
}

export interface PacSubstitutionLabels {
  /** The instrument the Piano buys («ETF A»). */
  replaced: string;
  /** The one the plan buys in its place («ETF B»). */
  buying: string;
}

/**
 * The line above the Piano's moves while a plan is active: what the accumulation plan buys this
 * month and that this Piano does not count it, plus, when the Piano buys an instrument the plan
 * replaced, which one the plan buys instead. «Il piano di accumulo compra questo mese 1000 € in 2
 * strumenti; questo piano non ne tiene conto. Il piano di accumulo compra ETF B al posto di ETF A.»
 * With an active plan the Bilanciamento verdict does not change: this note is all the page says
 * (owner, 2026-11-12).
 */
export function describePacOverlap(pac: PacVerdictInput, substitutions: PacSubstitutionLabels[] = []): Narrative {
  const head: Narrative = pac.allClosed
    ? [prose(`La rata di ${pac.monthLabel} del piano di accumulo è chiusa, ma questo piano non ne tiene conto.`)]
    : [
        prose('Il piano di accumulo compra questo mese '),
        amount(pac.monthTotalEur),
        prose(pac.instrumentCount === 1 ? ' in 1 strumento' : ` in ${pac.instrumentCount} strumenti`),
        prose('; questo piano non ne tiene conto.'),
      ];
  if (substitutions.length === 0) return head;
  const items = substitutions.map((item) => [figure(item.buying), prose(' al posto di '), figure(item.replaced)]);
  return [...head, prose(' Il piano di accumulo compra '), ...joinList(items), prose('.')];
}

function leverageClause(leverage: { current: number; target: number } | null): Narrative {
  if (!leverage) return [];
  const inLine = Math.abs(leverage.current - leverage.target) <= LEVERAGE_IN_LINE;
  if (inLine) return [prose('la leva è '), figure(formatLeverage(leverage.current)), prose(', in linea col target')];
  return [prose('la leva è '), figure(formatLeverage(leverage.current)), prose(' contro un target di '), figure(formatLeverage(leverage.target))];
}

function orphanSentence(orphans: OrphanedTarget[]): Narrative {
  if (orphans.length === 0) return [];
  const names = orphans.map((orphan) => [prose(`${orphan.label} (`), figure(`${Math.round(orphan.targetPercentage)}%`), prose(')')]);
  if (orphans.length === 1) {
    return [prose(' Il target '), ...names[0], prose(' non è raggiungibile: il suo valore è tutto in asset esclusi.')];
  }
  return [prose(' I target '), ...joinList(names), prose(' non sono raggiungibili: il loro valore è tutto in asset esclusi.')];
}

/**
 * The unreachable targets in ONE line, for under a phone's strip (The Binding-Clause Rule):
 * «Target non raggiungibile: Immobili → Prima casa (70%)», two joined by «e»; from three, or
 * when the names pass the line's length, the count — «3 target non raggiungibili: valore tutto
 * in asset esclusi». `null` with none.
 */
export function describeOrphansBindingLine(orphans: OrphanedTarget[]): Narrative | null {
  if (orphans.length === 0) return null;
  const one = orphans.length === 1;
  const counted: Narrative = [
    figure(String(orphans.length)),
    prose(one ? ' target non raggiungibile: valore tutto in asset esclusi' : ' target non raggiungibili: valore tutto in asset esclusi'),
  ];
  if (orphans.length > 2) return counted;

  const names = orphans.map((orphan) => [prose(`${orphan.label} (`), figure(`${Math.round(orphan.targetPercentage)}%`), prose(')')]);
  const named: Narrative = [prose(one ? 'Target non raggiungibile: ' : 'Target non raggiungibili: '), ...joinList(names)];
  return narrativeToText(named).length <= BINDING_LINE_MAX_CHARS ? named : counted;
}

export function buildAllocazioneVerdict(input: AllocazioneVerdictInput): PageVerdictModel {
  if (!input.hasAssets) {
    if (input.excludedValue > 0) {
      return {
        headline: "Tutto il patrimonio è escluso dall'allocazione.",
        tone: 'neutral',
        sentence: [prose('I '), amount(input.excludedValue), prose(' che possiedi sono in asset esclusi dal ribilanciamento: cambia il ruolo di un asset in Patrimonio per vederlo qui.')],
      };
    }
    return {
      headline: 'Nessun asset da allocare.',
      tone: 'neutral',
      sentence: [prose('Aggiungi un asset in Patrimonio per confrontare la tua allocazione con i target.')],
    };
  }

  const tone: VerdictTone = input.isBalanced ? 'positive' : input.score >= 80 ? 'warning' : 'negative';
  // «all'85%», not «al 85%»: the articulated preposition follows the number NAME, and 1, 8, 11 and
  // 80-89 start with a vowel — thirteen of the hundred-and-one scores this headline can print.
  const score = Math.round(input.score);
  const headline = `Allineato ${atThePercent(score, 0)}${score}%.`;

  const inBand = input.isBalanced || input.offTarget.length === 0;

  // The first sentence is the drift — what a phone shows under the title; the leverage and the
  // next money follow as sentences of their own («. La leva è…», «. Con 1000 € in più…»), at
  // 1440 too: the cut needs a full stop, not a «;».
  const lead: Narrative = inBand
    ? [prose(input.band.type === 'rule525' ? 'Tutte le classi rispettano la regola 5/25' : `Tutte le classi sono ${bandClause(input.band)}`)]
    : driftClause(input.offTarget);
  lead.push(prose('.'));

  const leverage = leverageClause(input.leverage);
  const next = nextMoneyClause(input.nextMoney);
  const rest: Narrative = [...asSentence(leverage), ...asSentence(next)];
  // What «Il perché» holds: the leverage and the next money first; then the targets out of
  // reach; with nothing after the first sentence, the sentence itself — the strip may send it
  // behind the tap (`composeClosedVerdict`).
  const restLabel =
    leverage.length > 0 && next.length > 0
      ? 'la leva e i prossimi soldi'
      : leverage.length > 0
        ? 'la leva'
        : next.length > 0
          ? 'dove vanno i prossimi soldi'
          : input.orphans.length === 1
            ? 'il target non raggiungibile'
            : input.orphans.length > 1
              ? 'i target non raggiungibili'
              : inBand
                ? 'le soglie'
                : 'gli scarti dal target';

  // The same button when the strip sends the first sentence behind the tap too: it names that sentence first.
  const titleOnlyRestLabel =
    restLabelOf([
      inBand ? 'le soglie' : 'gli scarti dal target',
      leverage.length > 0 && 'la leva',
      next.length > 0 && 'i prossimi soldi',
      input.orphans.length === 1 && 'il target non raggiungibile',
      input.orphans.length > 1 && 'i target non raggiungibili',
    ]) ?? undefined;

  // An unreachable target changes the meaning of every figure above (`binding`): its sentence
  // waits behind «Il perché» and its line stands under the strip (The Binding-Clause Rule).
  const orphans = orphanSentence(input.orphans).map((segment) => ({ ...segment, binding: true }));
  const bindingLine = describeOrphansBindingLine(input.orphans);
  const sentence: Narrative = [...lead, ...rest, ...orphans];
  const hasMore = rest.length > 0 || orphans.length > 0;
  return {
    headline,
    tone,
    sentence,
    restLabel,
    titleOnlyRestLabel,
    ...(hasMore ? { leadLength: lead.length } : {}),
    ...(bindingLine ? { bindingLine } : {}),
  };
}

/** A clause as a sentence of its own: a leading space, a capital, a full stop; nothing from nothing. */
function asSentence(clause: Narrative): Narrative {
  if (clause.length === 0) return [];
  const [first, ...others] = clause;
  return [prose(` ${capitalize(first.text)}`), ...others, prose('.')];
}

// ─── The rows below `desktop:` ─────────────────────────────────────────────────

/** What each closed row says beside its eyebrow — words, never a figure (The Closed-Row Rule). */
export const ALLOCAZIONE_CLOSED_ASIDES = {
  [ALLOCAZIONE_SECTION_IDS.perClasse]: 'corrente, target e gap',
  [ALLOCAZIONE_SECTION_IDS.piano]: 'Ribilancia, Versa o Preleva',
  [ALLOCAZIONE_SECTION_IDS.esposizione]: 'titoli, settori, emittenti',
  [ALLOCAZIONE_SECTION_IDS.previdenza]: 'il fondo nel mix',
} as const;

// ─── Header ───────────────────────────────────────────────────────────────────

/** «245.000 € allocati · 5 classi · target dalle impostazioni» — the compact header's description. */
export function describeAllocazioneHeader(input: {
  marketValue: number;
  classCount: number;
  targetSource: 'settings' | 'goals';
  /** The Consulente's line when its plan was applied (`describeReviewBy`, 2026-10-20); absent otherwise. */
  reviewBy?: string | null;
}): string | undefined {
  if (input.classCount === 0) return undefined;
  const classes = input.classCount === 1 ? '1 classe' : `${input.classCount} classi`;
  const source = input.targetSource === 'goals' ? 'target dagli obiettivi' : 'target dalle impostazioni';
  const base = `${cachedFormatCurrencyEUR(input.marketValue, true)} allocati · ${classes} · ${source}`;
  return input.reviewBy ? `${base} · ${input.reviewBy}` : base;
}

// ─── Bilanciamento ────────────────────────────────────────────────────────────

export interface BalanceInput {
  marketValue: number;
  misallocationPct: number;
  /** Σdrift in points; non-zero only under a leveraged target (the exposure gap). */
  leverageGapPp: number;
  offTargetCount: number;
  classCount: number;
  band: RebalanceBand;
  /** Wealth held in classes the targets do not name — the honest reading of a negative Σdrift without leverage. */
  untargeted?: { pct: number; labels: string[] } | null;
}

/**
 * «Su 245.000 € allocati il 3,5% è fuori posizione; entro la soglia del ±2% sono 2 classi su 5
 * fuori target.» The misallocation is band-independent, the count is the band's: the two halves
 * of the sentence answer two different questions on purpose. A Σdrift is read as a leverage gap
 * only when the page says leverage is in play; otherwise it is wealth in classes without a target,
 * and the sentence names them.
 */
export function describeBalance(input: BalanceInput): Narrative {
  const head: Narrative = [prose('Su '), amount(input.marketValue), prose(' allocati ')];
  const hasLeverageGap = Math.abs(input.leverageGapPp) >= 0.5;
  const untargeted = input.untargeted && input.untargeted.pct >= 0.5 ? input.untargeted : null;
  // The strip's «Fuori posizione» cell says «nulla» on this same predicate (`isNothingOutOfPosition`).
  if (isNothingOutOfPosition(input)) {
    return [...head, prose('nulla è fuori posizione: ogni classe è sul suo target.')];
  }
  head.push(prose(articleForPercent(input.misallocationPct, 1)), percent(input.misallocationPct, 1), prose(' è fuori posizione'));
  if (hasLeverageGap) {
    head.push(prose(" e l'esposizione è "), points(input.leverageGapPp, 0), prose(` ${input.leverageGapPp < 0 ? 'sotto' : 'sopra'} il target di leva`));
  }
  if (untargeted) {
    const names = untargeted.labels.length > 0 ? ` (${untargeted.labels.join(', ')})` : '';
    head.push(prose(` e ${articleForPercent(untargeted.pct, 0)}`), percent(untargeted.pct, 0), prose(` è in classi senza target${names}`));
  }
  const count: Narrative =
    input.offTargetCount === 0
      ? [prose('nessuna classe è fuori target')]
      : [prose(input.offTargetCount === 1 ? 'è ' : 'sono '), figure(String(input.offTargetCount)), prose(input.offTargetCount === 1 ? ' classe su ' : ' classi su '), figure(String(input.classCount)), prose(' fuori target')];
  return [...head, prose(`; ${bandClause(input.band)} `), ...count, prose('.')];
}

/**
 * What changing the band just did, for a screen reader — «Soglia ±5%: 3 classi su 6 fuori target.»
 *
 * The band silently rewrites four regions at once (the verdict, this reading, the Piano's whole
 * body and every chip in Per classe). A sighted reader sees them move; without a live region a
 * keyboard reader pressed a button and nothing was announced at all.
 */
export function describeBandChange(input: { band: RebalanceBand; offTargetCount: number; classCount: number }): string {
  const scope = input.band.type === 'rule525' ? 'Regola 5/25' : `Soglia ${describeBand(input.band)}`;
  if (input.offTargetCount === 0) return `${scope}: nessuna classe fuori target.`;
  const noun = input.offTargetCount === 1 ? 'classe' : 'classi';
  return `${scope}: ${input.offTargetCount} ${noun} su ${input.classCount} fuori target.`;
}

/**
 * The tile's footer: what sits INSIDE the total but cannot move, and what sits OUTSIDE it —
 * two opposite relationships to the number above, hence two sentences, never one figure.
 */
export function describeBalanceFooter(input: { frozen: HoldingsGroup; excluded: HoldingsGroup; netWorth: number }): Narrative | null {
  const parts: Narrative[] = [];
  if (input.frozen.count > 0) {
    parts.push([prose('Nel totale '), amount(input.frozen.total), prose(` non negoziabili (${input.frozen.count} asset: contano nelle percentuali, nessun piano li muove).`)]);
  }
  if (input.excluded.count > 0) {
    parts.push([prose('Fuori dal totale '), amount(input.excluded.total), prose(` esclusi (${input.excluded.count} asset): il patrimonio è `), amount(input.netWorth), prose('.')]);
  }
  if (parts.length === 0) return null;
  return parts.flatMap((part, i) => (i === 0 ? part : [prose(' '), ...part]));
}

// ─── Piano ────────────────────────────────────────────────────────────────────

function operationsCount(n: number, balanced: boolean): Narrative {
  const label = n === 1 ? 'una sola operazione' : `${numberWord(n)} operazioni`;
  return [prose(`, ${label}${balanced ? ' a saldo zero' : ''}`)];
}

/**
 * A move the reader carries out: every buy, and every sell not blocked whole by non-tradable
 * holdings. The reading's «quattro operazioni» and the closed row's answer count the same moves.
 */
function isPlanOperation(move: RebalanceMove): boolean {
  if (move.action === 'COMPRA') return true;
  return move.action === 'VENDI' && !(move.limitedByFrozen && move.amount < MIN_MOVE);
}

function countPlanOperations(moves: RebalanceMove[]): number {
  return moves.filter(isPlanOperation).length;
}

function describeMoves(moves: RebalanceMove[], band: RebalanceBand): Narrative {
  if (moves.length === 0) return [prose(`Tutto in linea: nessuna operazione necessaria ${bandClause(band)}.`)];

  const sells = moves.filter((move) => move.action === 'VENDI');
  const buys = moves.filter((move) => move.action === 'COMPRA');
  const operations = countPlanOperations(moves);
  let sold = 0;
  let bought = 0;

  const sellItems: Narrative[] = sells.map((move, i) => {
    const subject = classSubject(move.assetClass, move.label);
    if (move.limitedByFrozen && move.amount < MIN_MOVE) {
      return [prose(`${subject.subject} ${subject.plural ? 'sono' : 'è'} sopra target ma ${subject.plural ? 'tutte' : 'tutta'} non negoziabil${subject.plural ? 'i' : 'e'}`)];
    }
    sold += move.amount;
    const verb = i === 0 ? 'vendi ' : '';
    if (move.limitedByFrozen) {
      return [prose(`${verb}i `), amount(move.amount), prose(` negoziabili di ${subject.object} (il gap è `), amount(move.requestedAmount), prose(')')];
    }
    return [prose(verb), amount(move.amount), prose(` di ${subject.object}`)];
  });
  const buyItems: Narrative[] = buys.map((move) => {
    bought += move.amount;
    return [amount(move.amount), prose(` di ${classSubject(move.assetClass, move.label).object}`)];
  });

  const sentence: Narrative = [prose('Per rientrare nella soglia: ')];
  if (sellItems.length > 0) sentence.push(...sellItems.flatMap((item, i) => (i === 0 ? item : [prose(', '), ...item])));
  if (buyItems.length > 0) {
    if (sellItems.length > 0) sentence.push(prose(sellItems.length > 1 ? ', e ' : ' e '));
    sentence.push(prose('compra '), ...joinList(buyItems));
  }
  if (operations > 0) sentence.push(...operationsCount(operations, Math.abs(sold - bought) < 1));
  sentence.push(prose('.'));
  return sentence;
}

const MIN_MOVE = 0.5;

function tradeItems(trades: InstrumentTrade[]): { sells: Narrative[]; buys: Narrative[] } {
  const label = (trade: InstrumentTrade) => trade.displayTicker || trade.ticker;
  return {
    sells: trades.filter((t) => t.amount < 0).map((t) => [amount(t.amount), prose(` di ${label(t)}`)]),
    buys: trades.filter((t) => t.amount > 0).map((t) => [amount(t.amount), prose(` di ${label(t)}`)]),
  };
}

/** The money of a plan worth naming beside the leverage: a hundredth of the largest order, a euro at least. */
const NET_CASH_SHARE = 0.01;

function describeTrades(
  trades: InstrumentTrade[],
  resultingLeverageRatio: number | null,
  leavesOffBand = false,
  money: { liquidityUsed: number; newMoney: number } = { liquidityUsed: 0, newMoney: 0 },
): Narrative {
  // A null ratio: the engine is there for a fund of several classes, no leverage in play (2026-12-07). No order
  // with classes off the band reads the same with leverage (2026-12-08): «tutto in linea» is the class plan's
  // shape — `trades: null` — on both.
  if (trades.length === 0) return [prose('Nessuna operazione sugli strumenti che puoi negoziare avvicina le classi al target.')];
  const { sells, buys } = tradeItems(trades);
  // «Per rientrare nella soglia» is a promise: kept only when the orders leave every class inside the band.
  const sentence: Narrative = [prose(leavesOffBand ? 'Per avvicinarti al target: ' : 'Per rientrare nella soglia: ')];
  if (sells.length > 0) sentence.push(prose('vendi '), ...joinList(sells));
  if (buys.length > 0) {
    if (sells.length > 0) sentence.push(prose(sells.length > 1 ? ', e ' : ' e '));
    sentence.push(prose('compra '), ...joinList(buys));
  }
  if (resultingLeverageRatio !== null) {
    sentence.push(prose('; la leva risultante è '), figure(formatLeverage(resultingLeverageRatio)));
    // With leverage the orders need not sum to zero (2026-12-08): the leverage is read on what they leave, so
    // where the money they ask for comes from — the liquidity held first, then outside — or where what they free
    // goes is part of the figure, and is named with it (the engine's reading: `planTrades`).
    const largest = trades.reduce((max, trade) => Math.max(max, Math.abs(trade.amount)), 0);
    const worth = (value: number) => value >= Math.max(1, largest * NET_CASH_SHARE);
    const used = worth(money.liquidityUsed);
    const fresh = worth(money.newMoney);
    if (used && fresh) {
      sentence.push(prose(', usando '), amount(money.liquidityUsed), prose(' della tua liquidità e '), amount(money.newMoney), prose(' di nuova'));
    } else if (used) {
      sentence.push(prose(', usando '), amount(money.liquidityUsed), prose(' della tua liquidità'));
    } else if (fresh) {
      sentence.push(prose(', contando '), amount(money.newMoney), prose(' di nuova liquidità'));
    } else if (worth(-money.liquidityUsed)) {
      sentence.push(prose(', con '), amount(-money.liquidityUsed), prose(Math.round(-money.liquidityUsed) === 1 ? ' che resta in liquidità' : ' che restano in liquidità'));
    }
  }
  sentence.push(prose('.'));
  return sentence;
}

/**
 * A percentage in tenths of a point, AS IT PRINTS — read off the formatter itself, the one way to agree with it.
 * Two arithmetics were tried on 2026-12-08 and both disagreed on a figure ending in 5 hundredths (a target the
 * automatic split writes): `Math.round(value * 10)` reads 33,05 as 33,1 where «33,0%» is printed, and
 * `(value / 100).toFixed(3)` reads 17,95 as 17,9 where «18,0%» is — the formatter rounds the shortest decimal of
 * `value / 100`, neither the product nor the exact binary value.
 */
function printedTenths(value: number): number {
  const printed = Number(formatPercentage(Math.abs(value), 1).replace(/[^\d,]/g, '').replace(',', '.'));
  return Math.round(printed * 10) * (value < 0 ? -1 : 1);
}

/** «Restano fuori soglia le azioni, al 46,2% contro il 40%, e le obbligazioni, al 30,8% contro il 40%.» */
function describeOffBand(classes: ClassAfterPlan[]): Narrative {
  if (classes.length === 0) return [];
  // A tenth of a point, and none when the tenth is a zero: the comparison leaves a target a hair off the figure
  // the reader set (56,99999999999999 for 57), and «contro il 57,0%» beside «al 50%» is that hair printed.
  const decimals = (value: number) => (printedTenths(value) % 10 === 0 ? 0 : 1);
  // A share under zero keeps its sign (the liquidity net of a loan, or of a fund's cash leg, after the plan): the
  // band is tested on the signed figure, and `percent` prints the magnitude (sixth review of 2026-12-08).
  const under = (value: number) => printedTenths(value) < 0;
  const items: Narrative[] = classes.map((row) => [
    prose(`${classSubject(row.assetClass, row.label).subject}, ${under(row.percentage) ? 'al ' : atThePercent(row.percentage, decimals(row.percentage))}`),
    ...(under(row.percentage) ? [figure(`−${formatPercentage(Math.abs(row.percentage), decimals(row.percentage))}`)] : [percent(row.percentage, decimals(row.percentage))]),
    prose(` contro ${articleForPercent(row.targetPercentage, decimals(row.targetPercentage))}`),
    percent(row.targetPercentage, decimals(row.targetPercentage)),
  ]);
  const listed = items.flatMap((item, i) => (i === 0 ? item : [prose(i === items.length - 1 ? ', e ' : ', '), ...item]));
  const one = classes.length === 1 && !classSubject(classes[0].assetClass, classes[0].label).plural;
  return [prose(` ${one ? 'Resta' : 'Restano'} fuori soglia `), ...listed, prose('.')];
}

/**
 * Why a held fund has no order (`HeldBackInstrument`, 2026-12-08): «SOLO resta fermo: contiene sia le azioni, che
 * il piano comprerebbe, sia le obbligazioni, che venderebbe, e si compra o si vende solo intero.» With no order at
 * all the first fund opens the reading: «Nessun ordine: SOLO contiene …».
 */
function describeHeldBack(heldBack: HeldBackInstrument[], labels: Record<string, string>, noOrder: boolean): Narrative {
  const classes = (keys: string[]): string =>
    joinList(keys.map((key) => [prose(classSubject(key, labels[key] ?? key).subject)])).map((segment) => segment.text).join('');
  return heldBack.flatMap((fund, index) => {
    const name = fund.displayTicker || fund.ticker || fund.name;
    const opening = noOrder && index === 0 ? `Nessun ordine: ${name} contiene` : `${name} resta fermo: contiene`;
    return [prose(`${index > 0 ? ' ' : ''}${opening} sia ${classes(fund.toBuy)}, che il piano comprerebbe, sia ${classes(fund.toSell)}, che venderebbe, e si compra o si vende solo intero.`)];
  });
}

/** «le azioni non ne prendono» / «la liquidità non ne prende» / «le azioni e la liquidità non ne prendono». */
function overTargetClause(labels: string[], byLabel: Map<string, ClassSubject>): Narrative {
  if (labels.length === 0) return [];
  const subjects = labels.map((label) => byLabel.get(label) ?? { subject: label, plural: false, feminine: false, from: `da ${label}`, object: label });
  const plural = subjects.length > 1 || subjects[0].plural;
  return [prose(`; ${joinList(subjects.map((s) => [prose(s.subject)])).map((seg) => seg.text).join('')} non ne ${plural ? 'prendono' : 'prende'}`)];
}

/** The subjects the plan's class labels map to — labels are what the plan carries, keys are what the prose needs. */
function subjectsByLabel(labels: Record<string, string>): Map<string, ClassSubject> {
  return new Map(Object.entries(labels).map(([key, label]) => [label, classSubject(key, label)]));
}

const LABELS_TO_KEYS: Record<string, string> = Object.fromEntries(
  Object.entries(CLASS_SUBJECTS).map(([key]) => [key, key]),
);

/**
 * The reading of the Piano tile for its mode, from the `PlanView` the page built.
 *
 * `saleTax` is appended to the modes that SELL — a rebalance and a withdrawal — because the figure
 * they name is gross and the money that reaches the account is not. A contribution never sells, so
 * it never carries the clause.
 */
export function describePlan(
  view: PlanView,
  band: RebalanceBand,
  saleTax: SaleTaxEstimate | null = null,
  labels: Record<string, string> = DEFAULT_LABELS,
): Narrative {
  const byLabel = subjectsByLabel(labels);
  const subjectFor = (node: { key: string; label: string }) => byLabel.get(node.label) ?? classSubject(LABELS_TO_KEYS[node.key] ?? node.key, node.label);
  /** The tax clause sits INSIDE the full stop the sentence already ends with. */
  const withTax = (sentence: Narrative, netIsTheSubject = false): Narrative => {
    const clause = describeSaleTaxClause(saleTax, netIsTheSubject);
    return clause.length === 0 ? sentence : [...sentence.slice(0, -1), ...clause, prose('.')];
  };

  if (view.mode === 'rebalance') {
    // Every class in line, the leverage not: the band's own doing, said beside the verdict that names the gap.
    if (!view.trades && view.moves.length === 0 && view.leverageLeft) {
      return [
        prose(`Nessuna operazione: ogni classe è in linea ${bandClause(band)}. La leva resta `),
        figure(formatLeverage(view.leverageLeft.current)),
        prose(' contro un target di '),
        figure(formatLeverage(view.leverageLeft.target)),
        prose(': gli scarti che la soglia lascia stare si sommano.'),
      ];
    }
    const heldBack = view.heldBack ?? [];
    // No order and a fund that explains it: the reason IS the reading.
    if (view.trades?.length === 0 && heldBack.length > 0) return describeHeldBack(heldBack, labels, true);
    // The classes the orders leave off the band, by the reader's own band — tested on the tenths the sentence
    // prints: «al 42% contro il 40%» with a ±2 band, «allo 0% contro lo 0%» with the 5/25 rule, would contradict
    // themselves, and a few hundredths past the edge are not a promise broken (third review of 2026-12-08).
    const offBand =
      view.trades && view.trades.length > 0
        ? (view.classesAfter ?? []).filter(
            (row) =>
              deriveAction(
                (printedTenths(row.percentage) - printedTenths(row.targetPercentage)) / 10,
                bandForTarget(band, printedTenths(row.targetPercentage) / 10) + 1e-9,
              ) !== 'OK',
          )
        : [];
    // The engine's money is the orders', gross. Where the withholding is estimated it is money too — it comes off
    // what a sale frees, and adds to what the purchases ask: from the liquidity as far as the plan may draw it
    // (`liquidityAvailable`, the engine's own ceiling), from outside beyond — so the money clause and the tax
    // clause after it name one figure, not two, and never a liquidity the allocation does not hold.
    const tax = saleTax?.tax ?? 0;
    const used = view.liquidityUsed ?? 0;
    const fresh = view.newMoney ?? 0;
    const fromLiquidity = Math.min(used + tax, Math.max(used, view.liquidityAvailable ?? 0));
    const money = tax < 1 ? { liquidityUsed: used, newMoney: fresh } : { liquidityUsed: fromLiquidity, newMoney: fresh + used + tax - fromLiquidity };
    const reading = withTax(view.trades ? describeTrades(view.trades, view.resultingLeverageRatio, offBand.length > 0, money) : describeMoves(view.moves, band));
    return [...reading, ...describeOffBand(offBand), ...(heldBack.length > 0 ? [prose(' '), ...describeHeldBack(heldBack, labels, false)] : [])];
  }

  if (view.mode === 'contribute') {
    if (view.amount <= 0) return [prose('Inserisci un importo per vedere dove andrebbe.')];
    if (view.trades) {
      if (view.trades.length === 0) return [prose('Con '), amount(view.amount), prose(' in più nessun acquisto avvicina il portafoglio al target.')];
      const { buys } = tradeItems(view.trades);
      return [prose('Con '), amount(view.amount), prose(' in più: '), ...joinList(buys), prose(', solo acquisti.')];
    }
    if (view.nodes.length === 0) return [prose('Con '), amount(view.amount), prose(' in più nessun acquisto avvicina il portafoglio al target.')];
    const items = view.nodes.map((node) => [amount(node.amount), prose(` in ${subjectFor(node).object}`)]);
    return [prose('Con '), amount(view.amount), prose(' in più: '), ...joinList(items), prose(', senza vendere nulla'), ...overTargetClause(view.overTarget, byLabel), prose('.')];
  }

  if (view.amount <= 0) return [prose('Inserisci un importo per vedere da dove conviene prelevare.')];
  if (view.exceedsPortfolio) {
    // Two different failures. Below the tradable total the request simply does not fit, and the
    // old sentence is still the right one. Above it, the request fits but its GROSS does not: the
    // reader asked for a net, so the sentence has to say the net will fall short — the tax clause
    // then names what actually arrives.
    if (!view.grossedUp) {
      return [amount(view.amount), prose(' superano i '), amount(view.tradableTotal), prose(' negoziabili: il piano liquida tutto.')];
    }
    // The full stop is its OWN segment: `withTax` inserts the clause before it, and a stop glued to
    // the prose would be sliced away with the words it sits on.
    return withTax([
      prose('Per prelevare '),
      amount(view.amount),
      prose(' netti servirebbe vendere più dei '),
      amount(view.tradableTotal),
      prose(' negoziabili: il piano liquida tutto'),
      prose('.'),
    ]);
  }
  // «Prelevare 1000 €» means 1000 € IN HAND, so the head names the net first and the gross second:
  // the rows below add up to the gross, and a reader who checks them must find the figure named.
  // The leverage engine is grossed up by the same fixed point, so it takes the same head.
  const head: Narrative = view.grossedUp
    ? [prose('Per prelevare '), amount(view.amount), prose(' netti vendi '), amount(view.grossAmount), prose(': ')]
    : [prose('Per prelevare '), amount(view.amount), prose(': ')];
  if (view.trades) {
    if (view.trades.length === 0) return [prose('Per prelevare '), amount(view.amount), prose(' nessuna vendita avvicina il portafoglio al target.')];
    const { sells } = tradeItems(view.trades);
    // «netti vendi 1080 €: vendi 648 € di…» would say the verb twice; the grossed head already has it.
    return withTax([...head, ...(view.grossedUp ? [] : [prose('vendi ')]), ...joinList(sells), prose('.')], view.grossedUp);
  }
  if (view.nodes.length === 0) return [prose('Per prelevare '), amount(view.amount), prose(' nessuna vendita avvicina il portafoglio al target.')];
  if (view.nodes.length === 1) {
    const subject = subjectFor(view.nodes[0]);
    const over = view.overTarget.includes(view.nodes[0].label);
    return withTax([...head, prose(`tutto ${subject.from}`), ...(over ? [prose(`, che ${subject.plural ? 'sono' : 'è'} sopra target`)] : []), prose('.')], view.grossedUp);
  }
  const items = view.nodes.map((node) => [amount(node.amount), prose(` ${subjectFor(node).from}`)]);
  return withTax(
    [...head, ...joinList(items), ...(view.overTarget.length > 0 ? [prose(', partendo da ciò che è sopra target')] : []), prose('.')],
    view.grossedUp,
  );
}

const DEFAULT_LABELS: Record<string, string> = {
  equity: 'Azioni',
  bonds: 'Obbligazioni',
  crypto: 'Criptovalute',
  realestate: 'Immobili',
  cash: 'Liquidità',
  commodity: 'Materie Prime',
  trendFollowing: 'Trend Following',
  carry: 'Carry',
};

/**
 * «; incassi 19.000 € netti, dopo circa 3000 € di ritenuta» — what a plan's sells actually deliver.
 *
 * In regime amministrato the broker withholds on the day of the sale, so a bare «vendi 22.000 €» is
 * a gross figure the reader never sees whole. When the estimate is not available the clause is
 * DROPPED, not softened (The Narrative Honesty Rule) — and the footer then keeps saying the tax is
 * not counted, so the surface never both hides a figure and implies it was included.
 */
export function describeSaleTaxClause(estimate: SaleTaxEstimate | null, netIsTheSubject = false): Narrative {
  if (!estimate || estimate.tax === null || estimate.net === null) return [];
  if (estimate.tax < 1) {
    return [prose('; nessuna ritenuta, le posizioni da vendere non sono in guadagno')];
  }
  // On a withdrawal the headline already opens on the net («Per prelevare 1000 € netti…»), so the
  // clause names only what the broker keeps: repeating the net would print it twice in one sentence.
  if (netIsTheSubject) return [prose('; la ritenuta stimata è '), amount(estimate.tax)];
  return [prose('; incassi '), amount(estimate.net), prose(' netti, dopo circa '), amount(estimate.tax), prose(' di ritenuta')];
}

/**
 * The disclaimer under the plan, per mode and per engine — the same words the panels carried.
 *
 * `taxEstimated` swaps the «le tasse sulla plusvalenza non sono considerate» admission for the
 * method behind the figure the reading now prints. The two must never both appear: a footer that
 * disclaims a tax the sentence above just quoted contradicts its own tile.
 */
export function describePlanFooter(mode: PlanMode, leveraged: boolean | 'whole', taxEstimated = false): string {
  const disclaimer = 'Stima indicativa, non un consiglio finanziario.';
  const taxNote = taxEstimated
    ? 'La ritenuta è stimata sulla plusvalenza della quota venduta, al netto di eventuali minusvalenze pregresse che non sono considerate.'
    : 'Le tasse sulla plusvalenza non sono considerate.';
  // 'whole' (2026-12-07): the instrument engine with no leverage in play, there so that a fund of several
  // classes is one order — nothing notional. A purchase may name an instrument created and never bought
  // (`selectCandidates`: the one that reaches a row nothing held reaches), as with leverage.
  if (leveraged === 'whole') {
    if (mode === 'rebalance') {
      // Not «a saldo cassa nullo»: the amounts are the class plan's, and a purchase no sale pays for stays a purchase.
      return `Operazioni sugli strumenti che detieni o non ancora comprati, entro la soglia, con le vendite limitate a ciò che puoi negoziare: un fondo che investe in più classi si compra o si vende intero, mai una sua parte. ${taxNote} ${disclaimer}`;
    }
    if (mode === 'contribute') {
      return `Ripartisce la nuova liquidità sugli strumenti che detieni o non ancora comprati (solo acquisti), verso il target di ogni classe e in proporzione a quanto detieni: un fondo che investe in più classi si compra intero. ${disclaimer}`;
    }
    return `Raccoglie la cifra vendendo gli strumenti che detieni (solo vendite), verso il target di ogni classe e in proporzione a quanto detieni: un fondo che investe in più classi si vende intero. ${taxNote} ${disclaimer}`;
  }
  if (mode === 'rebalance') {
    return leveraged
      ? // Not «a saldo cassa nullo» since 2026-12-08: with leverage too the amounts are the class plan's — the band, a
        // sale capped at what can be traded, a purchase no sale pays for — in euros of exposure.
        `Operazioni sugli strumenti che detieni o non ancora comprati, entro la soglia, con le vendite limitate a ciò che puoi negoziare, per riportare l'esposizione nozionale di ogni classe verso il target; tra uno strumento con leva e uno senza sceglie quello che riporta la leva verso il target. ${taxNote} ${disclaimer}`
      : `Le vendite sono limitate a ciò che puoi negoziare. ${taxNote} ${disclaimer}`;
  }
  if (mode === 'contribute') {
    return leveraged
      ? `Ripartisce la nuova liquidità sugli strumenti che detieni o non ancora comprati (solo acquisti), verso l'esposizione nozionale target di ogni classe. ${disclaimer}`
      : `Colma prima le classi e le sottocategorie sotto target, senza vendere nulla. Sul singolo strumento segue i tuoi asset specifici, se configurati; altrimenti ripartisce in proporzione a quanto detieni. ${disclaimer}`;
  }
  return leveraged
    ? `Raccoglie la cifra vendendo gli strumenti reali che detieni (solo vendite), riportando l'esposizione nozionale verso il target. ${taxNote} ${disclaimer}`
    : `Attinge prima da classi e sottocategorie sopra target, così il prelievo ti riavvicina all'obiettivo. Dove non c'è un target, ripartisce in proporzione a quanto detieni. ${taxNote} ${disclaimer}`;
}

// ─── Per classe ───────────────────────────────────────────────────────────────

/**
 * «Il gap più grande in euro è Azioni, 8085 € sopra il target; Liquidità, Materie Prime e
 * Criptovalute sono in linea.» The verdict reads the drifts in POINTS; this tile reads the
 * largest one in EURO, so the two never print the same figure for the same class.
 */
export function describeClasses(gaps: ClassGap[], band: RebalanceBand): Narrative | null {
  if (gaps.length === 0) return null;
  const inLine = gaps.filter((gap) => gap.action === 'OK');

  if (inLine.length === gaps.length) {
    const farthest = gaps.reduce((best, gap) => (Math.abs(gap.differencePp) > Math.abs(best.differencePp) ? gap : best));
    const head =
      gaps.length === 1
        ? `L'unica classe ${band.type === 'rule525' ? 'rispetta la regola 5/25' : `è ${bandClause(band)}`}`
        : `Tutte e ${numberWord(gaps.length)} le classi ${band.type === 'rule525' ? 'rispettano la regola 5/25' : `sono ${bandClause(band)}`}`;
    if (gaps.length === 1 || Math.abs(farthest.differencePp) < 0.05) return [prose(`${head}.`)];
    return [prose(`${head}; la più lontana è ${farthest.label}, `), points(farthest.differencePp), prose(` ${farthest.differencePp > 0 ? 'sopra' : 'sotto'} il target.`)];
  }

  const largest = gaps.reduce((best, gap) => (Math.abs(gap.differenceValue) > Math.abs(best.differenceValue) ? gap : best));
  const head: Narrative = [prose(`Il gap più grande in euro è ${largest.label}, `), amount(largest.differenceValue), prose(` ${largest.differenceValue > 0 ? 'sopra' : 'sotto'} il target`)];
  if (inLine.length === 0) return [...head, prose('; nessuna è in linea.')];
  const names = joinList(inLine.map((gap) => [prose(gap.label)]));
  return [...head, prose('; '), ...names, prose(inLine.length === 1 ? ' è in linea.' : ' sono in linea.')];
}

// ─── Esposizione ──────────────────────────────────────────────────────────────

/**
 * The base of each view's percentage column: two measures, two words, said in the aside and in
 * the reading alike. Titoli and Settori weigh the NOTIONAL of the equity sleeves (a 2× fund moves
 * twice); Emittenti weighs the market value of every quoted instrument, once.
 */
const EXPOSURE_BASE_OF: Record<ExposureViewKey, string> = {
  holdings: "dell'azionario nozionale",
  sectors: "dell'azionario nozionale",
  issuers: 'degli strumenti quotati',
};

const EXPOSURE_BASE_NAME: Record<ExposureViewKey, string> = {
  holdings: 'azionario nozionale',
  sectors: 'azionario nozionale',
  issuers: 'strumenti quotati',
};

/** «% dell'azionario nozionale» — the tile's aside, beside the view toggle. */
export function describeExposureBase(view: ExposureViewKey): string {
  return `% ${EXPOSURE_BASE_OF[view]}`;
}

/**
 * «Il titolo più pesante è Apple (4,1% dell'azionario nozionale, in 3 strumenti); il primo settore
 * è Tecnologia (24,3%) e iShares emette il 61% degli strumenti quotati.» Null when nothing was read.
 *
 * The clause of the view the reader is IN comes first. The tile shows one list at a time, and a
 * reading that opened on the heaviest holding while the list ranked issuers answered a question
 * nobody had asked — it was the only reading on the page that did not answer the state it was in.
 * All three facts stay: the tile is one question («cosa possiedo davvero?») and the other two are
 * the context that makes the first one worth reading. Each figure is a share of ITS view's base.
 */
export function describeExposure(highlights: ExposureHighlights, view: ExposureViewKey = 'holdings'): Narrative | null {
  /**
   * A clause that OPENS on a proper name is never capitalised: the issuer's own spelling is the
   * fact, and «iShares» turned into «IShares» is the app correcting a brand.
   */
  type Clause = { narrative: Narrative; opensOnProperName: boolean };

  const holdingClause = (): Clause | null => {
    if (!highlights.topHolding) return null;
    const { name, pct, sourceCount } = highlights.topHolding;
    return {
      narrative: [prose(`il titolo più pesante è ${name} (`), percent(pct, 1), prose(` ${EXPOSURE_BASE_OF.holdings}, in ${sourceCount} strument${sourceCount === 1 ? 'o' : 'i'})`)],
      opensOnProperName: false,
    };
  };
  const sectorClause = (): Clause | null =>
    highlights.topSector
      ? {
          narrative: [prose(`il primo settore è ${highlights.topSector.label} (`), percent(highlights.topSector.pct, 1), prose(')')],
          opensOnProperName: false,
        }
      : null;
  const issuerClause = (): Clause | null => {
    if (!highlights.topIssuer) return null;
    const { family, pct } = highlights.topIssuer;
    return {
      narrative: [prose(`${family} emette ${articleForPercent(pct, 1)}`), percent(pct, 1), prose(` ${EXPOSURE_BASE_OF.issuers}`)],
      opensOnProperName: true,
    };
  };

  const order: Array<Clause | null> =
    view === 'sectors'
      ? [sectorClause(), holdingClause(), issuerClause()]
      : view === 'issuers'
        ? [issuerClause(), holdingClause(), sectorClause()]
        : [holdingClause(), sectorClause(), issuerClause()];

  const clauses = order.filter((clause): clause is Clause => clause !== null);
  if (clauses.length === 0) return null;
  const [first, ...rest] = clauses;
  const sentence: Narrative = first.opensOnProperName
    ? [...first.narrative]
    : [prose(capitalize(first.narrative[0].text)), ...first.narrative.slice(1)];
  if (rest.length > 0) sentence.push(prose('; '), ...joinList(rest.map((clause) => clause.narrative)));
  sentence.push(prose('.'));
  return sentence;
}

/** «A, B e C» — words joined the Italian way. */
function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} e ${words[words.length - 1]}`;
}

/** «A, B e C» or «A, B, C e altri 4» — the instruments behind a coverage bucket, at most three named. */
function nameInstruments(names: string[], max = 3): string {
  if (names.length <= max) return joinWords(names);
  const rest = names.length - max;
  return `${names.slice(0, max).join(', ')} e ${rest === 1 ? 'un altro' : `altri ${rest}`}`;
}

/** «7000 € (A e B) non hanno una composizione pubblicata» — the unread euros, with the instruments' names: the one clause the reader can act on. Null at zero. */
function unreadClause(bucket: ExposureBucket, tail: string): Narrative | null {
  if (bucket.amount <= 0.5) return null;
  const names = bucket.instruments.length > 0 ? ` (${nameInstruments(bucket.instruments)})` : '';
  return [amount(bucket.amount), prose(`${names} ${tail}`)];
}

/**
 * «92.042 € di liquidità, materie prime, criptovalute e strumenti non quotati, senza titoli per
 * natura» — the not-applicable euros by CLASS (largest first), never by instrument: thirteen names
 * said nothing a reader could use (owner, on the mirror, 2026-09-28). Null at zero.
 */
function notApplicableClause(bucket: ExposureNotApplicable, tail: string): Narrative | null {
  if (bucket.amount <= 0.5) return null;
  const classes = Object.entries(bucket.byClass)
    .filter(([, value]) => value > 0.5)
    .sort((a, b) => b[1] - a[1])
    .map(([assetClass]) => (ASSET_CLASS_LABELS[assetClass] ?? assetClass).toLowerCase());
  const words = [...classes, ...(bucket.unquoted > 0.5 ? ['strumenti non quotati'] : [])];
  return words.length > 0 ? [amount(bucket.amount), prose(` di ${joinWords(words)}, ${tail}`)] : [amount(bucket.amount), prose(` ${tail}`)];
}

/**
 * The coverage line over the list — where every euro went, in two sentences that say first what
 * is IN this view and how much of it was read, then what stays OUT of it and why. Nothing is
 * silently dropped, and every clause falls at zero (The Narrative Honesty Rule).
 *
 * Titoli: «In questa vista: 120.000 € di azionario nozionale, letti al 94%: 7000 € (Xtrackers
 * Swap) non hanno una composizione pubblicata; i primi dieci titoli di ogni fondo ne nominano il
 * 31%, il resto è «Resto letto». Fuori da questa vista: 40.000 € di obbligazionario; 8000 € di
 * materie prime, senza titoli per natura.»
 * Emittenti: «In questa vista: 160.000 € di strumenti quotati, letti al 92%: 13.000 € (BTP Valore
 * e Bitcoin) non hanno un emittente letto. Fuori da questa vista: 8000 € di strumenti non quotati,
 * senza emittente per natura.»
 *
 * The first wording put four figures in one row (owner, 2026-09-28: «92.042 €» beside «92.532 €»
 * read as «almost nothing has holdings», when the first was OUTSIDE the base): the two sentences
 * exist so the base and what is not in it can never be read as one. The «nominano» clause says how
 * much of the READ euros the rows actually name — in Titoli Yahoo lists ~10 holdings per fund, so
 * it is well under; in Settori the weights cover the sleeve and the clause falls. It is decided on
 * the printed figures, so «94%» is never followed by «nominano il 94%».
 */
export function describeExposureCoverage(coverage: ExposureCoverage, view: ExposureViewKey): Narrative {
  const baseName = EXPOSURE_BASE_NAME[view];
  const inView: Narrative = [prose('In questa vista: ')];

  if (coverage.base <= 0.5) {
    inView.push(prose(view === 'issuers' ? 'nessuno strumento quotato.' : `nessun ${baseName} fra gli strumenti quotati.`));
  } else {
    inView.push(amount(coverage.base), prose(` di ${baseName}, `));
    const unread = unreadClause(coverage.unread, view === 'issuers' ? 'non hanno un emittente letto' : 'non hanno una composizione pubblicata');
    if (unread) {
      const readPct = (coverage.read.amount / coverage.base) * 100;
      inView.push(prose(`letti ${atThePercent(readPct, 0)}`), percent(readPct, 0), prose(': '), ...unread);
    } else {
      inView.push(prose('letti tutti'));
    }
    if (view !== 'issuers') {
      const readPct = (coverage.read.amount / coverage.base) * 100;
      const namedPct = (coverage.named / coverage.base) * 100;
      if (formatPercentage(namedPct, 0) !== formatPercentage(readPct, 0) && namedPct < readPct) {
        const who = view === 'sectors' ? 'i settori pubblicati ne coprono' : 'i primi dieci titoli di ogni fondo ne nominano';
        inView.push(prose(`; ${who} ${articleForPercent(namedPct, 0)}`), percent(namedPct, 0), prose(', il resto è «Resto letto»'));
      }
    }
    inView.push(prose('.'));
  }

  const outOfView: Narrative[] = [];
  if (coverage.outOfView.amount > 0.5) outOfView.push([amount(coverage.outOfView.amount), prose(' di obbligazionario')]);
  const notApplicable = notApplicableClause(
    coverage.notApplicable,
    view === 'issuers' ? 'senza emittente per natura' : view === 'sectors' ? 'senza settori per natura' : 'senza titoli per natura',
  );
  if (notApplicable) outOfView.push(notApplicable);
  if (outOfView.length === 0) return inView;

  return [...inView, prose(' Fuori da questa vista: '), ...outOfView.flatMap((clause, index) => (index === 0 ? clause : [prose('; '), ...clause])), prose('.')];
}

/** The tile's empty state: nothing Yahoo could be asked about, in the whole Allocazione portfolio. */
export function describeExposureEmpty(): string {
  return 'Nessuno strumento quotato nel portafoglio di Allocazione.';
}

/** «Composizioni lette da Yahoo Finance, la più vecchia del 3 settembre.» — the ONE footer line; the method is behind «Come si calcola». */
export function describeExposureFooter(oldestFetchedAt: string | null): string {
  const head = 'Composizioni lette da Yahoo Finance';
  if (!oldestFetchedAt) return `${head}.`;
  const date = new Date(oldestFetchedAt);
  if (Number.isNaN(date.getTime())) return `${head}.`;
  const day = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).format(date);
  return `${head}, la più vecchia del ${day}.`;
}

/**
 * The method behind «Come si calcola», as paragraphs: the two measures, the division by the fund's
 * equity share, Yahoo's ten holdings, the issuers as Yahoo writes them. `fundBasisTickers` are the
 * funds whose weights Yahoo could not normalise to the sleeve (`holdingsBasis: 'fund'`).
 */
export function describeExposureMethod(fundBasisTickers: string[] = []): string[] {
  const paragraphs = [
    'Titoli e Settori pesano il nozionale: un fondo a leva 2× muove il doppio del suo valore di mercato, e solo la gamba azionaria entra in vista. Emittenti pesa il valore di mercato, ogni strumento quotato una volta.',
    'I titoli di un fondo sono i primi ~10 che Yahoo Finance pubblica, riportati alla gamba azionaria (divisi per la quota azionaria del fondo); il resto della gamba è «Resto letto». I settori sono già quote della gamba.',
    "Gli emittenti sono scritti come li scrive Yahoo: lo stesso può comparire su due righe. Un'azione diretta è emittente di sé stessa. Nessuna copertura geografica.",
  ];
  if (fundBasisTickers.length > 0) {
    paragraphs.push(
      `Per ${fundBasisTickers.join(', ')} Yahoo non dà la quota azionaria: i pesi dei titoli restano quote del fondo intero, non della gamba.`,
    );
  }
  return paragraphs;
}

// ─── Previdenza ───────────────────────────────────────────────────────────────

export interface PensionInput {
  fundCount: number;
  fundValue: number;
  fundSlices: ClassSlice[];
  combinedTotal: number;
  combinedSlices: ClassSlice[];
  hasExcluded: boolean;
  allFrozen: boolean;
}

/** «per il 70% obbligazioni e il 30% azioni» — a mix as a list, class names as bare objects. */
function mixList(slices: ClassSlice[], decimals: number): Narrative {
  return joinList(slices.map((slice) => [prose(articleForPercent(slice.percentage, decimals)), percent(slice.percentage, decimals), prose(` ${classSubject(slice.assetClass, slice.label).object}`)]));
}

/**
 * «Il fondo pensione (42.000 €) è per il 70% obbligazioni e il 30% azioni ed è già dentro il
 * totale allocato come non negoziabile; sull'intero patrimonio (425.000 €, esclusi compresi) gli
 * immobili pesano il 42,4% e le azioni il 33,6%.»
 */
export function describePension(input: PensionInput): Narrative {
  const many = input.fundCount > 1;
  const head: Narrative = [prose(many ? `I ${input.fundCount} fondi pensione (` : 'Il fondo pensione ('), amount(input.fundValue), prose(many ? ') sono per ' : ') è per '), ...mixList(input.fundSlices, 0)];
  const role = input.allFrozen
    ? prose(many ? ' e sono già dentro il totale allocato come non negoziabili' : ' ed è già dentro il totale allocato come non negoziabile')
    : prose(many ? ', ma non tutti dentro il totale allocato' : ', ma fuori dal totale allocato');
  const sentence: Narrative = [...head, role];

  const [top, second] = input.combinedSlices;
  if (top) {
    const topSubject = classSubject(top.assetClass, top.label);
    sentence.push(
      prose(`; sull'intero patrimonio (`),
      amount(input.combinedTotal),
      prose(`${input.hasExcluded ? ', esclusi compresi' : ''}) ${topSubject.subject} ${topSubject.plural ? 'pesano' : 'pesa'} ${articleForPercent(top.percentage, 1)}`),
      percent(top.percentage, 1),
    );
    if (second) {
      sentence.push(prose(` e ${classSubject(second.assetClass, second.label).subject} ${articleForPercent(second.percentage, 1)}`), percent(second.percentage, 1));
    }
  }
  sentence.push(prose('.'));
  return sentence;
}

/** «Cometa · 42.000 € · non negoziabile» — the Previdenza tile's aside. */
export function describePensionAside(input: { fundNames: string[]; fundValue: number; allFrozen: boolean }): string {
  const names = input.fundNames.length > 0 ? input.fundNames.join(', ') : 'Fondo pensione';
  const parts = [names, cachedFormatCurrencyEUR(input.fundValue, true)];
  if (input.allFrozen) parts.push(input.fundNames.length > 1 ? 'non negoziabili' : 'non negoziabile');
  return parts.join(' · ');
}

// ─── Dettaglio ────────────────────────────────────────────────────────────────

/** «1 asset, 42.000 €: contano nel totale e nelle percentuali, ma nessun piano li muove; il ruolo si cambia in Patrimonio.» */
export function describeFrozen(group: HoldingsGroup): Narrative {
  return [prose(`${group.count} asset, `), amount(group.total), prose(': contano nel totale e nelle percentuali, ma nessun piano li muove; il ruolo si cambia in Patrimonio.')];
}

/**
 * The line under a class row whose value is NEGATIVE — the debts that follow their assets into
 * the allocation (`resolveAllocationRoleWithin`, 2026-10-17) outweigh what the class holds. Declared,
 * never clamped (the owner's call): the percentages stay on the net total, and the row says why
 * its figure is below zero. The class decides the words: a personal loan nets Liquidità, a
 * mortgage Immobili; any other class reads the generic form.
 */
export function describeNegativeClassNote(assetClass: string, value: number): string {
  const figure = formatEuroMinus(value);
  const cause =
    assetClass === 'cash'
      ? 'i prestiti superano i conti'
      : assetClass === 'realestate'
        ? 'i mutui superano gli immobili'
        : 'i debiti superano gli asset della classe';
  return `${figure}: ${cause}`;
}

/** «2 asset, 200.000 €: nel patrimonio, fuori da ogni calcolo di questa pagina; per questo il totale allocato è più basso del patrimonio netto.» */
export function describeExcluded(group: HoldingsGroup): Narrative {
  return [prose(`${group.count} asset, `), amount(group.total), prose(': nel patrimonio, fuori da ogni calcolo di questa pagina; per questo il totale allocato è più basso del patrimonio netto.')];
}

// ─── The closed rows' answers (landscape index) ───────────────────────────────

/**
 * The longest answer the landscape index holds whole (2026-10-16): past it the class name would
 * be cut beside its figure — «Trend Following +12.345 €» keeps its scope instead.
 */
const ANSWER_MAX_CHARS = 22;

/** The answer as the index lays it out: each segment trimmed, one gap between them. */
function answerLength(answer: Narrative): number {
  return answer.map((segment) => segment.text.trim()).join(' ').length;
}

export interface AllocazioneClosedAnswersInput {
  /** The active classes (`activeClassGaps`), as the Per classe reading gets them. */
  gaps: ClassGap[];
  planView: PlanView | null;
  pension: PensionInput | null;
}

/**
 * «Immobili +250.000 €» — the class farthest from its target in EURO, signed as its row prints it
 * (+ too much, − missing) and uncoloured like the reading: Bilanciamento's legend prints every
 * class's share, and the verdict the drifts in points, so the euro is the one figure left. Null
 * when every class is in line (the reading then speaks in points) and past `ANSWER_MAX_CHARS`.
 */
function perClasseAnswer(gaps: ClassGap[]): Narrative | null {
  if (gaps.every((gap) => gap.action === 'OK')) return null;
  const largest = largestGapByValue(gaps);
  if (!largest) return null;
  const answer: Narrative = [prose(largest.label), figure(formatSignedEuro(largest.differenceValue, true))];
  return answerLength(answer) <= ANSWER_MAX_CHARS ? answer : null;
}

/**
 * «quattro operazioni» / «una sola operazione» / «nessuna operazione» — the moves of Ribilancia,
 * counted as the reading counts them, in words: no figure. Null in Versa and Preleva (their
 * sentences restate the verdict's «con 1000 € in più» and never fit), on the leverage engine (its
 * reading names trades, not a count) and when every move is blocked by non-tradable holdings.
 */
function pianoAnswer(view: PlanView | null): Narrative | null {
  if (!view || view.mode !== 'rebalance' || view.trades) return null;
  if (view.moves.length === 0) return [prose('nessuna operazione')];
  const operations = countPlanOperations(view.moves);
  if (operations === 0) return null;
  return [prose(operations === 1 ? 'una sola operazione' : `${numberWord(operations)} operazioni`)];
}

/**
 * «Azioni 100%» — the funds' own mix, its largest slice, to the unit like the reading. Not the
 * funds' value (Bilanciamento's footer prints it) nor the whole net worth's mix (its legend).
 */
function previdenzaAnswer(pension: PensionInput | null): Narrative | null {
  const top = pension?.fundSlices[0];
  if (!top) return null;
  return [prose(top.label), percent(top.percentage, 0)];
}

/**
 * What each closed row of Allocazione answers in the landscape index (2026-10-16): one figure per
 * row that the strip, THE tile and the verdict's first sentence do not print, read from what the
 * page already computed; null where the row keeps its scope. Esposizione is always null: below
 * `desktop:` its profiles are read only once its row is opened, and an answer that appears only
 * after a first opening would make the index differ between two visits.
 */
export function describeAllocazioneClosedAnswers(input: AllocazioneClosedAnswersInput): RowAnswerMap {
  return {
    [ALLOCAZIONE_SECTION_IDS.perClasse]: perClasseAnswer(input.gaps),
    [ALLOCAZIONE_SECTION_IDS.piano]: pianoAnswer(input.planView),
    [ALLOCAZIONE_SECTION_IDS.esposizione]: null,
    [ALLOCAZIONE_SECTION_IDS.previdenza]: previdenzaAnswer(input.pension),
  };
}
