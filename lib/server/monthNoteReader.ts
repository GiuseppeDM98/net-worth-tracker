import 'server-only';
import { fetchAssets, fetchExpenses, fetchPortfolioDocuments, fetchSettings, fetchSnapshots } from '@/lib/services/assistantMonthContextService';
import { createGrowthDriverMeter } from '@/lib/utils/growthDrivers';
import { resolvePensionReturnStart } from '@/lib/utils/pensionReturn';
import { getItalyMonthBoundsUtc } from '@/lib/utils/dateHelpers';
import { SHOCK_HISTORY_MONTHS, type MonthShockInput } from '@/lib/utils/monthShock';

/** Everything `detectMonthShocks` needs for one month, or null when a snapshot of the pair is missing. */
export async function readMonthShockInput(userId: string, year: number, month: number, now: Date): Promise<MonthShockInput | null> {
  const first = year * 12 + (month - 1) - SHOCK_HISTORY_MONTHS;
  const start = getItalyMonthBoundsUtc(Math.floor(first / 12), (first % 12) + 1).start;
  const end = getItalyMonthBoundsUtc(year, month).end;
  const [snapshots, expenses, settings, assets, documents] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, start, end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchPortfolioDocuments(userId),
  ]);
  const before = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const current = snapshots.find((snapshot) => snapshot.year === year && snapshot.month === month);
  const previous = snapshots.find((snapshot) => snapshot.year === before.year && snapshot.month === before.month);
  if (!current || !previous) return null;
  const contributions = documents.pensionContributions;
  const meter = createGrowthDriverMeter({
    expenses,
    transactions: documents.transactions,
    assets,
    pension: { contributions, startMonth: resolvePensionReturnStart(contributions, settings?.pensionReturnStartMonth) },
    today: now,
  });
  return {
    year, month, previous, current,
    drivers: meter.measure(previous, current),
    marketByAsset: meter.marketByAsset(previous, current),
    assets, expenses, transactions: documents.transactions,
    cashflowHistoryStartYear: settings?.cashflowHistoryStartYear,
  };
}
