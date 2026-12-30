import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/** Balances moved alone, on an in-memory Firestore that refuses a read after a write, as the SDK does. */
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);

import { moveBalances } from '@/lib/services/balanceMoves';

const balance = (id: string) => store.get(`assets/${id}`)!.quantity;

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  store.set('assets/house', { userId: 'u1', quantity: 1000 });
  store.set('assets/acc', { userId: 'u1', quantity: 200 });
});

describe('moveBalances', () => {
  it('should move every account in one transaction, and mark the summaries stale', async () => {
    await moveBalances([{ assetId: 'house', signedDelta: -300 }, { assetId: 'acc', signedDelta: 300 }]);
    expect([balance('house'), balance('acc')]).toEqual([700, 500]);
    expect(transaction.committed).toBe(1);
    expect(invalidate).toHaveBeenCalledWith('u1', 'asset_balances_moved');
  });

  it('should sum the deltas of one account, and write nothing when they cancel out', async () => {
    await moveBalances([{ assetId: 'house', signedDelta: -100 }, { assetId: 'house', signedDelta: -50 }]);
    expect(balance('house')).toBe(850);
    invalidate.mockClear();
    await moveBalances([{ assetId: 'house', signedDelta: -300 }, { assetId: 'house', signedDelta: 300 }]);
    expect([balance('house'), transaction.committed]).toEqual([850, 1]);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('should store the balance to the cent, without the binary noise of the sum (2026-10-07)', async () => {
    // The anchor: the raw sum IS noisy, so the case proves the rounding and not a lucky pair.
    expect(4000.1 + 33.2).not.toBe(4033.3);
    store.get('assets/acc')!.quantity = 4000.1;
    await moveBalances([{ assetId: 'acc', signedDelta: 33.2 }]);
    expect(balance('acc')).toBe(4033.3);
  });

  // Mutation: the stamp not looked for — 400 € more on the account.
  it('should move once when the answer is lost and the client runs the transaction again', async () => {
    transaction.losesAnswer = true;
    await moveBalances([{ assetId: 'acc', signedDelta: 200 }]);
    expect(balance('acc')).toBe(400);
  });

  // Mutation: the stamp to the millisecond — the second move, in the same instant, taken for the first.
  it('should tell two moves of the same instant apart', async () => {
    vi.useFakeTimers({ now: new Date(2026, 5, 15, 12) });
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0.1).mockReturnValueOnce(0.2);
    await moveBalances([{ assetId: 'acc', signedDelta: 10 }]);
    await moveBalances([{ assetId: 'acc', signedDelta: 10 }]);
    expect(balance('acc')).toBe(220);
    random.mockRestore();
    vi.useRealTimers();
  });

  it('should mark the summaries stale also when the write fails: the answer may have been lost', async () => {
    transaction.refuse = true;
    await expect(moveBalances([{ assetId: 'acc', signedDelta: 10 }])).rejects.toThrow('refused');
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});
