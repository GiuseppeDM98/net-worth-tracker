/**
 * «Import CSV» after a failure: the plan it held may name categories the attempt has already created, so a retry
 * starts from the file; rows that could not be taken back stay undoable. Seen red with the old catch (back to the
 * preview, whose «Importa» wrote the rows a second time).
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { commit, undo, toast } = vi.hoisted(() => ({ commit: vi.fn(), undo: vi.fn(), toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: {} }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'u1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/hooks/useExpenses', () => ({ categoriesQueryOptions: () => ({ queryKey: ['categories'], queryFn: async () => [] }) }));
vi.mock('@/lib/services/expenseCategoryService', () => ({ createCategory: vi.fn(), newSubCategoryId: vi.fn(), updateCategory: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('@/lib/services/expenseImportService', async (original) => ({ ...(await original<typeof import('@/lib/services/expenseImportService')>()), commitImportPlan: commit, deleteExpensesByImportBatch: undo }));

import ExpenseImportSection from '@/components/settings/ExpenseImportSection';
import { ImportInterruptedError } from '@/lib/services/expenseImportService';
import { buildTemplateCsv } from '@/lib/utils/expenseImport';

beforeEach(() => vi.clearAllMocks());

async function failWith(error: Error) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  commit.mockRejectedValue(error);
  const onImported = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ExpenseImportSection onImported={onImported} /></QueryClientProvider>);
  const csv = buildTemplateCsv();
  const file = Object.assign(new File([csv], 'spese.csv', { type: 'text/csv' }), { text: async () => csv });
  fireEvent.change(screen.getByLabelText('Carica file CSV storico spese'), { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: /^Importa \d+ voci$/ }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  return onImported;
}

it('goes back to the file when nothing was left written, and rereads the lists', async () => {
  const onImported = await failWith(new Error('refused'));
  expect(screen.getByRole('button', { name: 'Carica file CSV' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /voci$/ })).toBeNull();
  expect(onImported).toHaveBeenCalledTimes(1);
});

it('says the interruption and offers «Annulla import» on the rows left behind', async () => {
  const onImported = await failWith(new ImportInterruptedError({ importBatchId: 'b1', created: 400 }));
  expect(screen.getByText('Importazione interrotta.')).toBeTruthy();
  expect(screen.queryByText(/Importate/)).toBeNull();
  // Another file would drop the batch id.
  expect(screen.queryByRole('button', { name: /^Importa/ })).toBeNull();
  expect(onImported).toHaveBeenCalledTimes(1);
  // An undo that fails half way rereads the lists too.
  undo.mockRejectedValue(new Error('refused'));
  fireEvent.click(screen.getByRole('button', { name: 'Annulla import' }));
  await waitFor(() => expect(onImported).toHaveBeenCalledTimes(2));
});
