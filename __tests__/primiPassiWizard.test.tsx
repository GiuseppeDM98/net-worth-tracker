/**
 * The first steps' path (components/primi-passi/PrimiPassiWizard.tsx, 2026-12-15): which screen opens, what each
 * door mounts, the ledger's wait, the snapshot's block and save, the done card, the refresh on every close. The
 * three dialogs are markers that record their props (the real `lazyComponent` loads them); the snapshot's
 * mutation, the Hall of Fame and the query client are spies. Invented names and round figures.
 *
 * Mutations that turned it red: opening always on screen 1; `onRegisterTrade` not passed; the `setChosen` of the
 * door dropped (the screen jumps to the next step); the create dialog always; any asset at quantity 0 taken as
 * «mai comprato»; `ledgerSettling` ignored; the snapshot's primary enabled at `after-instrument`; the 60/40 line
 * always; `assets.all` alone invalidated.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Asset } from '@/types/assets';

const { spies, dialogs } = vi.hoisted(() => ({
  spies: {
    invalidateQueries: vi.fn(),
    mutateAsync: vi.fn(async () => ({ success: true, message: 'ok' })),
    updateHallOfFame: vi.fn(async () => {}),
  },
  dialogs: {
    asset: null as null | Record<string, unknown>,
    trade: null as null | Record<string, unknown>,
    expense: null as null | Record<string, unknown>,
  },
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: spies.invalidateQueries }) }));
vi.mock('@/lib/hooks/useSnapshots', () => ({ useCreateSnapshot: () => ({ mutateAsync: spies.mutateAsync }) }));
vi.mock('@/lib/services/hallOfFameService', () => ({ updateHallOfFame: spies.updateHallOfFame }));
vi.mock('@/lib/services/assetAllocationService', () => ({
  getDefaultTargets: () => ({ equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } }),
}));
vi.mock('@/components/assets/AssetDialog', () => ({
  AssetDialog: (props: Record<string, unknown>) => {
    dialogs.asset = props;
    return <div data-testid="asset-dialog" data-asset={(props.asset as Asset | null)?.id ?? ''} />;
  },
}));
vi.mock('@/components/assets/TransactionDialog', () => ({
  TransactionDialog: (props: Record<string, unknown>) => {
    dialogs.trade = props;
    return <div data-testid="trade-dialog" data-asset={(props.asset as Asset).id} />;
  },
}));
vi.mock('@/components/expenses/ExpenseDialog', () => ({
  ExpenseDialog: (props: Record<string, unknown>) => {
    dialogs.expense = props;
    return <div data-testid="expense-dialog" />;
  },
}));

import { PrimiPassiWizard } from '@/components/primi-passi/PrimiPassiWizard';
import { resolvePrimiPassi, type PrimiPassiFlags } from '@/lib/utils/primiPassi';

const NOON = new Date('2026-01-15T11:00:00Z');
const EMPTY: Required<PrimiPassiFlags> = { assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false };

function asset(id: string, extra: Partial<Asset>): Asset {
  return {
    id, userId: 'owner-1', name: id, ticker: id, type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 0, currentPrice: 1,
    createdAt: new Date('2026-01-10T12:00:00Z'), updatedAt: new Date('2026-01-10T12:00:00Z'), ...extra,
  } as Asset;
}

function renderWizard(flags: Partial<PrimiPassiFlags>, options: { assets?: Asset[]; ledgerSettling?: boolean; targets?: Record<string, { targetPercentage: number }> | null } = {}) {
  const props = (next: Partial<PrimiPassiFlags>) => ({
    ownerId: 'owner-1',
    passi: resolvePrimiPassi({ ...EMPTY, ...next })!,
    assets: options.assets ?? [],
    targets: options.targets ?? null,
    now: NOON,
    ledgerSettling: options.ledgerSettling ?? false,
  });
  const view = render(<PrimiPassiWizard {...props(flags)} />);
  return { ...view, rerenderWith: (next: Partial<PrimiPassiFlags>) => view.rerender(<PrimiPassiWizard {...props(next)} />) };
}

const eyebrow = () => screen.getByRole('heading', { level: 2 }).textContent;
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

beforeEach(() => {
  spies.invalidateQueries.mockClear();
  spies.mutateAsync.mockClear();
  spies.mutateAsync.mockImplementation(async () => ({ success: true, message: 'ok' }));
  spies.updateHallOfFame.mockClear();
  dialogs.asset = null;
  dialogs.trade = null;
  dialogs.expense = null;
});

describe('which screen opens', () => {
  it('an untouched account opens on the instrument, «Indietro» disabled', () => {
    renderWizard({});
    expect(eyebrow()).toBe('Passo 1 di 3 · lo strumento');
    expect(button('Aggiungi il primo strumento').disabled).toBe(false);
    expect(button('Indietro').disabled).toBe(true);
  });

  it('with the instrument held and no entry, it opens on the entry', () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 });
    expect(eyebrow()).toBe('Passo 2 di 3 · la voce');
    expect(button('Aggiungi la prima voce')).toBeTruthy();
  });
});

describe('the instrument door', () => {
  it('mounts the create form; a ledger create hands its instrument to the trade form; the step stays pinned', async () => {
    const { rerenderWith } = renderWizard({});
    fireEvent.click(button('Aggiungi il primo strumento'));
    expect((await screen.findByTestId('asset-dialog')).getAttribute('data-asset')).toBe('');

    const created = asset('ETF Prova', { createdEmpty: true });
    act(() => (dialogs.asset!.onRegisterTrade as (a: Asset) => void)(created));
    expect((await screen.findByTestId('trade-dialog')).getAttribute('data-asset')).toBe('ETF Prova');

    act(() => (dialogs.trade!.onClose as () => void)());
    rerenderWith({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 });
    expect(eyebrow()).toBe('Passo 1 di 3 · lo strumento');
    expect(screen.getByText('Fatto.')).toBeTruthy();
    expect(button('Avanti')).toBeTruthy();
  });

  it('an ETF created and never bought: «Registra il primo acquisto» opens the trade form on it', async () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1 }, { assets: [asset('ETF Prova', { createdEmpty: true })] });
    expect(screen.getByText('ETF Prova è creato, non ancora comprato: registra il primo acquisto.')).toBeTruthy();
    fireEvent.click(button('Registra il primo acquisto'));
    expect((await screen.findByTestId('trade-dialog')).getAttribute('data-asset')).toBe('ETF Prova');
    expect(screen.queryByTestId('asset-dialog')).toBeNull();
  });

  it('a cash account created at zero opens the asset form on it', async () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1 }, { assets: [asset('Conto Prova', { type: 'cash', assetClass: 'cash', createdEmpty: true })] });
    fireEvent.click(button('Registra il primo acquisto'));
    expect((await screen.findByTestId('asset-dialog')).getAttribute('data-asset')).toBe('Conto Prova');
  });

  it('no asset «mai comprato» (an ETF sold out, a loan born at zero): the screen offers creation', async () => {
    const soldOut = asset('ETF Venduto', {});
    const loan = asset('Prestito Prova', { type: 'loan', assetClass: 'cash', createdEmpty: true });
    renderWizard({ assetDocCount: 2, instrumentDocCount: 1 }, { assets: [soldOut, loan] });
    expect(screen.queryByRole('button', { name: 'Registra il primo acquisto' })).toBeNull();
    fireEvent.click(button('Aggiungi il primo strumento'));
    expect((await screen.findByTestId('asset-dialog')).getAttribute('data-asset')).toBe('');
  });
});

describe('the ledger wait', () => {
  it('while the ledger settles the door waits and says why', () => {
    renderWizard({}, { ledgerSettling: true });
    expect(button('Aggiungi il primo strumento').disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Preparo il registro delle operazioni…');
  });

  it('once settled the door opens and no status is shown', () => {
    renderWizard({}, { ledgerSettling: false });
    expect(button('Aggiungi il primo strumento').disabled).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('the snapshot', () => {
  it('waits for the instrument', () => {
    renderWizard({});
    fireEvent.click(button('Più tardi'));
    fireEvent.click(button('Più tardi'));
    expect(eyebrow()).toBe('Passo 3 di 3 · lo snapshot');
    expect(button('Salva lo snapshot').disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Prima serve il primo strumento.');
  });

  it('one press saves it, then the Hall of Fame', async () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, hasExpenses: true });
    expect(screen.getByText('Se non lo fai tu, ne viene salvato uno da solo stasera.')).toBeTruthy();
    await act(async () => fireEvent.click(button('Salva lo snapshot')));
    expect(spies.mutateAsync).toHaveBeenCalledTimes(1);
    expect(spies.updateHallOfFame).toHaveBeenCalledWith('owner-1');
    expect(spies.updateHallOfFame.mock.invocationCallOrder[0]).toBeGreaterThan(spies.mutateAsync.mock.invocationCallOrder[0]);
  });

  it('a failed save says so and lets the press be tried again', async () => {
    spies.mutateAsync.mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, hasExpenses: true });
    await act(async () => fireEvent.click(button('Salva lo snapshot')));
    expect(screen.getByRole('status').textContent).toBe('Lo snapshot non è stato salvato: riprova.');
    expect(button('Salva lo snapshot').disabled).toBe(false);
    expect(spies.updateHallOfFame).not.toHaveBeenCalled();
  });
});

describe('the done card', () => {
  const ALL_DONE = { assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, snapshotCount: 1, hasExpenses: true };
  const STARTING = 'L\'allocazione parte da 60% azioni e 40% obbligazioni finché non la cambi.';

  it('every step done: the headline, the two links, and the 60/40 line with the starting targets', () => {
    renderWizard(ALL_DONE, { targets: { equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } } });
    expect(screen.getByRole('status').textContent).toBe('I primi passi sono fatti.');
    expect(screen.getByRole('link', { name: 'Vai alla Panoramica' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('link', { name: 'Apri Allocazione' }).getAttribute('href')).toBe('/dashboard/allocation');
    expect(screen.getByText(STARTING)).toBeTruthy();
  });

  it('targets of the user: no 60/40 line', () => {
    renderWizard(ALL_DONE, { targets: { equity: { targetPercentage: 70 }, bonds: { targetPercentage: 30 } } });
    expect(screen.getByText('Da qui in poi la Panoramica racconta il mese da sola.')).toBeTruthy();
    expect(screen.queryByText(STARTING)).toBeNull();
  });
});

describe('the refresh on every close', () => {
  const KEYS = [['assets', 'owner-1'], ['expenses', 'owner-1'], ['expense-categories', 'owner-1'], ['dashboard', 'overview', 'owner-1']];
  const invalidated = () => spies.invalidateQueries.mock.calls.map(([arg]) => (arg as { queryKey: unknown[] }).queryKey);

  it('the asset form', async () => {
    renderWizard({});
    fireEvent.click(button('Aggiungi il primo strumento'));
    await screen.findByTestId('asset-dialog');
    act(() => (dialogs.asset!.onClose as () => void)());
    expect(invalidated()).toEqual(KEYS);
  });

  it('the trade form', async () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1 }, { assets: [asset('ETF Prova', { createdEmpty: true })] });
    fireEvent.click(button('Registra il primo acquisto'));
    await screen.findByTestId('trade-dialog');
    act(() => (dialogs.trade!.onClose as () => void)());
    expect(invalidated()).toEqual(KEYS);
  });

  it('the expense form', async () => {
    renderWizard({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 });
    fireEvent.click(button('Aggiungi la prima voce'));
    await screen.findByTestId('expense-dialog');
    act(() => (dialogs.expense!.onClose as () => void)());
    expect(invalidated()).toEqual(KEYS);
  });
});
