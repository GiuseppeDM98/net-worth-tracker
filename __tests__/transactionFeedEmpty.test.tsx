/**
 * Tracciamento's empty period names its next step (The Absence-Has-Three-Names Rule): the feed and the
 * table draw the ONE action they are handed only when no filter is active, both print the same
 * sentence, and the button fires the event the header's «Nuova Spesa» already fires — disabled, and
 * saying why, in the demo.
 *
 * Seen red by passing `action` to `EmptyState` whatever the filters say (the filtered-empty case then
 * drew the button), by firing another event name, and by dropping the demo's `disabled`.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/services/expenseService', () => ({
  deleteExpenseRows: vi.fn(), getFeeOf: vi.fn(), getFeesOf: vi.fn(), deleteRecurringExpenses: vi.fn(),
  deleteInstallmentExpenses: vi.fn(), getExpensesByRecurringParentId: vi.fn(), getExpensesByInstallmentParentId: vi.fn(),
}));
vi.mock('@/lib/services/cashBalanceReconciliation', () => ({ reverseAppliedBalances: vi.fn() }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));

import { EmptyPeriodAddButton } from '@/components/cashflow/EmptyPeriodAddButton';
import { TransactionFeed } from '@/components/cashflow/TransactionFeed';
import { ExpenseTable } from '@/components/expenses/ExpenseTable';

const NOW = new Date('2026-04-15T12:00:00Z');
const SENTENCE = 'Nessun movimento registrato nel periodo.';
const FILTERED = 'Nessun movimento passa i filtri applicati: azzerali per rivedere il periodo intero.';
const ACTION = <button type="button">Azione di prova</button>;

function withQuery(ui: ReactNode) {
  return <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
}

function feed(hasActiveFilters: boolean) {
  return (
    <TransactionFeed
      transactions={[]} now={NOW} totalCount={0} showCount={20} onLoadMore={() => {}} grouped onEdit={() => {}}
      onDelete={() => {}} isDemo={false} hasActiveFilters={hasActiveFilters} categoryMetaMap={new Map()}
      emptyAction={ACTION}
    />
  );
}

function table(hasActiveFilters: boolean) {
  return withQuery(
    <ExpenseTable expenses={[]} now={NOW} onEdit={() => {}} onRefresh={() => {}} hasActiveFilters={hasActiveFilters} emptyAction={ACTION} />,
  );
}

describe('the empty period of the feed', () => {
  it('draws the action under the sentence when no filter is active', () => {
    render(feed(false));
    expect(screen.getByText(SENTENCE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Azione di prova' })).toBeTruthy();
  });

  it('draws no action when the filters match nothing', () => {
    render(feed(true));
    expect(screen.getByText(FILTERED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Azione di prova' })).toBeNull();
  });
});

describe('the empty period of the table', () => {
  it('draws the action under the same sentence when no filter is active', () => {
    render(table(false));
    expect(screen.getByText(SENTENCE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Azione di prova' })).toBeTruthy();
  });

  it('draws no action when the filters match nothing', () => {
    render(table(true));
    expect(screen.getByText(FILTERED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Azione di prova' })).toBeNull();
  });
});

describe('EmptyPeriodAddButton', () => {
  it('fires the add-expense event once on a press', () => {
    const heard = vi.fn();
    window.addEventListener('cashflow:add-expense', heard);
    render(<EmptyPeriodAddButton isDemo={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi una voce' }));
    window.removeEventListener('cashflow:add-expense', heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('is disabled in the demo and says why in its name', () => {
    const heard = vi.fn();
    window.addEventListener('cashflow:add-expense', heard);
    render(<EmptyPeriodAddButton isDemo />);
    const button = screen.getByRole('button', { name: 'Aggiungi una voce — non disponibile in modalità demo' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    window.removeEventListener('cashflow:add-expense', heard);
    expect(heard).not.toHaveBeenCalled();
  });
});
