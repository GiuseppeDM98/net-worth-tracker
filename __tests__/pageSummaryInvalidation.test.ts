/**
 * One invalidation marks every page summary of the owner, each under its own version — a writer never
 * chooses which page it touches. Seen red with Storico's kind out of `PAGE_SUMMARY_KINDS`.
 */
import { expect, it, vi } from 'vitest';

const { writes } = vi.hoisted(() => ({ writes: [] as Array<{ path: string; doc: Record<string, unknown>; options: unknown }> }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => ({
      doc: (id: string) => ({ set: async (doc: Record<string, unknown>, options: unknown) => void writes.push({ path: `${name}/${id}`, doc, options }) }),
    }),
  },
}));

import { invalidateDashboardOverviewSummaryServer } from '@/lib/services/dashboardOverviewInvalidation.server';
import { DASHBOARD_OVERVIEW_SOURCE_VERSION } from '@/lib/services/dashboardOverviewConstants';
import { ANALISI_SUMMARY_SOURCE_VERSION, STORICO_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';

it('marks the overview, Storico and Analisi stale, each with its own source version', async () => {
  await invalidateDashboardOverviewSummaryServer('u1', 'r');
  expect(writes.map(({ path, doc, options }) => ({ path, version: doc.sourceVersion, reason: doc.lastInvalidationReason, options }))).toEqual([
    { path: 'dashboardOverviewSummaries/u1', version: DASHBOARD_OVERVIEW_SOURCE_VERSION, reason: 'r', options: { merge: true } },
    { path: 'storicoSummaries/u1', version: STORICO_SUMMARY_SOURCE_VERSION, reason: 'r', options: { merge: true } },
    { path: 'analisiSummaries/u1', version: ANALISI_SUMMARY_SOURCE_VERSION, reason: 'r', options: { merge: true } },
  ]);
  for (const { doc } of writes) expect(doc.invalidatedAt).toBeInstanceOf(Date);
});
