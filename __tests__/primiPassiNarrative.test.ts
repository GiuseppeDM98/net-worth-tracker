/**
 * The words of «Primi passi» (lib/utils/primiPassiNarrative.ts, 2026-12-15): the snapshot's clock against the
 * 18:00 UTC run, the 60/40 start, the doors and the help lines. Fixtures are UTC instants named by the Italian
 * clock, green in every zone.
 *
 * Mutations that turned it red: comparing `now.getUTCHours() < 19` alone (00:30 in Italy); comparing with the
 * START of the run's hour (19:00 in winter); `usesStartingTargets` comparing the whole object with
 * `JSON.stringify` (a sub-category change); the create label returned at `created-not-bought`. The tile's words
 * (2026-12): the last missing name joined with a comma; the aside reading `NEXT_OBJECT` alone (the purchase lost).
 */
import { describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('@/lib/services/assetService', () => ({
  calculateAssetValue: (asset: Asset) => asset.quantity * asset.currentPrice,
  calculateTotalValue: (assets: Asset[]) => assets.reduce((sum, asset) => sum + asset.quantity * asset.currentPrice, 0),
}));

import { getDefaultTargets } from '@/lib/services/assetAllocationService';
import {
  describePrimiPassiAction,
  describePrimiPassiAside,
  describePrimiPassiReading,
  describePrimoPassoDoor,
  describePrimoPassoHelp,
  describeSnapshotWait,
  usesStartingTargets,
} from '@/lib/utils/primiPassiNarrative';
import { resolvePrimiPassi, type PrimiPassi, type PrimiPassiFlags, type PrimoPassoId, type PrimoPassoState } from '@/lib/utils/primiPassi';

const TONIGHT = 'Se non lo fai tu, ne viene salvato uno da solo stasera.';
const TOMORROW = 'Se non lo fai tu, ne viene salvato uno da solo domani sera.';

describe('describeSnapshotWait', () => {
  it.each([
    ['2026-01-15 12:00 Rome', '2026-01-15T11:00:00Z', TONIGHT],
    ['2026-01-15 18:59 Rome', '2026-01-15T17:59:00Z', TONIGHT],
    ['2026-01-15 19:00 Rome, the run\'s hour begins', '2026-01-15T18:00:00Z', TONIGHT],
    ['2026-01-15 19:59 Rome, the run may still fall', '2026-01-15T18:59:00Z', TONIGHT],
    ['2026-01-15 20:00 Rome, the hour is over', '2026-01-15T19:00:00Z', TOMORROW],
    ['2026-01-16 00:30 Rome, the UTC day is still yesterday', '2026-01-15T23:30:00Z', TONIGHT],
    ['2026-07-15 20:30 Rome, summer time', '2026-07-15T18:30:00Z', TONIGHT],
    ['2026-07-15 21:00 Rome, summer time, the hour is over', '2026-07-15T19:00:00Z', TOMORROW],
  ])('%s', (_label, iso, expected) => {
    expect(describeSnapshotWait(new Date(iso))).toBe(expected);
  });
});

describe('usesStartingTargets', () => {
  it('the targets signup writes are the starting ones', () => {
    expect(usesStartingTargets(getDefaultTargets(), getDefaultTargets())).toBe(true);
  });

  it('a class moved, or a class added, is a choice of the user', () => {
    const moved = { ...getDefaultTargets(), equity: { targetPercentage: 70 }, bonds: { targetPercentage: 30 } };
    expect(usesStartingTargets(moved, getDefaultTargets())).toBe(false);
    const added = { ...getDefaultTargets(), equity: { targetPercentage: 55 }, commodity: { targetPercentage: 5 } };
    expect(usesStartingTargets(added, getDefaultTargets())).toBe(false);
  });

  it('no targets is not the start', () => {
    expect(usesStartingTargets(null, getDefaultTargets())).toBe(false);
    expect(usesStartingTargets(undefined, getDefaultTargets())).toBe(false);
  });

  it('a change below the class level keeps the start: the sentence speaks of classes', () => {
    const starting = getDefaultTargets();
    const subOnly = {
      ...starting,
      equity: { ...starting.equity, subCategoryConfig: { enabled: true, categories: ['Azioni Europa'] }, subTargets: { 'Azioni Europa': 100 } },
    };
    expect(usesStartingTargets(subOnly, starting)).toBe(true);
  });
});

describe('describePrimoPassoDoor', () => {
  it.each<[PrimoPassoId, PrimoPassoState, string]>([
    ['strumento', 'todo', 'Aggiungi il primo strumento'],
    ['strumento', 'created-not-bought', 'Registra il primo acquisto'],
    ['voce', 'todo', 'Aggiungi la prima voce'],
    ['snapshot', 'todo', 'Salva lo snapshot'],
    ['snapshot', 'after-instrument', 'Salva lo snapshot'],
  ])('%s at %s → %s', (id, state, expected) => {
    expect(describePrimoPassoDoor(id, state)).toBe(expected);
  });
});

describe('describePrimoPassoHelp', () => {
  const noon = new Date('2026-01-15T11:00:00Z');

  it('a done step reads «Fatto.», whatever it is', () => {
    for (const id of ['strumento', 'voce', 'snapshot'] as const) expect(describePrimoPassoHelp(id, 'done', noon, null)).toBe('Fatto.');
  });

  it('the instrument created and never bought is named', () => {
    expect(describePrimoPassoHelp('strumento', 'created-not-bought', noon, 'ETF Prova')).toBe('ETF Prova è creato, non ancora comprato: registra il primo acquisto.');
  });

  it('without its name, or at todo, the help speaks of creation', () => {
    const create = 'Un conto, un investimento, una casa: comincia da uno, gli altri li aggiungi dal Patrimonio.';
    expect(describePrimoPassoHelp('strumento', 'todo', noon, null)).toBe(create);
    expect(describePrimoPassoHelp('strumento', 'created-not-bought', noon, null)).toBe(create);
  });

  it('the entry and the snapshot', () => {
    expect(describePrimoPassoHelp('voce', 'todo', noon, null)).toBe('Basta una voce: la categoria la crei mentre la scrivi.');
    expect(describePrimoPassoHelp('snapshot', 'todo', noon, null)).toBe(TONIGHT);
    expect(describePrimoPassoHelp('snapshot', 'after-instrument', noon, null)).toBe(TONIGHT);
  });
});

/** The five flags of the overview payload, a brand-new account unless overridden. */
function passiOf(flags: Partial<PrimiPassiFlags>): PrimiPassi {
  const passi = resolvePrimiPassi({ assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false, ...flags });
  if (!passi) throw new Error('the flags are complete');
  return passi;
}

const UNTOUCHED = passiOf({});
const CREATED_NOT_BOUGHT = passiOf({ assetDocCount: 1, instrumentDocCount: 1 });
const HELD = passiOf({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 });
const HELD_WITH_EXPENSE = passiOf({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, hasExpenses: true });
const EXPENSE_ONLY = passiOf({ hasExpenses: true });
const DONE = passiOf({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, hasExpenses: true, snapshotCount: 1 });

const textOf = (passi: PrimiPassi) => describePrimiPassiReading(passi).map((segment) => segment.text).join('');

describe('describePrimiPassiAside', () => {
  it('names the next step in words, one per `next`', () => {
    expect(describePrimiPassiAside(UNTOUCHED)).toBe('Prossimo: il primo strumento');
    expect(describePrimiPassiAside(HELD)).toBe('Prossimo: la prima voce');
    expect(describePrimiPassiAside(HELD_WITH_EXPENSE)).toBe('Prossimo: il primo snapshot');
  });

  it('names the purchase when instruments exist and none is bought', () => {
    expect(describePrimiPassiAside(CREATED_NOT_BOUGHT)).toBe('Prossimo: il primo acquisto');
  });

  it('is empty once every step is done', () => {
    expect(describePrimiPassiAside(DONE)).toBe('');
  });
});

describe('describePrimiPassiReading', () => {
  it('lists three, two and one missing steps in order, the last joined with «e»', () => {
    expect(textOf(UNTOUCHED)).toBe('Mancano il primo strumento, la prima voce del Cashflow e il primo snapshot.');
    expect(textOf(EXPENSE_ONLY)).toBe('Mancano il primo strumento e il primo snapshot.');
    expect(textOf(HELD_WITH_EXPENSE)).toBe('Manca il primo snapshot.');
  });

  it('names the purchase for an instrument created and never bought', () => {
    expect(textOf(CREATED_NOT_BOUGHT)).toBe('Mancano il primo acquisto, la prima voce del Cashflow e il primo snapshot.');
  });

  it('reads the done headline when nothing is missing', () => {
    expect(textOf(DONE)).toBe('I primi passi sono fatti.');
  });
});

describe('describePrimiPassiAction', () => {
  it('reads «Comincia» at zero progress, an instrument created but not bought included', () => {
    expect(describePrimiPassiAction(UNTOUCHED)).toBe('Comincia');
    expect(describePrimiPassiAction(CREATED_NOT_BOUGHT)).toBe('Comincia');
  });

  it('reads «Continua» once a step is done', () => {
    expect(describePrimiPassiAction(HELD)).toBe('Continua');
    expect(describePrimiPassiAction(EXPENSE_ONLY)).toBe('Continua');
  });
});
