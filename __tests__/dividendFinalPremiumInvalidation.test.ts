/**
 * Regenerating a bond's final premium replaces the one still to come and leaves a cashed one where it is: its money is on
 * the account (2026-12-30; it went with its cashflow row until then, and the account kept the sum). Seen red with the
 * filter on the row dropped.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { premiums, deleted } = vi.hoisted(() => ({
  premiums: { current: [] as Array<{ ref: string; data: () => { expenseId?: string } }> },
  deleted: [] as string[],
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/dashboardOverviewInvalidation.server', () => ({ invalidateDashboardOverviewSummaryServer: vi.fn() }));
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

const premium = (ref: string, expenseId?: string) => ({ ref, data: () => ({ expenseId }) });

beforeEach(() => {
  deleted.length = 0;
});

describe('deleteUpcomingFinalPremiumForAsset', () => {
  it.each([
    ['one still to come', [premium('p1')], ['p1'], false],
    ['one cashed', [premium('p1', 'e1')], [], true],
    ['one cashed beside one to come', [premium('p1', 'e1'), premium('p2')], ['p2'], true],
    ['none', [], [], false],
  ])('should delete what is still to come and say whether a cashed one stands: %s', async (_case, docs, gone, isCashed) => {
    premiums.current = docs;
    expect(await deleteUpcomingFinalPremiumForAsset('u1', 'btp')).toBe(isCashed);
    expect(deleted).toEqual(gone);
  });
});
