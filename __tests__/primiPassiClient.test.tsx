/**
 * The first steps' host (components/primi-passi/PrimiPassiClient.tsx, 2026-12-15): the demo gets its sentence and
 * no door, and never migrates the ledger; flags the payload does not carry, or a failed read, are an error that
 * says nothing was written — never three steps «Da fare». The hooks are mocked; the wizard is a marker.
 *
 * Mutation that turned it red: the wizard rendered on a null `passi`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { state, ensure } = vi.hoisted(() => ({
  state: {
    demo: false,
    flags: { assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false } as Record<string, unknown>,
    overviewError: false,
  },
  ensure: vi.fn<(ownerId: string | undefined) => { ledgerMeta: null; isLoading: boolean; isError: boolean; settling: boolean }>(() => ({
    ledgerMeta: null,
    isLoading: false,
    isError: false,
    settling: false,
  })),
}));

const query = (data: unknown, isError = false) => ({ data, isLoading: false, isError, refetch: vi.fn() });

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'owner-1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'owner-1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => state.demo }));
vi.mock('@/lib/hooks/useDashboardOverview', () => ({
  useDashboardOverview: () => query(state.overviewError ? undefined : { flags: state.flags }, state.overviewError),
}));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => query([]) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => query({ targets: null }) }));
vi.mock('@/lib/hooks/useEnsureAssetLedger', () => ({ useEnsureAssetLedger: (ownerId: string | undefined) => ensure(ownerId) }));
vi.mock('@/components/layout/PageHeader', () => ({ PageHeader: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('@/components/primi-passi/PrimiPassiWizard', () => ({ PrimiPassiWizard: () => <div>WIZARD</div> }));

import { PrimiPassiClient } from '@/components/primi-passi/PrimiPassiClient';

beforeEach(() => {
  state.demo = false;
  state.flags = { assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false };
  state.overviewError = false;
  ensure.mockClear();
});

describe('PrimiPassiClient', () => {
  it('the flags read: the wizard, the ledger ensured for the owner', () => {
    render(<PrimiPassiClient />);
    expect(screen.getByText('WIZARD')).toBeTruthy();
    expect(ensure).toHaveBeenLastCalledWith('owner-1');
  });

  it('the demo: its sentence, no door, the ledger hook idle', () => {
    state.demo = true;
    render(<PrimiPassiClient />);
    expect(screen.getByText('I primi passi non servono nell\'account demo: qui i dati ci sono già.')).toBeTruthy();
    expect(screen.queryByText('WIZARD')).toBeNull();
    expect(screen.queryByRole('button', { name: /Aggiungi/ })).toBeNull();
    expect(ensure).toHaveBeenLastCalledWith(undefined);
  });

  it('a summary without `hasExpenses`: the error, nothing written, no steps', () => {
    delete state.flags.hasExpenses;
    render(<PrimiPassiClient />);
    expect(screen.getByText(/Nulla è stato scritto\./)).toBeTruthy();
    expect(screen.queryByText('WIZARD')).toBeNull();
  });

  it('a failed read of the overview: the same error', () => {
    state.overviewError = true;
    render(<PrimiPassiClient />);
    expect(screen.getByText(/Nulla è stato scritto\./)).toBeTruthy();
    expect(screen.queryByText('WIZARD')).toBeNull();
  });
});
