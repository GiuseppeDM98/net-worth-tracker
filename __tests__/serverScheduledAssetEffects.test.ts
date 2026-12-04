import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Integration test for `applyDueAssetEffects` (lib/server/scheduledAssetEffects.ts) — the server job
 * the snapshot route runs before the rows' settlement: what a Compravendita dated ahead left on a
 * property lands on its Italian day (owner, 2026-12-04).
 *
 * The REAL function against an in-memory Admin Firestore whose transaction enforces «all reads
 * before all writes», as __tests__/serverCashSettlement.test.ts does. Invented, round figures.
 */

type Doc = Record<string, unknown>;

const DELETE = Symbol('delete');
const assets = new Map<string, Doc>();

interface FakeRef {
  id: string;
}

const snapshotOf = (ref: FakeRef) => {
  const data = assets.get(ref.id);
  return { id: ref.id, ref, exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
};

vi.mock('firebase-admin/firestore', () => ({ FieldValue: { delete: () => DELETE } }));
vi.mock('@/lib/services/dashboardOverviewInvalidation.server', () => ({ invalidateDashboardOverviewSummaryServer: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: () => {
      const filters: [string, unknown][] = [];
      const query = {
        doc: (id: string): FakeRef => ({ id }),
        where: (field: string, _op: string, value: unknown) => {
          filters.push([field, value]);
          return query;
        },
        get: async () => ({ docs: [...assets.keys()].map((id) => snapshotOf({ id })).filter((snap) => filters.every(([field, value]) => snap.data()![field] === value)) }),
      };
      return query;
    },
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      let hasWritten = false;
      const writes: [FakeRef, Doc][] = [];
      const tx = {
        get: async (ref: FakeRef) => {
          if (hasWritten) throw new Error('Firestore transactions require all reads to be executed before all writes.');
          return snapshotOf(ref);
        },
        update: (ref: FakeRef, update: Doc) => {
          hasWritten = true;
          writes.push([ref, update]);
        },
      };
      const result = await fn(tx);
      for (const [ref, update] of writes) {
        const current = { ...assets.get(ref.id)! };
        for (const [key, value] of Object.entries(update)) {
          if (value === DELETE) delete current[key];
          else current[key] = value;
        }
        assets.set(ref.id, current);
      }
      return result;
    },
  },
}));

import { applyDueAssetEffects } from '@/lib/server/scheduledAssetEffects';
import { invalidateDashboardOverviewSummaryServer } from '@/lib/services/dashboardOverviewInvalidation.server';

const UID = 'u1';
/** The evening of the event's day and of the day before, Italian time. */
const THE_DAY = new Date('2026-12-10T18:00:00Z');
const THE_DAY_BEFORE = new Date('2026-12-09T18:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  assets.clear();
  assets.set('acc', { userId: UID, quantity: 5000 });
  assets.set('loan', { userId: UID, type: 'loan', quantity: 0, startsOnIso: '2026-12-10' });
  assets.set('policy', { userId: UID, type: 'loan', quantity: 0, startsOnIso: '2026-12-10' });
  assets.set('house', {
    userId: UID,
    quantity: 20000,
    scheduledEffects: [
      { dateIso: '2026-12-10', deltas: [{ assetId: 'loan', signedDelta: 150000 }] },
      { dateIso: '2026-12-10', deltas: [{ assetId: 'house', signedDelta: 140000 }, { assetId: 'acc', signedDelta: 10000 }], requires: ['loan'] },
      { dateIso: '2026-12-10', deltas: [{ assetId: 'policy', signedDelta: 1200 }] },
    ],
  });
});

describe('applyDueAssetEffects', () => {
  it('should move nothing before the day', async () => {
    expect(await applyDueAssetEffects(UID, THE_DAY_BEFORE)).toEqual({ applied: 0, dropped: 0 });
    expect(assets.get('loan')).toMatchObject({ quantity: 0, startsOnIso: '2026-12-10' });
    expect(assets.get('house')!.quantity).toBe(20000);
    expect(invalidateDashboardOverviewSummaryServer).not.toHaveBeenCalled();
  });

  it('should land the debts, the house and the excess together on the day, and clear what waited', async () => {
    expect(await applyDueAssetEffects(UID, THE_DAY)).toEqual({ applied: 3, dropped: 0 });
    expect(assets.get('loan')!.quantity).toBe(150000);
    expect(assets.get('loan')).not.toHaveProperty('startsOnIso');
    expect(assets.get('policy')!.quantity).toBe(1200);
    expect(assets.get('house')!.quantity).toBe(160000);
    expect(assets.get('house')).not.toHaveProperty('scheduledEffects');
    expect(assets.get('acc')!.quantity).toBe(15000);
    expect(invalidateDashboardOverviewSummaryServer).toHaveBeenCalledWith(UID, 'scheduled_asset_effects_applied');
  });

  it('should move nothing twice: a second run finds nothing waiting', async () => {
    await applyDueAssetEffects(UID, THE_DAY);
    expect(await applyDueAssetEffects(UID, THE_DAY)).toEqual({ applied: 0, dropped: 0 });
    expect(assets.get('loan')!.quantity).toBe(150000);
    expect(assets.get('house')!.quantity).toBe(160000);
  });

  it('should keep an effect of a later day on the property', async () => {
    const later = { dateIso: '2027-01-20', deltas: [{ assetId: 'house', signedDelta: 1 }] };
    assets.set('house', { ...assets.get('house')!, scheduledEffects: [...(assets.get('house')!.scheduledEffects as unknown[]), later] });
    await applyDueAssetEffects(UID, THE_DAY);
    expect(assets.get('house')!.scheduledEffects).toEqual([later]);
  });

  it('should drop the disbursement with its loan gone, and still clear the list', async () => {
    assets.delete('loan');
    expect(await applyDueAssetEffects(UID, THE_DAY)).toEqual({ applied: 1, dropped: 2 });
    // No mortgage: the house does not rise and the account takes no excess; the policy's loan is its own.
    expect(assets.get('house')!.quantity).toBe(20000);
    expect(assets.get('acc')!.quantity).toBe(5000);
    expect(assets.get('policy')!.quantity).toBe(1200);
    expect(assets.get('house')).not.toHaveProperty('scheduledEffects');
  });

  it('should never move an asset of someone else, nor read another user’s property', async () => {
    assets.set('acc', { userId: 'other', quantity: 5000 });
    expect(await applyDueAssetEffects(UID, THE_DAY)).toEqual({ applied: 2, dropped: 1 });
    expect(assets.get('acc')!.quantity).toBe(5000);
    expect(await applyDueAssetEffects('other', THE_DAY)).toEqual({ applied: 0, dropped: 0 });
  });
});
