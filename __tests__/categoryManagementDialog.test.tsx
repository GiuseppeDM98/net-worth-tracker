/**
 * What `CategoryManagementDialog` hands its host when it saves (2026-12): a CREATED category calls
 * `onSuccess` with `{ id, type }` — the id `createCategory` returned and the type the dialog was saved
 * under — and an EDIT calls it with nothing, so a host that selects «the category just created» never
 * selects an edited one. Services mocked; invented names.
 *
 * Seen red by passing `created` on an edit too, and by reporting another id than the one `createCategory`
 * returned.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpenseCategory } from '@/types/expenses';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/services/expenseCategoryService', () => ({
  createCategory: vi.fn(async () => 'new-category-id'),
  updateCategory: vi.fn(async () => undefined),
  newSubCategoryId: () => 'sub-1',
}));
vi.mock('@/lib/services/expenseService', () => ({
  getExpenseCountByCategoryId: vi.fn(async () => 0),
  getExpenseCountBySubCategoryId: vi.fn(async () => 0),
  reassignExpensesSubCategory: vi.fn(),
  TransferBoundaryError: class TransferBoundaryError extends Error {},
}));

import { CategoryManagementDialog } from '@/components/expenses/CategoryManagementDialog';
import { createCategory, updateCategory } from '@/lib/services/expenseCategoryService';

const EXISTING = {
  id: 'cat-1', userId: 'owner-1', name: 'Casa', type: 'fixed', color: '#3b82f6', icon: 'Home', subCategories: [],
} as unknown as ExpenseCategory;

function renderDialog(props: { category?: ExpenseCategory; initialType?: 'fixed' | 'variable' }) {
  const onSuccess = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CategoryManagementDialog open onClose={() => {}} onSuccess={onSuccess} {...props} />
    </QueryClientProvider>,
  );
  return onSuccess;
}

beforeEach(() => vi.clearAllMocks());

describe('CategoryManagementDialog › onSuccess', () => {
  it('a created category reports its id and the type it was saved under', async () => {
    const onSuccess = renderDialog({ initialType: 'variable' });
    fireEvent.change(await screen.findByLabelText('Nome categoria *'), { target: { value: 'Prova' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crea Categoria' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(createCategory).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith({ id: 'new-category-id', type: 'variable' });
  });

  it('an edited category reports nothing', async () => {
    const onSuccess = renderDialog({ category: EXISTING });
    fireEvent.change(await screen.findByLabelText('Nome categoria *'), { target: { value: 'Casa nuova' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva Modifiche' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(updateCategory).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(undefined);
  });
});
