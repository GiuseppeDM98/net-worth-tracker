'use client';

import { authenticatedFetch } from '@/lib/utils/authFetch';

/**
 * Mark EVERY page summary of the owner stale (`PAGE_SUMMARY_KINDS`: the Panoramica's, Storico's) after a
 * client-side mutation: a writer of a row any of them prints calls it, whatever page it had in mind.
 *
 * The summary document is server-owned, so client-side mutations must go through
 * a private API route rather than writing the materialized collection directly.
 *
 * This helper is intentionally best-effort: the invalidation should never make
 * the primary user action fail after the underlying Firestore write already succeeded.
 */
export async function invalidateDashboardOverviewSummary(
  ownerId: string,
  reason: string
): Promise<void> {
  try {
    // Send the data-owner id so the endpoint invalidates the OWNER's summary,
    // not the caller's — a shared-account delegate mutates the owner's data.
    await authenticatedFetch('/api/dashboard/overview/invalidate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ownerId, reason }),
    });
  } catch (error) {
    console.warn('[dashboardOverviewInvalidation] Failed to mark summary stale:', error);
  }
}
