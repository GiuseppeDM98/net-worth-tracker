import { markPageSummariesStale } from '@/lib/server/materializedSummary';
import { PAGE_SUMMARY_KINDS } from '@/lib/services/pageSummaryKinds';

/**
 * Server-side counterpart of the client's invalidation helper, which reaches it through the route.
 *
 * Marks EVERY page summary of the owner stale, not the overview's alone: a writer never chooses which
 * page it touches, and the cost is a recompute that was not strictly needed. Routes that use the Admin
 * SDK bypass Firestore security rules, so they call it explicitly when they change data a summary reads.
 */
export async function invalidateDashboardOverviewSummaryServer(
  userId: string,
  reason: string
): Promise<void> {
  await markPageSummariesStale(PAGE_SUMMARY_KINDS, userId, reason);
}
