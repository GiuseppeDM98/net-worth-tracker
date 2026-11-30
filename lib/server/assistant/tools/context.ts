import 'server-only';
import { adminDb } from '@/lib/firebase/admin';
import { fetchBudgetConfig, fetchCashflowBlockInputs, fetchCostCenters } from '@/lib/services/assistantMonthContextService';
import { getAllDividends } from '@/lib/services/dividendService';
import { getAssetTransactionsAdmin, getUserAssetsAdmin, getUserSnapshotsAdmin } from '@/lib/server/assetAdminRepository';
import { readDailyPoints } from '@/lib/server/dailySnapshotStore';
import { buildCashflowBlock, formatCashflowBlockForPrompt } from '@/lib/utils/cashflowBlock';
import { queryClockOf } from '@/lib/utils/assistantExpenseQueries';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import { UNREADABLE, type AssistantPortfolioReads, type AssistantToolContext } from './define';

/** What the caller knows of the user's preferences: the route passes its own, the email none. */
export interface AssistantTurnOptions {
  /** As the message's bundle reads it; default false. */
  includeDummySnapshots?: boolean;
}

/**
 * One read shared by every caller of a request: the calls of one round run together and await the
 * same promise. A rejected read is dropped from the memo, so the next call reads again — a failure
 * of one tool is not the answer of every later one.
 */
function memoised<T>(read: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (pending) return pending;
    const started = read();
    pending = started;
    started.catch(() => {
      if (pending === started) pending = null;
    });
    return started;
  };
}

/**
 * The portfolio's reads, LAZY (2026-11-30): a question about spending pays nothing for them, a
 * question about trades pays them once per request — the portfolio documents once, the daily
 * archive once per window. Exported for the tests of the memo.
 */
export function lazyPortfolioReads(userId: string): Pick<AssistantToolContext, 'portfolio' | 'daily'> {
  const portfolio = memoised<AssistantPortfolioReads>(async () => {
    const [assets, trades, snapshots, dividends] = await Promise.all([
      getUserAssetsAdmin(userId),
      getAssetTransactionsAdmin(userId),
      getUserSnapshotsAdmin(userId),
      getAllDividends(userId),
    ]);
    return { assets, trades, dividends, snapshots };
  });
  const windows = new Map<string, () => Promise<DailyPoint[]>>();
  const daily = (fromIso: string, toIso: string) => {
    const key = `${fromIso}|${toIso}`;
    let read = windows.get(key);
    if (!read) {
      read = memoised(() => readDailyPoints(adminDb, userId, fromIso, toIso));
      windows.set(key, read);
    }
    return read();
  };
  return { portfolio, daily };
}

/**
 * What the tools read, read ONCE per request, before the first model round: the whole recorded
 * cashflow is the read the CASHFLOW 12 MESI block already makes, so the block and the tools share
 * it — one expense query a message, as before the tools. The budget and the centres are read beside
 * it, all three started together; a failure of either is logged and becomes `UNREADABLE` (only its
 * tool answers with an error), a failure of the expenses is the caller's: a 500, as today. The
 * portfolio and the daily archive are read only when a tool asks (`lazyPortfolioReads`).
 */
async function readTurn(userId: string, now: Date, options: AssistantTurnOptions): Promise<{ toolContext: AssistantToolContext; cashflowBlock: string }> {
  const sideReads = Promise.allSettled([fetchCostCenters(userId), fetchBudgetConfig(userId)]);
  const [{ expenses, ...input }, [centers, budget]] = await Promise.all([fetchCashflowBlockInputs(userId, now), sideReads]);
  if (centers.status === 'rejected') console.error('[assistant] cost centres unreadable for the tools', centers.reason);
  if (budget.status === 'rejected') console.error('[assistant] budget unreadable for the tools', budget.reason);
  const todayIso = getItalyDateIso(now);
  return {
    toolContext: {
      userId,
      todayIso,
      now,
      clock: queryClockOf(todayIso, input.settings?.cashflowHistoryStartYear),
      expenses,
      categories: input.categories,
      costCenters: centers.status === 'fulfilled' ? centers.value : UNREADABLE,
      budgetConfig: budget.status === 'fulfilled' ? budget.value : UNREADABLE,
      costCentersEnabled: input.settings?.costCentersEnabled === true,
      ...lazyPortfolioReads(userId),
      includeDummySnapshots: options.includeDummySnapshots ?? false,
    },
    cashflowBlock: formatCashflowBlockForPrompt(buildCashflowBlock(expenses, input)),
  };
}

/** The tools' context and the CASHFLOW block from the same expense read: the route's one call. */
export async function readAssistantTurnData(
  userId: string,
  now: Date,
  options: AssistantTurnOptions = {},
): Promise<{ toolContext: AssistantToolContext; cashflowBlock: string }> {
  return readTurn(userId, now, options);
}

/** The context alone, for a caller with no chat turn (the spending-review email). */
export async function buildAssistantToolContext(userId: string, now: Date, options: AssistantTurnOptions = {}): Promise<AssistantToolContext> {
  return (await readTurn(userId, now, options)).toolContext;
}
