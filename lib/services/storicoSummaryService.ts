import 'server-only';

import { getAssetTransactionsAdmin, getPensionContributionsAdmin } from '@/lib/server/assetAdminRepository';
import {
  isPageSummaryStale,
  normalizeSummaryDate,
  persistPageSummaryAfterResponse,
  readPageSummary,
} from '@/lib/server/materializedSummary';
import {
  getAllExpensesForUser,
  getAssetsForUser,
  getSettingsForUser,
  getSnapshotsForUser,
} from '@/lib/server/pageSummaryReads';
import type { ServerTimingRecorder } from '@/lib/server/serverTiming';
import { STORICO_SUMMARY_KIND, STORICO_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import {
  composeStoricoFirstScreen,
  computeStoricoFirstScreenParts,
  type StoricoFirstScreen,
} from '@/lib/utils/storicoFirstScreen';
import type { StoricoSummaryPayload } from '@/types/storicoSummary';

/**
 * Storico's first screen: the stored summary when it is fresh at `now` (one read), otherwise a recompute
 * whose summary is written after the response. `now` is one instant for the whole request, from the
 * freshness test to the payload. `timing`, when given, is marked `db` after each round of reads and
 * `compute` after the payload is built.
 */
export async function getStoricoSummary(
  userId: string,
  options: { now?: Date; timing?: ServerTimingRecorder } = {}
): Promise<StoricoSummaryPayload> {
  const { now = new Date(), timing } = options;
  const { summary, readUpdateTime } = await readPageSummary<StoricoFirstScreen>(STORICO_SUMMARY_KIND, userId);
  timing?.mark('db');

  if (summary && !isPageSummaryStale(summary, STORICO_SUMMARY_KIND, now)) {
    timing?.mark('compute');
    return {
      ...summary.payload,
      freshness: {
        source: 'materialized_summary',
        computedAt: normalizeSummaryDate(summary.computedAt).toISOString(),
        sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
      },
    };
  }

  // ONE round of reads, every one required: a first screen with a missing input is not served. The strip prints
  // the Driver's savings alone, but the Driver is built whole, by the page's own function on the page's own inputs.
  const [snapshots, assets, settings, expenses, transactions, pensionContributions] = await Promise.all([
    getSnapshotsForUser(userId),
    getAssetsForUser(userId),
    getSettingsForUser(userId),
    getAllExpensesForUser(userId),
    getAssetTransactionsAdmin(userId),
    getPensionContributionsAdmin(userId),
  ]);
  timing?.mark('db');

  // Firestore refuses `undefined` and `after()` would only log it: the summary would be recomputed at
  // every request. The same cleaned object is what the caller gets.
  const payload = removeUndefinedDeep(
    composeStoricoFirstScreen(
      computeStoricoFirstScreenParts({ snapshots, expenses, transactions, assets, pensionContributions, settings, now })
    )
  );
  timing?.mark('compute');

  persistPageSummaryAfterResponse(
    STORICO_SUMMARY_KIND,
    userId,
    {
      userId,
      payload,
      updatedAt: now,
      computedAt: now,
      sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
      invalidatedAt: null,
      lastInvalidationReason: null,
      debug: { snapshotCount: snapshots.length, expenseCount: expenses.length },
    },
    readUpdateTime
  );

  return {
    ...payload,
    freshness: {
      source: 'live_recompute',
      computedAt: now.toISOString(),
      sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
    },
  };
}
