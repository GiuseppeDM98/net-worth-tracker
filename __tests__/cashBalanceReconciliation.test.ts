import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock assetService before importing the module under test.
// Every write goes through updateCashAssetBalancesAtomic (one transaction per save).
const mockUpdateCashAssetBalance = vi.fn();
const mockUpdateCashAssetBalancesAtomic = vi.fn();
vi.mock('@/lib/services/assetService', () => ({
  updateCashAssetBalance: (...args: unknown[]) => mockUpdateCashAssetBalance(...args),
  updateCashAssetBalancesAtomic: (...args: unknown[]) => mockUpdateCashAssetBalancesAtomic(...args),
}));

const mockGone = vi.fn();
vi.mock('@/lib/services/accountPresence', () => ({ goneAccountIds: (...args: unknown[]) => mockGone(...args) }));

import {
  applyBalanceEffects,
  reconcileTransferCreate,
  reconcileTransferDelete,
} from '@/lib/services/cashBalanceReconciliation';

describe('cashBalanceReconciliation', () => {
  beforeEach(() => {
    mockUpdateCashAssetBalance.mockReset();
    mockUpdateCashAssetBalance.mockResolvedValue(undefined);
    mockUpdateCashAssetBalancesAtomic.mockReset();
    mockUpdateCashAssetBalancesAtomic.mockResolvedValue(undefined);
    mockGone.mockReset();
    mockGone.mockResolvedValue(new Set());
  });

  // ─── reconcileTransferCreate ───────────────────────────────────────────────

  describe('reconcileTransferCreate', () => {
    it('should debit origin and credit destination atomically', async () => {
      const result = await reconcileTransferCreate({
        originId: 'origin',
        destId: 'dest',
        amount: 500,
      });

      expect(result).toBe(true);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledTimes(1);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledWith([
        { assetId: 'origin', signedDelta: -500 },
        { assetId: 'dest',   signedDelta: 500 },
      ]);
    });

    it('should handle missing destination', async () => {
      const result = await reconcileTransferCreate({
        originId: 'origin',
        destId: undefined,
        amount: 300,
      });

      expect(result).toBe(true);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledWith([
        { assetId: 'origin', signedDelta: -300 },
      ]);
    });

    it('should propagate errors from the atomic transaction', async () => {
      mockUpdateCashAssetBalancesAtomic.mockRejectedValueOnce(new Error('write failed'));

      await expect(
        reconcileTransferCreate({ originId: 'origin', destId: 'dest', amount: 100 })
      ).rejects.toThrow('write failed');
    });
  });

  // ─── reconcileTransferDelete ───────────────────────────────────────────────

  describe('reconcileTransferDelete', () => {
    it('should reverse origin debit and destination credit atomically', async () => {
      const result = await reconcileTransferDelete({
        originId: 'origin',
        destId: 'dest',
        amount: 400,
      });

      expect(result).toBe(true);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledTimes(1);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledWith([
        { assetId: 'origin', signedDelta: 400 },
        { assetId: 'dest',   signedDelta: -400 },
      ]);
    });

    it('should return false when no asset IDs present', async () => {
      const result = await reconcileTransferDelete({
        originId: undefined,
        destId: undefined,
        amount: 100,
      });

      expect(result).toBe(false);
      expect(mockUpdateCashAssetBalancesAtomic).not.toHaveBeenCalled();
    });

    it('should propagate errors from the atomic transaction', async () => {
      mockUpdateCashAssetBalancesAtomic.mockRejectedValueOnce(new Error('write failed'));

      await expect(
        reconcileTransferDelete({ originId: 'origin', destId: 'dest', amount: 100 })
      ).rejects.toThrow('write failed');
    });
  });
// ─── applyBalanceEffects ─────────────────────────────────────────────────────

  describe('applyBalanceEffects', () => {
    it('should commit the effects netted per account in ONE atomic transaction', async () => {
      const result = await applyBalanceEffects([
        { assetId: 'bnl', delta: -559 },
        { assetId: 'bnl', delta: -100 },
        { assetId: 'carta', delta: 300 },
      ]);
      expect(result).toBe(true);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledTimes(1);
      expect(mockUpdateCashAssetBalancesAtomic).toHaveBeenCalledWith([
        { assetId: 'bnl', signedDelta: -659 },
        { assetId: 'carta', signedDelta: 300 },
      ]);
    });

    it('should write nothing when there is no effect or they cancel out', async () => {
      expect(await applyBalanceEffects([])).toBe(false);
      expect(await applyBalanceEffects([{ assetId: 'bnl', delta: 50 }, { assetId: 'bnl', delta: -50 }])).toBe(false);
      expect(mockUpdateCashAssetBalancesAtomic).not.toHaveBeenCalled();
    });
  });
});
