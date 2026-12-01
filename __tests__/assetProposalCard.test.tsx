/**
 * `AssetProposalCard` (components/assistant/AssetProposalCard.tsx, 2026-12-01): an account, a
 * property, a pension fund or a loan the Assistente proposed in Registra. «Conferma» writes it in
 * the browser ONCE through `createAsset` — a property told with its mortgage, the property first
 * and then the loan linked to it — and records the outcome on the message. The write and the PATCH
 * are mocked. Invented names and round figures.
 *
 * Each block seen red with its mutation (2026-12-01): the write fired at render; the loan created
 * before the property; the property created again on «Riprova», and the duplicate check refusing the
 * property the card itself created; the comparto sentence on every kind; `error.message` printed
 * instead of the narrative.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { createAssetMock, authenticatedFetchMock, toastMock, demoModeMock } = vi.hoisted(() => ({
  createAssetMock: vi.fn(),
  authenticatedFetchMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  demoModeMock: vi.fn(() => false),
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: demoModeMock }));
vi.mock('@/lib/services/assetService', () => ({ createAsset: createAssetMock }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: authenticatedFetchMock }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { ASSET_READS_WAIT_LINE, AssetProposalCard, PENSION_FUND_COMPARTO_LINE } from '@/components/assistant/AssetProposalCard';
import { MessageIdProvider } from '@/components/assistant/MessageIdContext';
import { MessageQuestionsProvider } from '@/components/assistant/MessageQuestionsContext';
import { EMPTY_TRADE_REFS, RegisterRefsProvider } from '@/components/assistant/RegisterRefsContext';
import { queryKeys } from '@/lib/query/queryKeys';
import { ASSET_NOTE, ASSET_PROBLEM, resolveAssetProposal, type AssetProposal, type AssetProposalRefs } from '@/lib/utils/assetProposal';
import type { ExpenseProposalRefs } from '@/lib/utils/expenseProposal';
import type { Asset } from '@/types/assets';
import type { AssistantMessage, AssistantProposalState } from '@/types/assistant';

const NOW = new Date();

const asset = (fields: Partial<Asset>) => ({ userId: 'owner-1', currentPrice: 1, currency: 'EUR', ticker: '', ...fields }) as Asset;
const CONTO_ALFA = asset({ id: 'c-alfa', name: 'Conto Alfa', type: 'cash', assetClass: 'cash', quantity: 1000 });
const CASA_BETA_CREATED = asset({ id: 'r-new', name: 'Casa Beta', type: 'realestate', assetClass: 'realestate', quantity: 200000 });

const ASSET_REFS: AssetProposalRefs = { assets: [CONTO_ALFA], members: [{ id: 'm-a', name: 'Persona A' }, { id: 'm-b', name: 'Persona B' }] };
const EXPENSE_REFS: ExpenseProposalRefs = {
  categories: [], cashAssets: [CONTO_ALFA], properties: [], costCenters: [], members: [],
  defaults: { debitId: null, creditId: null }, loans: [], feeCategory: null,
  settings: { costCentersEnabled: false, expenseSplitEnabled: false },
};

const account = (overrides: Partial<AssetProposal> = {}): AssetProposal => ({ kind: 'cash', name: 'Conto Gamma', amount: 2500, reason: 'Un conto nuovo.', ...overrides });
const houseWithMortgage = (): AssetProposal => ({
  kind: 'realestate', name: 'Casa Beta', amount: 200000, isPrimaryResidence: true,
  mortgage: { name: 'Mutuo Casa Beta', residualDebt: 120000, ratePct: 3 }, reason: 'La casa e il suo mutuo.',
});
const pensionFund = (): AssetProposal => ({ kind: 'pensionFund', name: 'Fondo Alfa', amount: 5000, provider: 'Fondo Uno', memberId: 'm-a', reason: 'Il fondo.' });

interface HostOptions {
  proposals?: Record<string, AssistantProposalState>;
  readsLoading?: boolean;
}

function renderCard(p: AssetProposal, options: HostOptions = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const recordProposal = vi.fn();
  let refs: AssetProposalRefs = ASSET_REFS;
  let message: AssistantMessage = {
    id: 'msg-1', threadId: 'thread-1', userId: 'owner-1', role: 'assistant', content: '', createdAt: NOW, mode: 'register',
    ...(options.proposals ? { proposals: options.proposals } : {}),
  };
  const tree = (): ReactNode => (
    <QueryClientProvider client={queryClient}>
      <RegisterRefsProvider refs={EXPENSE_REFS} trade={EMPTY_TRADE_REFS} asset={refs} readFailed={false} readsLoading={options.readsLoading} submitAnswer={async () => {}}>
        <MessageIdProvider message={message} mode="register" recordProposal={recordProposal}>
          <MessageQuestionsProvider blocks={[]} answerable>
            <AssetProposalCard proposal={p} index={0} />
          </MessageQuestionsProvider>
        </MessageIdProvider>
      </RegisterRefsProvider>
    </QueryClientProvider>
  );
  const view = render(tree());
  recordProposal.mockImplementation((key: string, state: Omit<AssistantProposalState, 'at'>) => {
    message = { ...message, proposals: { ...message.proposals, [key]: { ...state, at: new Date() } } };
    view.rerender(tree());
  });
  /** The page's reads answer again (the assets refetched after a write). */
  const setRefs = (next: AssetProposalRefs) => {
    refs = next;
    view.rerender(tree());
  };
  return { ...view, recordProposal, invalidate, setRefs };
}

const text = (container: HTMLElement) => (container.textContent ?? '').replace(/\s/g, ' ');
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const patchCalls = () => authenticatedFetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH');

beforeEach(() => {
  vi.clearAllMocks();
  demoModeMock.mockReturnValue(false);
  authenticatedFetchMock.mockResolvedValue({ ok: true });
  createAssetMock.mockResolvedValue('a-new');
});

describe('AssetProposalCard — an account', () => {
  it('prints its lines and creates ONE asset at «Conferma», never at render', async () => {
    const { container, recordProposal, invalidate } = renderCard(account({ memberId: 'm-b' }));
    const shown = text(container);
    expect(shown).toContain('Conto · Conto Gamma');
    expect(shown).toContain('Saldo 2.500,00 €');
    expect(shown).toContain('Intestato a Persona B');
    expect(shown).toContain('Un conto nuovo.');
    expect(container.querySelector('[data-proposal="asset:0"]')).not.toBeNull();
    expect(createAssetMock).not.toHaveBeenCalled();

    await userEvent.click(button('Conferma'));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('asset:0', { status: 'written', writtenIds: ['a-new'] }));
    expect(createAssetMock).toHaveBeenCalledTimes(1);
    expect(createAssetMock).toHaveBeenCalledWith('owner-1', resolveAssetProposal(account({ memberId: 'm-b' }), ASSET_REFS).create);
    expect(toastMock.success).toHaveBeenCalledWith('Conto creato');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.assets.all('owner-1') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.overview('owner-1') });
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(text(container)).toContain('creato');
    expect(screen.getByRole('link', { name: 'apri in Patrimonio' }).getAttribute('href')).toBe('/dashboard/assets');
  });

  it('waits for the page\'s reads: «Conferma» off under the wait line', () => {
    renderCard(account(), { readsLoading: true });
    expect(button('Conferma').disabled).toBe(true);
    expect(screen.getByText(ASSET_READS_WAIT_LINE)).not.toBeNull();
  });
});

describe('AssetProposalCard — a property with its mortgage', () => {
  it('creates the property first, then the loan linked to its new id, and saves both ids', async () => {
    createAssetMock.mockResolvedValueOnce('r-new').mockResolvedValueOnce('l-new');
    const { container, recordProposal } = renderCard(houseWithMortgage());
    const shown = text(container);
    expect(shown).toContain('Immobile · Casa Beta');
    expect(shown).toContain('Valore stimato 200.000,00 €');
    expect(shown).toContain('Abitazione principale');
    expect(shown).toContain('Mutuo «Mutuo Casa Beta» · debito residuo 120.000,00 € · TAN 3,00%');

    await userEvent.click(button('Conferma'));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('asset:0', { status: 'written', writtenIds: ['r-new', 'l-new'] }));
    expect(createAssetMock).toHaveBeenCalledTimes(2);
    expect(createAssetMock.mock.calls[0][1]).toMatchObject({ type: 'realestate', name: 'Casa Beta', allocationRole: 'excluded' });
    expect(createAssetMock.mock.calls[1][1]).toMatchObject({ type: 'loan', name: 'Mutuo Casa Beta', financedAssetId: 'r-new', assetClass: 'realestate', quantity: 120000 });
    expect(toastMock.success).toHaveBeenCalledWith('Immobile e mutuo creati');
  });

  it('on a failed loan says the property was created, offers «Riprova», and the retry creates the loan alone', async () => {
    createAssetMock.mockResolvedValueOnce('r-new').mockRejectedValueOnce(new Error('Failed to create asset for user owner-1'));
    const { container, recordProposal, invalidate, setRefs } = renderCard(houseWithMortgage());

    await userEvent.click(button('Conferma'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/^Immobile creato, ma il mutuo non è stato creato: /);
    expect(alert.textContent).not.toContain('owner-1');
    expect(button('Riprova').disabled).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.assets.all('owner-1') });

    // The assets are read again: the property is there now, with no loan on it.
    setRefs({ ...ASSET_REFS, assets: [CONTO_ALFA, CASA_BETA_CREATED] });
    expect(button('Riprova').disabled).toBe(false);
    expect(text(container)).toContain(ASSET_NOTE.propertyExists('Casa Beta'));
    expect(text(container)).not.toContain(ASSET_PROBLEM.duplicate('Immobile', 'Casa Beta'));

    createAssetMock.mockResolvedValueOnce('l-new');
    await userEvent.click(button('Riprova'));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('asset:0', { status: 'written', writtenIds: ['r-new', 'l-new'] }));
    // The property once, the loan twice (the failed attempt and the retry).
    expect(createAssetMock.mock.calls.filter(([, data]) => data.type === 'realestate')).toHaveLength(1);
    expect(createAssetMock.mock.calls[2][1]).toMatchObject({ type: 'loan', financedAssetId: 'r-new' });
  });

  it('after a reload with the property already there, «Conferma» creates only the mortgage', async () => {
    createAssetMock.mockResolvedValueOnce('l-new');
    const { recordProposal, setRefs } = renderCard(houseWithMortgage());
    setRefs({ ...ASSET_REFS, assets: [CONTO_ALFA, CASA_BETA_CREATED] });
    await userEvent.click(button('Conferma'));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('asset:0', { status: 'written', writtenIds: ['l-new'] }));
    expect(createAssetMock).toHaveBeenCalledTimes(1);
    expect(createAssetMock.mock.calls[0][1]).toMatchObject({ type: 'loan', financedAssetId: 'r-new' });
    expect(toastMock.success).toHaveBeenCalledWith('Mutuo creato');
  });
});

describe('AssetProposalCard — the written card and the duplicate', () => {
  it('a written pension fund says the comparto is still to be set, and links Patrimonio', () => {
    const { container } = renderCard(pensionFund(), { proposals: { 'asset:0': { status: 'written', writtenIds: ['p-1'], at: NOW } } });
    const shown = text(container);
    expect(shown).toContain('Fondo pensione · Fondo Alfa');
    expect(shown).toContain('Fondo Uno');
    expect(shown).toContain('Di Persona A');
    expect(shown).toContain(PENSION_FUND_COMPARTO_LINE);
    expect(screen.getByRole('link', { name: 'apri in Patrimonio' })).not.toBeNull();
  });

  it('a written account does not say it', () => {
    const { container } = renderCard(account(), { proposals: { 'asset:0': { status: 'written', writtenIds: ['a-1'], at: NOW } } });
    expect(text(container)).not.toContain(PENSION_FUND_COMPARTO_LINE);
  });

  it('a duplicate name closes «Conferma» and says why', () => {
    renderCard(account({ name: 'conto alfa' }));
    expect(button('Conferma').disabled).toBe(true);
    expect(screen.getByText(ASSET_PROBLEM.duplicate('Conto', 'conto alfa'))).not.toBeNull();
  });

  // Collaudo 2026-12-01, phase E: the two lines contradicted each other.
  it('a loan naming a property that is not there says only that, never «Prestito personale»', () => {
    const { container } = renderCard({ kind: 'loan', name: 'Prestito Fantasma', amount: 1000, financedPropertyId: 'nessun-immobile', reason: 'Nuovo.' });
    expect(button('Conferma').disabled).toBe(true);
    expect(screen.getByText(ASSET_PROBLEM.unknownProperty)).not.toBeNull();
    expect(text(container)).not.toContain('Prestito personale');
  });
});

describe('AssetProposalCard — the first create failing', () => {
  it('prints the narrative of the error, never its English text, and keeps «Conferma»', async () => {
    createAssetMock.mockRejectedValueOnce(new Error('Failed to create asset for user owner-1'));
    const { recordProposal } = renderCard(account());
    await userEvent.click(button('Conferma'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).not.toContain('Failed to create asset');
    expect(alert.textContent).not.toContain('Immobile creato');
    expect(alert.textContent?.length).toBeGreaterThan(0);
    expect(button('Conferma').disabled).toBe(false);
    expect(recordProposal).not.toHaveBeenCalled();
  });
});
