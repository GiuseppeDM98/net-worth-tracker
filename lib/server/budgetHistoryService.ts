/**
 * Daily capture of every user's budget configuration into
 * `budgetHistory/{userId}/months/{YYYY-MM}` (phase 8 of the daily cron).
 *
 * Server-only: imports firebase-admin. One write per user with a `budgets` document, merged
 * under the month's key, so the record of a month ends up holding the configuration of its
 * last captured day — the "ceiling as it was" that `budgets/{userId}` alone cannot tell. The
 * record is built by the pure layer (lib/utils/budgetHistory.ts), which the Budget tab reads
 * the same way, so the two can never disagree on what a month's ceiling was.
 */

import { adminDb } from '@/lib/firebase/admin';
import type { BudgetHistoryRecord, BudgetItem } from '@/types/budget';
import { DEFAULT_ALERT_THRESHOLDS } from '@/types/budget';
import { buildBudgetHistoryRecord } from '@/lib/utils/budgetHistory';
import { normalizeBudgetItem } from '@/lib/utils/budgetUtils';
import { toDate } from '@/lib/utils/dateHelpers';

export interface BudgetHistoryCaptureResult {
  captured: number;
  skipped: number;
  errors: number;
}

/**
 * Captures the current configuration of every user who has one. A user without a `budgets`
 * document has nothing to record; a failed write is counted and logged, never fatal for the
 * others.
 */
export async function captureBudgetHistory(now: Date, demoUserId?: string): Promise<BudgetHistoryCaptureResult> {
  const result: BudgetHistoryCaptureResult = { captured: 0, skipped: 0, errors: 0 };
  const budgetsSnap = await adminDb.collection('budgets').get();

  for (const doc of budgetsSnap.docs) {
    const userId = doc.id;
    if (demoUserId && userId === demoUserId) {
      result.skipped++;
      continue;
    }
    try {
      const data = doc.data() ?? {};
      const items = ((data.items ?? []) as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem);
      const record = buildBudgetHistoryRecord(
        userId,
        {
          items,
          overallMonthlyAmount: data.overallMonthlyAmount,
          alertsEnabled: data.alertsEnabled,
          alertThresholds: data.alertThresholds,
        },
        now,
      );
      await adminDb.collection('budgetHistory').doc(userId).collection('months').doc(record.month).set(record, { merge: true });
      result.captured++;
    } catch (error) {
      console.error(`[cron] budget history capture failed for user ${userId}:`, error);
      result.errors++;
    }
  }
  return result;
}

/** The records of the twelve months of `year` that exist, January first. Twelve reads by id: a missing month is no record. */
export async function readBudgetHistoryYear(userId: string, year: number): Promise<BudgetHistoryRecord[]> {
  const months = adminDb.collection('budgetHistory').doc(userId).collection('months');
  const keys = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
  const snaps = await Promise.all(keys.map((key) => months.doc(key).get()));
  const records: BudgetHistoryRecord[] = [];
  snaps.forEach((snap, index) => {
    const data = snap.data();
    if (!snap.exists || !data) return;
    const record: BudgetHistoryRecord = {
      userId,
      month: keys[index],
      items: ((data.items ?? []) as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem),
      alertsEnabled: data.alertsEnabled ?? true,
      alertThresholds: data.alertThresholds ?? DEFAULT_ALERT_THRESHOLDS,
      capturedAt: toDate(data.capturedAt),
    };
    if (typeof data.overallMonthlyAmount === 'number') record.overallMonthlyAmount = data.overallMonthlyAmount;
    records.push(record);
  });
  return records;
}
