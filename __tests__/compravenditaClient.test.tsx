/**
 * The Compravendita page (components/assets/compravendita/CompravenditaClient.tsx): what it shows while the expenses
 * are still on their way or were not read, and under a run that stopped halfway, when the reads that follow the writes
 * can fail too and must not take the path's screen away. The reads, the plan and the writes are mocked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ ownerId: 'conto-a', failed: false, expenses: 'read' as 'read' | 'pending' | 'failed' }));
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'conto-a' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: page.ownerId }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
const read = (data: unknown) => ({ data, isLoading: false, isError: page.failed, refetch: () => {} });
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => read([]) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => read(null) }));
vi.mock('@/lib/hooks/useExpenses', () => ({
  useExpenseCategories: () => read([]),
  useExpenses: () => ({ ...read(page.expenses === 'read' ? [] : undefined), isLoading: page.expenses === 'pending', isError: page.failed || page.expenses === 'failed' }),
}));
vi.mock('@/lib/hooks/useCostCenters', () => ({ useCostCenters: () => read([]) }));
vi.mock('@/lib/services/realEstateOperationService', () => ({ readAssetsFromServer: async () => [], executeRealEstatePlan: async () => ({ done: 1, total: 2, failedAt: 1, error: { code: 'unauthenticated' } }) }));
vi.mock('@/lib/utils/realEstateOperationPlan', async (original) => ({
  ...(await original<typeof import('@/lib/utils/realEstateOperationPlan')>()),
  buildRealEstatePlan: () => ({ steps: [{}, {}], costCenterId: null }),
}));
vi.mock('@/lib/utils/realEstateOperationNarrative', async (original) => ({
  ...(await original<typeof import('@/lib/utils/realEstateOperationNarrative')>()),
  firstScreenRefusal: () => null,
  describePlanStep: () => 'la casa',
  describeFutureRun: () => null,
}));

import { CompravenditaClient } from '@/components/assets/compravendita/CompravenditaClient';
import { initialAnswers, initialDraft, writeStoredDraft } from '@/lib/utils/realEstateOperationDraft';

const tree = () => (
  <QueryClientProvider client={new QueryClient()}>
    <CompravenditaClient />
  </QueryClientProvider>
);
const refusal = () => screen.queryByText(/senza di essi il percorso non può partire/);

beforeEach(() => {
  window.localStorage.clear();
  page.ownerId = 'conto-a';
  page.failed = false;
  page.expenses = 'read';
});

const blank = { todayIso: '2026-12-19', familyMembers: [], splitEnabled: false, assets: [], categories: [], costCenters: [], costCentersEnabled: false, expenses: [], expensesReady: true, settings: null };
const question = () => screen.queryByRole('region', { name: /^Passo \d+ di \d+:/ });
const primary = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

// Mutation: the expenses back among the reads that gate the page.
it('opens on the first question while the expenses are still on their way', () => {
  page.expenses = 'pending';
  render(tree());
  expect(question()?.getAttribute('aria-label')).toMatch(/Operazione$/);
});

// Mutation: no wait on the wizard's primary button.
it('holds «Avanti» on the property screen until the expenses land, and does not advance by itself', () => {
  page.expenses = 'pending';
  writeStoredDraft(window.localStorage, 'conto-a', { ...initialDraft({ ...initialAnswers(blank), propertyName: 'Casa Gabbiano', price: 100000 }), screen: 'immobile' });
  const view = render(tree());
  expect(primary('Leggo i movimenti…').disabled).toBe(true);
  expect(screen.getByText('Sto leggendo i movimenti del conto: poi puoi andare avanti.')).toBeTruthy();
  page.expenses = 'read';
  view.rerender(tree());
  expect(primary('Avanti').disabled).toBe(false);
  expect(screen.queryByText(/Sto leggendo i movimenti del conto/)).toBeNull();
  expect(question()?.getAttribute('aria-label')).toMatch(/Immobile$/);
});

// Mutation: no skeleton branch in the wizard.
it('shows the path’s skeleton on a restored later screen until the expenses are in', () => {
  page.expenses = 'pending';
  writeStoredDraft(window.localStorage, 'conto-a', { ...initialDraft(initialAnswers(blank)), screen: 'costi' });
  const view = render(tree());
  expect(question()).toBeNull();
  expect(screen.getByRole('status', { name: 'Caricamento' })).toBeTruthy();
  page.expenses = 'read';
  view.rerender(tree());
  expect(question()?.getAttribute('aria-label')).toMatch(/Costi$/);
});

// Mutation: `|| expensesQuery.isError` dropped from the page's failed read.
it('says the page’s notice when the expenses are not read', () => {
  page.expenses = 'failed';
  render(tree());
  expect(refusal()).not.toBeNull();
  expect(question()).toBeNull();
});

// Mutation: the failed read shown over the run — «Nulla è stato scritto.», and then a new path with «Conferma» on.
it('keeps the message and the answers when the reads after the writes fail, on that account alone', async () => {
  writeStoredDraft(window.localStorage, 'conto-a', { ...initialDraft(initialAnswers(blank)), screen: 'riepilogo' });
  const view = render(tree());
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Conferma' })));
  page.failed = true;
  view.rerender(tree());
  expect(screen.getByText(/Mi sono fermato al passo 2 di 2 .* La sessione è scaduta\. /)).toBeTruthy();
  expect(refusal()).toBeNull();
  page.ownerId = 'conto-b';
  view.rerender(tree());
  expect(refusal()).not.toBeNull();
  // Back on the first account its path is new: a failed read is said again.
  page.ownerId = 'conto-a';
  view.rerender(tree());
  expect(refusal()).not.toBeNull();
});
