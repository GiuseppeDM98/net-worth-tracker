/**
 * «Import CSV» after a failure: the plan it held may name categories the attempt has already created, so a retry
 * starts from the file; rows that could not be taken back stay undoable. Seen red with the old catch (back to the
 * preview, whose «Importa» wrote the rows a second time).
 */
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { commit, undo, toast } = vi.hoisted(() => ({ commit: vi.fn(), undo: vi.fn(), toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: {} }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'u1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/hooks/useExpenses', () => ({ categoriesQueryOptions: () => ({ queryKey: ['categories'], queryFn: async () => [] }) }));
vi.mock('@/lib/services/expenseCategoryService', () => ({ createCategory: vi.fn(), getAllCategories: async () => [], newSubCategoryId: vi.fn(), updateCategory: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('@/lib/services/expenseImportService', async (original) => ({ ...(await original<typeof import('@/lib/services/expenseImportService')>()), commitImportPlan: commit, deleteExpensesByImportBatch: undo }));

import ExpenseImportSection, { type ImportRun } from '@/components/settings/ExpenseImportSection';
import { ImportInterruptedError } from '@/lib/services/expenseImportService';
import { buildTemplateCsv } from '@/lib/utils/expenseImport';

beforeEach(() => vi.clearAllMocks());

/** Spese under the page's tabs: the panel drops the tile when another tab opens, the host stays. */
function Host({ onImported }: { onImported: () => void }) {
  const [run, setRun] = useState<ImportRun | null>(null);
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>cambia scheda</button>
      {open && <ExpenseImportSection run={run} onRunChange={setRun} onImported={onImported} />}
    </>
  );
}

/** Up to the press on «Importa»; `commit` is what the test made it. */
async function startImport() {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const onImported = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><Host onImported={onImported} /></QueryClientProvider>);
  const csv = buildTemplateCsv();
  const file = Object.assign(new File([csv], 'spese.csv', { type: 'text/csv' }), { text: async () => csv });
  fireEvent.change(screen.getByLabelText('Carica file CSV storico spese'), { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: /^Importa \d+ voci$/ }));
  return onImported;
}

async function failWith(error: Error) {
  commit.mockRejectedValue(error);
  const onImported = await startImport();
  await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  return onImported;
}

const switchTab = () => fireEvent.click(screen.getByRole('button', { name: 'cambia scheda' }));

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
  // Another tab and back: the rows are still there, and so is the only way to take them back.
  fireEvent.click(screen.getByRole('button', { name: 'cambia scheda' }));
  expect(screen.queryByText('Importazione interrotta.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'cambia scheda' }));
  expect(screen.getByText('Importazione interrotta.')).toBeTruthy();
  // An undo that fails half way rereads the lists too.
  undo.mockRejectedValue(new Error('refused'));
  fireEvent.click(screen.getByRole('button', { name: 'Annulla import' }));
  await waitFor(() => expect(onImported).toHaveBeenCalledTimes(2));
  expect(screen.getByText('Importazione interrotta.')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Annulla import' }) as HTMLButtonElement).disabled).toBe(false);
});

// Seen red with the run's state back in the tile: it offered a new file over the import being written.
it('is still writing, then still undoable, across a change of tab, and starts nothing over it', async () => {
  let land: (batch: { importBatchId: string; created: number }) => void = () => {};
  commit.mockReturnValue(new Promise((resolve) => (land = resolve)));
  await startImport();
  switchTab();
  switchTab();
  expect(screen.getByText('Importazione in corso…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Carica file CSV' })).toBeNull();
  land({ importBatchId: 'b1', created: 3 });
  expect(await screen.findByText('Importate 3 transazioni.')).toBeTruthy();

  let removed: (count: number) => void = () => {};
  undo.mockReturnValue(new Promise((resolve) => (removed = resolve)));
  fireEvent.click(screen.getByRole('button', { name: 'Annulla import' }));
  switchTab();
  switchTab();
  expect((screen.getByRole('button', { name: 'Annulla import' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Importa un altro file' }) as HTMLButtonElement).disabled).toBe(true);
  removed(3);
  expect(await screen.findByRole('button', { name: 'Carica file CSV' })).toBeTruthy();
});
