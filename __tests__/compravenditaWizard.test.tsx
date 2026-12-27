/**
 * The Compravendita path's «Conferma» and its draft (components/assets/compravendita/CompravenditaWizard.tsx). The
 * steps are not atomic: a draft still on the browser while they run would offer «Conferma» again to whoever leaves
 * the path and comes back. The plan and the writes are mocked; their rules are `realEstateOperationPlan.test.ts`'s.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ execute: vi.fn(), toastError: vi.fn(), toastSuccess: vi.fn(), runChange: vi.fn(), step: 'la casa' }));
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));
vi.mock('@/lib/services/realEstateOperationService', () => ({ executeRealEstatePlan: mocks.execute }));
vi.mock('@/lib/utils/realEstateOperationPlan', async (original) => ({
  ...(await original<typeof import('@/lib/utils/realEstateOperationPlan')>()),
  buildRealEstatePlan: () => ({ steps: [{}, {}], costCenterId: null }),
}));
vi.mock('@/lib/utils/realEstateOperationNarrative', async (original) => ({
  ...(await original<typeof import('@/lib/utils/realEstateOperationNarrative')>()),
  firstScreenRefusal: () => null,
  describePlanStep: () => mocks.step,
  describeFutureRun: () => null,
  describeDone: () => 'Registrato.',
}));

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
    first.unmount();
    await act(async () => settle({ done: 2, total: 2, failedAt: null }));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Compravendita: Registrato.');
  });

  it('without a network writes nothing and keeps the answers', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open();
    fireEvent.click(confirmButton()!);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(readStoredDraft(window.localStorage, OWNER)?.screen).toBe('riepilogo');
  });
});
