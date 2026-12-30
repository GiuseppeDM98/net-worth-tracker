import 'server-only';

import {
  isPageSummaryStale,
  normalizeSummaryDate,
  persistPageSummaryAfterResponse,
  readPageSummary,
} from '@/lib/server/materializedSummary';
import { getExpensesBetween, getSettingsForUser } from '@/lib/server/pageSummaryReads';
import type { ServerTimingRecorder } from '@/lib/server/serverTiming';
import { ANALISI_SUMMARY_KIND, ANALISI_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';
import { computeAnalisiFigures } from '@/lib/utils/analisiFigures';
import {
  analisiSummaryWindow,
  composeAnalisiFirstScreen,
  defaultAnalisiPeriod,
  type AnalisiFirstScreen,
} from '@/lib/utils/analisiFirstScreen';
import { getItalyDate, getItalyMonthYear } from '@/lib/utils/dateHelpers';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import type { AnalisiSummaryPayload } from '@/types/analisiSummary';

/**
 * Analisi's first screen on its default period: the stored summary when it is fresh at `now` (one read),
 * otherwise a recompute from two calendar years of rows, written after the response. `now` is one instant
 * for the whole request, from the freshness test to the payload. `timing`, when given, is marked `db` after
 * each round of reads and `compute` after the payload is built.
 */
export async function getAnalisiSummary(
  userId: string,
  options: { now?: Date; timing?: ServerTimingRecorder } = {}
): Promise<AnalisiSummaryPayload> {
  const { now = new Date(), timing } = options;
  const { summary, readUpdateTime } = await readPageSummary<AnalisiFirstScreen>(ANALISI_SUMMARY_KIND, userId);
  timing?.mark('db');

  if (summary && !isPageSummaryStale(summary, ANALISI_SUMMARY_KIND, now)) {
    timing?.mark('compute');
    return {
      ...summary.payload,
      freshness: {
        source: 'materialized_summary',
        computedAt: normalizeSummaryDate(summary.computedAt).toISOString(),
        sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION,
      },
    };
  }

  // ONE round of reads, both required: a first screen with a missing input is not served.
  const { start, end } = analisiSummaryWindow(now);
  const [settings, expenses] = await Promise.all([getSettingsForUser(userId), getExpensesBetween(userId, start, end)]);
  timing?.mark('db');

  const today = getItalyMonthYear(now);
  const period = defaultAnalisiPeriod(today);
  const historyStartYear = settings?.cashflowHistoryStartYear ?? today.year - 1;
  const figures = computeAnalisiFigures({
    expenses,
    period,
    today,
    dayOfMonth: getItalyDate(now).getDate(),
    now,
    historyStartYear,
  });
  // Firestore refuses `undefined` and `after()` would only log it: the summary would be recomputed at
  // every request. The same cleaned object is what the caller gets.
  const payload = removeUndefinedDeep(composeAnalisiFirstScreen(figures, period, today, historyStartYear));
  timing?.mark('compute');

  persistPageSummaryAfterResponse(
    ANALISI_SUMMARY_KIND,
    userId,
    {
      userId,
      payload,
      updatedAt: now,
      computedAt: now,
      sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION,
      invalidatedAt: null,
      lastInvalidationReason: null,
      debug: { expenseCount: expenses.length },
    },
    readUpdateTime
  );

  return {
    ...payload,
    freshness: {
      source: 'live_recompute',
      computedAt: now.toISOString(),
      sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION,
    },
  };
}
