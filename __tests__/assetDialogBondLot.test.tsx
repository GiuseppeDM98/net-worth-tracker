/**
 * «Taglio minimo» and «Multipli di» on a bond in `AssetDialog` (2026-11-23): shown at 1.000 and empty on a bond that
 * never stored a lot, and as stored on one that did. The reads and the writes are mocked; invented bonds and round
 * figures.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Asset, BondDetails } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [] }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: null }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({
  useAssetLedgerMeta: () => ({ data: { migratedAt: new Date('2026-01-01T12:00:00') } }),
  fetchFreshLedgerMeta: async () => ({ migratedAt: new Date('2026-01-01T12:00:00') }),
  useAssetTransactions: () => ({ data: [] }),
  useCreateAssetTransaction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/lib/services/assetService', () => ({ createAsset: vi.fn(), getAssetById: vi.fn(), updateAsset: vi.fn(), updateAssetMetadata: vi.fn() }));
vi.mock('@/lib/services/assetTransactionService', () => ({ deleteAllAssetTransactionsForAsset: vi.fn() }));
vi.mock('@/lib/services/assetAllocationService', () => ({ addSubCategory: vi.fn() }));
vi.mock('@/lib/services/couponScheduling', () => ({ scheduleNextCoupon: vi.fn(), scheduleFinalPremium: vi.fn() }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: async () => ({ ok: true, json: async () => ({}) }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { AssetDialog } from '@/components/assets/AssetDialog';

const DETAILS: BondDetails = {
  couponRate: 3,
  couponFrequency: 'semiannual',
  issueDate: new Date('2025-01-15T12:00:00'),
  maturityDate: new Date('2032-01-15T12:00:00'),
};

const bond = (bondDetails?: BondDetails): Asset =>
  ({
    id: 'btp-alfa', userId: 'owner-1', name: 'BTP Alfa', ticker: 'IT0000000001', isin: 'IT0000000001', type: 'bond', assetClass: 'bonds',
    currency: 'EUR', quantity: 5000, currentPrice: 0.99, averageCost: 0.98, ...(bondDetails ? { bondDetails } : {}),
  }) as unknown as Asset;

function renderDialog(asset?: Asset) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetDialog open onClose={() => {}} initialType="bond" asset={asset} />
    </QueryClientProvider>
  );
}

const field = (id: string) =>
  waitFor(() => {
    const element = document.getElementById(id) as HTMLInputElement | null;
    expect(element).not.toBeNull();
    return element!;
  });

describe('AssetDialog — the lot of a bond', () => {
  it('opens a new bond at 1.000, with no step of its own', async () => {
    renderDialog(); // a new bond opens with «Dettagli cedole» on
    expect((await field('bondMinimumLot')).value).toBe('1000');
    expect((await field('bondLotStep')).value).toBe('');
  });

  it('shows the lot a bond stores', async () => {
    renderDialog(bond({ ...DETAILS, minimumLot: 5000, lotStep: 1000 }));
    expect((await field('bondMinimumLot')).value).toBe('5000');
    expect((await field('bondLotStep')).value).toBe('1000');
  });

  // Seen red on 2026-12-03 with the edit branch setting the field inside `if (asset.bondDetails)`.
  it('opens the section at 1.000 on a bond saved without details', async () => {
    renderDialog(bond());
    fireEvent.click(await field('showBondDetails'));
    expect((await field('bondMinimumLot')).value).toBe('1000');
  });
});
