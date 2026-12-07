/**
 * The «Revisione delle spese» email (lib/server/spendingReviewEmailService.ts): the request to the
 * model, the budget lines it reads, the answer read cut by cut, the failures that still send the
 * email, and the HTML's order and escaping.
 *
 * Nothing here calls the model or sends an email: `@anthropic-ai/sdk` answers a canned message
 * through `beta.messages.stream(...).finalMessage()`, Resend is a spy, and the account's data is a
 * hand-built tool context. Fixtures at Italian noon, figures invented and round.
 *
 * Each rule was seen red by the session that wrote it (2026-11-29): the rows capped at ten; the
 * income lines kept; the model's failure thrown to the caller; the whole answer `safeParse`d at once;
 * the cuts' section right after the verdict; `escapeHtml` dropped. What comes back, in the prompt
 * (owner, 2026-11-29), red again at the retirement with the «fuori budget» mark dropped from the rows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';
import type { Expense } from '@/types/expenses';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import { queryClockOf } from '@/lib/utils/assistantExpenseQueries';
import { UNREADABLE, type AssistantToolContext } from '@/lib/server/assistant/tools/define';

vi.mock('server-only', () => ({}));

const { streamMock, createMock, resendSendMock, contextMock } = vi.hoisted(() => ({
  streamMock: vi.fn(),
  createMock: vi.fn(),
  resendSendMock: vi.fn(),
  contextMock: vi.fn(),
}));

vi.mock('@anthropic-ai/sdk', () => ({
  default: class AnthropicMock {
    messages = { create: createMock, stream: streamMock };
    beta = { messages: { create: createMock, stream: streamMock } };
  },
}));
vi.mock('resend', () => ({
  Resend: class ResendMock {
    emails = { send: resendSendMock };
  },
}));
vi.mock('@/lib/server/assistant/tools/context', () => ({ buildAssistantToolContext: contextMock }));

import {
  buildAndSendSpendingReview,
  NO_CUTS_LINE,
  SPENDING_REVIEW_SYSTEM,
} from '@/lib/server/spendingReviewEmailService';

const NOW = new Date('2026-11-01T19:30:00Z');

let seq = 0;
function spend(day: string, category: string, amount: number, extra: Partial<Expense> = {}): Expense {
  seq += 1;
  return {
    id: `r-${seq}`,
    userId: 'u1',
    type: 'variable',
    categoryId: `cat-${category}`,
    categoryName: category,
    amount: -amount,
    currency: 'EUR',
    date: fromZonedTime(`${day}T12:00:00`, 'Europe/Rome'),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...extra,
  } as Expense;
}

/** The § 7 month: five deliveries, a new subscription, a category 40% above its average, a mortgage, a transfer. */
function octoberRows(): Expense[] {
  return [
    ...['2026-07', '2026-08', '2026-09'].flatMap((month) => [spend(`${month}-10`, 'Ristoranti', 100), spend(`${month}-11`, 'Mutuo', 500, { type: 'debt' })]),
    ...[1, 2, 3, 4, 5].map((day) => spend(`2026-10-0${day}`, 'Cibo', 20, { subCategoryId: 'sub-consegne', subCategoryName: 'Consegne a domicilio' })),
    spend('2026-10-06', 'Abbonamento', 15, { isRecurring: true }),
    spend('2026-10-07', 'Ristoranti', 140, { notes: 'Cena <b>anniversario</b>' }),
    spend('2026-10-08', 'Mutuo', 500, { type: 'debt' }),
    spend('2026-10-09', 'Conto', 9999, { type: 'transfer', amount: 9999, notes: 'ornitorinco' }),
    spend('2026-10-10', 'Stipendio', 2500, { type: 'income', amount: 2500 }),
    spend('2026-10-12', 'Libri', 30),
  ];
}

function item(extra: Partial<BudgetItem>): BudgetItem {
  return { id: `b-${extra.categoryName}`, kind: 'expense', scope: 'category', period: 'monthly', amount: 0, order: 0, ...extra } as BudgetItem;
}

function context(expenses: Expense[], budgetConfig: AssistantToolContext['budgetConfig'] = null): AssistantToolContext {
  return {
    userId: 'u1',
    todayIso: '2026-11-01',
    now: NOW,
    clock: queryClockOf('2026-11-01', undefined),
    expenses,
    categories: [],
    costCenters: [],
    budgetConfig,
    costCentersEnabled: false,
    portfolio: () => Promise.reject(new Error('the email reads no portfolio')),
    daily: () => Promise.reject(new Error('the email reads no daily archive')),
    includeDummySnapshots: false,
  };
}

const BUDGET: BudgetConfig = {
  userId: 'u1',
  updatedAt: new Date(0),
  items: [
    item({ categoryId: 'cat-Ristoranti', categoryName: 'Ristoranti', period: 'monthly', amount: 100 }),
    item({ categoryId: 'cat-Cibo', categoryName: 'Cibo', period: 'annual', amount: 50 }),
    item({ categoryId: 'cat-Stipendio', categoryName: 'Stipendio', kind: 'income', period: 'monthly', amount: 1000 }),
  ],
};

interface CannedCut {
  title: string;
  category: string;
  monthlySaving: number;
  why: string;
  how: string;
}
const cut = (category: string, monthlySaving: number, extra: Partial<CannedCut> = {}): CannedCut => ({
  title: `Meno ${category}`,
  category,
  monthlySaving,
  why: `Perché ${category}`,
  how: `Come ${category}`,
  ...extra,
});

function answer(payload: unknown, stop: string = 'end_turn') {
  streamMock.mockReturnValue({
    finalMessage: () =>
      Promise.resolve({
        model: 'claude-sonnet-5-5',
        stop_reason: stop,
        content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
      }),
  });
}

async function send(expenses = octoberRows(), budget: AssistantToolContext['budgetConfig'] = BUDGET) {
  contextMock.mockResolvedValue(context(expenses, budget));
  const sent = await buildAndSendSpendingReview('u1', ['persona-a@example.com'], 2026, 10, NOW);
  // The it-IT currency puts a no-break space before «€»: read as a plain space.
  const html = ((resendSendMock.mock.calls[0]?.[0] as { html: string } | undefined)?.html ?? '').replace(/ /g, ' ');
  return { sent, html };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  resendSendMock.mockResolvedValue({ data: {}, error: null });
  answer({ cuts: [cut('Cibo', 60), cut('Ristoranti', 40), cut('Abbonamento', 15)] });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('the request', () => {
  it('streams one structured request to the emails model, the static system, no tool_choice', async () => {
    await send();
    expect(createMock).not.toHaveBeenCalled();
    const params = streamMock.mock.calls[0][0] as Record<string, unknown> & { output_config: { format: { type: string } }; messages: { content: string }[] };
    expect(params.model).toBe('claude-sonnet-5-5');
    expect(params.system).toBe(SPENDING_REVIEW_SYSTEM);
    expect(params.output_config.format.type).toBe('json_schema');
    expect(params).toMatchObject({ max_tokens: 16000, thinking: { type: 'adaptive' }, output_config: { effort: 'high' } });
    expect(params).not.toHaveProperty('tool_choice');
    expect(params).not.toHaveProperty('tools');
  });

  it('the user content has every row of the month and the budget lines over their ceiling with their window', async () => {
    const many = [...octoberRows(), ...Array.from({ length: 12 }, (_, index) => spend(`2026-10-${String(11 + index)}`, 'Spesa', 10, { notes: `riga-${index}` }))];
    await send(many);
    const content = (streamMock.mock.calls[0][0] as { messages: { content: string }[] }).messages[0].content.replace(/ /g, ' ');
    for (let index = 0; index < 12; index++) expect(content).toContain(`riga-${index}`);
    expect(content).toContain('RIGHE DEL MESE (21):');
    expect(content).toContain('2026-10-06 | Spese Non Necessarie | Abbonamento › Senza sottocategoria | 15 € | ricorrente |');
    expect(content).toContain('- Ristoranti · nel mese · 100 € · 140 €');
    expect(content).toContain("- Cibo · nell'anno fino a ottobre · 50 € · 100 €");
    expect(content).not.toContain('Stipendio ·');
    expect(content).not.toContain('ornitorinco');
    expect(content).toContain('- Mutuo: 500 € · 500 € · 0 € · 1 righe · solo rate');
  });
});

// Owner, 2026-11-29 (phase F): the model sees what comes back and is told never to cut it, nor to build
// a cut on one isolated row.
describe('what comes back, in the prompt', () => {
  it('the refunds of the month, the rows «fuori budget» and «rimborsata», what comes back per category', async () => {
    const forOthers = { subCategoryId: 'sub-altri', subCategoryName: 'Acquisto per altri' };
    await send([
      ...octoberRows(),
      spend('2026-10-14', 'Altro', 60, { ...forOthers, notes: 'cover' }),
      spend('2026-10-15', 'Altro', 25, { excludeFromBudget: true, notes: 'regalo' }),
      spend('2026-10-20', 'Rimborsi', -60, { type: 'income', ...forOthers }),
    ]);
    const content = (streamMock.mock.calls[0][0] as { messages: { content: string }[] }).messages[0].content.replace(/ /g, ' ');
    expect(content).toContain('RIMBORSI DEL MESE (entrate della stessa sottocategoria di una spesa):');
    expect(content).toContain('- Rimborsi › Acquisto per altri: 60 €');
    expect(content).toContain('2026-10-14 | Spese Non Necessarie | Altro › Acquisto per altri | 60 € | rimborsata | cover');
    expect(content).toContain('2026-10-15 | Spese Non Necessarie | Altro › Senza sottocategoria | 25 € | fuori budget | regalo');
    expect(content).toContain('- Altro: 85 € · 0 € · +85 € · 2 righe · ne rientrano 85 €');
    expect(SPENDING_REVIEW_SYSTEM).toContain('oppure su una sola riga da 100 € in su');
    expect(SPENDING_REVIEW_SYSTEM).toContain('Una riga sotto i 100 € che nel mese compare una volta sola non è mai un taglio, nemmeno unita a righe di altro tipo');
    expect(SPENDING_REVIEW_SYSTEM).toContain('né le righe segnate «fuori budget» o «rimborsata»');
  });
});

describe('the failures that still send', () => {
  it.each([
    ['the model throwing', () => streamMock.mockImplementation(() => { throw new Error('overloaded'); })],
    ['a max_tokens stop', () => answer({ cuts: [cut('Ristoranti', 40)] }, 'max_tokens')],
    ['invalid JSON', () => answer('{"cuts": [')],
  ])('%s → the email leaves with the no-cuts line', async (_name, arrange) => {
    arrange();
    const { sent, html } = await send();
    expect(sent).toBe(true);
    expect(resendSendMock).toHaveBeenCalledTimes(1);
    expect(html).toContain(NO_CUTS_LINE);
    expect(html).not.toContain('Dove puoi tagliare');
  });

  it('one cut of four with a 300-character why → the other three are printed', async () => {
    answer({ cuts: [cut('Cibo', 60), cut('Ristoranti', 40, { why: 'x'.repeat(300) }), cut('Abbonamento', 15), cut('Libri', 10)] });
    const { html } = await send();
    expect(html.match(/ al mese · /g)).toHaveLength(3);
    expect(html).toContain('Meno Cibo');
    expect(html).toContain('Meno Abbonamento');
    expect(html).toContain('Meno Libri');
    expect(html).not.toContain('Meno Ristoranti');
  });

  it('an unreadable budget → the email leaves without its «Budget» tile', async () => {
    const { sent, html } = await send(octoberRows(), UNREADABLE);
    expect(sent).toBe(true);
    expect(html).not.toContain('>Budget<');
  });

  it('no spending row in the month → nothing sent, no model call', async () => {
    const { sent } = await send([spend('2026-10-10', 'Stipendio', 2500, { type: 'income', amount: 2500 })]);
    expect(sent).toBe(false);
    expect(resendSendMock).not.toHaveBeenCalled();
    expect(streamMock).not.toHaveBeenCalled();
  });
});

describe('the HTML', () => {
  it('verdict first, the cuts after «Le spese più grandi», one card per kept cut, the closing by code', async () => {
    answer({
      cuts: [
        cut('Cibo', 60),
        cut('Ristoranti', 40),
        cut('Consegne a domicilio', 20),
        cut('Abbonamento', 14.5),
        cut('Fenicottero', 30),
        cut('Mutuo', 100, { title: 'Pangolino' }),
        cut('Ristoranti', 500),
      ],
    });
    const { html } = await send();
    const verdict = html.indexOf('A ottobre 2026 hai speso');
    const firstTile = html.indexOf('Dove sono andati');
    const largest = html.indexOf('Le spese più grandi');
    const cuts = html.indexOf('Dove puoi tagliare');
    expect(verdict).toBeGreaterThan(-1);
    expect(verdict).toBeLessThan(firstTile);
    expect(largest).toBeLessThan(cuts);
    expect(html.match(/ al mese · /g)).toHaveLength(3);
    expect(html).toContain("60 € al mese · 720 € l'anno");
    expect(html).toContain("14,50 € al mese · 174 € l'anno");
    expect(html).not.toContain('Fenicottero');
    expect(html).not.toContain('Pangolino');
    // The total is the line of figures, what it would have changed the sentence under it: two elements.
    expect(html).toContain('>In tutto: 114,50 € al mese, 1374 € in un anno, il 15% delle spese di ottobre.<div ');
    expect(html).toContain(
      '>Con questi tagli avresti messo da parte 1829,50 € invece di 1715 €, il 7% in più: il tasso di risparmio sarebbe salito dal 68,6% al 73,2%.</div>',
    );
    expect(html).toContain("Tagli proposti dall'AI");
    expect(html).toContain('Generato da Assistente AI');
  });

  it('a note «<b>» is printed escaped', async () => {
    const { html } = await send();
    expect(html).toContain('Cena &lt;b&gt;anniversario&lt;/b&gt;');
    expect(html).not.toContain('<b>anniversario');
  });

  it('the tiles of the § 7 month: what rose, what is new, what repeats; the subject', async () => {
    const { html } = await send();
    expect(html).toContain('Cosa è salito');
    expect(html).toContain('nuova: nessuna riga');
    expect(html).toContain('Voci che si ripetono');
    expect(html).toContain('Cibo › Consegne a domicilio');
    // A count agrees with its noun (seen «1 voci» in the § 7 render, 2026-11-29).
    expect(html).toContain('>1 voce<');
    expect(html).not.toMatch(/>1 (voci|righe)</);
    expect((resendSendMock.mock.calls[0][0] as { subject: string }).subject).toBe('Revisione delle spese · ottobre 2026');
  });
});
