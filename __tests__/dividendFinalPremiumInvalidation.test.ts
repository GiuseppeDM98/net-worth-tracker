/**
 * The cleanup of a bond's final premium may take its cashflow row with it: only then the page summaries
 * counted something that is gone. Seen red with the call dropped, and with the call made always.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { premiums, deleted, invalidate } = vi.hoisted(() => ({
  premiums: { current: [] as Array<{ ref: string; data: () => { expenseId?: string } }> },
  deleted: [] as string[],
  invalidate: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/dashboardOverviewInvalidation.server', () => ({ invalidateDashboardOverviewSummaryServer: invalidate }));
vi.mock('@/lib/firebase/admin', () => {
  const query = { where: () => query, get: async () => ({ empty: premiums.current.length === 0, docs: premiums.current }) };
  return {
    adminDb: {
      batch: () => ({ delete: (ref: string) => void deleted.push(ref), commit: async () => undefined }),
      collection: (name: string) => ({ ...query, doc: (id: string) => `${name}/${id}` }),
    },
  };
});

import { deleteUpcomingFinalPremiumForAsset } from '@/lib/services/dividendService';

beforeEach(() => {
  deleted.length = 0;
  invalidate.mockReset();
});

describe('deleteUpcomingFinalPremiumForAsset', () => {
  it('invalidates once, for the account, when a linked expense goes with the premium', async () => {
    premiums.current = [
      { ref: 'p1', data: () => ({ expenseId: 'e1' }) },
      { ref: 'p2', data: () => ({ expenseId: 'e2' }) },
    ];
    await deleteUpcomingFinalPremiumForAsset('u1', 'btp');
    expect(deleted).toEqual(['expenses/e1', 'p1', 'expenses/e2', 'p2']);
    expect(invalidate.mock.calls).toEqual([['u1', 'final_premium_expense_removed']]);
  });

  it.each([
    ['a premium with no expense', [{ ref: 'p1', data: () => ({}) }]],
    ['no premium at all', []],
  ])('invalidates nothing with %s', async (_name, docs) => {
    premiums.current = docs;
    await deleteUpcomingFinalPremiumForAsset('u1', 'btp');
    expect(invalidate).not.toHaveBeenCalled();
  });
});
