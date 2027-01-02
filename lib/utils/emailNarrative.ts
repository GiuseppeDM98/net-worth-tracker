/**
 * The narrative layer of the two periodic emails: the verdict that opens them and the one-line
 * reading under each tile.
 *
 * Why an email needs its own verdict. The AI comment used to be the only prose in the message,
 * and it is optional by design — `generateEmailAiComment` swallows every failure so a missing
 * Anthropic key, a rate limit or a timeout can never stop the send. An email that opened on the
 * comment therefore opened on a number whenever the model was unavailable, which is the one
 * thing the Verdict-First Rule forbids. So the verdict is generated from RULES here, always
 * present and testable clause by clause, and the AI comment sits under it as what it is: prose.
 *
 * Everything in this file is pure and returns a `Narrative`, so the same sentence can be set in
 * the DOM, in email HTML and in a PDF without being written three times. It imports its
 * formatters from `lib/utils/formatters.ts` rather than from `chartService`, which top-level
 * imports the client Firebase SDK and would drag `firebase/auth` into a Lambda (the reason
 * `formatPercentageIt` was moved there in the first place).
 *
 * The Narrative Honesty Rule governs every function below: a missing input drops its clause,
 * never a placeholder, and no sentence claims a cause the data cannot support — a period that
 * grew while the market lost did not grow *because of* the market.
 */

import { cachedFormatCurrencyEUR, formatPercentageIt as formatPercentage } from '@/lib/utils/formatters';
import { hasNoFlow, isIncomeBelowZero, meaningfulSavingsRate } from '@/lib/utils/savingsRate';
import { MONTH_NAMES } from '@/lib/constants/months';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { articleForPercent, atThePercent, pluralArticleFor } from '@/lib/utils/patrimonioNarrative';
import { resolveDeclineCause, resolveTaxedGrowth, type PeriodSalesSummary } from '@/lib/utils/periodSales';
import { debtRepaidTotal, declineHeadlineTail, describeDebtNames, describePurchases, describeSales, isMaterialOtherChange, taxedGrowthHeadline } from '@/lib/utils/salesNarrative';
import { isPrintedZero } from '@/lib/utils/verdictStrip';
import type { MonthFlows } from '@/lib/utils/marketEffect';
import type { Narrative, NarrativeSegment, PageVerdictModel, VerdictTone } from '@/lib/utils/narrative';

export type { Narrative, PageVerdictModel } from '@/lib/utils/narrative';

// ─── The period ───────────────────────────────────────────────────────────────

export type EmailPeriodKind = 'monthly' | 'yearly';

export interface EmailPeriod {
  kind: EmailPeriodKind;
  year: number;
  /** The period's LAST month, 1-12. For a monthly email, the month itself. */
  month: number;
}

/** The label of the email's one link back to the app (`emailAppLink`, lib/server/emailHtml.ts). */
export const EMAIL_APP_LINK_LABEL = 'Apri Net Worth Tracker';

const SHORT_MONTHS = [
  'gen', 'feb', 'mar', 'apr', 'mag', 'giu',
  'lug', 'ago', 'set', 'ott', 'nov', 'dic',
] as const;

/**
 * The period as the SUBJECT of the verdict headline — "Agosto", "Il 2026".
 *
 * Both forms are masculine singular, which is what lets the headline templates below use
 * one verb agreement ("è cresciuto", "è in calo").
 */
export function periodSubject(period: EmailPeriod): string {
  switch (period.kind) {
    case 'yearly':
      return `Il ${period.year}`;
    default:
      return MONTH_NAMES[period.month - 1];
  }
}

/** «Nello stesso mese hai comprato …» — the period as a noun after «stesso». */
const PERIOD_NOUNS: Record<EmailPeriodKind, string> = {
  monthly: 'mese',
  yearly: 'anno',
};

/** The email's subject line and header title: "Agosto 2026", "Anno 2026". */
export function periodTitle(period: EmailPeriod): string {
  switch (period.kind) {
    case 'yearly':
      return `Anno ${period.year}`;
    default:
      return `${MONTH_NAMES[period.month - 1]} ${period.year}`;
  }
}

/** The eyebrow above the verdict: what kind of report this is. */
export function periodKindLabel(kind: EmailPeriodKind): string {
  switch (kind) {
    case 'yearly':
      return 'Riepilogo annuale';
    default:
      return 'Riepilogo mensile';
  }
}

/**
 * A tile's scope — the window its figures are measured over: "agosto 2026", "2026".
 * Every flow tile carries one, because in an email there is no period picker to look at.
 */
export function periodScopeLabel(period: EmailPeriod): string {
  if (period.kind === 'monthly') {
    return `${MONTH_NAMES[period.month - 1].toLowerCase()} ${period.year}`;
  }
  return `${period.year}`;
}

/** The period's closing DAY, for a tile that states a point in time: "31 ago 2026". */
export function periodEndLabel(period: EmailPeriod): string {
  const lastDay = new Date(period.year, period.month, 0).getDate();
  return `${lastDay} ${SHORT_MONTHS[period.month - 1]} ${period.year}`;
}

/**
 * The baseline after a preposition, with its article where Italian wants one: "su luglio" / "sul 2025",
 * "a luglio" / "al 2025". A month takes none, a year does — «su il 2025» is never Italian.
 */
export function periodBaselineAfter(preposition: 'su' | 'a', period: EmailPeriod): string {
  if (period.kind === 'yearly') return `${preposition === 'su' ? 'sul' : 'al'} ${period.year - 1}`;
  return `${preposition} ${periodBaselineLabel(period)}`;
}

/** What the period is compared against, as it reads inside a sentence: "luglio", "il 2025". */
export function periodBaselineLabel(period: EmailPeriod): string {
  switch (period.kind) {
    case 'yearly':
      return `il ${period.year - 1}`;
    default: {
      const previous = period.month === 1 ? 12 : period.month - 1;
      return MONTH_NAMES[previous - 1].toLowerCase();
    }
  }
}

/** The same baseline as a COLUMN heading, capitalised and standalone: "Luglio 2026". */
export function periodBaselineHeading(period: EmailPeriod): string {
  switch (period.kind) {
    case 'yearly':
      return `${period.year - 1}`;
    default: {
      const previous = period.month === 1 ? 12 : period.month - 1;
      const year = period.month === 1 ? period.year - 1 : period.year;
      return `${MONTH_NAMES[previous - 1]} ${year}`;
    }
  }
}

/** The same period, one year earlier, as a heading: "Agosto 2025". */
export function yearEarlierHeading(period: EmailPeriod): string {
  switch (period.kind) {
    case 'yearly':
      return `${period.year - 1}`;
    default:
      return `${MONTH_NAMES[period.month - 1]} ${period.year - 1}`;
  }
}

// ─── Segment helpers ──────────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });

/** A euro amount with no sign — a magnitude, not a change. */
const euro = (value: number, compact = true): NarrativeSegment =>
  figure(cachedFormatCurrencyEUR(value, compact));

/** Signed euro with a typographic minus, coloured by sign. */
function signedEuro(value: number, compact = true): NarrativeSegment {
  return {
    text: `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), compact)}`,
    mono: true,
    sign: value >= 0 ? 'positive' : 'negative',
  };
}

/** A signed figure WITHOUT a sign colour: the user's own money moving is a flow, not a gain or a loss. */
function signedFlow(value: number): NarrativeSegment {
  const { text, mono } = signedEuro(value);
  return { text, mono };
}

const printsAsZero = (value: number) => isPrintedZero(cachedFormatCurrencyEUR(Math.abs(value), true));

/** One cause of what neither the market, the savings nor the flows explain: the verdict's «dal …» form and the footer's label. */
interface UnexplainedCause {
  value: number;
  from: string;
  label: string;
}

/**
 * The rest of the period's change by name (owner, 2026-12-16: it was all «mercato» until then, a
 * mortgage paid to a seller included): Storico's parts and, when the email leaves before the
 * accounts have moved, the rows still to settle. The accounts take what is left, so the split adds
 * up to the change by construction; without the breakdown there is no cause to name.
 */
function unexplainedCauses(input: { delta: number; marketEffect: number; savings: number; salesTax: number; flows: MonthFlows | null | undefined }): UnexplainedCause[] {
  const { flows } = input;
  if (!flows?.unexplained) return [];
  const named: UnexplainedCause[] = [
    { value: flows.pending?.expenses ?? 0, from: ' dalle spese non ancora uscite dai conti', label: 'spese non ancora uscite dai conti' },
    { value: -(flows.pending?.income ?? 0), from: ' dalle entrate non ancora arrivate sui conti', label: 'entrate non ancora arrivate sui conti' },
    { value: flows.unexplained.properties, from: ' dal valore degli immobili', label: 'valore degli immobili' },
    { value: flows.unexplained.pension, from: ' dal fondo pensione non tracciato', label: 'fondo pensione non tracciato' },
    { value: flows.unexplained.instruments, from: ' dalle quantità fuori dal registro', label: 'quantità fuori dal registro' },
  ];
  const explained = input.marketEffect + input.savings - input.salesTax + debtRepaidTotal(flows.debts) + flows.pensionPaidIn;
  const accounts = input.delta - explained - named.reduce((sum, cause) => sum + cause.value, 0);
  return [...named, { value: accounts, from: ' dai saldi dei conti che le righe non spiegano', label: 'saldi dei conti' }].filter((cause) => !printsAsZero(cause.value));
}

/**
 * «+300 € dal debito rimborsato (Mutuo)», «+1792 € da quanto hai versato nel fondo pensione» —
 * the user's money that moved outside the cashflow, in the verdict's «da …» form (the
 * Panoramica's words, owner 2026-10-14). A part that prints as zero is dropped.
 */
function describeFlowParts(flows: MonthFlows | null | undefined): Narrative[] {
  if (!flows) return [];
  const parts: Narrative[] = [];
  const debtTotal = debtRepaidTotal(flows.debts);
  if (!printsAsZero(debtTotal)) {
    parts.push([signedFlow(debtTotal), prose(debtTotal > 0 ? ' dal debito rimborsato' : ' dal nuovo debito'), ...describeDebtNames(flows.debts)]);
  }
  if (!printsAsZero(flows.pensionPaidIn)) {
    parts.push([signedFlow(flows.pensionPaidIn), prose(' da quanto hai versato nel fondo pensione')]);
  }
  return parts;
}

function signedPercent(value: number, decimals = 2): NarrativeSegment {
  return {
    text: `${value >= 0 ? '+' : '−'}${formatPercentage(Math.abs(value), decimals)}`,
    mono: true,
    sign: value >= 0 ? 'positive' : 'negative',
  };
}

const classNoun = (assetClass: string): string => ASSET_CLASS_LABELS[assetClass] ?? assetClass;

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pluralise(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

// ─── The verdict ──────────────────────────────────────────────────────────────

export interface PeriodEmailVerdictInput {
  period: EmailPeriod;
  currentNetWorth: number;
  /** `null` without an earlier snapshot — there is then no baseline and no delta to state; a 0 € one is a figure. */
  previousNetWorth: number | null;
  netWorthDelta: number;
  /** `null` from a snapshot at or below zero. */
  netWorthDeltaPct: number | null;
  totalIncome: number;
  /** Always a positive magnitude, following `calculateTotalExpenses`. */
  totalExpenses: number;
  /**
   * The market MEASURED instrument by instrument, Storico's figure (owner, 2026-12-16; the residual
   * `Δ − risparmio + tasse − flussi` until then, which read a house bought with a mortgage as
   * «mercato»). Null without an earlier snapshot, or when a snapshot of the period has no
   * instruments on it: nothing is attributed to the market then.
   */
  marketEffect: number | null;
  /**
   * The period's sells from the trade ledger, with the estimated tax withheld on them; null when
   * nothing was sold, absent on data built before the field existed.
   */
  sales?: PeriodSalesSummary | null;
  /**
   * The pension contributions and the principal repaid per debt between the two snapshots, named
   * beside the market, with the causes of what is left (`unexplained`, `pending`); null or absent
   * when not measured.
   */
  flows?: MonthFlows | null;
  /**
   * Hall of Fame standing of this period's net-worth change; absent when not computable.
   * `trend` matters: a period can rank because it grew the most OR because it fell the most,
   * and calling a record decline "il mese migliore" is the plainest possible lie.
   */
  rank?: { position: number; total: number; scope: 'month' | 'year'; trend: 'growth' | 'decline' } | null;
}

/**
 * The headline and its tone.
 *
 * The one rule that must never be relaxed — the same one the Panoramica enforces: a period is
 * blamed on the market only when the market actually lost money. When the market gained and
 * the total still fell, the cause is the user's own flows, and the headline says so.
 */
function resolveHeadline(input: PeriodEmailVerdictInput): { headline: string; tone: VerdictTone } {
  const subject = periodSubject(input.period);
  const hasBaseline = input.previousNetWorth !== null;
  const savings = input.totalIncome - input.totalExpenses;

  if (!hasBaseline) {
    // Nothing to compare against: the email states what the period WAS, and judges nothing.
    return { headline: `${subject} è il primo periodo registrato.`, tone: 'neutral' };
  }

  // Grown only on paper: the tax on the period's sales took at least half of the growth — the
  // Panoramica's rule (`resolveTaxedGrowth`), which needs only Δ and the tax; `null` on a fall.
  const taxedGrowth = resolveTaxedGrowth({
    delta: input.netWorthDelta,
    deltaPct: input.netWorthDeltaPct,
    salesTax: input.sales?.estimatedTax ?? null,
  });
  if (taxedGrowth) {
    return { headline: taxedGrowthHeadline(subject, taxedGrowth, input.sales, 'è cresciuto'), tone: 'warning' };
  }
  // Nothing moved as printed, up or down, an account still at 0 € included: no growth to credit and no fall to blame.
  if (printsAsZero(input.netWorthDelta)) return { headline: `${subject} è in pari.`, tone: 'neutral' };

  if (input.netWorthDelta >= 0) {
    if (isIncomeBelowZero(input.totalIncome)) {
      return { headline: `${subject} è cresciuto, ma le entrate sono state sotto zero.`, tone: 'warning' };
    }
    if (input.totalIncome > 0 && savings < 0) {
      return { headline: `${subject} è cresciuto, ma le spese hanno superato le entrate.`, tone: 'warning' };
    }
    // The market pushed only when at least half of the growth is its own: a month grown on a house
    // or on the savings with +5 € of market is not the market's merit.
    if (input.marketEffect !== null && input.marketEffect > 0 && input.marketEffect >= input.netWorthDelta / 2) {
      return { headline: `${subject} è cresciuto: il mercato ha spinto.`, tone: 'positive' };
    }
    if (input.marketEffect !== null && input.marketEffect < 0) {
      return { headline: `${subject} è cresciuto, nonostante il mercato.`, tone: 'positive' };
    }
    return { headline: `${subject} è cresciuto.`, tone: 'positive' };
  }

  // A falling period: the same decision, on the same two halves, the Panoramica makes (`resolveDeclineCause`).
  const cause = resolveDeclineCause({
    marketEffect: input.marketEffect,
    ownFlows: input.marketEffect === null ? null : input.netWorthDelta - input.marketEffect,
    salesTax: input.sales?.estimatedTax ?? null,
  });
  return {
    headline: `${subject} è in calo${declineHeadlineTail(cause, input.sales)}`,
    tone: cause === 'despite-market' || cause === 'taxes-despite-market' ? 'warning' : 'negative',
  };
}

/**
 * The verdict of a periodic email: the headline, then the facts as one sentence.
 *
 * Clause by clause, each one droppable: no earlier snapshot → no delta and no split; no income
 * → no savings rate; nothing attributable → no market clause; no Hall of Fame standing → no
 * record clause. What is left is always a complete Italian sentence.
 */
export function buildPeriodEmailVerdict(measured: PeriodEmailVerdictInput): PageVerdictModel {
  // A change of a few cents prints as none: it takes no sign and holds no place among the growths or the falls.
  const input = printsAsZero(measured.netWorthDelta)
    ? { ...measured, netWorthDelta: 0, netWorthDeltaPct: measured.netWorthDeltaPct === null ? null : 0, rank: null }
    : measured;
  const { headline, tone } = resolveHeadline(input);
  const hasBaseline = input.previousNetWorth !== null;
  const savings = input.totalIncome - input.totalExpenses;

  const sentence: Narrative = [prose('Il patrimonio vale '), euro(input.currentNetWorth)];

  if (hasBaseline) {
    sentence.push(
      prose(': '),
      signedEuro(input.netWorthDelta),
      prose(' ('),
      input.netWorthDeltaPct === null ? prose('—') : signedPercent(input.netWorthDeltaPct),
      prose(`) ${periodBaselineAfter('su', input.period)}`),
    );
  }
  sentence.push(prose('.'));

  // The split adds up to Δ by construction (`unexplainedCauses` closes it), but for the causes too
  // small to be one (`isMaterialOtherChange`): they stay in the Patrimonio tile's footer.
  if (hasBaseline && input.marketEffect !== null) {
    const parts = [[signedEuro(savings), prose(' da quanto hai risparmiato')], ...describeFlowParts(input.flows)];
    const salesTax = Math.max(input.sales?.estimatedTax ?? 0, 0);
    if (salesTax > 0) parts.push([signedEuro(-salesTax), prose(' dalle tasse sulle vendite')]);
    const causes = unexplainedCauses({ delta: input.netWorthDelta, marketEffect: input.marketEffect, savings, salesTax, flows: input.flows });
    for (const cause of causes) {
      if (isMaterialOtherChange(cause.value, input.netWorthDelta)) parts.push([signedFlow(cause.value), prose(cause.from)]);
    }
    sentence.push(prose(' Di quel movimento, '), signedEuro(input.marketEffect), prose(' viene dal mercato'));
    parts.forEach((part, index) => sentence.push(prose(index === parts.length - 1 ? ' e ' : ', '), ...part));
    sentence.push(prose('.'));
  } else if (input.totalIncome > 0 || isIncomeBelowZero(input.totalIncome)) {
    // A deficit reads in euros, never as a negative share of the income (2026-11-12).
    const rate = meaningfulSavingsRate(input.totalIncome, input.totalExpenses);
    if (savings < 0 || rate === null) {
      sentence.push(prose(' Sono usciti '), euro(-savings), prose(' più di quanto è entrato.'));
    } else {
      sentence.push(prose(' Hai messo da parte '), signedEuro(savings), prose(`, ${articleForPercent(rate, 1)}`), figure(formatPercentage(rate, 1)), prose(' di quanto è entrato.'));
    }
  }

  if (input.rank) {
    const noun = input.rank.scope === 'month' ? 'mese' : 'anno';
    const standing = input.rank.trend === 'growth' ? `${noun} migliore` : 'calo più marcato';
    sentence.push(
      prose(' È il '),
      figure(`${input.rank.position}°`),
      prose(` ${standing} su `),
      figure(`${input.rank.total}`),
      prose(` ${pluralise(input.rank.total, 'registrato', 'registrati')}.`),
    );
  }

  // The sale behind the tax, in the same words the Panoramica prints — without its counterfactual,
  // which the three-part split above already states — then what was bought beside it.
  if (input.sales) {
    sentence.push(prose(' '), ...describeSales(input.sales));
    const purchases = describePurchases(input.sales, PERIOD_NOUNS[input.period.kind]);
    if (purchases.length > 0) sentence.push(prose(' '), ...purchases);
  }

  return { headline, tone, sentence };
}

// ─── Tile readings ────────────────────────────────────────────────────────────

/**
 * Patrimonio. With no earlier snapshot the tile names the absence rather than printing a zero
 * delta — «nothing recorded» and «a measured zero» are different facts (The
 * Absence-Has-Three-Names Rule).
 */
export function describeNetWorthTile(input: {
  period: EmailPeriod;
  /** `null` without an earlier snapshot; a 0 € one is a figure. */
  previousNetWorth: number | null;
  netWorthDelta: number;
  /** `null` from a snapshot at or below zero. */
  netWorthDeltaPct: number | null;
}): Narrative {
  if (input.previousNetWorth === null) {
    return [prose('Non c’è un periodo precedente da cui misurare la variazione.')];
  }
  if (printsAsZero(input.netWorthDelta)) return [prose(`Rispetto ${periodBaselineAfter('a', input.period)} non è cambiato.`)];
  const verb = input.netWorthDelta >= 0 ? 'è salito' : 'è sceso';
  return [
    prose(`Rispetto ${periodBaselineAfter('a', input.period)} ${verb} di `),
    signedEuro(input.netWorthDelta),
    ...(input.netWorthDeltaPct === null ? [prose(' (—)')] : [prose(', il '), signedPercent(input.netWorthDeltaPct)]),
    prose('.'),
  ];
}

/**
 * The market split, as the Patrimonio tile's footer: every part that does not print as zero, so it
 * adds up to the change above it. Null without an earlier snapshot (there is no change to split);
 * with one and no measured market it says so, never a figure by difference. The tax on the period's
 * sales is its own part when the ledger knows one (estimated, so «circa»).
 */
export function describeMarketSplit(input: {
  /** Null without an earlier snapshot. */
  delta: number | null;
  marketEffect: number | null;
  savings: number;
  salesTax?: number | null;
  flows?: MonthFlows | null;
}): Narrative | null {
  const { delta, marketEffect, savings, flows } = input;
  const salesTax = Math.max(input.salesTax ?? 0, 0);
  if (delta === null) return null;
  if (marketEffect === null) return [prose(MARKET_NOT_MEASURED)];
  const narrative: Narrative = [prose('Mercato '), signedEuro(marketEffect), prose(', risparmio '), signedEuro(savings)];
  const debtTotal = debtRepaidTotal(flows?.debts ?? []);
  if (!printsAsZero(debtTotal)) {
    narrative.push(prose(debtTotal > 0 ? ', debito rimborsato ' : ', nuovo debito '), signedFlow(debtTotal));
  }
  if (flows && !printsAsZero(flows.pensionPaidIn)) {
    narrative.push(prose(', fondo pensione '), signedFlow(flows.pensionPaidIn));
  }
  if (salesTax > 0) {
    narrative.push(prose(', tasse sulle vendite circa '), signedEuro(-salesTax));
  }
  for (const cause of unexplainedCauses({ delta, marketEffect, savings, salesTax, flows })) {
    narrative.push(prose(`, ${cause.label} `), signedFlow(cause.value));
  }
  narrative.push(prose('. Il mercato è misurato strumento per strumento, come in Storico.'));
  return narrative;
}

/** The footer, and the AI prompt, when the period's market is not a measure: a missing figure is said, never estimated. */
export const MARKET_NOT_MEASURED = 'Quanto della variazione viene dal mercato non è misurabile per questo periodo.';

/**
 * Composizione. The claim «più di tutte le altre classi messe insieme» is only made when the
 * leader is actually above half — below that it is simply false, however dominant it looks.
 */
export function describeCompositionTile(
  classes: Array<{ assetClass: string; value: number }>,
): Narrative | null {
  const positive = classes.filter((entry) => entry.value > 0);
  if (positive.length === 0) return null;

  const total = positive.reduce((sum, entry) => sum + entry.value, 0);
  if (total <= 0) return null;

  const sorted = [...positive].sort((a, b) => b.value - a.value);
  const top = sorted[0];
  const share = (top.value / total) * 100;

  if (sorted.length === 1) {
    return [prose(`Tutto in ${classNoun(top.assetClass).toLowerCase()}.`)];
  }

  if (share > 50) {
    return [
      prose(`${capitalise(classNoun(top.assetClass))} ${atThePercent(share, 1)}`),
      figure(formatPercentage(share, 1)),
      prose(', più di tutte le altre classi messe insieme.'),
    ];
  }

  return [
    prose(`La classe più pesante è ${classNoun(top.assetClass).toLowerCase()}, `),
    figure(formatPercentage(share, 1)),
    prose(` su ${sorted.length} classi.`),
  ];
}

export interface AssetClassMove {
  name: string;
  deltaPct: number;
  deltaAbs: number;
}

/**
 * Andamento per classe. Best and worst are two different questions when measured in percent
 * and in euro — a 6% move on a small position is not the mover of the period — so the reading
 * names both axes, and says nothing when only one of them exists.
 */
export function describeClassMovesTile(performers: {
  bestPct: AssetClassMove | null;
  worstPct: AssetClassMove | null;
  bestAbs: AssetClassMove | null;
  worstAbs: AssetClassMove | null;
}): Narrative | null {
  const { bestPct, worstPct, bestAbs } = performers;
  if (!bestPct && !bestAbs) return null;

  const clauses: Narrative = [];
  if (bestPct && bestAbs && bestPct.name !== bestAbs.name) {
    clauses.push(
      prose('In percentuale ha spinto '),
      figure(bestPct.name),
      prose(', in euro '),
      figure(bestAbs.name),
    );
  } else if (bestAbs) {
    clauses.push(prose('Ha spinto '), figure(bestAbs.name));
  } else if (bestPct) {
    clauses.push(prose('Ha spinto '), figure(bestPct.name));
  }

  // Only claim a loser when one actually lost: a period in which every class gained has none.
  if (worstPct && worstPct.deltaPct < 0) {
    clauses.push(prose('; sotto zero '), figure(worstPct.name));
  }
  clauses.push(prose('.'));
  return clauses;
}

/** Cashflow. A negative saving is stated as such, never as a negative "messo da parte". */
export function describeCashflowTile(input: { totalIncome: number; totalExpenses: number }): Narrative {
  const savings = input.totalIncome - input.totalExpenses;

  if (isIncomeBelowZero(input.totalIncome)) {
    return [prose('Le entrate sono sotto zero, '), signedEuro(input.totalIncome), prose('; con '), euro(input.totalExpenses), prose(' di spese il periodo chiude a '), signedEuro(savings), prose('.')];
  }
  if (input.totalIncome <= 0) {
    if (hasNoFlow(input.totalIncome, input.totalExpenses)) return [prose('Nessun movimento registrato nel periodo.')];
    return [prose('Sono uscite '), euro(input.totalExpenses), prose(', senza entrate registrate.')];
  }

  if (savings < 0) {
    return [
      prose('Sono usciti '),
      euro(Math.abs(savings)),
      prose(' più di quanto è entrato.'),
    ];
  }

  // A surplus over a positive income is always a rate; `meaningfulSavingsRate` is the one door.
  // The article follows the figure as printed (The Comma Rule): «il 28,2%», «l'81,0%».
  const rate = meaningfulSavingsRate(input.totalIncome, input.totalExpenses) ?? 0;
  return [
    prose('Hai messo da parte '),
    euro(savings),
    prose(`, ${articleForPercent(rate, 1)}`),
    figure(formatPercentage(rate, 1)),
    prose(' di quanto è entrato.'),
  ];
}

/**
 * A ranked list's reading: what the leader weighs and what the shown rows explain together.
 * Used by the expense and income category tiles, whose question differs only in the noun.
 */
function describeRankedShare(
  entries: Array<{ name: string; amount: number }>,
  shownCount: number,
  leadIn: (name: string, share: string, sharePercent: number) => Narrative,
): Narrative | null {
  const positive = entries.filter((entry) => entry.amount > 0);
  if (positive.length === 0) return null;
  const total = positive.reduce((sum, entry) => sum + entry.amount, 0);
  if (total <= 0) return null;

  const sorted = [...positive].sort((a, b) => b.amount - a.amount);
  const top = sorted[0];
  const topShare = (top.amount / total) * 100;
  const narrative = leadIn(top.name, formatPercentage(topShare, 1), topShare);

  // The "first N explain X%" clause exists only when rows are actually being withheld.
  const shown = Math.min(shownCount, sorted.length);
  if (shown < sorted.length) {
    const shownTotal = sorted.slice(0, shown).reduce((sum, entry) => sum + entry.amount, 0);
    narrative.push(
      prose(`; ${pluralArticleFor(shown)} `),
      figure(`${shown}`),
      prose(' in elenco ne spiegano l’'),
      figure(formatPercentage((shownTotal / total) * 100, 1)),
      prose('.'),
    );
  } else {
    narrative.push(prose('.'));
  }
  return narrative;
}

export function describeExpenseCategoriesTile(
  categories: Array<{ name: string; amount: number }>,
  shownCount: number,
): Narrative | null {
  return describeRankedShare(categories, shownCount, (name, share) => [
    prose(`${name} è la voce più pesante, `),
    figure(share),
    prose(' delle uscite'),
  ]);
}

export function describeIncomeCategoriesTile(
  categories: Array<{ name: string; amount: number }>,
  shownCount: number,
): Narrative | null {
  return describeRankedShare(categories, shownCount, (name, share, sharePercent) => [
    prose(`${name} copre ${articleForPercent(sharePercent, 1)}`),
    figure(share),
    prose(' di quanto è entrato'),
  ]);
}

/** Spese per tipo — the Necessarie/Non necessarie/Debiti split, as the expense tile's footer. */
export function describeExpenseTypes(
  types: Array<{ label: string; amount: number }>,
): Narrative | null {
  const positive = types.filter((entry) => entry.amount > 0);
  if (positive.length === 0) return null;
  const total = positive.reduce((sum, entry) => sum + entry.amount, 0);
  if (total <= 0) return null;

  const narrative: Narrative = [];
  positive.forEach((entry, index) => {
    if (index > 0) narrative.push(prose(' · '));
    narrative.push(
      prose(`${entry.label} `),
      euro(entry.amount),
      prose(' ('),
      figure(formatPercentage((entry.amount / total) * 100, 1)),
      prose(')'),
    );
  });
  narrative.push(prose('.'));
  return narrative;
}

/** Spese maggiori. States what the listed rows weigh against the period's whole spending. */
export function describeTopExpensesTile(
  shown: Array<{ amount: number }>,
  totalExpenses: number,
): Narrative | null {
  if (shown.length === 0) return null;
  const shownTotal = shown.reduce((sum, entry) => sum + entry.amount, 0);
  const opening: Narrative = [
    prose(`${capitalise(numberWord(shown.length))} ${pluralise(shown.length, 'voce pesa', 'voci pesano')} `),
    euro(shownTotal),
  ];
  if (totalExpenses > 0) {
    opening.push(
      prose(', il '),
      figure(formatPercentage((shownTotal / totalExpenses) * 100, 1)),
      prose(' delle uscite del periodo.'),
    );
  } else {
    opening.push(prose('.'));
  }
  return opening;
}

/**
 * Small cardinals spelled out, so a reading opens on a word and not on a digit.
 *
 * Italian needs THREE forms of "one" and only of one: `una voce`, `un budget`, and the standalone
 * pronoun `uno è già oltre il limite`. Every other cardinal is invariant, which is why the form
 * argument exists at all — getting it wrong printed "Una pagamento ricevuto".
 */
function numberWord(count: number, form: 'feminine' | 'masculine' | 'pronoun' = 'feminine'): string {
  if (count === 1) {
    if (form === 'feminine') return 'una';
    return form === 'masculine' ? 'un' : 'uno';
  }
  const words = ['zero', '', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];
  return words[count] ?? `${count}`;
}

/**
 * «Tre pagamenti ricevuti, per un lordo di 236,40 €.» — with a bond's rateos in the total the
 * sentence says so («…, ratei di cedola compresi.»), a total below zero is named as the rateos it
 * comes from, and a period of rateos alone counts no payment (owner, 2026-12-02: in the sums,
 * never in the counts).
 */
export function describeDividendsTile(total: number, count: number, accrued = 0): Narrative | null {
  if (count <= 0 && accrued === 0) return null;
  if (count <= 0) {
    return [prose(`Nessun pagamento ricevuto: ${accrued < 0 ? 'ratei di cedola pagati per ' : 'ratei di cedola incassati per '}`), euro(Math.abs(accrued), false), prose('.')];
  }
  const payments = `${capitalise(numberWord(count, 'masculine'))} ${pluralise(count, 'pagamento ricevuto', 'pagamenti ricevuti')}`;
  if (total < 0) return [prose(`${payments}, ma i ratei di cedola pagati li superano di `), euro(Math.abs(total), false), prose('.')];
  return [prose(`${payments}, per un lordo di `), euro(total, false), prose(accrued === 0 ? '.' : ', ratei di cedola compresi.')];
}

export interface YearOverYearDelta {
  absChange: number;
  pctChange: number | null;
}

/**
 * «Rispetto a un anno fa». The tile exists ONLY when the year-earlier baseline is a different
 * window from the previous period — on a yearly email the two coincide, and every figure in it
 * would repeat the Patrimonio and Cashflow tiles (The One-Tile-One-Question Rule).
 */
export function describeYearOverYearTile(input: {
  period: EmailPeriod;
  netWorth: YearOverYearDelta | null;
  income: YearOverYearDelta | null;
  expenses: YearOverYearDelta | null;
}): Narrative | null {
  if (!input.netWorth) return null;

  const narrative: Narrative = [
    prose('In dodici mesi il patrimonio '),
    prose(input.netWorth.absChange >= 0 ? 'è salito di ' : 'è sceso di '),
    signedEuro(input.netWorth.absChange),
  ];

  // The pace comparison is only worth a clause when BOTH flows have a baseline to compare to.
  if (input.income && input.expenses) {
    const incomeUp = input.income.absChange >= 0;
    const expensesUp = input.expenses.absChange >= 0;
    narrative.push(
      incomeUp === expensesUp
        ? prose('; entrate e uscite si sono mosse nella stessa direzione.')
        : prose(
            incomeUp
              ? '; le entrate sono cresciute mentre le uscite sono calate.'
              : '; le uscite sono cresciute mentre le entrate sono calate.',
          ),
    );
  } else {
    narrative.push(prose('.'));
  }
  return narrative;
}

export interface EmailBudgetAlert {
  label: string;
  level: 'exceeded' | 'warning';
}

/** Budget. Counts what is over and what is near, and says nothing about what is fine. */
export function describeBudgetAlertsTile(
  alerts: EmailBudgetAlert[],
  /** How many budgets exist in total. Omit it where the caller does not know — the
   *  "and the rest closed under" clause then disappears rather than being invented. */
  totalBudgets?: number,
): Narrative | null {
  if (alerts.length === 0) return null;
  const exceeded = alerts.filter((alert) => alert.level === 'exceeded').length;
  const warning = alerts.length - exceeded;

  const clauses: string[] = [];
  if (exceeded > 0) clauses.push(`${numberWord(exceeded, 'masculine')} ${pluralise(exceeded, 'budget è stato superato', 'budget sono stati superati')}`);
  if (warning > 0) clauses.push(`${numberWord(warning, 'pronoun')} ${pluralise(warning, 'è vicino al limite', 'sono vicini al limite')}`);

  const narrative: Narrative = [prose(`${capitalise(clauses.join(' e '))}`)];
  const rest = totalBudgets === undefined ? 0 : totalBudgets - alerts.length;
  if (rest > 0) {
    narrative.push(prose(`; ${pluralArticleFor(rest)} `), figure(`${rest}`), prose(pluralise(rest, ' restante ha chiuso sotto.', ' restanti hanno chiuso sotto.')));
  } else {
    narrative.push(prose('.'));
  }
  return narrative;
}
