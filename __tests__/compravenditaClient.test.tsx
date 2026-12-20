/**
 * The Compravendita page under a run that stopped halfway (components/assets/compravendita/CompravenditaClient.tsx):
 * the reads that follow the writes can fail too, and the page must not take the path's screen away for them. The
 * reads, the plan and the writes are mocked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ ownerId: 'conto-a', failed: false }));
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'conto-a' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: page.ownerId }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
const read = (data: unknown) => ({ data, isLoading: false, isError: page.failed, refetch: () => {} });
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => read([]) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => read(null) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenseCategories: () => read([]), useExpenses: () => read([]) }));
vi.mock('@/lib/hooks/useCostCenters', () => ({ useCostCenters: () => read([]) }));
vi.mock('@/lib/services/realEstateOperationService', () => ({ executeRealEstatePlan: async () => ({ done: 1, total: 2, failedAt: 1, error: { code: 'unauthenticated' } }) }));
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
});

// Mutation: the failed read shown over the run — «Nulla è stato scritto.», and then a new path with «Conferma» on.
it('keeps the message and the answers when the reads after the writes fail, on that account alone', async () => {
  const context = { todayIso: '2026-12-19', familyMembers: [], splitEnabled: false, assets: [], categories: [], costCenters: [], costCentersEnabled: false, expenses: [], settings: null };
  writeStoredDraft(window.localStorage, 'conto-a', { ...initialDraft(initialAnswers(context)), screen: 'riepilogo' });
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
