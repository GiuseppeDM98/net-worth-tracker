/**
 * ANALISI CASHFLOW PAGE
 *
 * Standalone page extracted from the Cashflow tab in Block 1 (foundation).
 * Owns its own data-fetching so it's usable independently from the Cashflow route.
 *
 * DATA FETCHING:
 * - Expenses + categories: React Query via useExpenses / useExpenseCategories. The expenses are
 *   the WHOLE collection, by declared need (2026-09-30, when Cashflow and FIRE moved to a window
 *   of their own — lib/utils/expenseWindows.ts): the Scheda, the Confronto, the Dettaglio and the
 *   search span the history from the floor on and the Andamento ranks its categories on the rows
 *   after this year too, so on a lived account a window left rows out.
 * - The first screen while they load: `useAnalisiSummary`, the default period as the server keeps it (2026-12).
 * - cashflowHistoryStartYear + spendingRolesEnabled: `useSettings` (the ONE settings key, 2026-09-29;
 *   non-fatal, safe defaults on failure)
 *
 * WHY NOT SHARE STATE WITH THE CASHFLOW PAGE:
 * These are separate routes with separate lifecycles. Categories and settings are the same React
 * Query keys on both; the expenses key is the one Storico and Centri di Costo read, so a visit
 * after either opens on the cache (Tracciamento reads its period's window, not this list).
 */

'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useExpenses, useExpenseCategories } from '@/lib/hooks/useExpenses';
import { useSettings } from '@/lib/hooks/useSettings';
import { useFreshness } from '@/lib/hooks/useFreshness';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAnalisiSummary } from '@/lib/hooks/useAnalisiSummary';
import { getItalyMonthYear } from '@/lib/utils/dateHelpers';
import { AnalisiTab } from '@/components/cashflow/AnalisiTab';
import { PageContainer } from '@/components/layout/PageContainer';

/** The cashflow floor when the settings carry none: last year in the Italian calendar (Cashflow still reads the browser's clock). */
const DEFAULT_HISTORY_START_YEAR = getItalyMonthYear().year - 1;

export default function AnalisiPage() {
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();

  // `isPending`, not `isLoading`: a «Riprova» pressed offline pauses the read, which is then neither loading nor
  // failed, and the page would draw the empty ledger the notice had just denied.
  const expensesQuery = useExpenses(ownerId);
  const { data: allExpenses = [], isPending: expensesLoading, isError: expensesError } = expensesQuery;
  // The taxonomy feeds AnalisiTab directly (entity search + URL-focus label
  // resolution) and shares the RQ cache with the Cashflow page's sibling tabs.
  const categoriesQuery = useExpenseCategories(ownerId);
  const { data: categories = [], isPending: categoriesLoading, isError: categoriesError } = categoriesQuery;

  // The two settings the page reads — the history floor and the 50/30/20 flag — from the ONE
  // settings key every page shares (2026-09-29): a visit after Cashflow opens on the cache.
  const settingsQuery = useSettings(ownerId);
  const { data: settings, isError: settingsError, isFetched: settingsAsked } = settingsQuery;
  // The header's «Aggiornato alle…» while figures restored from the persisted cache are being
  // reread; the tab owns the header, so the reading travels down as a prop.
  const freshness = useFreshness([expensesQuery, categoriesQuery, settingsQuery]);
  // The URL-focus restore in AnalisiTab validates against the floored history, so it
  // must not fire until the DEFINITIVE floor is known — the restore is one-shot and
  // a wrong provisional floor would silently drop a valid bookmarked focus. The flag waits the
  // same way: a provisional `false` would open the Flusso on «Per tipo» and then jump it.
  // A failed read settles on the defaults: non-fatal for the page, as it always was.
  // `isFetched`, which a later reread does not take back: a page already drawn never returns to its skeleton.
  const settingsSettled = settings !== undefined || settingsAsked;
  const cashflowHistoryStartYear = settings?.cashflowHistoryStartYear ?? DEFAULT_HISTORY_START_YEAR;
  const spendingRolesEnabled = settings?.spendingRolesEnabled ?? false;

  useEffect(() => {
    if (!settingsError) return;
    // Logged, not shown: the trend charts simply start at last year and the Flusso stays «Per tipo».
    console.error('Failed to load analisi settings, using fallback defaults', {
      userId: ownerId,
      operation: 'loadAnalisiSettings',
    });
  }, [settingsError, ownerId]);

  const loading = expensesLoading || categoriesLoading || !settingsSettled;
  // The server's first screen, shown while the page reads: never asked with the reads already in the browser.
  const summaryQuery = useAnalisiSummary(ownerId, loading);
  // A failed read is not an empty ledger: `= []` above hides the difference, so the flag
  // travels with the data (lib/utils/statesNarrative.ts).
  const loadFailed = expensesError || categoriesError;

  /** «Riprova»: invalidate the keys, never a bare refetch (AGENTS.md § Caching). */
  const reloadData = () => {
    if (!ownerId) return;
    for (const queryKey of [queryKeys.expenses.all(ownerId), queryKeys.expenses.categories(ownerId), queryKeys.settings.all(ownerId), queryKeys.analisi.summary(ownerId)]) {
      queryClient.invalidateQueries({ queryKey });
    }
  };

  return (
    <PageContainer>
      <AnalisiTab
        allExpenses={allExpenses}
        categories={categories}
        loading={loading}
        loadFailed={loadFailed}
        onRetry={reloadData}
        firstScreen={summaryQuery.data ?? null}
        historyStartYear={cashflowHistoryStartYear}
        spendingRolesEnabled={spendingRolesEnabled}
        freshness={freshness}
      />
    </PageContainer>
  );
}
