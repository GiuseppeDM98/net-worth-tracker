/**
 * AssetDialog's ISIN (2026-12-07): every instrument of the trade ledger can store one — an ETC is a
 * commodity, a crypto ETP a crypto, a bond ETF sits outside Azioni — because the allocation's targets
 * recognise a held instrument by the «Ticker o ISIN» pinned on their row. Until then the field was
 * hidden for commodity and crypto and disabled outside Azioni (stock/ETF) and Obbligazioni (bond):
 * a target coded by ISIN read such an instrument as «non posseduto». The reads, the writes and the
 * quote are mocked; invented names and codes. Seen red with the old rule.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Asset } from '@/types/assets';

const { writes, quote, toastMock } = vi.hoisted(() => ({
  writes: {
    createAsset: vi.fn(async () => 'new-asset'),
    updateAsset: vi.fn(async () => undefined),
    updateAssetMetadata: vi.fn(async () => undefined),
  },
  quote: { currency: 'USD' },
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [] }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: null }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({
  useAssetLedgerMeta: () => ({ data: { migratedAt: new Date('2026-01-01T12:00:00') } }),
  fetchFreshLedgerMeta: async () => ({ migratedAt: new Date('2026-01-01T12:00:00') }),
  useAssetTransactions: () => ({ data: [] }),
}));
vi.mock('@/lib/services/assetService', () => ({
  createAsset: writes.createAsset,
  getAssetById: async (id: string) => ({ id, name: 'Ornitorinco Inc', type: 'stock', currency: 'USD', quantity: 0 }),
  updateAsset: writes.updateAsset,
  updateAssetMetadata: writes.updateAssetMetadata,
}));
vi.mock('@/lib/services/assetTransactionService', () => ({ deleteAllAssetTransactionsForAsset: vi.fn() }));
vi.mock('@/lib/services/assetAllocationService', () => ({ addSubCategory: vi.fn() }));
vi.mock('@/lib/services/couponScheduling', () => ({ scheduleNextCoupon: vi.fn(), scheduleFinalPremium: vi.fn() }));
vi.mock('@/lib/utils/authFetch', () => ({
  authenticatedFetch: async () => ({ ok: true, json: async () => ({ price: 50, currency: quote.currency, currentPriceEur: 45 }) }),
}));
vi.mock('sonner', () => ({ toast: toastMock }));

import { AssetDialog } from '@/components/assets/AssetDialog';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

function renderDialog(props: { initialType?: Asset['type']; asset?: Asset }) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetDialog open onClose={() => {}} onRegisterTrade={() => {}} {...props} />
    </QueryClientProvider>,
  );
}


const isinField = () =>
  waitFor(() => {
    expect(document.getElementById('name')).not.toBeNull();
    return document.getElementById('isin') as HTMLInputElement | null;
  });

beforeEach(() => {
  vi.clearAllMocks();
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.releasePointerCapture ??= () => undefined;
  HTMLElement.prototype.scrollIntoView ??= () => undefined;
});

describe('AssetDialog — the ISIN', () => {
  it.each(['stock', 'etf', 'bond', 'commodity', 'crypto'] as const)('is there, and writable, for a %s', async (type) => {
    renderDialog({ initialType: type });
    const field = await isinField();
    expect(field).not.toBeNull();
    expect(field!.disabled).toBe(false);
  });

  it.each(['cash', 'realestate'] as const)('is not there for a %s', async (type) => {
    renderDialog({ initialType: type });
    expect(await isinField()).toBeNull();
  });

  it('stays writable on an ETF outside Azioni', async () => {
    const etc = {
      id: 'etc-1', userId: 'owner-1', ticker: 'ORNI.MI', name: 'ETC Ornitorinco', type: 'etf', assetClass: 'commodity', currency: 'EUR',
      quantity: 10, currentPrice: 20, createdAt: at('2026-11-10'), updatedAt: at('2026-11-10'),
    } as unknown as Asset;
    renderDialog({ asset: etc });
    const field = await isinField();
    expect(field).not.toBeNull();
    expect(field!.disabled).toBe(false);
  });

  it('is saved with a commodity', async () => {
    renderDialog({ initialType: 'commodity' });
    const field = (await isinField())!;
    fireEvent.change(document.getElementById('ticker') as HTMLInputElement, { target: { value: 'ORNI.MI' } });
    fireEvent.change(document.getElementById('name') as HTMLInputElement, { target: { value: 'ETC Ornitorinco' } });
    fireEvent.change(field, { target: { value: 'IE00TEST0017' } });
    fireEvent.click(screen.getByRole('button', { name: /^Crea/ }));
    await waitFor(() => expect(writes.createAsset).toHaveBeenCalledTimes(1));
    const [, data] = writes.createAsset.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(data.isin).toBe('IE00TEST0017');
    expect(data.type).toBe('commodity');
  });
});
