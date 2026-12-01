/**
 * `TradeProposalCard` (components/assistant/TradeProposalCard.tsx, 2026-11-30): a purchase or a sale the
 * Assistente proposed in Registra. «Conferma» writes it in the browser ONCE — the instrument first
 * when it is new, then the trade — and records the outcome on the message; a bond goes through the
 * app's two forms, prefilled. The writes, the quote, the rate and the two forms are mocked: no test
 * reaches Yahoo or Frankfurter. Invented instruments and round figures.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const {
  createAssetMock, createAssetTransactionMock, authenticatedFetchMock, toastMock, demoModeMock, fx, net, fxCurrencies,
  transactionDialogProps, assetDialogProps,
} = vi.hoisted(() => ({
  createAssetMock: vi.fn(),
  createAssetTransactionMock: vi.fn(),
  authenticatedFetchMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  demoModeMock: vi.fn(() => false),
  fx: { data: undefined as { rate: number; isLatest: boolean } | undefined, isLoading: false },
  // The currencies the card asked a rate for.
  fxCurrencies: [] as (string | undefined)[],
  // The quote service's answer: a body, a refusal, or a request that never answers.
  net: { quote: { ok: true, body: {} as Record<string, unknown> } as { ok: boolean; body: Record<string, unknown> } | 'never' },
  transactionDialogProps: vi.fn(),
  assetDialogProps: vi.fn(),
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: demoModeMock }));
vi.mock('@/lib/services/assetService', () => ({ createAsset: createAssetMock }));
vi.mock('@/lib/services/assetTransactionService', () => ({ createAssetTransaction: createAssetTransactionMock }));
vi.mock('@/lib/hooks/useFxRate', () => ({
  useFxRate: (currency: string | undefined) => {
    fxCurrencies.push(currency);
    return currency && currency !== 'EUR' ? fx : { data: undefined, isLoading: false };
  },
}));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: authenticatedFetchMock }));
vi.mock('sonner', () => ({ toast: toastMock }));
// The two forms have their own suites: here they are the props the card hands them.
vi.mock('@/components/assets/TransactionDialog', () => ({
  TransactionDialog: (props: { onCreated?: (result: { transactionId: string }) => void; onClose: () => void; asset: { id: string } }) => {
    transactionDialogProps(props);
    return (
      <div role="dialog" aria-label="Modulo operazione">
        <button type="button" onClick={() => props.onCreated?.({ transactionId: 'tx-form' })}>Salva nel modulo</button>
        <button type="button" onClick={props.onClose}>Chiudi modulo</button>
      </div>
    );
  },
}));
vi.mock('@/components/assets/AssetDialog', () => ({
  AssetDialog: (props: { onClose: () => void; onRegisterTrade?: (asset: unknown) => void }) => {
    assetDialogProps(props);
    return (
      <div role="dialog" aria-label="Modulo strumento">
        <button
          type="button"
          onClick={() => {
            // The asset form's own order: it closes, then hands the created bond over.
            props.onClose();
            props.onRegisterTrade?.(NEW_BOND_CREATED);
          }}
        >
          Crea obbligazione
        </button>
        <button type="button" onClick={props.onClose}>Chiudi senza acquisto</button>
      </div>
    );
  },
}));

import { TradeProposalCard } from '@/components/assistant/TradeProposalCard';
import { MessageIdProvider } from '@/components/assistant/MessageIdContext';
import { MessageQuestionsProvider } from '@/components/assistant/MessageQuestionsContext';
import { EMPTY_ASSET_REFS, RegisterRefsProvider } from '@/components/assistant/RegisterRefsContext';
import { queryKeys } from '@/lib/query/queryKeys';
import { describeAnnouncedDividendsOutcome } from '@/lib/utils/announcedDividendsOutcome';
import type { ExpenseProposalRefs } from '@/lib/utils/expenseProposal';
import type { TradeProposal, TradeProposalRefs } from '@/lib/utils/tradeProposal';
import type { Asset } from '@/types/assets';
import type { AssistantMessage, AssistantProposalState } from '@/types/assistant';

const NOW = new Date();
const DAY = '2026-11-16';

const asset = (fields: Partial<Asset>) => ({ userId: 'owner-1', currentPrice: 1, ...fields }) as Asset;
const ALFA = asset({ id: 'a-alfa', name: 'Azione Alfa', ticker: 'ALFA.MI', type: 'stock', assetClass: 'equity', currency: 'EUR', quantity: 10 });
const GAMMA = asset({ id: 'a-gamma', name: 'Azione Gamma', ticker: 'GAMMA', type: 'stock', assetClass: 'equity', currency: 'USD', quantity: 5 });
const BTP = asset({ id: 'a-btp', name: 'BTP Prova 2032', ticker: 'IT0005500001.MI', isin: 'IT0005500001', type: 'bond', assetClass: 'bonds', currency: 'EUR', quantity: 5000 });
const ACCOUNT = asset({ id: 'acc-main', name: 'Conto principale', type: 'cash', assetClass: 'cash', currency: 'EUR', quantity: 1000 });
const NEW_BOND_CREATED = asset({ id: 'a-bond-new', name: 'BTP Nuovo 2035', ticker: 'IT0005600002.MI', type: 'bond', assetClass: 'bonds', currency: 'EUR', quantity: 0 });
const DELTA_CREATED = asset({ id: 'a-new', name: 'Azione Delta', ticker: 'DELTA.MI', type: 'stock', assetClass: 'equity', currency: 'EUR', quantity: 0 });

const TRADE_REFS: TradeProposalRefs = { instruments: [ALFA, GAMMA, BTP], cashAssets: [ACCOUNT], ledgerReady: true };
const EXPENSE_REFS: ExpenseProposalRefs = {
  categories: [], cashAssets: [ACCOUNT], properties: [], costCenters: [], members: [],
  defaults: { debitId: null, creditId: null }, loans: [], feeCategory: null,
  settings: { costCentersEnabled: false, expenseSplitEnabled: false },
};

const buyAlfa = (overrides: Partial<TradeProposal> = {}): TradeProposal => ({
  kind: 'buy', assetId: 'a-alfa', dateIso: DAY, quantity: 4, pricePerUnit: 50, fees: 2, accountId: 'acc-main',
  reason: 'Azione Alfa è nel blocco.', ...overrides,
});
const buyDelta = (overrides: Partial<TradeProposal> = {}): TradeProposal => ({
  kind: 'buy', newInstrument: { type: 'stock', ticker: 'DELTA.MI', name: 'Azione Delta', currency: 'EUR' }, dateIso: DAY,
  quantity: 3, pricePerUnit: 20, accountId: 'acc-main', reason: 'Azione Delta non è nel blocco.', ...overrides,
});

interface HostOptions {
  proposals?: Record<string, AssistantProposalState>;
  trade?: Partial<TradeProposalRefs>;
  readsLoading?: boolean;
}

function renderCard(p: TradeProposal, options: HostOptions = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const recordProposal = vi.fn();
  let trade: TradeProposalRefs = { ...TRADE_REFS, ...options.trade };
  let message: AssistantMessage = {
    id: 'msg-1', threadId: 'thread-1', userId: 'owner-1', role: 'assistant', content: '', createdAt: NOW, mode: 'register',
    ...(options.proposals ? { proposals: options.proposals } : {}),
  };
  const tree = (): ReactNode => (
    <QueryClientProvider client={queryClient}>
      <RegisterRefsProvider refs={EXPENSE_REFS} trade={trade} asset={EMPTY_ASSET_REFS} readFailed={false} readsLoading={options.readsLoading} submitAnswer={async () => {}}>
        <MessageIdProvider message={message} mode="register" recordProposal={recordProposal}>
          <MessageQuestionsProvider blocks={[]} answerable>
            <TradeProposalCard proposal={p} index={0} />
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
  const setTrade = (next: Partial<TradeProposalRefs>) => {
    trade = { ...trade, ...next };
    view.rerender(tree());
  };
  return { ...view, recordProposal, invalidate, setTrade };
}

const text = (container: HTMLElement) => (container.textContent ?? '').replace(/\s/g, ' ');
const confirmButton = (name: RegExp | string = 'Conferma') => screen.getByRole('button', { name }) as HTMLButtonElement;
const quoteCalls = () => authenticatedFetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/prices/quote'));
const patchCalls = () => authenticatedFetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH');

beforeEach(() => {
  vi.clearAllMocks();
  demoModeMock.mockReturnValue(false);
  fx.data = undefined;
  fx.isLoading = false;
  fxCurrencies.length = 0;
  net.quote = { ok: true, body: { price: 21, currency: 'EUR' } };
  authenticatedFetchMock.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/prices/quote')) {
      const quote = net.quote;
      if (quote === 'never') return new Promise(() => {});
      return { ok: quote.ok, json: async () => quote.body };
    }
    return { ok: true };
  });
  createAssetMock.mockResolvedValue('a-new');
  createAssetTransactionMock.mockResolvedValue({ transactionId: 'tx-1', derived: { quantity: 14 }, feeRow: 'written', priceEur: 50, feesEur: 2 });
});

describe('TradeProposalCard — a held instrument (D1)', () => {
  it('prints the trade and posts ONE trade at «Conferma», never at render', async () => {
    createAssetTransactionMock.mockResolvedValueOnce({
      transactionId: 'tx-1', derived: { quantity: 14 }, feeRow: 'written', priceEur: 50, feesEur: 2,
      announcedDividends: { updated: 1, deleted: 0 },
    });
    const { container, recordProposal, invalidate } = renderCard(buyAlfa());
    const shown = text(container);
    expect(shown).toContain('Acquisto · Azione Alfa ALFA.MI');
    expect(shown).toContain('4 × 50 EUR');
    expect(shown).toContain('Commissione 2,00 EUR');
    expect(shown).toContain('Totale 202,00 EUR');
    expect(shown).toContain('«Conto principale»');
    expect(shown).not.toContain('Nuovo strumento');
    expect(container.querySelector('[data-proposal="trade:0"]')).not.toBeNull();
    expect(createAssetTransactionMock).not.toHaveBeenCalled();

    await userEvent.click(confirmButton());
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('trade:0', { status: 'written', writtenIds: ['tx-1'] }));
    expect(createAssetTransactionMock).toHaveBeenCalledTimes(1);
    expect(createAssetTransactionMock).toHaveBeenCalledWith('owner-1', expect.objectContaining({
      assetId: 'a-alfa', type: 'buy', quantity: 4, pricePerUnit: 50, fees: 2, linkedCashAssetId: 'acc-main',
    }));
    expect(createAssetMock).not.toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith('Operazione registrata');
    expect(toastMock.info).toHaveBeenCalledWith(describeAnnouncedDividendsOutcome({ updated: 1, deleted: 0 }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.assetTransactions.all('owner-1') });
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(JSON.parse(String((patchCalls()[0][1] as RequestInit).body))).toMatchObject({ key: 'trade:0', status: 'written', writtenIds: ['tx-1'] });
    expect(await screen.findByText('registrata')).not.toBeNull();
  });
});

describe('TradeProposalCard — a new instrument (D2)', () => {
  it('creates the instrument empty, then the trade on its id, and names both', async () => {
    const { container, recordProposal } = renderCard(buyDelta());
    await waitFor(() => expect(confirmButton().disabled).toBe(false));
    expect(text(container)).toContain('Nuovo strumento · Azione');
    await userEvent.click(confirmButton());
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('trade:0', { status: 'written', writtenIds: ['tx-1', 'a-new'] }));
    expect(createAssetMock).toHaveBeenCalledTimes(1);
    expect(createAssetMock.mock.calls[0][1]).toMatchObject({ ticker: 'DELTA.MI', quantity: 0, createdEmpty: true, currency: 'EUR' });
    expect(createAssetTransactionMock).toHaveBeenCalledTimes(1);
    expect(createAssetTransactionMock.mock.calls[0][1]).toMatchObject({ assetId: 'a-new', quantity: 3, pricePerUnit: 20 });
    expect(createAssetMock.mock.invocationCallOrder[0]).toBeLessThan(createAssetTransactionMock.mock.invocationCallOrder[0]);
    expect(toastMock.success).toHaveBeenCalledWith('Strumento creato e acquisto registrato');
  });
});

describe('TradeProposalCard — the waits (D3)', () => {
  const warningLine = (container: HTMLElement) => container.querySelector('.text-warning-foreground');

  it('waits for the quote: «Conferma» off, the wait line, no red line', async () => {
    net.quote = 'never';
    const { container } = renderCard(buyDelta());
    await waitFor(() => expect(quoteCalls()).toHaveLength(1));
    expect(confirmButton().disabled).toBe(true);
    expect(screen.getByText('Controllo il ticker…')).not.toBeNull();
    expect(warningLine(container)).toBeNull();
  });

  it('a currency outside the list: the refusal alone, no price field, no rate (collaudo 2026-12-01)', async () => {
    fx.data = { rate: 0.9, isLatest: false };
    net.quote = { ok: true, body: { price: 300, currency: 'ZAR' } };
    const { container } = renderCard(buyDelta());
    expect(await screen.findByText(/Uno strumento in ZAR non si crea dalla chat/)).not.toBeNull();
    expect(screen.queryByLabelText(/Prezzo per unità/)).toBeNull();
    expect(text(container)).not.toContain('EUR/ZAR');
    expect(text(container)).not.toContain('≈');
    expect(text(container)).not.toContain('Cambio non disponibile');
    expect(confirmButton().disabled).toBe(true);
    expect(fxCurrencies).not.toContain('ZAR');
  });

  it('says a ticker with no quote and keeps «Conferma» off', async () => {
    net.quote = { ok: false, body: {} };
    renderCard(buyDelta());
    expect(await screen.findByText('Il ticker non ha una quotazione: controlla il simbolo')).not.toBeNull();
    expect(confirmButton().disabled).toBe(true);
  });

  it('waits for the ledger’s meta with no red line, and checks no ticker (collaudo 2026-12-01)', () => {
    const { container } = renderCard(buyAlfa(), { trade: { ledgerReady: null } });
    expect(confirmButton().disabled).toBe(true);
    expect(screen.getByText('Leggo strumenti e conti…')).not.toBeNull();
    expect(screen.queryByText('Controllo il ticker…')).toBeNull();
    expect(warningLine(container)).toBeNull();
  });

  it('while the page reads: no account said, no name to dangle (collaudo 2026-12-01)', () => {
    const { container } = renderCard(buyAlfa(), { readsLoading: true, trade: { instruments: [], cashAssets: [] } });
    const shown = text(container);
    expect(shown).not.toContain('nessun conto');
    expect(shown).not.toContain('conto non trovato');
    expect(shown).not.toContain('Acquisto ·');
    // A held bond not read yet would print as a share, with a total.
    expect(shown).not.toContain('Totale');
    expect(screen.getByText('Leggo strumenti e conti…')).not.toBeNull();
  });

  it('a named account the reads do not hold is not found, never «nessun conto» (collaudo 2026-12-01)', () => {
    const { container } = renderCard(buyAlfa({ accountId: 'acc-gone' }));
    expect(text(container)).toContain('conto non trovato');
    expect(text(container)).not.toContain('nessun conto');
  });

  it('asks nothing in the demo', async () => {
    demoModeMock.mockReturnValue(true);
    renderCard(buyDelta());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(quoteCalls()).toHaveLength(0);
    expect(confirmButton(/Conferma/).disabled).toBe(true);
  });
});

describe('TradeProposalCard — another currency (D4)', () => {
  const buyGamma = (overrides: Partial<TradeProposal> = {}) => buyAlfa({ assetId: 'a-gamma', quantity: 2, pricePerUnit: 100, fees: undefined, ...overrides });

  it('shows the rate of the day and the euro it makes', () => {
    fx.data = { rate: 0.9, isLatest: false };
    const { container } = renderCard(buyGamma());
    // 2 × 100 USD × 0,9 = 180 €; EUR/USD = 1 / 0,9.
    expect(text(container)).toContain('EUR/USD 1,1111 · BCE del 16/11/2026 · ≈ 180,00 €');
    expect(confirmButton().disabled).toBe(false);
  });

  it('reads the rate while it loads', () => {
    fx.isLoading = true;
    renderCard(buyGamma());
    expect(screen.getByText('Leggo il cambio…')).not.toBeNull();
  });

  it('lets a trade with no rate through: the server computes the total', () => {
    renderCard(buyGamma());
    expect(screen.getByText('Cambio non disponibile: il totale si calcola al salvataggio.')).not.toBeNull();
    expect(confirmButton().disabled).toBe(false);
  });

  it('blocks a euro total far from the day’s rate, with its sentence', () => {
    fx.data = { rate: 0.9, isLatest: false };
    renderCard(buyGamma({ settledTotalEur: 300 }));
    expect(screen.getByText(/Il totale in euro non torna con il cambio del giorno \(EUR\/USD 1,1111\)/)).not.toBeNull();
    expect(confirmButton().disabled).toBe(true);
  });
});

describe('TradeProposalCard — a purchase that fails after the create (D5)', () => {
  it('keeps the instrument, says so, and retries the trade alone', async () => {
    createAssetTransactionMock.mockRejectedValueOnce(new Error('rete'));
    const { container, recordProposal, invalidate, setTrade } = renderCard(buyDelta());
    await waitFor(() => expect(confirmButton().disabled).toBe(false));
    await userEvent.click(confirmButton());
    expect(await screen.findByRole('alert')).not.toBeNull();
    expect(screen.getByRole('alert').textContent).toMatch(/^Strumento creato, ma l'acquisto non è stato registrato: /);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.assets.all('owner-1') });
    // The assets answer again, the created instrument among them: the same card, no duplicate note.
    setTrade({ instruments: [...TRADE_REFS.instruments, DELTA_CREATED] });
    expect(text(container)).toContain('Nuovo strumento · Azione');
    expect(text(container)).not.toContain('Hai già');
    const retry = confirmButton('Riprova');
    expect(retry.disabled).toBe(false);

    createAssetTransactionMock.mockResolvedValueOnce({ transactionId: 'tx-2', derived: { quantity: 3 }, feeRow: 'written', priceEur: 20, feesEur: 0 });
    await userEvent.click(retry);
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('trade:0', { status: 'written', writtenIds: ['tx-2', 'a-new'] }));
    expect(createAssetMock).toHaveBeenCalledTimes(1);
    expect(createAssetTransactionMock.mock.calls[1][1]).toMatchObject({ assetId: 'a-new' });
    expect(toastMock.success).toHaveBeenCalledWith('Strumento creato e acquisto registrato');
  });
});

describe('TradeProposalCard — a bond, through the forms (D6, D6b)', () => {
  const buyBtp = (overrides: Partial<TradeProposal> = {}): TradeProposal => ({
    kind: 'buy', assetId: 'a-btp', dateIso: DAY, quantity: 5000, pricePerUnit: 99.5, fees: 3, accountId: 'acc-main',
    reason: 'Il BTP è nel blocco.', ...overrides,
  });
  const newBond = (): TradeProposal => ({
    kind: 'buy', newInstrument: { type: 'bond', ticker: 'IT0005600002.MI', name: 'BTP Nuovo 2035', currency: 'EUR', isin: 'IT0005600002' },
    dateIso: DAY, quantity: 2000, pricePerUnit: 101, accountId: 'acc-main', reason: 'Un BTP nuovo.',
  });

  it('prints the nominal and the quote, no total, and completes in the trade form', async () => {
    const { container, recordProposal } = renderCard(buyBtp());
    expect(text(container)).toContain('Nominale 5.000 € · quotazione 99,5');
    expect(text(container)).not.toContain('Totale');
    expect(text(container)).toContain("Un'obbligazione si completa nel modulo: il prezzo è la quotazione");
    expect(screen.queryByRole('button', { name: 'Conferma' })).toBeNull();
    const button = confirmButton('Completa nel modulo');
    await userEvent.click(button);
    await screen.findByRole('dialog', { name: 'Modulo operazione' });
    const props = transactionDialogProps.mock.calls.at(-1)![0];
    expect(props.asset.id).toBe('a-btp');
    expect(props.prefill).toMatchObject({ type: 'buy', quantity: 5000, pricePerUnit: 99.5, fees: 3, linkedCashAssetId: 'acc-main' });
    expect(props.prefill.date.toISOString().slice(0, 10)).toBe(DAY);
    expect(props.returnFocusTo.current).toBe(button);
    expect(createAssetTransactionMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Salva nel modulo' }));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('trade:0', { status: 'written', writtenIds: ['tx-form'] }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('registrata')).not.toBeNull();
  });

  it('closes the form without a purchase: the card stays open', async () => {
    const { recordProposal } = renderCard(buyBtp());
    await userEvent.click(confirmButton('Completa nel modulo'));
    await userEvent.click(await screen.findByRole('button', { name: 'Chiudi modulo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(confirmButton('Completa nel modulo').disabled).toBe(false);
    expect(recordProposal).not.toHaveBeenCalled();
  });

  it('a new bond: the asset form opens prefilled, then the trade form on the created bond', async () => {
    const { recordProposal } = renderCard(newBond());
    await userEvent.click(confirmButton('Completa nel modulo'));
    await screen.findByRole('dialog', { name: 'Modulo strumento' });
    const assetProps = assetDialogProps.mock.calls.at(-1)![0];
    expect(assetProps.initialType).toBe('bond');
    expect(assetProps.createPrefill).toEqual({ name: 'BTP Nuovo 2035', ticker: 'IT0005600002.MI', isin: 'IT0005600002', currency: 'EUR' });
    expect(quoteCalls()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Crea obbligazione' }));
    await screen.findByRole('dialog', { name: 'Modulo operazione' });
    expect(recordProposal).not.toHaveBeenCalled();
    const tradeProps = transactionDialogProps.mock.calls.at(-1)![0];
    expect(tradeProps.asset.id).toBe('a-bond-new');
    expect(tradeProps.prefill).toMatchObject({ type: 'buy', quantity: 2000, pricePerUnit: 101, linkedCashAssetId: 'acc-main' });
    await userEvent.click(screen.getByRole('button', { name: 'Salva nel modulo' }));
    await waitFor(() => expect(recordProposal).toHaveBeenCalledWith('trade:0', { status: 'written', writtenIds: ['tx-form', 'a-bond-new'] }));
  });

  it('a new bond: the asset form closed without a purchase leaves the card open', async () => {
    const { recordProposal } = renderCard(newBond());
    await userEvent.click(confirmButton('Completa nel modulo'));
    await userEvent.click(await screen.findByRole('button', { name: 'Chiudi senza acquisto' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(confirmButton('Completa nel modulo').disabled).toBe(false);
    expect(recordProposal).not.toHaveBeenCalled();
  });
});

describe('TradeProposalCard — a saved outcome (D7)', () => {
  it('a written card shows its line and the link, no buttons', () => {
    renderCard(buyAlfa(), { proposals: { 'trade:0': { status: 'written', writtenIds: ['tx-1'], at: NOW } } });
    expect(screen.getByText('registrata')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'apri in Patrimonio' }).getAttribute('href')).toBe('/dashboard/assets');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('an ignored card likewise', () => {
    renderCard(buyAlfa(), { proposals: { 'trade:0': { status: 'ignored', at: NOW } } });
    expect(screen.getByText('ignorata')).not.toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('TradeProposalCard — a price said in another currency (D9)', () => {
  it('asks the price in the instrument’s currency and posts the typed one', async () => {
    fx.data = { rate: 0.9, isLatest: false };
    renderCard(buyAlfa({ assetId: 'a-gamma', quantity: 2, pricePerUnit: 180, priceCurrency: 'EUR', fees: undefined }));
    expect(screen.getByText('Lo strumento è quotato in USD: il prezzo che hai scritto è in EUR. Correggi il prezzo.')).not.toBeNull();
    const field = screen.getByLabelText('Prezzo per unità in USD') as HTMLInputElement;
    expect(field.value).toBe('');
    expect(confirmButton().disabled).toBe(true);
    fireEvent.change(field, { target: { value: '195' } });
    expect(confirmButton().disabled).toBe(false);
    fireEvent.change(field, { target: { value: '' } });
    expect(confirmButton().disabled).toBe(true);
    fireEvent.change(field, { target: { value: '195' } });
    await userEvent.click(confirmButton());
    await waitFor(() => expect(createAssetTransactionMock).toHaveBeenCalledTimes(1));
    expect(createAssetTransactionMock.mock.calls[0][1]).toMatchObject({ assetId: 'a-gamma', pricePerUnit: 195 });
  });
});
