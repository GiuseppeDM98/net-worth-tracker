/**
 * The yearly budget review as the Assistente answers it (lib/utils/budgetReviewAnswer.ts): the gate the
 * model's sentences pass, the table stored on the message, the Markdown and the model's user turn.
 * One review built by the real rule on the shared fixture; invented names, round figures.
 *
 * Seen RED on purpose, one mutation at a time (2026-12-16): the gate accepting any number; the table
 * reading the model's sentence without the gate; the model's user turn printing a budget's item id.
 */

import { describe, expect, it, vi } from 'vitest';

// budgetNarrative → chartService → the client Firebase SDK (doc/guide/revisione-budget.md § Per-page blind spots).
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { buildBudgetReview, type BudgetReview, type BudgetReviewProposal } from '@/lib/utils/budgetReview';
import {
  describeBudgetReviewClosing,
  describeBudgetReviewMove,
  describeBudgetReviewNewReason,
  describeBudgetReviewReason,
  describeBudgetReviewVerdict,
} from '@/lib/utils/budgetNarrative';
import {
  BUDGET_REVIEW_NO_COMMENT_LINE,
  assistantBudgetReviewSchema,
  buildBudgetReviewTable,
  formatBudgetReviewContent,
  formatBudgetReviewForPrompt,
  keepBudgetReviewComment,
  numbersIn,
} from '@/lib/utils/budgetReviewAnswer';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { budgetItem, flat, payoff, reviewYear, type ReviewCategorySpec } from './fixtures/budgetReviewYear';

const YEAR = 2026;
const CATEGORIES: ReviewCategorySpec[] = [
  { id: 'alimentari', name: 'Alimentari', type: 'variable' },
  { id: 'vacanze', name: 'Vacanze', type: 'variable' },
  { id: 'casa', name: 'Casa Ornitorinco', type: 'fixed' },
  { id: 'palestra', name: 'Palestra', type: 'variable' },
];

/** Three changes (a raise, a cut held by the year before, a raise beside two payoffs) and one new budget. */
function review(): BudgetReview {
  const fixture = reviewYear({
    year: YEAR,
    categories: CATEGORIES,
    items: [
      budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 }),
      budgetItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 400 }),
      budgetItem({ id: 'b-casa', categoryId: 'casa', categoryName: 'Casa Ornitorinco', amount: 500 }),
    ],
    // The typical month of Alimentari is 355,5 €: a sentence may say it rounded to the euro.
    months: { alimentari: [300, 310, 320, 330, 340, 351, 360, 370, 372, 400, 410, 420], vacanze: flat(300), casa: flat(700), palestra: flat(50) },
    previousMonths: { vacanze: flat(340), alimentari: flat(300) },
    extra: [payoff('casa', `${YEAR}-03-10`, 12000), payoff('casa', `${YEAR}-06-10`, 8000)],
  });
  return buildBudgetReview({ year: YEAR, config: fixture.config, categories: fixture.categories, expenses: fixture.expenses, changedItemIds: new Set() });
}

function proposalOf(subject: BudgetReview, ref: string): BudgetReviewProposal {
  const proposal = subject.proposals.find((candidate) => candidate.ref === ref);
  if (!proposal) throw new Error(`no proposal ${ref}`);
  return proposal;
}
const euro = (value: number) => cachedFormatCurrencyEUR(value, true);

describe('the gate of the model\'s sentences (keepBudgetReviewComment)', () => {
  const subject = review();
  const alimentari = proposalOf(subject, 'b1');
  const vacanze = proposalOf(subject, 'b2');
  const casa = proposalOf(subject, 'b3');
  const palestra = proposalOf(subject, 'b4');

  it('reads the numbers the Italian way, grouped and ungrouped', () => {
    expect(numbersIn('da 1.650,50 € a 460 € in 9 mesi su 12')).toEqual([1650.5, 460, 9, 12]);
  });

  it('is the fixture this suite reasons on: a raise, a held cut, a raise beside two payoffs, a new budget', () => {
    expect(subject.proposals.map((proposal) => [proposal.ref, proposal.kind, proposal.kind === 'change' ? proposal.direction : 'new'])).toEqual([
      ['b1', 'change', 'raise'],
      ['b2', 'change', 'lower'],
      ['b3', 'change', 'raise'],
      ['b4', 'new', 'new'],
    ]);
    expect(alimentari.target).toBe(380);
    expect(alimentari.line.median).toBe(355.5);
  });

  it('keeps a sentence that cites the target, the typical month rounded to the euro and the year', () => {
    const text = `Nel ${YEAR} la spesa è cresciuta verso fine anno: con ${euro(380)} anche un mese da ${euro(356)} resta dentro.`;
    expect(keepBudgetReviewComment(text, alimentari, YEAR)).toBe(text);
  });

  it('drops a sentence that cites a number outside its proposal\'s facts', () => {
    expect(keepBudgetReviewComment(`Con ${euro(395)} staresti più largo.`, alimentari, YEAR)).toBeNull();
    // A fact of ANOTHER proposal is not this one's.
    expect(keepBudgetReviewComment(`Basterebbero ${euro(700)}.`, alimentari, YEAR)).toBeNull();
  });

  it('keeps the two payoffs\' total on a change that names two of them', () => {
    const text = `Le due estinzioni, ${euro(20000)} in tutto, restano fuori dal conto.`;
    expect(keepBudgetReviewComment(text, casa, YEAR)).toBe(text);
  });

  it('drops the opposite direction: «conviene ridurre» on a raise, «puoi alzare» on a cut', () => {
    expect(keepBudgetReviewComment('Più avanti conviene ridurre la spesa al supermercato.', alimentari, YEAR)).toBeNull();
    expect(keepBudgetReviewComment('Se ti serve, puoi alzare il budget in estate.', vacanze, YEAR)).toBeNull();
  });

  it('drops a line break, a backtick and a sentence of 241 characters', () => {
    expect(keepBudgetReviewComment('Una frase.\nUn\'altra frase.', alimentari, YEAR)).toBeNull();
    expect(keepBudgetReviewComment('La voce `Alimentari` cresce.', alimentari, YEAR)).toBeNull();
    expect(keepBudgetReviewComment('a'.repeat(240), alimentari, YEAR)).toBe('a'.repeat(240));
    expect(keepBudgetReviewComment('a'.repeat(241), alimentari, YEAR)).toBeNull();
  });

  it('never checks the direction of a new budget', () => {
    const text = 'Le spese sono regolari: si possono ridurre o alzare senza scosse.';
    expect(keepBudgetReviewComment(text, palestra, YEAR)).toBe(text);
  });
});

describe('the table stored on the message (buildBudgetReviewTable)', () => {
  const subject = review();
  const comments = new Map([
    ['b1', `Con ${euro(380)} i mesi più pieni dell'autunno restano dentro.`],
    ['b2', `Basterebbero ${euro(250)}.`], // a number outside its facts: dropped
    ['b9', 'Una proposta che non esiste.'],
  ]);
  const table = buildBudgetReviewTable(subject, comments);

  it('holds a card per proposal, in order, with what the card needs', () => {
    expect(table.year).toBe(YEAR);
    expect(table.cards.map((card) => card.ref)).toEqual(['b1', 'b2', 'b3', 'b4']);
    const [first, , , last] = table.cards;
    expect(first).toMatchObject({ kind: 'change', label: 'Alimentari', period: 'monthly', target: 380, itemId: 'b-alim', currentAmount: 300, direction: 'raise' });
    expect(last).toMatchObject({ kind: 'new', label: 'Palestra', categoryId: 'palestra', target: subject.proposals[3].target });
  });

  it('writes code\'s move and reason, and code\'s verdict and closing lines', () => {
    subject.proposals.forEach((proposal, index) => {
      expect(table.cards[index].move).toBe(describeBudgetReviewMove(proposal));
      expect(table.cards[index].reason).toBe(
        proposal.kind === 'change' ? describeBudgetReviewReason(proposal, YEAR) : describeBudgetReviewNewReason(proposal.line, YEAR),
      );
    });
    expect(table.verdict).toBe(describeBudgetReviewVerdict(subject));
    expect(table.closing).toEqual(describeBudgetReviewClosing(subject));
  });

  it('keeps a sentence that passed on its card, and leaves no trace of a dropped one or of an unknown ref', () => {
    expect(table.cards[0].comment).toBe(comments.get('b1'));
    expect(table.cards.slice(1).every((card) => card.comment === undefined && !('comment' in card))).toBe(true);
    expect(JSON.stringify(table)).not.toContain('Basterebbero');
    expect(JSON.stringify(table)).not.toContain('non esiste');
  });

  it('says once, last, that the comment is missing when the model could not be had — never with no card', () => {
    const failed = buildBudgetReviewTable(subject, null);
    expect(failed.closing.at(-1)).toBe(BUDGET_REVIEW_NO_COMMENT_LINE);
    expect(failed.closing.filter((line) => line === BUDGET_REVIEW_NO_COMMENT_LINE)).toHaveLength(1);
    const empty: BudgetReview = { ...subject, proposals: [] };
    expect(buildBudgetReviewTable(empty, null).closing).not.toContain(BUDGET_REVIEW_NO_COMMENT_LINE);
    expect(buildBudgetReviewTable(empty, new Map()).cards).toEqual([]);
  });

  it('parses back with the schema mapMessage reads', () => {
    expect(assistantBudgetReviewSchema.safeParse(table).success).toBe(true);
    expect(assistantBudgetReviewSchema.safeParse(JSON.parse(JSON.stringify(table))).data).toEqual(table);
  });
});

describe('the Markdown and the model\'s user turn', () => {
  const subject = review();
  const table = buildBudgetReviewTable(subject, new Map([['b1', 'La spesa cresce verso fine anno.']]));

  it('formatBudgetReviewContent: the verdict, a paragraph per card, the closing lines, no fence', () => {
    const content = formatBudgetReviewContent(table);
    const paragraphs = content.split('\n\n');
    expect(paragraphs[0]).toBe(table.verdict);
    expect(paragraphs[1]).toBe(`**Alimentari** — ${table.cards[0].move}. ${table.cards[0].reason} La spesa cresce verso fine anno.`);
    expect(paragraphs[4]).toBe(`**Palestra** — ${table.cards[3].move}. ${table.cards[3].reason}`);
    expect(paragraphs.slice(5)).toEqual(table.closing);
    expect(content).not.toContain('```');
  });

  it('formatBudgetReviewForPrompt: every ref, move and reason, the months of a change, no id and no ISO date', () => {
    const prompt = formatBudgetReviewForPrompt(subject);
    for (const card of table.cards) {
      expect(prompt).toContain(`[${card.ref}] ${card.label} — ${card.move}`);
      expect(prompt).toContain(`motivo: ${card.reason}`);
    }
    expect(prompt).toContain(`mesi contati, dal più vecchio: ${[300, 310, 320].map(euro).join(', ')}`);
    expect(prompt).toContain(`ANNO RIVISTO: ${YEAR}`);
    expect(prompt).not.toMatch(/b-alim|b-vac|b-casa|\d{4}-\d{2}-\d{2}/);
  });
});
