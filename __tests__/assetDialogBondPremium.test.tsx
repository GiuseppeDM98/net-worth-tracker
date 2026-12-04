/**
 * «Unità con diritto al premio» in `AssetDialog` (2026-11-23, lib/utils/bondPremium.ts): the count of the units a
 * bond's final premium is owed on, proposed at the quantity held. The reads and the writes are mocked, on the
 * harness of `assetDialogCreateEmpty.test.tsx`. «BTP Prova 2032» is invented. Seen red on 2026-12-04 with the field
 * rendered on a new asset, with the proposal written at quantity 0, and with the refusal read at quantity 0.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Asset, BondDetails } from '@/types/assets';

const { updateAssetMetadata, scheduleFinalPremium, scheduleNextCoupon } = vi.hoisted(() => ({
  updateAssetMetadata: vi.fn<(assetId: string, updates: Partial<Asset>) => Promise<void>>(async () => {}),
  scheduleFinalPremium: vi.fn(),
  scheduleNextCoupon: vi.fn(async () => ({ scheduled: false })),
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
  useCreateAssetTransaction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/lib/services/assetService', () => ({
  createAsset: vi.fn(async () => 'new-asset'),
  getAssetById: vi.fn(),
  updateAsset: vi.fn(),
  updateAssetMetadata,
}));
vi.mock('@/lib/services/assetTransactionService', () => ({ deleteAllAssetTransactionsForAsset: vi.fn() }));
vi.mock('@/lib/services/assetAllocationService', () => ({ addSubCategory: vi.fn() }));
vi.mock('@/lib/services/couponScheduling', () => ({
  scheduleNextCoupon,
  scheduleFinalPremium,
}));
vi.mock('@/lib/utils/authFetch', () => ({
  authenticatedFetch: async () => ({ ok: true, json: async () => ({ price: 100, currency: 'EUR', priceEur: 1 }) }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { AssetDialog } from '@/components/assets/AssetDialog';

const LABEL = 'Unità con diritto al premio';
const REFUSAL = 'Non può superare le unità possedute.';

function btpProva(quantity: number, over: Partial<BondDetails> = {}): Asset {
  return {
    id: 'bond-1',
    userId: 'owner-1',
    ticker: 'IT0000000001.MI',
    isin: 'IT0000000001',
    name: 'BTP Prova 2032',
    type: 'bond',
    assetClass: 'bonds',
    currency: 'EUR',
    quantity,
    currentPrice: 1,
    averageCost: 1,
    isLiquid: true,
    autoUpdatePrice: true,
    createdAt: new Date('2026-01-15T12:00:00Z'),
    updatedAt: new Date('2026-01-15T12:00:00Z'),
    lastPriceUpdate: new Date('2026-01-15T12:00:00Z'),
    bondDetails: {
      couponRate: 2,
      couponFrequency: 'semiannual',
      issueDate: new Date('2026-03-15T12:00:00Z'),
      maturityDate: new Date('2032-03-15T12:00:00Z'),
      finalPremiumRate: 1,
      ...over,
    },
  } as Asset;
}

function renderDialog(props: Partial<React.ComponentProps<typeof AssetDialog>>) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetDialog open onClose={() => {}} {...props} />
    </QueryClientProvider>,
  );
}

const save = () => fireEvent.click(screen.getByRole('button', { name: /^Salva/ }));
const savedDetails = () => updateAssetMetadata.mock.calls[0][1].bondDetails as BondDetails;

beforeEach(() => {
  // A refused submit scrolls to the field: jsdom has no scrollIntoView.
  Element.prototype.scrollIntoView = vi.fn();
  updateAssetMetadata.mockClear();
  scheduleFinalPremium.mockClear();
  scheduleNextCoupon.mockClear();
});

describe('AssetDialog — the units a final premium is owed on', () => {
  it('proposes the quantity held, or the stored count', async () => {
    const { unmount } = renderDialog({ asset: btpProva(1000) });
    await waitFor(() => expect((screen.getByLabelText(LABEL) as HTMLInputElement).value).toBe('1000'));
    unmount();
    renderDialog({ asset: btpProva(1500, { finalPremiumQuantity: 600 }) });
    await waitFor(() => expect((screen.getByLabelText(LABEL) as HTMLInputElement).value).toBe('600'));
    expect(screen.getByText(/600 unità con diritto = 6,00 EUR/)).toBeTruthy();
  });

  it('refuses more than the units held, and saves a lower count', async () => {
    renderDialog({ asset: btpProva(1000) });
    const field = (await screen.findByLabelText(LABEL)) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '1200' } });
    save();
    await screen.findByText(REFUSAL);
    expect(updateAssetMetadata).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: '600' } });
    save();
    await waitFor(() => expect(updateAssetMetadata).toHaveBeenCalledTimes(1));
    expect(savedDetails()).toMatchObject({ finalPremiumRate: 1, finalPremiumQuantity: 600 });
  });

  it('stores no count when the field is emptied: everything held', async () => {
    renderDialog({ asset: btpProva(1000, { finalPremiumQuantity: 600 }) });
    fireEvent.change(await screen.findByLabelText(LABEL), { target: { value: '' } });
    save();
    await waitFor(() => expect(updateAssetMetadata).toHaveBeenCalledTimes(1));
    expect(savedDetails()).not.toHaveProperty('finalPremiumQuantity');
  });

  it('has no field on a new bond', async () => {
    renderDialog({ initialType: 'bond' });
    // The bond's details open by themselves on a new bond.
    const rate = (await screen.findByLabelText(/Premio finale a scadenza/)) as HTMLInputElement;
    fireEvent.change(rate, { target: { value: '1' } });
    expect(rate.value).toBe('1');
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it('keeps what a bond at quantity 0 stores, absent or not', async () => {
    const { unmount } = renderDialog({ asset: btpProva(0) });
    await screen.findByDisplayValue('BTP Prova 2032');
    expect(screen.queryByLabelText(LABEL)).toBeNull();
    save();
    await waitFor(() => expect(updateAssetMetadata).toHaveBeenCalledTimes(1));
    expect(savedDetails().finalPremiumRate).toBe(1);
    expect(savedDetails()).not.toHaveProperty('finalPremiumQuantity');
    unmount();

    // A redeemed bond: the count outlives the position, and its form must still save.
    updateAssetMetadata.mockClear();
    renderDialog({ asset: btpProva(0, { finalPremiumQuantity: 600 }) });
    await screen.findByDisplayValue('BTP Prova 2032');
    save();
    await waitFor(() => expect(updateAssetMetadata).toHaveBeenCalledTimes(1));
    expect(savedDetails().finalPremiumQuantity).toBe(600);
  });

  // 2026-12-04: the form kept the details of the bond it was and scheduled on them. Red without the type test.
  it('schedules nothing on a bond whose type is changed, and on the bond itself still does', async () => {
    const { unmount } = renderDialog({ asset: btpProva(1000) });
    await screen.findByDisplayValue('BTP Prova 2032');
    save();
    await waitFor(() => expect(scheduleFinalPremium).toHaveBeenCalledTimes(1));
    expect(scheduleNextCoupon).toHaveBeenCalledTimes(1);
    unmount();

    updateAssetMetadata.mockClear();
    scheduleFinalPremium.mockClear();
    scheduleNextCoupon.mockClear();
    renderDialog({ asset: btpProva(1000) });
    await screen.findByDisplayValue('BTP Prova 2032');
    // Radix mirrors the select in a native one, which jsdom can change.
    const type = [...document.querySelectorAll('select')].find((el) => [...el.options].some((o) => o.value === 'etf'));
    fireEvent.change(type!, { target: { value: 'etf' } });
    save();
    await waitFor(() => expect(updateAssetMetadata).toHaveBeenCalledTimes(1));
    expect(updateAssetMetadata.mock.calls[0][1].type).toBe('etf');
    expect(scheduleNextCoupon).not.toHaveBeenCalled();
    expect(scheduleFinalPremium).not.toHaveBeenCalled();
  });
});
