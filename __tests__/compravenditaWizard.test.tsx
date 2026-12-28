/**
 * The Compravendita path's «Conferma» and its draft (components/assets/compravendita/CompravenditaWizard.tsx). The
 * steps are not atomic: a draft still on the browser while they run would offer «Conferma» again to whoever leaves
 * the path and comes back. The plan and the writes are mocked; their rules are `realEstateOperationPlan.test.ts`'s.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ execute: vi.fn(), toastError: vi.fn(), toastSuccess: vi.fn(), toastDismiss: vi.fn(), runChange: vi.fn(), step: 'la casa', read: vi.fn(), realRefusal: false }));
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess, dismiss: mocks.toastDismiss } }));
vi.mock('@/lib/services/realEstateOperationService', () => ({ executeRealEstatePlan: mocks.execute, readAssetsFromServer: mocks.read }));
vi.mock('@/lib/utils/realEstateOperationPlan', async (original) => ({
  ...(await original<typeof import('@/lib/utils/realEstateOperationPlan')>()),
  // The steps follow the accounts, so a fresh list can move them.
  buildRealEstatePlan: (_answers: unknown, context: { assets: unknown[] }) => ({ steps: context.assets.length > 1 ? [{}] : [{}, {}], costCenterId: null }),
}));
vi.mock('@/lib/utils/realEstateOperationNarrative', async (original) => {
  const actual = await original<typeof import('@/lib/utils/realEstateOperationNarrative')>();
  return {
    ...actual,
    firstScreenRefusal: (...args: Parameters<typeof actual.firstScreenRefusal>) => (mocks.realRefusal ? actual.firstScreenRefusal(...args) : null),
    describePlanStep: () => mocks.step,
    describeFutureRun: () => null,
    describeDone: () => 'Registrato.',
  };
});

import { CompravenditaWizard } from '@/components/assets/compravendita/CompravenditaWizard';
import { initialAnswers, initialDraft, readStoredDraft, writeStoredDraft, type RealEstateDraftContext } from '@/lib/utils/realEstateOperationDraft';

const OWNER = 'owner-1';
const CONTEXT: RealEstateDraftContext = {
  todayIso: '2026-12-19', familyMembers: [], splitEnabled: false, assets: [], categories: [], costCenters: [], costCentersEnabled: false, expenses: [], expensesReady: true, settings: null,
};
const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CompravenditaWizard ownerId={OWNER} context={CONTEXT} familyMembers={[]} onRunChange={mocks.runChange} />
    </QueryClientProvider>,
  );
const confirmButton = () => screen.queryByRole('button', { name: 'Conferma' });

describe('«Conferma» takes the draft off the browser before the first write', () => {
  let settle: (result: { done: number; total: number; failedAt: number | null; error?: unknown }) => void;

  beforeEach(() => {
    window.localStorage.clear();
    mocks.toastError.mockReset();
    mocks.step = 'la casa';
    mocks.realRefusal = false;
    mocks.read.mockReset().mockResolvedValue([]);
    mocks.execute.mockReset().mockImplementation(() => new Promise((resolve) => { settle = resolve; }));
    writeStoredDraft(window.localStorage, OWNER, { ...initialDraft(initialAnswers(CONTEXT)), screen: 'riepilogo' });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  // Mutation: clear the draft only when the run has ended well, as until 2026-12-19.
  it('left and opened again mid-run, the path offers no second «Conferma»; a failure is still said', async () => {
    const first = open();
    fireEvent.click(confirmButton()!);
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    first.unmount();

    open();
    expect(confirmButton()).toBeNull();
    await act(async () => settle({ done: 1, total: 2, failedAt: 1, error: new Error('x') }));
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(mocks.toastError.mock.calls[0][0]).toMatch(/^Compravendita: /);
    // The answers are not on the page this reader is on.
    expect(mocks.toastError.mock.calls[0][0]).not.toContain('Le tue risposte restano qui');
  });

  // `done: 0` is no proof that nothing was written: a step writes its row before the balance that fails.
  it.each([0, 1])('a failure after %i steps leaves no draft and no second «Conferma»', async (done) => {
    open();
    fireEvent.click(confirmButton()!);
    await waitFor(() => expect(mocks.execute).toHaveBeenCalled());
    await act(async () => settle({ done, total: 2, failedAt: done, error: new Error('x') }));
    expect(confirmButton()).toHaveProperty('disabled', true);
    expect(screen.getByText(/Le tue risposte restano qui/).textContent).not.toMatch(/riprova/i);
    expect(readStoredDraft(window.localStorage, OWNER)).toBeNull();
  });

  // Mutations: the list read from the plan of now, which the first writes have moved; the message left on the page.
  it('stopped halfway keeps the writes as they were confirmed, and hands the message to whoever leaves', async () => {
    const view = open();
    fireEvent.click(confirmButton()!);
    mocks.step = 'un’altra voce';
    await waitFor(() => expect(mocks.execute).toHaveBeenCalled());
    await act(async () => settle({ done: 1, total: 2, failedAt: 1, error: new Error('x') }));
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['1la casa', '2la casa']);
    expect(mocks.toastError).not.toHaveBeenCalled();
    view.unmount();
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(mocks.toastError.mock.calls[0][0]).toContain('Mi sono fermato al passo 2 di 2 («la casa»)');
  });

  it('says it ended well to whoever left the path', async () => {
    const first = open();
    fireEvent.click(confirmButton()!);
    await waitFor(() => expect(mocks.execute).toHaveBeenCalled());
    first.unmount();
    await act(async () => settle({ done: 2, total: 2, failedAt: null }));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Compravendita: Registrato.');
  });

  // Mutation: the run started on a path already left, while the draft offers «Conferma» to whoever comes back.
  it('left while the list is being read, writes nothing and keeps the answers', async () => {
    let answer: (assets: unknown[]) => void = () => {};
    mocks.read.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const first = open();
    fireEvent.click(confirmButton()!);
    first.unmount();
    await act(async () => answer([]));
    expect(mocks.toastError.mock.calls[0][0]).toContain('nulla è stato registrato');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(readStoredDraft(window.localStorage, OWNER)?.screen).toBe('riepilogo');
  });

  const ACCOUNT = { id: 'acc', name: 'Conto', type: 'cash', assetClass: 'cash', quantity: 1000 };
  const openOnAccount = (accountId: string) => {
    mocks.realRefusal = true;
    const context = { ...CONTEXT, assets: [ACCOUNT] } as unknown as RealEstateDraftContext;
    const answers = { ...initialAnswers(context), propertyName: 'Casa', price: 100000, depositAmount: 1000, accountId };
    writeStoredDraft(window.localStorage, OWNER, { ...initialDraft(answers), screen: 'riepilogo' });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CompravenditaWizard ownerId={OWNER} context={context} familyMembers={[]} onRunChange={mocks.runChange} />
      </QueryClientProvider>,
    );
  };

  // Mutation: «Conferma» no longer disabled by the summary's recheck.
  it('the summary holds «Conferma» on an account that is gone', () => {
    openOnAccount('gone');
    expect(screen.getByRole('button', { name: 'Conferma' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Il conto scelto non c’è più: scegline un altro.')).toBeTruthy();
  });

  // Mutation: the writes run on the list already on screen.
  it.each([
    ['the account deleted elsewhere', () => mocks.read.mockResolvedValue([])],
    ['a read that fails', () => mocks.read.mockRejectedValue(new Error('offline'))],
    ['steps that changed', () => mocks.read.mockResolvedValue([ACCOUNT, { ...ACCOUNT, id: 'other' }])],
  ])('writes nothing and keeps the answers on %s', async (_case, arrange) => {
    arrange();
    openOnAccount('acc');
    fireEvent.click(confirmButton()!);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
    expect(mocks.toastError.mock.calls[0][0]).toContain('ulla è stato scritto');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(readStoredDraft(window.localStorage, OWNER)?.screen).toBe('riepilogo');
  });

  // Mutation: the read awaited with no limit — «Registro…» for as long as the dead network lasts.
  it('a read that never answers is given up, writing nothing', async () => {
    vi.useFakeTimers();
    mocks.read.mockImplementation(() => new Promise(() => {}));
    open();
    fireEvent.click(confirmButton()!);
    await act(async () => vi.advanceTimersByTimeAsync(15_000));
    vi.useRealTimers();
    expect(confirmButton()).toHaveProperty('disabled', false);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(readStoredDraft(window.localStorage, OWNER)?.screen).toBe('riepilogo');
  });

  it('without a network writes nothing and keeps the answers', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open();
    fireEvent.click(confirmButton()!);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(readStoredDraft(window.localStorage, OWNER)?.screen).toBe('riepilogo');
  });
});
