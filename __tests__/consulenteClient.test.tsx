/**
 * What the Consulente's page shows when it is opened from «Rivedi con il Consulente» (`startFresh`,
 * components/allocation/consulente/ConsulenteClient.tsx): the path over the plan that was there, on that account
 * alone, and then the report of the run started here whatever the browser's clock says. The reads, the run, the path
 * and the report are mocked; the rule is the real `pageShowsReport`.
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ ownerId: 'conto-a' as string | undefined, advice: {} as Record<string, unknown>, run: { state: { kind: 'idle' }, start: () => {}, retry: () => {}, reset: () => {} } as Record<string, unknown> }));
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'conto-a' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: page.ownerId }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
const read = (data: unknown) => ({ data, isLoading: false, isPending: false, isFetching: false, isError: false, error: null, refetch: () => {} });
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => read(null) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => read([]) }));
vi.mock('@/lib/hooks/useGoalData', () => ({ useGoalData: () => read(null) }));
vi.mock('@/lib/hooks/useAllocationAdvice', () => ({ useAllocationAdvice: (ownerId: string) => read(page.advice[ownerId] ?? null) }));
vi.mock('@/components/allocation/consulente/useConsulenteRun', () => ({ useConsulenteRun: () => page.run }));
vi.mock('@/components/allocation/consulente/ConsulenteWizard', () => ({ ConsulenteWizard: () => <p>percorso</p> }));
vi.mock('@/components/allocation/consulente/ConsulenteReport', () => ({ ConsulenteReport: ({ pageId }: { pageId: string | null }) => <p>report {pageId ?? 'copertina'}</p> }));

import { ConsulenteClient } from '@/components/allocation/consulente/ConsulenteClient';

const OPENED_AT = new Date('2026-12-19T12:00:00Z').getTime();
const adviceAt = (minutes: number, status = 'ready') => {
  const at = new Date(OPENED_AT + minutes * 60_000);
  return { status, createdAt: at, updatedAt: at, startedAt: at, answers: {} };
};
const running = { ...page.run, state: { kind: 'running' } };
const ended = { ...page.run, state: { kind: 'done' } };
const shown = () => screen.getByText(/^(percorso|report)/).textContent;

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(OPENED_AT);
  page.ownerId = 'conto-a';
  page.run = { ...page.run, state: { kind: 'idle' } };
  page.advice = { 'conto-a': adviceAt(-60, 'applied'), 'conto-b': adviceAt(-60) };
  window.history.replaceState(null, '', '/dashboard/allocation/consulente?rivedi=1');
});

describe('opened from «Rivedi con il Consulente»', () => {
  // Mutation: `startFresh` handed to every account — the second one's finished report stays behind the path.
  it('hides the plan of the account it was opened on, and no other account’s report', () => {
    const view = render(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('percorso');
    page.ownerId = 'conto-b';
    view.rerender(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('report copertina');
    page.ownerId = 'conto-a';
    view.rerender(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('percorso');
  });

  // Mutation: the two clocks alone — the document reads as born before the opening, and the path stays on the page.
  it('shows the report of the run started here with the browser’s clock ahead of the server’s, after a switch too', () => {
    const view = render(<ConsulenteClient configured startFresh />);
    page.run = running;
    view.rerender(<ConsulenteClient configured startFresh />);
    // The server wrote it two minutes «before» the opening.
    page.advice['conto-a'] = adviceAt(-2);
    view.rerender(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('percorso');
    page.run = ended;
    view.rerender(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('report copertina');
    page.ownerId = 'conto-b';
    view.rerender(<ConsulenteClient configured startFresh />);
    page.ownerId = 'conto-a';
    view.rerender(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('report copertina');
  });

  // Mutation: the page's own parameter read alone, the address not asked.
  it('shows the report when «back» opens it again after the run took `rivedi` off the address', () => {
    window.history.replaceState(null, '', '/dashboard/allocation/consulente');
    render(<ConsulenteClient configured startFresh />);
    expect(shown()).toBe('report copertina');
  });
});

// Mutation: `?pagina=` handed to every account.
it('opens at the page of the address on its own account, and another account on the cover', () => {
  window.history.replaceState(null, '', '/dashboard/allocation/consulente?pagina=obiettivi');
  const view = render(<ConsulenteClient configured />);
  expect(shown()).toBe('report obiettivi');
  page.ownerId = 'conto-b';
  view.rerender(<ConsulenteClient configured />);
  expect(shown()).toBe('report copertina');
  // A reload opens on the second account: the page asked for the first is off the address.
  expect(window.location.search).toBe('');
  // Nor does a page turned on the second one stay for the first.
  window.history.replaceState(null, '', '/dashboard/allocation/consulente?pagina=applica');
  page.ownerId = 'conto-a';
  view.rerender(<ConsulenteClient configured />);
  expect(window.location.search).toBe('');
});
