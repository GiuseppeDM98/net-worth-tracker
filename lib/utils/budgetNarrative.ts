/**
 * The words of Cashflow › Budget: the verdict that answers «sto rispettando il budget?»
 * before any number, and the one-line reading under each tile.
 *
 * Design: every function is pure; the page's readings return a `Narrative` (segments with
 * `mono`/`sign`), so the component sets figures in Geist Mono and colours them by sign while
 * the prose stays prose, and the rest returns plain strings — the dialogs' copy and, since
 * 2026-12-15, the yearly review's sentences (§ «Revisione annuale», read by a card and a model
 * prompt); no component writes copy. Each phrasing is pinned by a test. The Narrative Honesty
 * Rule holds throughout: the horizon is ALWAYS named (the month, «a fine mese», «da inizio
 * anno»), a projection says «al ritmo attuale», and a clause the data cannot support is
 * dropped — no pace in the first days of the month, no ceiling → the question passes to the
 * category budgets, no budgets → the page says so. Italian grammar is data: articles follow
 * the percentage AS PRINTED (`articleForPercent`, `atThePercent`), «ad» before a vowel month.
 *
 * «Speso» is what is booked up to today, and nothing else (The Scheduled-Is-Not-Spent Rule,
 * 2026-09-14): a mortgage due on the 27th is «in calendario», named as its own clause with its
 * amount, never folded into «hai speso». The calendar comparison («18 punti avanti») reads the
 * booked share only — the calendar cannot be «ahead» because of a row dated after today.
 *
 * Percentages go through the it-IT formatter of `formatters` (comma decimals; never chartService's
 * alias, which imports the client Firebase SDK: the server reads this module since 2026-12-16, the
 * Assistente's budget review — AGENTS.md § Italian Localization); currency through
 * `cachedFormatCurrencyEUR` (nbsp before €, four-digit amounts ungrouped).
 */

import type { Narrative, NarrativeSegment, PageVerdictModel } from '@/lib/utils/narrative';
import type { BudgetAlert, BudgetKind, BudgetPeriod, BudgetRiskSummary } from '@/types/budget';
import type { BudgetReview, BudgetReviewLine, BudgetReviewNewLine, BudgetReviewProposal } from '@/lib/utils/budgetReview';
import type { BudgetReviewApplyResult } from '@/lib/utils/budgetReviewApply';
import { OVERALL_BUDGET_KEY, type BudgetAllocationValidation } from '@/lib/utils/budgetUtils';
import type { RowAnswerMap } from '@/components/ui/row-answers';
import { BUDGET_SECTION_IDS, type AnnualBudgetSummary, type BudgetSectionId, type CeilingSummary, type IncomeTargetSummary, type SpendingHistory } from '@/lib/utils/budgetSummary';
import type { ModalStatusCopy } from '@/lib/utils/dialogNarrative';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { formatPercentageIt as formatPercentage } from '@/lib/utils/formatters';

import { articleForPercent, atThePercent } from '@/lib/utils/patrimonioNarrative';
import { getItalyMonth } from '@/lib/utils/dateHelpers';
import { MONTH_NAMES } from '@/lib/constants/months';

// ─── Segment helpers ──────────────────────────────────────────────────────────

const prose = (text: string): NarrativeSegment => ({ text });
const figure = (text: string): NarrativeSegment => ({ text, mono: true });
const signed = (text: string, sign: 'positive' | 'negative'): NarrativeSegment => ({ text, mono: true, sign });

/** A whole euro figure, compact (no decimals) — the verdict and the readings never need cents. */
const euro = (value: number) => cachedFormatCurrencyEUR(Math.abs(value), true);
/** A whole percentage, the way every share on the page prints. */
const pct = (value: number) => formatPercentage(value, 0);
const count = (value: number) => figure(String(value));

function pluralize(n: number, singular: string, plural: string): string {
  return n === 1 ? singular : plural;
}

function monthInSentence(now: Date): string {
  return MONTH_NAMES[getItalyMonth(now) - 1].toLowerCase();
}

/** "a maggio" but "ad agosto" — the euphonic d before a vowel. */
function withPrepositionA(monthName: string): string {
  return /^[aeiou]/i.test(monthName) ? `ad ${monthName}` : `a ${monthName}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "il 73%", "l'8%", "lo 0%" — the printed integer decides the article. */
function percentWithArticle(value: number): NarrativeSegment[] {
  return [prose(articleForPercent(value, 0)), figure(pct(value))];
}

/** "al 71%", "all'8%", "allo 0%". */
function percentWithAt(value: number): NarrativeSegment[] {
  return [prose(atThePercent(value, 0)), figure(pct(value))];
}

/**
 * A day of the month with its article: «il 13», «l'8», «l'11», «il 1°» — the article follows the
 * number's sound (elision before otto/undici), the first carries the ordinal sign, and «dal»
 * elides the same way («dall'8»). The figure stays mono.
 */
export function dayRef(preposition: 'il' | 'dal', day: number): NarrativeSegment[] {
  const elide = day === 8 || day === 11;
  const word = preposition === 'il' ? (elide ? "l'" : 'il ') : elide ? "dall'" : 'dal ';
  return [prose(word), figure(day === 1 ? '1°' : String(day))];
}

/** The first clause of the month's verdict: how far the month is from its end. */
function daysLeftClause(calendar: CeilingSummary['calendar'], midSentence = false): NarrativeSegment[] {
  if (calendar.daysLeft === 0) return [prose(midSentence ? "all'ultimo giorno del mese " : "All'ultimo giorno del mese ")];
  return [prose(midSentence ? 'a ' : 'A '), count(calendar.daysLeft), prose(` ${pluralize(calendar.daysLeft, 'giorno', 'giorni')} dalla fine del mese `)];
}

// ─── Verdict ──────────────────────────────────────────────────────────────────

export interface BudgetVerdictInput {
  /** Null without an overall ceiling. */
  ceiling: CeilingSummary | null;
  risk: BudgetRiskSummary;
  /** Whether the user set any budget at all (ceiling or items). */
  hasItems: boolean;
  now: Date;
}

/** The calendar's amount inside a total: never behind a tap without its line (The Binding-Clause Rule). */
const bound = (segments: Narrative): Narrative => segments.map((segment) => ({ ...segment, binding: true }));

/**
 * The calendar in ONE line, for under a phone's strip when the sentence waits behind «Il perché»:
 * «Contati anche 1200 € già in calendario, entro il 30»; when only the calendar crosses the
 * ceiling, the day first — «Lo superi il 28, con 1200 € già in calendario» (the cell «Supererai»
 * says by how much). `null` with nothing in the calendar.
 */
export function describeBudgetBindingLine(c: CeilingSummary): Narrative | null {
  if (c.scheduled <= 0) return null;
  const ahead = c.exceeded && c.crossedOn !== null && c.crossedOn > c.calendar.dayOfMonth;
  if (ahead) return [prose('Lo superi '), ...dayRef('il', c.crossedOn!), prose(', con '), figure(euro(c.scheduled)), prose(' già in calendario')];
  return [prose('Contati anche '), figure(euro(c.scheduled)), prose(` già in calendario, entro il ${c.calendar.daysInMonth}`)];
}

function ceilingVerdict(c: CeilingSummary, now: Date): PageVerdictModel {
  const month = monthInSentence(now);
  const { calendar } = c;

  if (c.exceeded) {
    // The crossing comes first — it is the fact the page exists to tell — and its tense follows
    // the day: a row already in the calendar can put it after today.
    const ahead = c.crossedOn !== null && c.crossedOn > calendar.dayOfMonth;
    const opening: Narrative = ahead
      ? [prose('Lo superi '), ...dayRef('il', c.crossedOn!), prose(' con le spese già in calendario; ')]
      : c.crossedOn === null
        ? []
        : c.crossedOn === calendar.dayOfMonth
          ? [prose('Lo hai superato oggi; ')]
          : [prose('Lo hai superato '), ...dayRef('il', c.crossedOn), prose('; ')];
    // «hai speso» stands for the booked part only; the rows still in the calendar are their
    // own clause, so the total the overrun is measured on is printed beside them.
    const spentClause: Narrative =
      c.scheduled > 0
        ? [
            prose('hai speso '),
            signed(euro(c.spentToDate), 'negative'),
            ...bound([prose(' e hai altri '), figure(euro(c.scheduled)), prose(' in calendario (')]),
            figure(euro(c.spent)),
            prose(' su '),
            figure(euro(c.ceiling)),
            prose(')'),
          ]
        : [prose('hai speso '), signed(euro(c.spent), 'negative'), prose(' su '), figure(euro(c.ceiling))];
    const sentence: Narrative = [
      ...opening,
      ...daysLeftClause(calendar, opening.length > 0),
      ...spentClause,
      prose(', '),
      signed(euro(c.overBy), 'negative'),
      prose(' oltre'),
    ];
    // The pace after the fact: only when there is one, and only when it adds something (a
    // crossing still ahead is already a projection of sorts — one pace clause is enough).
    if (!ahead && c.projection !== null && calendar.daysLeft > 0) {
      sentence.push(prose(', e al ritmo attuale chiudi a '), signed(euro(c.projection), 'negative'));
    }
    sentence.push(prose('.'));
    return {
      headline: ahead ? `${capitalise(withPrepositionA(month))} supererai il tetto.` : `${capitalise(withPrepositionA(month))} hai superato il tetto.`,
      tone: 'negative',
      sentence,
    };
  }

  // Both sides always named when there is a calendar: what is spent, what is still to come,
  // and the total against the ceiling — so «il 65% del tetto» never passes for spending.
  const used: Narrative =
    c.scheduled > 0
      ? [
          ...daysLeftClause(calendar),
          prose('hai speso '),
          figure(euro(c.spentToDate)),
          ...bound([prose(' e hai altri '), figure(euro(c.scheduled)), prose(' già in calendario (')]),
          figure(euro(c.spent)),
          prose(' su '),
          figure(euro(c.ceiling)),
          prose(', '),
          ...percentWithArticle(c.usedPct),
          prose(' del tetto)'),
        ]
      : [
          ...daysLeftClause(calendar),
          prose('hai speso '),
          ...percentWithArticle(c.usedPct),
          prose(' del tetto ('),
          figure(euro(c.spent)),
          prose(' su '),
          figure(euro(c.ceiling)),
          prose(')'),
        ];

  if (c.projection === null) {
    return {
      headline: `${capitalise(month)} è appena iniziato.`,
      tone: 'neutral',
      sentence: [...used, prose('; una proiezione arriva dal quarto giorno.')],
    };
  }

  // The last day has no pace: the month is what it is, and the difference is a fact.
  if (calendar.daysLeft === 0) {
    const under = c.ceiling - c.spent;
    return {
      headline: `Il budget di ${month} tiene.`,
      tone: 'positive',
      sentence: [...used, prose(': '), signed(euro(under), 'positive'), prose(' sotto.')],
    };
  }

  // The gap is measured on the projection AS PRINTED: 3494,5 prints as 3495, and «506 € sotto»
  // beside it would not add up to the ceiling.
  const printedProjection = Math.round(c.projection);
  const over = printedProjection > c.ceiling;
  const gap = Math.abs(printedProjection - c.ceiling);
  if (gap === 0) {
    return {
      headline: `Il budget di ${month} tiene.`,
      tone: 'positive',
      sentence: [...used, prose(': al ritmo attuale chiudi esattamente al tetto.')],
    };
  }
  const sentence: Narrative = [
    ...used,
    prose(': al ritmo attuale chiudi a '),
    signed(euro(c.projection), over ? 'negative' : 'positive'),
    prose(', '),
    signed(euro(gap), over ? 'negative' : 'positive'),
    prose(over ? ' oltre' : ' sotto'),
  ];
  // The day the pace crosses the ceiling, when the arithmetic can name one.
  if (over && c.projectedCrossingDay !== null) sentence.push(prose(', superando il tetto '), ...dayRef('il', c.projectedCrossingDay));
  sentence.push(prose('.'));
  return {
    headline: over ? `${capitalise(month)} rischia di sforare il tetto.` : `Il budget di ${month} tiene.`,
    tone: over ? 'warning' : 'positive',
    sentence,
  };
}

function categoriesVerdict(risk: BudgetRiskSummary, now: Date): PageVerdictModel {
  const month = monthInSentence(now);
  const n = risk.atRisk.length;
  const total = risk.evaluated;

  if (total === 0) {
    return {
      headline: `Nessun budget mensile ${withPrepositionA(month)}.`,
      tone: 'neutral',
      sentence: [prose('Solo budget annuali o obiettivi di entrata: aggiungi un tetto mensile o un budget per categoria per leggere il mese.')],
    };
  }

  if (!risk.canForecast) {
    return {
      headline: `${capitalise(month)} è appena iniziato.`,
      tone: 'neutral',
      sentence: [prose('Nessun tetto complessivo: '), count(total), prose(' budget mensili per categoria, e una proiezione arriva dal quarto giorno.')],
    };
  }

  if (n === 0) {
    return {
      headline: `Tutti i budget di ${month} tengono.`,
      tone: 'positive',
      sentence: [
        prose('Nessun tetto complessivo: le '),
        count(total),
        prose(' categorie con un budget chiudono il mese entro il loro limite al ritmo attuale.'),
      ],
    };
  }

  const worst = risk.atRisk[0];
  const sentence: Narrative = [
    prose(`Nessun tetto complessivo: ${withPrepositionA(month)} `),
    count(n),
    prose(` ${pluralize(n, 'categoria', 'categorie')} su `),
    count(total),
    prose(n === 1 ? ' chiude oltre il suo budget al ritmo attuale, ' : ' chiudono oltre il loro budget al ritmo attuale, '),
    prose(n === 1 ? `${worst.label} (` : `${worst.label} di più (`),
    signed(`+${euro(worst.overBy)}`, 'negative'),
    prose(').'),
  ];
  // On a phone the invitation to set a ceiling waits behind «Il perché».
  const leadLength = sentence.length;
  sentence.push(prose(' Impostane uno nelle impostazioni per leggere il mese nel suo insieme.'));
  return {
    headline: `${n} budget su ${total} ${pluralize(n, 'rischia', 'rischiano')} di sforare.`,
    tone: 'warning',
    sentence,
    leadLength,
    restLabel: 'il tetto complessivo',
  };
}

/** The page's opening sentence: the ceiling when there is one, the category budgets otherwise. */
export function buildBudgetVerdict(input: BudgetVerdictInput): PageVerdictModel {
  if (input.ceiling) {
    // One sentence, never cut here: the tab's strip decides whether a phone keeps it
    // (`composeClosedVerdict`); behind «Il perché» it is named, and the calendar keeps its line.
    const bindingLine = describeBudgetBindingLine(input.ceiling);
    return {
      ...ceilingVerdict(input.ceiling, input.now),
      restLabel: input.ceiling.exceeded ? 'lo sforamento' : input.ceiling.projection === null ? 'il mese finora' : 'il ritmo del mese',
      ...(bindingLine ? { bindingLine } : {}),
    };
  }
  if (!input.hasItems) {
    return {
      headline: 'Nessun budget impostato.',
      tone: 'neutral',
      sentence: [prose(`Un tetto mensile su tutte le spese, o un budget per categoria, e questa pagina ti dice ogni giorno se ${monthInSentence(input.now)} sta tenendo.`)],
    };
  }
  return categoriesVerdict(input.risk, input.now);
}

// ─── Tetto del mese ───────────────────────────────────────────────────────────

/**
 * "Hai speso il 73% del tetto al 71% del mese: 2 punti avanti rispetto al calendario." — the
 * BOOKED share against the calendar; with rows still to come, «con le spese in calendario sei
 * al 65%» closes the sentence, so the two figures the hero prints are both read.
 */
export function describeCeiling(c: CeilingSummary): Narrative {
  if (c.exceeded) {
    const over: Narrative = [signed(euro(c.overBy), 'negative'), prose(' oltre.')];
    if (c.crossedOn === null) return [prose('Hai superato il tetto: '), ...over];
    if (c.crossedOn > c.calendar.dayOfMonth) return [prose('Le spese già in calendario superano il tetto '), ...dayRef('il', c.crossedOn), prose(': '), ...over];
    // The calendar share OF THE CROSSING DAY, not today's: the reading says when, not where we are.
    const crossingPct = (c.crossedOn / c.calendar.daysInMonth) * 100;
    const when: Narrative = c.crossedOn === c.calendar.dayOfMonth ? [prose('oggi')] : dayRef('il', c.crossedOn);
    return [prose('Hai superato il tetto '), ...when, prose(', '), ...percentWithAt(crossingPct), prose(' del mese: '), ...over];
  }
  // Judged on the printed figures: 72,75% and 70,97% read as 73 and 71, so the gap is 2.
  const gap = Math.round(c.spentToDatePct) - Math.round(c.calendarPct);
  const head: Narrative = [prose('Hai speso '), ...percentWithArticle(c.spentToDatePct), prose(' del tetto '), ...percentWithAt(c.calendarPct), prose(' del mese: ')];
  const points = Math.abs(gap);
  const comparison: Narrative =
    gap === 0
      ? [prose('in linea con il calendario')]
      : [count(points), prose(` ${pluralize(points, 'punto', 'punti')} ${gap > 0 ? 'avanti' : 'indietro'} rispetto al calendario`)];
  if (c.scheduled <= 0) return [...head, ...comparison, prose('.')];
  return [...head, ...comparison, prose('; con le spese in calendario sei '), ...percentWithAt(c.usedPct), prose('.')];
}

/** The caption of the «Restano» KPI: the days, and that the calendar is already taken out of the figure. */
export function describeRemainingCaption(c: CeilingSummary): Narrative {
  const { daysLeft } = c.calendar;
  if (daysLeft === 0) return [prose('ultimo giorno')];
  const days: Narrative = [prose('per '), count(daysLeft), prose(` ${pluralize(daysLeft, 'giorno', 'giorni')}`)];
  return c.scheduled > 0 ? [...days, prose(', tolte le spese in calendario')] : days;
}

/** The caption of the «Al giorno» KPI: the allowance while under, the real pace against the ceiling's once over. */
export function describeDailyCaption(c: CeilingSummary): Narrative {
  if (!c.exceeded) return [prose('per restare nel tetto')];
  return [prose('spesi al giorno · il tetto ne regge '), figure(euro(c.sustainablePace).replace(/\s*€$/, ''))];
}

/** The caption of the «Oltre» KPI: since when. */
export function describeOverCaption(c: CeilingSummary): Narrative {
  if (c.crossedOn === null) return [prose('sul tetto')];
  if (c.crossedOn > c.calendar.dayOfMonth) return [...dayRef('dal', c.crossedOn), prose(', in calendario')];
  if (c.crossedOn === c.calendar.dayOfMonth) return [prose('da oggi')];
  return dayRef('dal', c.crossedOn);
}

/** The caption of the «Fine mese» KPI: the pace, and the day it crosses the ceiling when it does. */
export function describeProjectionCaption(c: CeilingSummary): Narrative {
  if (c.projectedCrossingDay === null) return [prose('al ritmo attuale')];
  return [prose('al ritmo attuale · supera '), ...dayRef('il', c.projectedCrossingDay)];
}

/** "agosto · giorno 22 di 31" */
export function describeCeilingAside(c: CeilingSummary, now: Date): Narrative {
  return [prose(`${monthInSentence(now)} · giorno `), count(c.calendar.dayOfMonth), prose(' di '), count(c.calendar.daysInMonth)];
}

/**
 * What each closed row of Budget says beside its eyebrow on a phone (The Closed-Row Rule, since
 * 2026-10-12): words only. The open asides carry figures the rule forbids on a closed row —
 * `describeAnnualAside` «anno al 64%», `describeAlertsAside` «soglie di quota 90 · 100» — so each
 * row has its own: Categorie a rischio «a fine mese» (its horizon: a fixed budget does not follow
 * the pace, so the rows are projections of month-end), Avvisi «soglie di quota» or «disattivati»
 * («superati» would lie with nothing crossed), Budget annuali «da gennaio», Per categoria «budget
 * del mese».
 */
export function describeBudgetClosedAsides(alertsEnabled: boolean): Record<Exclude<BudgetSectionId, 'bud-tetto'>, string> {
  return {
    [BUDGET_SECTION_IDS.rischio]: 'a fine mese',
    [BUDGET_SECTION_IDS.avvisi]: alertsEnabled ? 'soglie di quota' : 'disattivati',
    [BUDGET_SECTION_IDS.annuali]: 'da gennaio',
    [BUDGET_SECTION_IDS.categorie]: 'budget del mese',
  };
}

// ─── Categorie a rischio ──────────────────────────────────────────────────────

/** "3 su 12 rischiano di sforare: Ristoranti di più (+73 €)." */
export function describeRisk(risk: BudgetRiskSummary): Narrative {
  const total = risk.evaluated;
  if (total === 0) return [prose('Nessun budget mensile per categoria.')];
  if (!risk.canForecast) return [count(total), prose(' budget mensili; una proiezione arriva dal quarto giorno del mese.')];
  const n = risk.atRisk.length;
  if (n === 0) {
    return total === 1
      ? [prose('La categoria con un budget non rischia di sforare a fine mese.')]
      : [prose('Nessuna delle '), count(total), prose(' categorie rischia di sforare a fine mese.')];
  }
  const worst = risk.atRisk[0];
  return [
    count(n),
    prose(' su '),
    count(total),
    prose(` ${pluralize(n, 'rischia', 'rischiano')} di sforare: ${worst.label}${n === 1 ? '' : ' di più'} (`),
    signed(`+${euro(worst.overBy)}`, 'negative'),
    prose(').'),
  ];
}

/** The tile's aside: the horizon, because the rows are projections and not money spent. */
export const RISK_ASIDE: Narrative = [prose('a fine mese')];

/**
 * The tile's footer: the scope, stated because it is not guessable from the rows. The fixed
 * rule is told once per page, in Per categoria — the tile that shows the «fissa» chip.
 */
export const RISK_FOOTER: Narrative = [prose('Proiezione al ritmo attuale, solo sulle categorie con un budget mensile.')];

// ─── Avvisi ───────────────────────────────────────────────────────────────────

function alertClause(alert: BudgetAlert): NarrativeSegment[] {
  if (alert.level === 'exceeded') {
    return alert.crossedOn === null ? [prose(`${alert.label} ha sforato`)] : [prose(`${alert.label} ha sforato `), ...dayRef('il', alert.crossedOn)];
  }
  return [prose(`${alert.label} è `), ...percentWithAt(alert.usedRatio * 100)];
}

/** "2 soglie superate: Abbonamenti ha sforato, Casa è al 92%." — the rows are the crossed thresholds only. */
export function describeAlerts(rows: BudgetAlert[], enabled: boolean, now: Date): Narrative {
  if (!enabled) return [prose('Nessun avviso: li hai disattivati.')];
  const n = rows.length;
  if (n === 0) return [prose(`Nessuna soglia superata ${withPrepositionA(monthInSentence(now))}.`)];
  const named = rows.slice(0, 2);
  const rest = n - named.length;
  const out: Narrative = [count(n), prose(` ${pluralize(n, 'soglia superata', 'soglie superate')}: `)];
  named.forEach((alert, i) => {
    if (i > 0) out.push(prose(', '));
    out.push(...alertClause(alert));
  });
  if (rest === 1) out.push(prose(" e un'altra"));
  else if (rest > 1) out.push(prose(' e altre '), count(rest));
  out.push(prose('.'));
  return out;
}

export function describeAlertsFooter(enabled: boolean, forecastOnlyCount: number): Narrative {
  if (!enabled) return [prose("Riattivali nelle impostazioni per vedere qui le soglie superate e riceverle nell'email mensile.")];
  if (forecastOnlyCount > 0) {
    return [prose('Gli sforamenti previsti ('), count(forecastOnlyCount), prose(") stanno in Categorie a rischio. Gli stessi avvisi arrivano nell'email mensile.")];
  }
  return [prose("Gli stessi avvisi arrivano nell'email mensile.")];
}

/** "soglie di quota 90 · 100" or "disattivati" — of QUOTA, because they are not thresholds of pace. */
export function describeAlertsAside(thresholds: number[], enabled: boolean): Narrative {
  if (!enabled) return [prose('disattivati')];
  const out: Narrative = [prose('soglie di quota ')];
  [...thresholds].sort((a, b) => a - b).forEach((t, i) => {
    if (i > 0) out.push(prose(' · '));
    out.push(count(t));
  });
  return out;
}

/**
 * The second line of an alert row — the crossed threshold read against the calendar of the
 * row's OWN window: «soglia 50% · mese al 47%», «soglia 50% · anno al 70%». An exceeded row
 * says when instead: the day for a monthly budget, «da gennaio» for an annual one, because
 * «soglia 100%» under «Superato» said the same thing twice and named no window.
 */
export function describeAlertRowCaption(alert: BudgetAlert): Narrative {
  const window = alert.period === 'annual' ? 'anno' : 'mese';
  if (alert.level === 'exceeded') {
    if (alert.period === 'annual') return [prose('da gennaio')];
    return alert.crossedOn === null ? [prose('questo mese')] : dayRef('il', alert.crossedOn);
  }
  return [prose('soglia '), figure(`${alert.threshold}%`), prose(` · ${window} `), ...percentWithAt(alert.calendarPct)];
}

// ─── Budget annuali ───────────────────────────────────────────────────────────

function annualRowClause(row: AnnualBudgetSummary['rows'][number]): NarrativeSegment[] {
  if (row.exceeded) return [prose(`${row.label} ha già superato il suo (`), signed(pct(row.usedPct), 'negative'), prose(')')];
  return [prose(`${row.label} (`), figure(pct(row.usedPct)), prose(')')];
}

/** The year against the calendar: who is ahead of it, or the most used when nobody is. */
export function describeAnnualBudgets(s: AnnualBudgetSummary): Narrative {
  const n = s.rows.length;
  if (n === 0) return [prose('Nessun budget annuale.')];
  if (n === 1) {
    const row = s.rows[0];
    if (row.exceeded) return [prose(`${row.label} ha già superato il suo budget annuale (`), signed(pct(row.usedPct), 'negative'), prose(').')];
    return [prose(`${row.label} è `), ...percentWithAt(row.usedPct), prose(" con l'anno "), ...percentWithAt(s.yearElapsedPct), prose('.')];
  }
  const ahead = s.rows.filter((row) => row.ahead).sort((a, b) => b.usedPct - a.usedPct);
  if (ahead.length === 0) {
    const most = [...s.rows].sort((a, b) => b.usedPct - a.usedPct)[0];
    return [prose('Nessuno dei '), count(n), prose(" budget è avanti al calendario dell'anno; il più usato è "), ...annualRowClause(most), prose('.')];
  }
  const out: Narrative = [count(ahead.length), prose(' dei '), count(n), prose(` budget ${pluralize(ahead.length, 'è', 'sono')} avanti al calendario dell'anno: `)];
  ahead.forEach((row, i) => {
    if (i > 0) out.push(prose(i === ahead.length - 1 ? ' e ' : ', '));
    out.push(...annualRowClause(row));
  });
  out.push(prose('.'));
  return out;
}

/** "2026, da gennaio · anno al 64%" */
export function describeAnnualAside(s: AnnualBudgetSummary): Narrative {
  return [count(s.year), prose(', da gennaio · anno '), ...percentWithAt(s.yearElapsedPct)];
}

export const ANNUAL_FOOTER: Narrative = [prose('Misurati da inizio anno; non entrano nel tetto mensile. Il segno │ è oggi sull\'anno.')];

// ─── Entrate previste ─────────────────────────────────────────────────────────

/** "Registrate 4580 € su 4500 € previste" — the hero's footer row. */
export function describeIncomeTargets(income: IncomeTargetSummary): Narrative {
  return [
    prose('Registrate '),
    signed(euro(income.registered), income.registered >= income.expected ? 'positive' : 'negative'),
    prose(' su '),
    figure(euro(income.expected)),
    prose(' previste'),
  ];
}

// ─── Per categoria ────────────────────────────────────────────────────────────

/** The allocation against the ceiling — the one place the validator speaks. */
export function describeAllocation(v: BudgetAllocationValidation, monthlyExpenseCount: number): Narrative {
  if (v.overall <= 0) {
    if (monthlyExpenseCount === 0) return [prose('Nessun budget mensile di spesa.')];
    return [count(monthlyExpenseCount), prose(` ${pluralize(monthlyExpenseCount, 'budget mensile', 'budget mensili')} per `), figure(euro(v.allocated)), prose(' al mese, senza un tetto complessivo.')];
  }
  if (!v.valid) {
    return [
      prose('Hai assegnato '),
      signed(euro(v.allocated), 'negative'),
      prose(' su un tetto di '),
      figure(euro(v.overall)),
      prose(': '),
      signed(euro(-v.available), 'negative'),
      prose(' di troppo, le modifiche non si salvano finché non rientri.'),
    ];
  }
  if (v.available === 0) return [prose('Hai assegnato alle categorie tutto il tetto di '), figure(euro(v.overall)), prose('.')];
  return [prose('Hai assegnato '), figure(euro(v.allocated)), prose(' dei '), figure(euro(v.overall)), prose(' del tetto: '), figure(euro(v.available)), prose(' non sono in nessuna categoria.')];
}

/** "agosto · 12 budget di spesa, 2 obiettivi di entrata" */
export function describeBudgetCounts(expenseCount: number, incomeCount: number, now: Date): Narrative {
  const out: Narrative = [prose(`${monthInSentence(now)} · `), count(expenseCount), prose(' budget di spesa')];
  if (incomeCount > 0) out.push(prose(', '), count(incomeCount), prose(` ${pluralize(incomeCount, 'obiettivo', 'obiettivi')} di entrata`));
  return out;
}

export const CATEGORY_FOOTER: Narrative = [
  prose('Il tetto è su tutte le spese del mese; «assegnato» somma solo i budget mensili di spesa per categoria — annuali, entrate e sottocategorie restano fuori. Una categoria è «fissa» per il tipo della sua categoria (Spese Necessarie o Debiti) e non segue il ritmo: «Fine mese» conta solo le rate in calendario.'),
];

// ─── Nuovo budget / Modifica budget ───────────────────────────────────────────

export interface BudgetItemDialogFacts {
  kind: BudgetKind;
  period: BudgetPeriod;
  /** The locked label while editing; null on create. */
  editingLabel: string | null;
}

/**
 * The idle reading of the budget dialog — what the form wants, in the words the form shows,
 * so the same line can turn into the refusal without changing register (dialog.md → The
 * Status-Is-The-Reading Rule). An income target says what reaching it means, because its
 * track has no calendar mark.
 */
export function describeBudgetItemCopy(facts: BudgetItemDialogFacts): ModalStatusCopy {
  const horizon = facts.period === 'annual' ? "sull'anno" : 'sul mese';
  const amountWord = facts.period === 'annual' ? 'annuale' : 'mensile';
  let idle: Narrative;
  if (facts.editingLabel) {
    idle = [prose(`Cambia l'importo ${amountWord} di ${facts.editingLabel}; la categoria non si sposta.`)];
  } else if (facts.kind === 'income') {
    idle = [prose(`Scegli la categoria di entrata e l'importo atteso ${horizon}: un obiettivo si raggiunge, non si consuma.`)];
  } else {
    idle = [prose(`Scegli una categoria e il suo importo ${amountWord}: la traccia lo legge contro il giorno di oggi.`)];
  }
  return { idle, submitting: 'Salvataggio…' };
}

/** «L'importo supera i 2330 € disponibili sotto il tetto.» — the allocation rule, refused in the reading. */
export function describeBudgetAmountRefusal(available: number): string {
  return `L'importo supera i ${euro(Math.max(0, available))} disponibili sotto il tetto.`;
}

/** «Esiste già un budget per Abbonamenti.» */
export function describeBudgetDuplicateRefusal(label: string): string {
  return `Esiste già un budget per ${label}.`;
}

// ─── Elimina budget ───────────────────────────────────────────────────────────

/**
 * What the second press of an armed delete does, printed IN the row while it is armed
 * (AGENTS.md → Accessibility): a budget is a limit, not money — the expenses stay.
 */
export function describeBudgetDeleteConsequence(kind: BudgetKind, label: string): string {
  return kind === 'income'
    ? `Eliminando, l'obiettivo di ${label} sparisce; le entrate restano.`
    : `Eliminando, il budget di ${label} sparisce; le spese restano.`;
}

// ─── Impostazioni ─────────────────────────────────────────────────────────────

/** The ceiling setting's reading: the allocation as a fact, the overrun as the reason nothing saves. */
export function describeCeilingSetting(v: BudgetAllocationValidation): Narrative {
  if (v.overall <= 0) return [prose('Un limite su tutte le spese del mese, sopra i budget per categoria.')];
  if (!v.valid) {
    return [prose('Assegnati '), signed(euro(v.allocated), 'negative'), prose(': la somma dei budget mensili supera il tetto di '), signed(euro(-v.available), 'negative'), prose('.')];
  }
  return [prose('Assegnati '), figure(euro(v.allocated)), prose(', disponibili '), figure(euro(v.available)), prose('.')];
}

export const ALERTS_SETTING_READING: Narrative = [prose('Un avviso quando una categoria o il tetto supera una soglia.')];
export const ALERTS_SETTING_FOOTER: Narrative = [prose('Gli sforamenti previsti si vedono in Categorie a rischio anche senza avvisi.')];
export const CEILING_SETTING_FOOTER: Narrative = [prose('«Assegnati» somma i budget mensili di spesa per categoria; annuali, entrate e sottocategorie restano fuori. Si salva da solo.')];
export const CEILING_SETTING_INVALID: Narrative = [prose('La somma dei budget mensili supera il tetto: le modifiche non vengono salvate finché non rientri nel limite.')];

// ─── Ultimi mesi ──────────────────────────────────────────────────────────────

/**
 * The caption beside the hero's bars: closed months over THEIR ceiling — the recorded one
 * where the cron captured it, today's before the records began — and which of the two.
 */
export function describeHistory(h: SpendingHistory): Narrative {
  if (h.overCount === null) return [prose('Spese totali per mese.')];
  const allRecorded = h.recordedCount === h.closedCount && h.closedCount > 0;
  const scope: NarrativeSegment[] =
    h.recordedCount === 0
      ? [prose('il tetto attuale')]
      : allRecorded
        ? [prose('il loro tetto')]
        : [prose(`il tetto (il loro da ${h.recordedFrom!.toLowerCase()}, prima quello attuale)`)];
  if (h.overCount === 0) return [prose('Nessun mese oltre '), ...scope, prose(' negli ultimi '), count(h.closedCount), prose(' chiusi.')];
  return [count(h.overCount), prose(` ${pluralize(h.overCount, 'mese', 'mesi')} su `), count(h.closedCount), prose(' oltre '), ...scope, prose('.')];
}

// ─── The closed rows' answers (2026-10-16) ────────────────────────────────────

/**
 * «Ristoranti +73 €» — the category the reading names first, with its projected overrun. Null when
 * nothing is at risk: «nessuna a rischio» is true inside the tile only, and beside the strip's «Oltre»
 * and categories already over it would read as «all is well». Null too before a pace is a pace.
 */
function describeRiskAnswer(risk: BudgetRiskSummary): Narrative | null {
  if (risk.evaluated === 0 || !risk.canForecast) return null;
  const worst = risk.atRisk[0];
  if (!worst) return null;
  return [prose(worst.label), signed(`+${euro(worst.overBy)}`, 'negative')];
}

/**
 * The first alert in the tile's order (used share, highest first), as its row prints it: «Casa
 * superato» or «Casa al 92%» — the article its own segment, which the index binds to the figure when
 * elided («all'80%»); the label is its own too, so a long one ends in «…» and the article stays. The
 * overall ceiling is skipped — its overrun is the strip's
 * «Oltre» — and the next category alert answers. Null with the alerts off (the aside says
 * «disattivati») or none.
 */
function describeAlertsAnswer(rows: BudgetAlert[], enabled: boolean): Narrative | null {
  if (!enabled) return null;
  const first = rows.find((alert) => alert.key !== OVERALL_BUDGET_KEY);
  if (!first) return null;
  if (first.level === 'exceeded') return [prose(first.label), prose('superato')];
  const used = first.usedRatio * 100;
  return [prose(first.label), prose(atThePercent(used, 0).trim()), figure(pct(used))];
}

/**
 * The annual budget the reading names first — the one furthest ahead of the year's calendar, else
 * the most used (a single budget is itself) — with its used share as the row prints it, in the loss
 * colour once exceeded. Null without annual budgets (the row is not there).
 */
function describeAnnualAnswer(s: AnnualBudgetSummary): Narrative | null {
  if (s.rows.length === 0) return null;
  const byUse = (rows: AnnualBudgetSummary['rows']) => [...rows].sort((a, b) => b.usedPct - a.usedPct)[0];
  const ahead = s.rows.filter((row) => row.ahead);
  const named = s.rows.length === 1 ? s.rows[0] : ahead.length > 0 ? byUse(ahead) : byUse(s.rows);
  return [prose(named.label), named.exceeded ? signed(pct(named.usedPct), 'negative') : figure(pct(named.usedPct))];
}

/**
 * The allocation against the ceiling, `describeAllocation`'s figure: «non assegnati 1700 €», «tutto
 * assegnato», «400 € di troppo» (red, unsigned, as the reading prints it), or without a ceiling
 * «1300 € al mese». Null with neither a ceiling nor a monthly budget (the empty state).
 */
function describeAllocationAnswer(v: BudgetAllocationValidation, monthlyExpenseCount: number): Narrative | null {
  if (v.overall <= 0) return monthlyExpenseCount === 0 ? null : [figure(euro(v.allocated)), prose('al mese')];
  if (!v.valid) return [signed(euro(-v.available), 'negative'), prose('di troppo')];
  if (v.available === 0) return [prose('tutto assegnato')];
  return [prose('non assegnati'), figure(euro(v.available))];
}

export interface BudgetClosedAnswersInput {
  risk: BudgetRiskSummary;
  /** The Avvisi tile's rows (`summarizeAlerts(...).rows`), in its order. */
  alertRows: BudgetAlert[];
  alertsEnabled: boolean;
  annual: AnnualBudgetSummary;
  validation: BudgetAllocationValidation;
  monthlyExpenseCount: number;
}

/**
 * What Budget's closed rows answer in the landscape index (components/ui/row-answers.tsx), from the
 * figures their tiles already hold — none of them the strip's end of month or overrun, nor the
 * Tetto's. Categorie a rischio is a row only with a ceiling; without one its answer is never read.
 */
export function describeBudgetClosedAnswers(input: BudgetClosedAnswersInput): RowAnswerMap {
  return {
    [BUDGET_SECTION_IDS.rischio]: describeRiskAnswer(input.risk),
    [BUDGET_SECTION_IDS.avvisi]: describeAlertsAnswer(input.alertRows, input.alertsEnabled),
    [BUDGET_SECTION_IDS.annuali]: describeAnnualAnswer(input.annual),
    [BUDGET_SECTION_IDS.categorie]: describeAllocationAnswer(input.validation, input.monthlyExpenseCount),
  };
}


// ─── Revisione annuale ───────────────────────────────────────────────────────

const perPeriod = (period: BudgetPeriod) => (period === 'annual' ? "all'anno" : 'al mese');
const monthsOf = (count: number, of: number) => `${count} ${count === 1 ? 'mese' : 'mesi'} su ${of}`;
const longDate = (dateIso: string) => `${Number(dateIso.slice(8, 10))} ${MONTH_NAMES[Number(dateIso.slice(5, 7)) - 1].toLowerCase()}`;
const listNames = (names: readonly string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`);

/** «Da 400 € a 460 € al mese» · «Nuovo budget: 180 € al mese». */
export function describeBudgetReviewMove(proposal: BudgetReviewProposal): string {
  if (proposal.kind === 'new') return `Nuovo budget: ${euro(proposal.target)} ${perPeriod(proposal.line.period)}`;
  return `Da ${euro(proposal.line.current)} a ${euro(proposal.target)} ${perPeriod(proposal.line.period)}`;
}

function payoffClause(line: BudgetReviewLine): string {
  if (line.payoffs.length === 0) return '';
  if (line.payoffs.length === 1) return ` Esclusa l'estinzione del ${longDate(line.payoffs[0].dateIso)} (${euro(line.payoffs[0].amount)}), che non si ripete.`;
  const total = line.payoffs.reduce((sum, payoff) => sum + payoff.amount, 0);
  return ` Escluse ${line.payoffs.length} estinzioni (${euro(total)}), che non si ripetono.`;
}

/** The reason of a CHANGE, every figure from the line: what the year did against today's amount, then what the new one would have done. */
export function describeBudgetReviewReason(proposal: Extract<BudgetReviewProposal, { kind: 'change' }>, year: number): string {
  const { line, target, direction } = proposal;
  const current = `${euro(line.current)}${line.currentIsTodays ? ', il budget di oggi,' : ''}`;
  const held = direction === 'lower' && line.outcome.kind === 'proposal' && line.outcome.heldByPreviousYear && line.previousFloor !== null
    ? ` Non scendo oltre: nel ${year - 1} ne servivano ${euro(line.previousFloor)}.`
    : '';
  const seasonal = line.seasonalMonths !== null ? ` Le spese sono concentrate in ${line.seasonalMonths} mesi: un budget annuale lo seguirebbe meglio.` : '';
  if (line.period === 'annual') {
    // «erano 0 €» read oddly for a category that had no spending the year before (owner, 2026-12-15).
    const before = line.previousTotal === null
      ? ''
      : line.previousTotal === 0
        ? ` Nel ${year - 1} non avevi speso nulla.`
        : ` Nel ${year - 1} erano ${euro(line.previousTotal)}.`;
    const spent = line.currentIsTodays
      ? `Nel ${year} hai speso ${euro(line.total)} su ${euro(line.current)}, il budget di oggi.`
      : `Nel ${year} hai speso ${euro(line.total)} su ${euro(line.current)}.`;
    return `${spent}${before}${held}${payoffClause(line)}`;
  }
  // The apposition closes with a comma only when the sentence goes on: «…, il budget di oggi; un mese tipico».
  const over = line.overMonths === 0 ? `Nel ${year} non hai mai superato ${euro(line.current)}${line.currentIsTodays ? ', il budget di oggi' : ''}` : `Nel ${year} hai superato ${current} in ${monthsOf(line.overMonths, line.counted)}`;
  return `${over}; un mese tipico (la mediana) è stato ${euro(line.median)}. Con ${euro(target)} saresti rimasto dentro in ${monthsOf(line.coveredAtTarget ?? 0, line.counted)}.${held}${seasonal}${payoffClause(line)}`;
}

/** The reason of a NEW budget. */
export function describeBudgetReviewNewReason(line: BudgetReviewNewLine, year: number): string {
  const spent = `Nel ${year} hai speso ${euro(line.total)} in ${line.categoryName}, in ${monthsOf(line.monthsWithSpend, line.counted)}`;
  if (line.period === 'annual') return `${spent}: spese sparse, per questo il budget è annuale.`;
  return `${spent}; un mese tipico (la mediana) è stato ${euro(line.median)}. Con ${euro(line.target)} al mese saresti rimasto dentro in ${monthsOf(line.coveredAtTarget ?? 0, line.counted)}.`;
}

/** «Per restare nel tetto, Conferma porta anche il tetto del mese da 2000 € a 2060 €.» */
export function describeBudgetReviewCeiling(from: number, to: number): string {
  return `Per restare nel tetto, Conferma porta anche il tetto del mese da ${euro(from)} a ${euro(to)}.`;
}

/** The opening sentence, by code. */
export function describeBudgetReviewVerdict(review: BudgetReview): string {
  // Counted on the LINES, not on the proposals: the proposals stop at the twentieth, and a budget beyond it
  // that would change is not one that «resta com'è».
  const raise = review.lines.filter((line) => line.outcome.kind === 'proposal' && line.outcome.direction === 'raise').length;
  const lower = review.lines.filter((line) => line.outcome.kind === 'proposal' && line.outcome.direction === 'lower').length;
  const added = review.proposals.filter((p) => p.kind === 'new').length;
  if (review.counted === 0) return `Nel ${review.year} non c'è nessun movimento registrato: non ho nulla su cui rivedere i budget.`;
  if (review.counted < 6) return `Il ${review.year} ha solo ${review.counted} ${review.counted === 1 ? 'mese registrato' : 'mesi registrati'}: troppo pochi per proporre un importo.`;
  if (review.lines.length === 0 && added === 0) return 'Non ci sono budget di spesa da rivedere.';
  const parts = [
    ...(raise > 0 ? [`${raise} da alzare`] : []),
    ...(lower > 0 ? [`${lower} da abbassare`] : []),
    ...(added > 0 ? [`${added} da aggiungere`] : []),
  ];
  if (parts.length === 0) return `Nel ${review.year} i budget hanno tenuto: nessuno da cambiare.`;
  const kept = review.lines.length - raise - lower;
  const head = review.lines.length === 0 ? `Nel ${review.year} non avevi budget di spesa` : `Nel ${review.year} ${kept} budget su ${review.lines.length} ${kept === 1 ? "resta com'è" : 'restano come sono'}`;
  return `${head}: ${listNames(parts)}.`;
}

/** The closing lines, by code, in a fixed order; an empty group gives no line. */
export function describeBudgetReviewClosing(review: BudgetReview): string[] {
  const names = (predicate: (line: BudgetReviewLine) => boolean) => review.lines.filter(predicate).map((line) => line.label);
  const inLine = names((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'in-line' && line.seasonalMonths === null);
  const inLineSeasonal = review.lines.filter((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'in-line' && line.seasonalMonths !== null);
  const held = names((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'held');
  const sparse = review.lines.filter((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'sparse');
  const idle = names((line) => line.outcome.kind === 'no-spend');
  return [
    ...(inLine.length > 0 ? [`In linea con il ${review.year}: ${listNames(inLine)}.`] : []),
    ...(held.length > 0 ? [`Fermi dove sono per quanto speso nel ${review.year - 1}: ${listNames(held)}.`] : []),
    // «Il budget …»: the verb agrees with «budget», never with a plural label («Spese Non Necessarie»; owner, 2026-12-15).
    ...sparse.map((line) => `Il budget ${line.label} ha spese in ${monthsOf(line.seasonalMonths ?? 0, line.counted)}: un budget annuale lo seguirebbe meglio.`),
    ...inLineSeasonal.map((line) => `Il budget ${line.label} è in linea, ma le spese sono concentrate in ${line.seasonalMonths} mesi: un budget annuale lo seguirebbe meglio.`),
    ...(idle.length > 0 ? [`Senza spese nel ${review.year}: ${listNames(idle)}. Restano nella scheda Budget: la revisione non toglie nulla.`] : []),
    ...(review.overflow === 1 ? ['Un altro budget cambierebbe: lo trovi rivedendo i budget dopo aver confermato questi.'] : []),
    ...(review.overflow > 1 ? [`Altri ${review.overflow} budget cambierebbero: li trovi rivedendo i budget dopo aver confermato questi.`] : []),
    ...(review.incomeTargets > 0 ? ['Gli obiettivi di entrata non sono rivisti.'] : []),
    ...(review.orphans > 0 ? [`${review.orphans === 1 ? 'Un budget punta' : `${review.orphans} budget puntano`} a una categoria che non esiste più: ${review.orphans === 1 ? 'lo' : 'li'} trovi nella scheda Budget.`] : []),
    ...(review.proposals.length > 0 ? ['I nuovi importi valgono da adesso; dicembre è già stato misurato sui vecchi.'] : []),
  ];
}

/** On 1–3 January: «La revisione del 2026 si apre il 4 gennaio, dopo le email di dicembre.» */
export function describeBudgetReviewTooEarly(year: number): string {
  return `La revisione del ${year} si apre il 4 gennaio, dopo le email di dicembre.`;
}

/** What a review card says instead of «Conferma» when its proposal can no longer be applied. */
export function describeBudgetReviewRefusal(result: Exclude<BudgetReviewApplyResult, { status: 'ok' }>, period: BudgetPeriod): string {
  if (result.status === 'gone') return 'Questo budget non è più nella scheda Budget: la proposta non si applica.';
  if (result.status === 'changed') return `L'importo è cambiato dopo la revisione: oggi è ${euro(result.currentAmount)} ${perPeriod(period)}. Chiedi una nuova revisione.`;
  if (result.status === 'exists') return 'La categoria ha già un budget: lo trovi nella scheda Budget.';
  return 'I budget mensili superano già il tetto del mese: sistemali nella scheda Budget, poi torna qui.';
}

/** «Budget portato a 450 € al mese» · «Budget creato: 180 € al mese». */
export function describeBudgetReviewWritten(kind: 'change' | 'new', amount: number, period: BudgetPeriod): string {
  return kind === 'new' ? `Budget creato: ${euro(amount)} ${perPeriod(period)}` : `Budget portato a ${euro(amount)} ${perPeriod(period)}`;
}

/** The invite's sentence — the Budget tab's tile and the Assistente's card. */
export function describeBudgetReviewInvite(year: number): string {
  return `Il ${year} è chiuso: l'Assistente rilegge le spese dell'anno e propone, budget per budget, che cosa alzare e che cosa abbassare. Ogni proposta la confermi tu.`;
}

/** The yearly email's line: it leaves before the window opens, so it names the day. */
export function describeBudgetReviewEmailLine(year: number): string {
  return `Dal 4 gennaio puoi rivedere i budget sul ${year} con l'Assistente: l'invito ti aspetta in Cashflow › Budget.`;
}
