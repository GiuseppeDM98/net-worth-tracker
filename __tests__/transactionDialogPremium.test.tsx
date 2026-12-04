/**
 * The trade form on a bond with a final premium (2026-11-23): the line under the quantity warns and never blocks, the
 * toast after the save says the units lost, and an edit or a delete of a trade reminds to check the count. On the
 * harness of `transactionDialog.announced.test.tsx`. «BTP Prova 2032» is invented. Seen red on 2026-12-04 with the
 * button disabled by the line, the reminder toasted on a create, and the delete's toast dropped.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';

const { createMock, updateMock, deleteMock, ledger, toastMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  updateMock: vi.fn(),
  deleteMock: vi.fn(),
  ledger: { trades: [] as unknown[] },
  toastMock: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [] }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: undefined, isLoading: false }) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenseCategories: () => ({ data: [], isLoading: false }) }));
vi.mock('@/lib/hooks/useFxRate', () => ({ useFxRate: () => ({ data: undefined, isLoading: false }) }));
vi.mock('@/components/ui/row-actions-hold', () => ({ useRestoredCopyReread: () => false }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({
  useAssetTransactions: () => ({ data: ledger.trades, isLoading: false }),
  useCreateAssetTransaction: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateAssetTransaction: () => ({ mutateAsync: updateMock, isPending: false }),
  useDeleteAssetTransaction: () => ({ mutateAsync: deleteMock, isPending: false }),
}));
vi.mock('@/lib/services/couponScheduling', () => ({ scheduleCouponsForOpenedPosition: vi.fn(async () => undefined) }));

import { AssetMovementsDialog } from '@/components/assets/AssetMovementsDialog';
import { TransactionDialog } from '@/components/assets/TransactionDialog';
import { PREMIUM_CHECK_REMINDER } from '@/lib/utils/bondPremium';

const BTP = (finalPremiumQuantity?: number) =>
  ({
    id: 'bond-1', userId: 'owner-1', ticker: 'BTP-PROVA', name: 'BTP Prova 2032', type: 'bond', assetClass: 'bonds',
    currency: 'EUR', quantity: 1000, currentPrice: 1, averageCost: 1, taxRate: 12.5,
    bondDetails: {
      couponRate: 2, couponFrequency: 'semiannual', finalPremiumRate: 1, finalPremiumQuantity,
      issueDate: new Date('2026-03-15T12:00:00Z'), maturityDate: new Date('2032-03-15T12:00:00Z'),
    },
    lastPriceUpdate: new Date('2026-06-01T12:00:00Z'), createdAt: new Date('2026-06-01T12:00:00Z'), updatedAt: new Date('2026-06-01T12:00:00Z'),
  }) as unknown as Asset;

const PURCHASE = {
  id: 'buy-1', userId: 'owner-1', assetId: 'bond-1', type: 'buy', date: new Date('2026-06-01T12:00:00Z'), quantity: 1000,
  pricePerUnit: 1, priceEur: 1, createdAt: new Date('2026-06-01T12:00:00Z'), updatedAt: new Date('2026-06-01T12:00:00Z'),
} as AssetTransaction;

const SALE = { ...PURCHASE, id: 'sell-1', type: 'sell', date: new Date('2026-07-01T12:00:00Z'), quantity: 200 } as AssetTransaction;

const answer = (premium?: { entitled: number; lost: number }) => ({
  transactionId: 't-1', derived: { quantity: 500 }, feeRow: 'none', announcedDividends: { updated: 0, deleted: 0 }, ...(premium ? { premium } : {}),
});

async function openTrade(asset: Asset, type: 'buy' | 'sell', quantity: string) {
  render(<TransactionDialog open onClose={() => {}} asset={asset} prefill={{ type, quantity: 1 }} />);
  fireEvent.change(await screen.findByLabelText('Quantità'), { target: { value: quantity } });
  fireEvent.change(screen.getByLabelText(/Prezzo/), { target: { value: '1' } });
  return screen.getByRole('button', { name: 'Registra operazione' }) as HTMLButtonElement;
}
const premiumLine = () => screen.queryAllByRole('status').find((line) => /premio finale/.test(line.textContent ?? '')) ?? null;

describe('the trade form on a bond with a final premium', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ledger.trades = [PURCHASE];
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }));
  });

  it('says what a sale gives up, leaves the button enabled, and toasts the units lost', async () => {
    createMock.mockResolvedValueOnce(answer({ entitled: 500, lost: 100 }));
    const submit = await openTrade(BTP(600), 'sell', '500');
    await waitFor(() => expect(premiumLine()?.textContent).toContain('Vendendo perdi il premio finale su 100 unità'));
    expect(submit.disabled).toBe(false);

    fireEvent.click(submit);
    await waitFor(() => expect(createMock).toHaveBeenCalledOnce());
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledOnce());
    expect(toastMock.info.mock.calls[0][0]).toContain('ora spetta su 500 unità (100 in meno)');
  });

  it('says a purchase earns none, and reminds of nothing after it', async () => {
    createMock.mockResolvedValueOnce(answer());
    const submit = await openTrade(BTP(600), 'buy', '1000');
    await waitFor(() => expect(premiumLine()?.textContent).toContain('non danno diritto al premio finale: spetta alle 600'));

    fireEvent.click(submit);
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledOnce());
    expect(toastMock.info).not.toHaveBeenCalled();
  });

  it('reminds to check the count after a purchase is edited, with no line in the edit', async () => {
    updateMock.mockResolvedValueOnce(answer());
    render(<TransactionDialog open onClose={() => {}} asset={BTP(600)} transaction={PURCHASE} />);
    fireEvent.change(await screen.findByLabelText('Quantità'), { target: { value: '900' } });
    expect(premiumLine()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }));
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledWith(PREMIUM_CHECK_REMINDER));
  });

  // Owner, 2026-12-04: a deleted or reduced sale does not give its units back. Seen red with the purchases alone.
  it('reminds after a sale is reduced', async () => {
    ledger.trades = [PURCHASE, SALE];
    updateMock.mockResolvedValueOnce(answer());
    render(<TransactionDialog open onClose={() => {}} asset={BTP(600)} transaction={SALE} />);
    fireEvent.change(await screen.findByLabelText('Quantità'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }));
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledWith(PREMIUM_CHECK_REMINDER));
  });

  it.each([
    ['a purchase', () => [PURCHASE], true],
    ['a sale', () => [PURCHASE, SALE], true],
    ['an adjustment', () => [PURCHASE, { ...SALE, id: 'adj-1', type: 'adjustment' } as AssetTransaction], false],
  ])('after %s is deleted from «Movimenti», says the reminder or not', async (_name, trades, reminds) => {
    ledger.trades = trades();
    deleteMock.mockResolvedValueOnce(answer());
    render(<AssetMovementsDialog open onClose={() => {}} asset={BTP(600)} />);
    // Newest first: the last trade of the fixture. The first press arms, the second deletes.
    fireEvent.click((await screen.findAllByRole('button', { name: /limina/ }))[0]);
    fireEvent.click((await screen.findAllByRole('button', { name: /limina/ }))[0]);
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith(expect.objectContaining({ transactionId: trades().at(-1)!.id })));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledOnce());
    if (reminds) expect(toastMock.info).toHaveBeenCalledWith(PREMIUM_CHECK_REMINDER);
    else expect(toastMock.info).not.toHaveBeenCalled();
  });
});
