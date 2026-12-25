/**
 * A «Riprova» pressed offline: React Query drops the error and PAUSES the read — not loading, no
 * row. Answered as «ready», the surface would draw the empty ledger its own notice had just denied.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { CostCenter } from '@/types/costCenters';

const getAllExpenses = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/services/expenseService', () => ({ getAllExpenses }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));

import { LinkExpensesDialog } from '@/components/cashflow/cost-centers/LinkExpensesDialog';

describe('a retried read with no network', () => {
  it('should keep «Collega spese» waiting instead of saying there is nothing to link', async () => {
    getAllExpenses.mockRejectedValue(new Error('offline'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.mount();
    render(
      <QueryClientProvider client={client}>
        <LinkExpensesDialog open costCenter={{ id: 'c1', name: 'Casa' } as CostCenter} onClose={() => {}} onLink={async () => {}} />
      </QueryClientProvider>,
    );
    const retry = await screen.findByRole('button', { name: 'Riprova' });

    onlineManager.setOnline(false);
    fireEvent.click(retry);

    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Riprova' })).toBeNull());
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    onlineManager.setOnline(true);
  });

  // The two pages are too large to mount: held on the source, where the gate lives.
  it.each([
    ['components/cashflow/CashflowPageClient.tsx', /isPending: expensesLoading,[\s\S]*isPending: categoriesLoading,[\s\S]*const loading = expensesLoading \|\| categoriesLoading;/],
    ['components/cashflow/ExpenseSplitTab.tsx', /isPending: loading, isError: loadFailed/],
  ])('should gate %s on a pending read, paused ones included', (file, gate) => {
    expect(readFileSync(file, 'utf8')).toMatch(gate);
  });

  // Dividendi reads neither the expenses nor the categories: their pause is not its wait.
  it('should keep Dividendi’s wait to its own two reads', () => {
    const page = readFileSync('components/cashflow/CashflowPageClient.tsx', 'utf8');
    expect(page).toMatch(/isPending: assetsLoading,[\s\S]*isPending: dividendsLoading,/);
    expect(page).toContain('loading={dividendsLoading || assetsLoading}');
  });

  it('should reread the tab’s one request, not the page’s other keys, from Dividendi’s measure notices', () => {
    const tab = readFileSync('components/dividends/DividendTrackingTab.tsx', 'utf8');
    expect(tab.match(/onRetry=\{\(\) => void rereadStats\(\)\}/g)).toHaveLength(2);
  });
});
