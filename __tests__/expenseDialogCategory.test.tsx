/**
 * The category just created from the expense form is the one the form selects (2026-12): the nested
 * dialog's `onSuccess` hands `{ id, type }`, and `ExpenseDialog` — after the reload of the list, so the
 * combobox finds the option it shows — sets `categoryId` and clears the sub-category, but only when the
 * created category is of the form's type. The nested dialog is a stub that captures `onSuccess`; the
 * reload is a promise the test resolves by hand; invented categories.
 *
 * Seen red by selecting before the reload resolves, and by dropping the type check.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const NOW = new Date('2026-11-01T10:00:00Z');

const { reads, nested } = vi.hoisted(() => ({
  reads: { categories: [] as unknown[] },
  nested: { onSuccess: null as null | ((created?: { id: string; type: string }) => Promise<void> | void) },
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenseCategories: () => ({ data: reads.categories, isLoading: false }) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [] }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: null }) }));
vi.mock('@/lib/hooks/useCostCenters', () => ({ useCostCenters: () => ({ data: [] }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/expenses/CategoryManagementDialog', () => ({
  CategoryManagementDialog: (props: { onSuccess?: (created?: { id: string; type: string }) => Promise<void> | void }) => {
    nested.onSuccess = props.onSuccess ?? null;
    return null;
  },
}));

import { ExpenseDialog } from '@/components/expenses/ExpenseDialog';

const field = (id: string) => document.getElementById(id) as HTMLInputElement | null;

/** Opens the form on a «Spesa non necessaria» (type `variable`) and returns the reload the test settles. */
async function openForm() {
  const client = new QueryClient();
  let settleReload: () => void = () => {};
  const reload = new Promise<void>((resolve) => { settleReload = resolve; });
  vi.spyOn(client, 'invalidateQueries').mockImplementation(() => reload);
  render(
    <QueryClientProvider client={client}>
      <ExpenseDialog open onClose={() => {}} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('radio', { name: /^Spesa non necessaria/ }));
  await waitFor(() => expect(field('categoryId')).not.toBeNull());
  return { settleReload };
}

beforeEach(() => {
  reads.categories = [
    { id: 'c0', userId: 'owner-1', name: 'Cibo', type: 'variable', subCategories: [], createdAt: NOW, updatedAt: NOW },
  ];
  nested.onSuccess = null;
});

describe('ExpenseDialog › the category created from the form', () => {
  it('selects it once the list has reloaded, and clears the sub-category', async () => {
    const { settleReload } = await openForm();
    expect(field('categoryId')?.value).toBe('');

    // The list already holds the new category (as the hook does once the reload lands): the ORDER is what
    // is asserted — nothing is selected while the reload is pending.
    reads.categories = [
      ...(reads.categories as object[]),
      { id: 'c1', userId: 'owner-1', name: 'Nuova', type: 'variable', subCategories: [], createdAt: NOW, updatedAt: NOW },
    ];
    let done: Promise<void> | void = undefined;
    act(() => { done = nested.onSuccess?.({ id: 'c1', type: 'variable' }); });
    expect(field('categoryId')?.value).toBe('');

    await act(async () => { settleReload(); await done; });
    await waitFor(() => expect(field('categoryId')?.value).toBe('Nuova'));
    expect(field('subCategoryId')?.value ?? '').toBe('');
  });

  it('leaves the selection alone when the created category is of another type', async () => {
    const { settleReload } = await openForm();
    // Listed under the form's type on purpose: the combobox would hide a really-income category whatever the
    // form's value is, so only this shape lets the test see a selection that should not have happened.
    reads.categories = [
      ...(reads.categories as object[]),
      { id: 'c2', userId: 'owner-1', name: 'Stipendio', type: 'variable', subCategories: [], createdAt: NOW, updatedAt: NOW },
    ];
    let done: Promise<void> | void = undefined;
    act(() => { done = nested.onSuccess?.({ id: 'c2', type: 'income' }); });
    await act(async () => { settleReload(); await done; });
    expect(field('categoryId')?.value).toBe('');
  });

  it('leaves the selection alone when the dialog reports nothing (an edit)', async () => {
    const { settleReload } = await openForm();
    let done: Promise<void> | void = undefined;
    act(() => { done = nested.onSuccess?.(); });
    await act(async () => { settleReload(); await done; });
    expect(field('categoryId')?.value).toBe('');
  });
});
