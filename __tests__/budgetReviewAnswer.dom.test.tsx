/**
 * `BudgetReviewAnswer` (components/assistant/BudgetReviewAnswer.tsx): the yearly budget review's cards. Each
 * previews its proposal against the live configuration, writes ONE change on «Conferma» after re-reading the
 * document (saved whole, with every setting it held), takes another amount after «Modifica», sets the proposal
 * aside on «Ignora», and stores its outcome on the message. Invented budgets and round figures.
 *
 * Seen RED (2026-12-16, redone 2026-12-17), one mutation each: the ceiling sentence shown whatever the preview;
 * `reviewedYear` left out of the save; `card.target` written whatever was typed; the save called on «Ignora»;
 * the proposal applied without re-reading, and `writeBudgetReviewCard` called outside the chain; `card.target`
 * read on a written card. Since 2026-12-17: the field hidden under a refusal (shown only with `refusal === null`,
 * the card stuck on «Ignora»), and «Annulla» dropped there; `isDemo` dropped from the disabled «Conferma»; the
 * interrupted line dropped; `roundToCents` dropped from the amount written.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { getBudgetConfigMock, saveBudgetConfigMock, patchMock, toastSuccessMock, toastErrorMock, demo } = vi.hoisted(() => ({
  demo: { on: false },
  getBudgetConfigMock: vi.fn(),
  saveBudgetConfigMock: vi.fn(),
  patchMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => demo.on }));
vi.mock('@/lib/services/budgetService', () => ({ getBudgetConfig: getBudgetConfigMock, saveBudgetConfig: saveBudgetConfigMock }));
vi.mock('@/components/assistant/MessageIdContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/assistant/MessageIdContext')>()),
  patchMessageProposal: patchMock,
}));
vi.mock('sonner', () => ({ toast: { success: toastSuccessMock, error: toastErrorMock } }));

import { BudgetReviewAnswer } from '@/components/assistant/BudgetReviewAnswer';
import { MessageIdProvider } from '@/components/assistant/MessageIdContext';
import { queryKeys } from '@/lib/query/queryKeys';
import { PROPOSAL_INTERRUPTED_LINE } from '@/lib/utils/expenseProposal';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import type { AssistantBudgetReview, AssistantBudgetReviewCard, AssistantMessage, AssistantProposalState } from '@/types/assistant';

const NOW = new Date('2026-12-16T11:00:00Z');

const FOOD: BudgetItem = { id: 'item-food', kind: 'expense', scope: 'category', period: 'monthly', categoryId: 'cat-food', categoryName: 'Alimentari', amount: 400, order: 0 };
const HOME: BudgetItem = { id: 'item-home', kind: 'expense', scope: 'category', period: 'monthly', categoryId: 'cat-home', categoryName: 'Casa', amount: 1000, order: 1 };
const GIFTS: BudgetItem = { id: 'item-gifts', kind: 'expense', scope: 'category', period: 'annual', categoryId: 'cat-gifts', categoryName: 'Regali', amount: 300, order: 0 };

const RAISE: AssistantBudgetReviewCard = {
  ref: 'b1', kind: 'change', itemId: 'item-food', currentAmount: 400, direction: 'raise', label: 'Alimentari', period: 'monthly', target: 460,
  move: 'Da 400 € a 460 € al mese', reason: 'Nel 2025 hai superato 400 € in 6 mesi su 12.', comment: 'La spesa fenicottero è cresciuta da primavera.',
};
const CUT: AssistantBudgetReviewCard = {
  ref: 'b2', kind: 'change', itemId: 'item-home', currentAmount: 1000, direction: 'lower', label: 'Casa', period: 'monthly', target: 900,
  move: 'Da 1000 € a 900 € al mese', reason: 'Nel 2025 non hai mai superato 1000 €.',
};
const ANNUAL: AssistantBudgetReviewCard = {
  ref: 'b3', kind: 'change', itemId: 'item-gifts', currentAmount: 300, direction: 'raise', label: 'Regali', period: 'annual', target: 500,
  move: "Da 300 € a 500 € all'anno", reason: 'Nel 2025 hai speso 480 € su 300 €.',
};
const NEW: AssistantBudgetReviewCard = {
  ref: 'b4', kind: 'new', categoryId: 'cat-trips', label: 'Viaggi ornitorinco', period: 'annual', target: 600,
  move: "Nuovo budget: 600 € all'anno", reason: 'Nel 2025 hai speso 560 € in Viaggi ornitorinco, in 3 mesi su 12.',
};

const config = (items: BudgetItem[], overallMonthlyAmount: number | undefined = 1500): BudgetConfig =>
  ({ userId: 'owner-1', items, overallMonthlyAmount, alertsEnabled: true, alertThresholds: [80, 100], reviewedYear: 2024 }) as BudgetConfig;

/** The budget document as the emulated database holds it: reads return it, saves replace it. */
let stored: BudgetConfig | null;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function renderReview(cards: AssistantBudgetReviewCard[], options: { proposals?: Record<string, AssistantProposalState>; messageId?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const recordProposal = vi.fn();
  const table: AssistantBudgetReview = { year: 2025, verdict: 'Verdetto della revisione.', cards, closing: ['Riga di chiusura.'] };
  let message: AssistantMessage = {
    id: options.messageId ?? 'msg-1', threadId: 'thread-1', userId: 'owner-1', role: 'assistant', content: '', createdAt: NOW, mode: 'budget_review',
    budgetReview: table, ...(options.proposals ? { proposals: options.proposals } : {}),
  };
  const tree = (current: AssistantMessage): ReactNode => (
    <QueryClientProvider client={queryClient}>
      <MessageIdProvider message={current} mode="budget_review" recordProposal={recordProposal}>
        <BudgetReviewAnswer table={table} />
      </MessageIdProvider>
    </QueryClientProvider>
  );
  const view = render(tree(message));
  recordProposal.mockImplementation((key: string, state: Omit<AssistantProposalState, 'at'>) => {
    message = { ...message, proposals: { ...message.proposals, [key]: { ...state, at: new Date() } } };
    view.rerender(tree(message));
  });
  return { ...view, queryClient, invalidateSpy, recordProposal };
}

/** The card's text with the no-break spaces of the euro read as spaces. */
const textOf = (container: HTMLElement) => (container.textContent ?? '').replace(/[  ]/g, ' ');
const card = (container: HTMLElement, index: number) => container.querySelector(`[data-proposal="budget:${index}"]`) as HTMLElement;
const button = (root: HTMLElement, name: string) => Array.from(root.querySelectorAll('button')).find((node) => node.textContent?.trim() === name) as HTMLButtonElement | undefined;

async function settled(container: HTMLElement, index = 0) {
  await waitFor(() => expect(button(card(container, index), 'Conferma')?.disabled ?? true).toBe(false));
}

beforeEach(() => {
  vi.clearAllMocks();
  demo.on = false;
  stored = config([FOOD, HOME, GIFTS]);
  getBudgetConfigMock.mockImplementation(async () => {
    await tick();
    return stored ? structuredClone(stored) : null;
  });
  saveBudgetConfigMock.mockImplementation(async (userId: string, items: BudgetItem[], settings: Partial<BudgetConfig>) => {
    await tick();
    stored = { userId, items: structuredClone(items), ...settings } as BudgetConfig;
  });
  patchMock.mockResolvedValue(true);
});

describe('BudgetReviewAnswer — what a card shows', () => {
  it('draws the verdict, a change card with its label, «Mensile», move, reason and comment, and the closing line', async () => {
    const { container } = renderReview([RAISE]);
    await settled(container);
    const text = textOf(card(container, 0));
    for (const part of ["L'Assistente propone", 'Alimentari', 'Mensile', RAISE.move, RAISE.reason, RAISE.comment as string]) expect(text).toContain(part);
    expect(textOf(container)).toContain('Verdetto della revisione.');
    expect(textOf(container)).toContain('Riga di chiusura.');
  });

  it('says the ceiling a raise lifts, with both amounts — and nothing when it fits, nor on an annual card', async () => {
    stored = config([FOOD, HOME, GIFTS], 1400);
    const tight = renderReview([RAISE, ANNUAL]);
    await settled(tight.container);
    expect(textOf(card(tight.container, 0))).toContain('Per restare nel tetto, Conferma porta anche il tetto del mese da 1400 € a 1460 €.');
    expect(textOf(card(tight.container, 1))).not.toContain('tetto del mese');
    tight.unmount();

    stored = config([FOOD, HOME, GIFTS], 1500);
    const roomy = renderReview([RAISE]);
    await settled(roomy.container);
    expect(textOf(card(roomy.container, 0))).not.toContain('tetto del mese');
  });

  it('shows no refusal and keeps «Conferma» disabled while the configuration loads', () => {
    getBudgetConfigMock.mockImplementation(() => new Promise(() => {}));
    stored = config([], 1500); // a configuration WITHOUT the item, never delivered: no «gone» may show
    const { container } = renderReview([RAISE]);
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(true);
    expect(textOf(container)).not.toContain('non è più nella scheda Budget');
  });

  it('says a failed read, offers «Riprova», and keeps «Conferma» disabled', async () => {
    getBudgetConfigMock.mockRejectedValue(new Error('offline'));
    stored = config([FOOD, HOME, GIFTS], 1400);
    const { container } = renderReview([RAISE]);
    await waitFor(() => expect(textOf(container)).toContain('I budget non sono stati letti.'));
    expect(button(card(container, 0), 'Riprova')).toBeDefined();
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(true);
    expect(textOf(container)).not.toContain('tetto del mese');
  });

  it('reads «Nuovo budget» on a new budget', async () => {
    const { container } = renderReview([NEW]);
    await settled(container);
    expect(textOf(card(container, 0))).toContain('Nuovo budget');
    expect(textOf(card(container, 0))).not.toContain('Annuale');
  });
});

describe('BudgetReviewAnswer — «Conferma»', () => {
  it('re-reads the document, saves it whole with the one amount changed and every setting, invalidates, records and saves the outcome', async () => {
    const { container, invalidateSpy, recordProposal } = renderReview([RAISE]);
    await settled(container);
    const readsBefore = getBudgetConfigMock.mock.calls.length;
    fireEvent.click(button(card(container, 0), 'Conferma') as HTMLButtonElement);

    await waitFor(() => expect(saveBudgetConfigMock).toHaveBeenCalledTimes(1));
    expect(getBudgetConfigMock.mock.calls.length).toBeGreaterThan(readsBefore);
    expect(getBudgetConfigMock.mock.invocationCallOrder[readsBefore]).toBeLessThan(saveBudgetConfigMock.mock.invocationCallOrder[0]);
    expect(saveBudgetConfigMock).toHaveBeenCalledWith('owner-1', [{ ...FOOD, amount: 460 }, HOME, GIFTS], {
      overallMonthlyAmount: 1500, alertsEnabled: true, alertThresholds: [80, 100], reviewedYear: 2024,
    });
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('budget:0', { status: 'written', writtenIds: ['item-food'], amount: 460 }));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.budgetConfig.byOwner('owner-1') });
    expect(patchMock).toHaveBeenCalledWith({ ownerId: 'owner-1', threadId: 'thread-1', messageId: 'msg-1', key: 'budget:0', state: { status: 'written', writtenIds: ['item-food'], amount: 460 } });
    expect(textOf(card(container, 0))).toContain('Budget portato a 460 € al mese');
  });
});

describe('BudgetReviewAnswer — «Modifica»', () => {
  it('opens a field seeded with the target, writes the typed amount, disables «Conferma» on an empty field, and «Annulla» restores the proposal', async () => {
    const user = userEvent.setup();
    const { container, recordProposal } = renderReview([RAISE]);
    await settled(container);
    await user.click(button(card(container, 0), 'Modifica') as HTMLButtonElement);
    const field = screen.getByLabelText('Nuovo importo al mese') as HTMLInputElement;
    expect(field.value).toBe('460');

    await user.clear(field);
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(true);
    expect(textOf(card(container, 0))).toContain('Scrivi un importo maggiore di zero.');

    await user.click(button(card(container, 0), 'Annulla') as HTMLButtonElement);
    expect(screen.queryByLabelText('Nuovo importo al mese')).toBeNull();
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(false);

    await user.click(button(card(container, 0), 'Modifica') as HTMLButtonElement);
    const reopened = screen.getByLabelText('Nuovo importo al mese') as HTMLInputElement;
    await user.clear(reopened);
    await user.type(reopened, '450');
    await user.click(button(card(container, 0), 'Conferma') as HTMLButtonElement);

    await waitFor(() => expect(saveBudgetConfigMock).toHaveBeenCalledTimes(1));
    expect(saveBudgetConfigMock.mock.calls[0][1]).toEqual([{ ...FOOD, amount: 450 }, HOME, GIFTS]);
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('budget:0', { status: 'written', writtenIds: ['item-food'], amount: 450 }));
  });

  it('writes the typed amount rounded to cents', async () => {
    const user = userEvent.setup();
    const { container, recordProposal } = renderReview([RAISE]);
    await settled(container);
    await user.click(button(card(container, 0), 'Modifica') as HTMLButtonElement);
    const field = screen.getByLabelText('Nuovo importo al mese') as HTMLInputElement;
    await user.clear(field);
    await user.type(field, '450,555');
    await user.click(button(card(container, 0), 'Conferma') as HTMLButtonElement);
    await waitFor(() => expect(saveBudgetConfigMock).toHaveBeenCalledTimes(1));
    expect(saveBudgetConfigMock.mock.calls[0][1][0].amount).toBe(450.56);
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('budget:0', { status: 'written', writtenIds: ['item-food'], amount: 450.56 }));
  });

  it('keeps the field and «Annulla» under a refusal the typed amount causes, and lets another amount through', async () => {
    const user = userEvent.setup();
    stored = config([FOOD, HOME, GIFTS], 1200); // 1400 € of monthly budgets over a 1200 € ceiling: a cut passes, a raise is refused
    const { container } = renderReview([CUT]);
    await settled(container);
    await user.click(button(card(container, 0), 'Modifica') as HTMLButtonElement);
    const field = screen.getByLabelText('Nuovo importo al mese') as HTMLInputElement;
    await user.clear(field);
    await user.type(field, '1100');
    expect(textOf(card(container, 0))).toContain('I budget mensili superano già il tetto del mese');
    expect(screen.getByLabelText('Nuovo importo al mese')).toBeDefined();
    expect(button(card(container, 0), 'Annulla')).toBeDefined();

    await user.clear(field);
    await user.type(field, '950');
    expect(textOf(card(container, 0))).not.toContain('superano già il tetto');
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(false);

    await user.clear(field);
    await user.type(field, '1100');
    await user.click(button(card(container, 0), 'Annulla') as HTMLButtonElement);
    expect(screen.queryByLabelText('Nuovo importo al mese')).toBeNull();
    expect(button(card(container, 0), 'Conferma')?.disabled).toBe(false);
  });
});

describe('BudgetReviewAnswer — «Ignora»', () => {
  it('records and saves «ignored» and never writes the budgets', async () => {
    const { container, recordProposal } = renderReview([RAISE]);
    await settled(container);
    fireEvent.click(button(card(container, 0), 'Ignora') as HTMLButtonElement);
    expect(recordProposal).toHaveBeenCalledWith('budget:0', { status: 'ignored' });
    expect(patchMock).toHaveBeenCalledWith(expect.objectContaining({ key: 'budget:0', state: { status: 'ignored' } }));
    expect(textOf(card(container, 0))).toContain('Proposta ignorata');
    // A save started on the click would land a few ticks later: wait for it before saying there was none.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(saveBudgetConfigMock).not.toHaveBeenCalled();
  });
});

describe('BudgetReviewAnswer — a proposal that no longer applies', () => {
  const onlyIgnore = (root: HTMLElement) => Array.from(root.querySelectorAll('button')).map((node) => node.textContent?.trim());

  it('says the budget is gone, its amount changed, the category budgeted — with «Ignora» alone', async () => {
    stored = config([HOME, GIFTS]);
    const gone = renderReview([RAISE]);
    await waitFor(() => expect(textOf(card(gone.container, 0))).toContain('Questo budget non è più nella scheda Budget: la proposta non si applica.'));
    expect(onlyIgnore(card(gone.container, 0))).toEqual(['Ignora']);
    gone.unmount();

    stored = config([{ ...FOOD, amount: 500 }, HOME, GIFTS]);
    const changed = renderReview([RAISE]);
    await waitFor(() => expect(textOf(card(changed.container, 0))).toContain("L'importo è cambiato dopo la revisione: oggi è 500 € al mese."));
    expect(onlyIgnore(card(changed.container, 0))).toEqual(['Ignora']);
    changed.unmount();

    stored = config([FOOD, HOME, GIFTS, { ...GIFTS, id: 'item-trips', categoryId: 'cat-trips', categoryName: 'Viaggi ornitorinco' }]);
    const exists = renderReview([NEW]);
    await waitFor(() => expect(textOf(card(exists.container, 0))).toContain('La categoria ha già un budget: lo trovi nella scheda Budget.'));
    expect(onlyIgnore(card(exists.container, 0))).toEqual(['Ignora']);
  });

  it('refuses a monthly raise on an allocation already over the ceiling, and lets a cut through', async () => {
    stored = config([FOOD, HOME, GIFTS], 1200);
    const { container } = renderReview([RAISE, CUT]);
    await waitFor(() => expect(textOf(card(container, 0))).toContain('I budget mensili superano già il tetto del mese'));
    expect(onlyIgnore(card(container, 0))).toEqual(['Ignora']);
    await settled(container, 1);
    expect(onlyIgnore(card(container, 1))).toEqual(['Conferma', 'Modifica', 'Ignora']);
  });

  it('writes two cards one after the other: the second save holds both changes', async () => {
    const { container } = renderReview([RAISE, CUT]);
    await settled(container, 0);
    await settled(container, 1);
    fireEvent.click(button(card(container, 0), 'Conferma') as HTMLButtonElement);
    fireEvent.click(button(card(container, 1), 'Conferma') as HTMLButtonElement);
    await waitFor(() => expect(saveBudgetConfigMock).toHaveBeenCalledTimes(2));
    expect(saveBudgetConfigMock.mock.calls[1][1]).toEqual([{ ...FOOD, amount: 460 }, { ...HOME, amount: 900 }, GIFTS]);
  });

  it('refuses at the click a configuration changed since the render, writes nothing, and lets the refusal fall on a later read', async () => {
    const { container, queryClient } = renderReview([RAISE]);
    await settled(container);
    stored = config([{ ...FOOD, amount: 500 }, HOME, GIFTS]);
    fireEvent.click(button(card(container, 0), 'Conferma') as HTMLButtonElement);
    await waitFor(() => expect(textOf(card(container, 0))).toContain('oggi è 500 € al mese'));
    expect(saveBudgetConfigMock).not.toHaveBeenCalled();

    stored = config([FOOD, HOME, GIFTS]);
    await queryClient.refetchQueries({ queryKey: queryKeys.budgetConfig.byOwner('owner-1') });
    await settled(container);
    expect(textOf(card(container, 0))).not.toContain('oggi è 500 € al mese');
  });
});

describe('BudgetReviewAnswer — where nothing can be written', () => {
  it('keeps «Conferma» disabled in the demo, says why to a screen reader, and never saves', async () => {
    demo.on = true;
    const { container, queryClient } = renderReview([RAISE]);
    // The configuration read first: only the demo may keep «Conferma» disabled then.
    await waitFor(() => expect(queryClient.getQueryData(queryKeys.budgetConfig.byOwner('owner-1'))).toBeDefined());
    const confirm = screen.getByRole('button', { name: 'Conferma — non disponibile in modalità demo' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    await tick();
    expect(saveBudgetConfigMock).not.toHaveBeenCalled();
    expect(card(container, 0)).toBeDefined();
  });

  it('offers no button on a message that never received its server id, and says so', async () => {
    const { container } = renderReview([RAISE], { messageId: 'local-1' });
    await waitFor(() => expect(getBudgetConfigMock).toHaveBeenCalled());
    expect(textOf(card(container, 0))).toContain(PROPOSAL_INTERRUPTED_LINE);
    expect(card(container, 0).querySelectorAll('button')).toHaveLength(0);
  });
});

describe('BudgetReviewAnswer — after a reload', () => {
  it('reads the amount that was written, not the target, and offers no button; an ignored card says so', async () => {
    const at = new Date();
    const { container } = renderReview([RAISE, CUT], {
      proposals: { 'budget:0': { status: 'written', writtenIds: ['item-food'], amount: 450, at }, 'budget:1': { status: 'ignored', at } },
    });
    expect(textOf(card(container, 0))).toContain('Budget portato a 450 € al mese');
    expect(card(container, 0).querySelectorAll('button')).toHaveLength(0);
    expect(textOf(card(container, 1))).toContain('Proposta ignorata');
    expect(card(container, 1).querySelectorAll('button')).toHaveLength(0);
  });
});
