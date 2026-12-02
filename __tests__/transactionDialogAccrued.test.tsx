/**
 * TransactionDialog — a bond's accrued interest (2026-12-01): the field under the fee for a bond in
 * euro, on a buy and a sale, never on an adjustment, a baseline or a share; on create the proposal
 * fills it until the owner types in it, on edit it shows what the trade stores; a trade dated in a
 * past month says which month's Cashflow and Dividendi change; an emptied stored value is sent as
 * null; switching buy ↔ sell starts the proposal again (a typed value empties); the form opens on the Italian day. An invented «BTP Alfa 4%», semi-annual, on round dates.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';

const { createMock, updateMock, toastMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  updateMock: vi.fn(),
  toastMock: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [] }) }));
vi.mock('@/lib/hooks/useSettings', () => ({
  useSettings: () => ({ data: { transferFeeCategoryId: 'cat-fee' }, isLoading: false }),
}));
vi.mock('@/lib/hooks/useExpenses', () => ({
  useExpenseCategories: () => ({
    data: [{ id: 'cat-fee', name: 'Commissioni', type: 'variable', subCategories: [] }],
    isLoading: false,
  }),
}));
vi.mock('@/lib/hooks/useFxRate', () => ({ useFxRate: () => ({ data: undefined, isLoading: false }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({
  useAssetTransactions: () => ({ data: [] }),
  useCreateAssetTransaction: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateAssetTransaction: () => ({ mutateAsync: updateMock, isPending: false }),
}));

import { TransactionDialog } from '@/components/assets/TransactionDialog';

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
// No ISIN: the price is typed in euro per unit. Coupons on 1 March and 1 September.
const BOND = {
  id: 'a-btp', userId: 'owner-1', ticker: 'BTPALFA', name: 'BTP Alfa 4%', type: 'bond', assetClass: 'bonds',
  currency: 'EUR', quantity: 10_000, currentPrice: 1, taxRate: 12.5,
  bondDetails: { couponRate: 4, couponFrequency: 'semiannual', issueDate: at('2025-03-01'), maturityDate: at('2030-03-01'), nominalValue: 1 },
  lastPriceUpdate: at('2026-11-10'), createdAt: at('2026-11-10'), updatedAt: at('2026-11-10'),
} as unknown as Asset;
const SHARE = { ...BOND, id: 'a-orni', type: 'stock', assetClass: 'equity', bondDetails: undefined, taxRate: 26 } as unknown as Asset;

const storedTrade = (fields: Partial<AssetTransaction> = {}) =>
  ({
    id: 't-1', userId: 'owner-1', assetId: 'a-btp', type: 'buy', date: at('2026-03-10'), quantity: 10_000,
    pricePerUnit: 1, priceEur: 1, accruedInterestEur: 10.46, createdAt: at('2026-03-10'), updatedAt: at('2026-03-10'),
    ...fields,
  }) as unknown as AssetTransaction;

const accruedField = () => screen.getByLabelText(/^Rateo (pagato|incassato)/) as HTMLInputElement;
const clickType = (label: string) => fireEvent.click(screen.getByRole('radio', { name: label }));

async function openBuy(asset: Asset = BOND) {
  render(<TransactionDialog open onClose={() => {}} asset={asset} />);
  await screen.findByLabelText('Data');
}

describe('TransactionDialog — where the rateo is asked', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubMatchMedia(true);
  });

  it('asks «Rateo pagato» on a bond’s buy and «Rateo incassato» on its sale', async () => {
    await openBuy();
    expect(screen.getByLabelText(/^Rateo pagato \(€\)/)).toBeTruthy();
    clickType('Vendi');
    expect(await screen.findByLabelText(/^Rateo incassato \(€\)/)).toBeTruthy();
  });

  // Red when the field shows on every type.
  it('asks nothing on an adjustment, on a share or on a baseline', async () => {
    await openBuy();
    clickType('Rettifica');
    await waitFor(() => expect(screen.queryByLabelText(/^Rateo/)).toBeNull());

    cleanup();
    await openBuy(SHARE);
    expect(screen.queryByLabelText(/^Rateo/)).toBeNull();

    cleanup();
    render(<TransactionDialog open onClose={() => {}} asset={BOND} transaction={storedTrade({ isBaseline: true, accruedInterestEur: undefined })} />);
    await screen.findByLabelText(/Quantità/);
    expect(screen.queryByLabelText(/^Rateo/)).toBeNull();
  });
});

describe('TransactionDialog — the proposal, the typed value, the payload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubMatchMedia(true);
  });

  async function fillMarch() {
    await openBuy();
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-03-10' } });
    fireEvent.change(screen.getByLabelText(/^Quantità/), { target: { value: '10000' } });
    fireEvent.change(screen.getByLabelText(/Prezzo/), { target: { value: '1' } });
  }

  // A Tuesday trade settles on Thursday 12 March: 11 days of 184, 200 € × 11/184 net of 12,5% = 10,46.
  it('fills the proposal and prints its line, and the month it writes in', async () => {
    await fillMarch();
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
    expect(screen.getByText(/Proposto: 11 giorni su 184, al netto del 12,5%/)).toBeTruthy();
    expect(screen.getByText('Il rateo scrive una riga in marzo 2026: Cashflow e Dividendi di quel mese cambiano.')).toBeTruthy();
  });

  // Red when the proposal overwrites the typed value.
  it('keeps the typed value when the date changes', async () => {
    await fillMarch();
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
    fireEvent.change(accruedField(), { target: { value: '9.8' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-03-13' } });
    await waitFor(() => expect(screen.getByText("Scrivi il rateo dell'estratto, se c'è.")).toBeTruthy());
    expect(accruedField().value).toBe('9.8');
  });

  it('sends the rateo with the purchase, and adds it to the total', async () => {
    createMock.mockResolvedValueOnce({ transactionId: 't-new', derived: { quantity: 20_000 }, feeRow: 'none', priceEur: 1 });
    await fillMarch();
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
    expect(screen.getByText('10.010,46 €')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Registra operazione' }));
    await waitFor(() => expect(createMock).toHaveBeenCalledOnce());
    expect(createMock.mock.calls[0][0]).toEqual(expect.objectContaining({ type: 'buy', accruedInterestEur: 10.46 }));
  });

  // Red without `type` in the effect's dependencies: the field empty under its «Proposto: …» line,
  // and a sale saved without its rateo (2026-12-02).
  it('proposes again when buy becomes sell and back, the field never typed in', async () => {
    await fillMarch();
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
    clickType('Vendi');
    await screen.findByLabelText(/^Rateo incassato/);
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
    clickType('Compra');
    await screen.findByLabelText(/^Rateo pagato/);
    await waitFor(() => expect(accruedField().value).toBe('10.46'));
  });

  // Red with the day read in UTC: at 00:30 in Rome the form opened on yesterday and refused today.
  it('opens on the Italian day, just after midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T23:30:00Z') });
    try {
      await openBuy();
      const field = screen.getByLabelText('Data') as HTMLInputElement;
      expect([field.value, field.max]).toEqual(['2026-11-11', '2026-11-11']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('empties the field when buy becomes sell', async () => {
    await openBuy();
    fireEvent.change(accruedField(), { target: { value: '12' } });
    clickType('Vendi');
    await waitFor(() => expect(accruedField().value).toBe(''));
  });

  it('proposes nothing on edit, and sends null when the stored rateo is emptied', async () => {
    updateMock.mockResolvedValueOnce({ transactionId: 't-1', derived: { quantity: 10_000 }, feeRow: 'none' });
    render(<TransactionDialog open onClose={() => {}} asset={BOND} transaction={storedTrade({ accruedInterestEur: 9.8 })} />);
    await waitFor(() => expect(accruedField().value).toBe('9.8'));
    expect(screen.queryByText(/Proposto:/)).toBeNull();

    fireEvent.change(accruedField(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }));
    await waitFor(() => expect(updateMock).toHaveBeenCalledOnce());
    // Red when an emptied value is sent as 0.
    expect(updateMock.mock.calls[0][0].updates.accruedInterestEur).toBeNull();
  });
});
