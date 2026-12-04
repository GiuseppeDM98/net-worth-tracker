/**
 * assetService.createAsset on an ISIN the account already knows (2026-12-04): a payment keeps the asset id of a DELETED
 * instrument for the one bought again, and an instrument still there refuses the create — until then the write replaced
 * its quantity, its price and its details. «ETF fenicottero» is invented. Seen red with the check dropped, with any
 * instrument of the account taken for the payments' own, and with the refusal wrapped like any other failure.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssetFormData } from '@/types/assets';

const { store, setDoc, addDoc } = vi.hoisted(() => ({
  store: { dividends: [] as object[], assets: [] as { id: string; name: string; quantity: number }[] },
  setDoc: vi.fn(async () => undefined),
  addDoc: vi.fn(async () => ({ id: 'new-id' })),
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn(async () => undefined) }));
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: (_db: unknown, name: 'assets' | 'dividends') => name,
  doc: (_db: unknown, _name: string, id: string) => id,
  limit: () => null,
  where: () => null,
  query: (name: 'assets' | 'dividends') => name,
  getDocs: async (name: 'assets' | 'dividends') => {
    const rows: { id?: string }[] = store[name];
    return { empty: rows.length === 0, docs: rows.map((row) => ({ id: row.id, data: () => row })) };
  },
  setDoc,
  addDoc,
}));

import { createAsset } from '@/lib/services/assetService';
import { describeWriteError } from '@/lib/utils/dialogNarrative';

const FORM = {
  ticker: 'FEN.MI', name: 'ETF fenicottero', isin: 'IE00FENICOT1', type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 0, currentPrice: 10,
} as AssetFormData;

describe('createAsset on an ISIN with payments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    store.dividends = [{ assetId: 'a-1', assetIsin: FORM.isin }];
    store.assets = [{ id: 'a-other', name: 'ETF airone', quantity: 5 }];
  });

  it('refuses while the instrument is held, naming it, and writes nothing', async () => {
    store.assets = [{ id: 'a-1', name: 'ETF fenicottero', quantity: 12 }];
    const error = await createAsset('u-1', FORM).catch((e: unknown) => e);
    expect(describeWriteError(error)).toBe("Hai già «ETF fenicottero» con questo ISIN: registra l'operazione su quello strumento.");
    expect(setDoc).not.toHaveBeenCalled();
    expect(addDoc).not.toHaveBeenCalled();
  });

  it('refuses a sold-out instrument too, pointing at the purchase on it', async () => {
    store.assets = [{ id: 'a-1', name: 'ETF fenicottero', quantity: 0 }];
    const error = await createAsset('u-1', FORM).catch((e: unknown) => e);
    expect(describeWriteError(error)).toContain('oggi a quantità zero: registra il nuovo acquisto su quello strumento.');
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('takes the id back when the instrument was deleted', async () => {
    await expect(createAsset('u-1', FORM)).resolves.toBe('a-1');
    expect(setDoc).toHaveBeenCalledWith('a-1', expect.objectContaining({ name: 'ETF fenicottero', holdingStartDate: expect.any(Date) }));
  });

  it('creates a new document when the ISIN has no payments', async () => {
    store.dividends = [];
    await expect(createAsset('u-1', FORM)).resolves.toBe('new-id');
  });
});
