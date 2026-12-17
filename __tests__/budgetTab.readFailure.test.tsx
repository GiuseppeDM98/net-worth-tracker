/**
 * Cashflow › Budget, the failed read of the configuration (2026-12-16): when `useBudgetConfig` reports
 * `loadFailed` the tab shows ITS notice — the budgets were not read, so the page can neither show nor edit
 * them — and never the tiles, whose autosave would replace the stored budgets with an empty list. The hook's
 * side (no save after a failed first read) is pinned in `__tests__/useBudgetConfig.test.tsx`; here only the
 * tab's branch. Every data hook is mocked: what is under test is which notice wins.
 *
 * Seen red with its mutation (2026-12-16): the `budget.loadFailed` branch removed from BudgetTab.tsx (the
 * tab then rendered the expenses' notice, or its tiles).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
const state = vi.hoisted(() => ({ budgetFailed: true, expensesFailed: false }));
vi.mock('@/lib/hooks/useBudgetConfig', () => ({
  useBudgetConfig: () => ({
    items: [],
    overallMonthlyAmount: undefined,
    alertsEnabled: true,
    alertThresholds: [80, 100],
    reviewedYear: undefined,
    loading: false,
    loadFailed: state.budgetFailed,
    saveStatus: 'idle',
    validation: { valid: true },
    upsertItem: vi.fn(),
    deleteItem: vi.fn(),
    setOverall: vi.fn(),
    setAlertsEnabled: vi.fn(),
    setAlertThresholds: vi.fn(),
  }),
}));
vi.mock('@/lib/hooks/useExpenses', () => ({
  useExpensesInRange: () => ({ data: [], isLoading: false, isError: state.expensesFailed }),
}));
vi.mock('@/lib/hooks/useBudgetHistory', () => ({ useBudgetHistory: () => ({ data: [] }) }));

import { BudgetTab } from '@/components/cashflow/BudgetTab';

function renderTab() {
  return render(
    <BudgetTab categories={[]} categoriesLoading={false} categoriesFailed={false} historyStartYear={2025} userId="owner-1" active assistantShown={false} />,
  );
}

afterEach(() => {
  cleanup();
  state.budgetFailed = true;
  state.expensesFailed = false;
});

describe('BudgetTab — the configuration was not read', () => {
  it('shows the budgets notice, not the tiles', () => {
    renderTab();
    expect(screen.getByText(/I budget non sono stati letti: la pagina non può mostrarli né modificarli\./)).toBeTruthy();
    expect(screen.queryByText(/I movimenti non sono stati letti/)).toBeNull();
  });

  it('wins over a failed expenses read too: the budgets are the reason nothing can be edited', () => {
    state.expensesFailed = true;
    renderTab();
    expect(screen.getByText(/I budget non sono stati letti/)).toBeTruthy();
    expect(screen.queryByText(/I movimenti non sono stati letti/)).toBeNull();
  });

  it('with the budgets read and the expenses failed, the expenses notice stays', () => {
    state.budgetFailed = false;
    state.expensesFailed = true;
    renderTab();
    expect(screen.getByText(/I movimenti non sono stati letti/)).toBeTruthy();
    expect(screen.queryByText(/I budget non sono stati letti/)).toBeNull();
  });
});
