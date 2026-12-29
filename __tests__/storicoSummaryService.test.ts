/**
 * lib/services/storicoSummaryService.ts — one read when the stored summary is fresh, one round of six
 * otherwise, the write after the response under the precondition of the read, nothing served with a
 * missing input. The Admin SDK is a table of collections.
 *
 * Seen red serving a summary whose `invalidatedAt` is set.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const { reads, summaryDoc, afterCallbacks } = vi.hoisted(() => ({
  reads: { get: vi.fn() },
  summaryDoc: { get: vi.fn(), update: vi.fn(), create: vi.fn() },
  afterCallbacks: [] as Array<() => unknown>,
}));
vi.mock('next/server', () => ({ after: (callback: () => unknown) => void afterCallbacks.push(callback) }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => {
      if (name === 'storicoSummaries') return { doc: () => summaryDoc };
      const query = { where: () => query, orderBy: () => query, get: () => reads.get(name), doc: () => ({ get: () => reads.get(name) }) };
      return query;
    },
  },
}));

import { STORICO_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';
import { getStoricoSummary } from '@/lib/services/storicoSummaryService';
import { storicoInputs } from './fixtures/storicoFirstScreen';

const INPUTS = storicoInputs();
const NOW = INPUTS.now;
const UPDATE_TIME = { seconds: 7, nanoseconds: 0 };
const SIX = ['assetAllocationTargets', 'assetTransactions', 'assets', 'expenses', 'monthly-snapshots', 'pensionContributions'];
const STORED = { headerDescription: 'dal gen 2030 · 2 rilevazioni', verdict: { headline: 'Tenuto.', tone: 'neutral', sentence: [] }, strip: [], evoluzione: null };

const docsOf = (rows: ReadonlyArray<object>) => ({ docs: rows.map((row) => ({ id: (row as { id?: string }).id ?? 'row', data: () => row })) });
const ROWS: Record<string, unknown> = {
  assetAllocationTargets: { exists: true, data: () => INPUTS.settings },
  assetTransactions: docsOf(INPUTS.transactions),
  assets: docsOf(INPUTS.assets),
  expenses: docsOf(INPUTS.expenses),
  'monthly-snapshots': docsOf(INPUTS.snapshots),
  pensionContributions: docsOf(INPUTS.pensionContributions),
};

function storeSummary(overrides: Record<string, unknown> = {}) {
  const computedAt = new Date(NOW.getTime() - 60_000);
  summaryDoc.get.mockResolvedValue({
    exists: true,
    updateTime: UPDATE_TIME,
    data: () => ({ userId: 'u1', payload: STORED, computedAt, updatedAt: computedAt, sourceVersion: STORICO_SUMMARY_SOURCE_VERSION, invalidatedAt: null, ...overrides }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  afterCallbacks.length = 0;
  summaryDoc.get.mockResolvedValue({ exists: false });
  summaryDoc.update.mockResolvedValue(undefined);
  summaryDoc.create.mockResolvedValue(undefined);
  reads.get.mockImplementation(async (name: string) => ROWS[name]);
});

describe('getStoricoSummary', () => {
  it('serves a fresh summary with ONE read and writes nothing', async () => {
    storeSummary();
    const result = await getStoricoSummary('u1', { now: NOW });
    expect(result.verdict.headline).toBe('Tenuto.');
    expect(result.freshness).toEqual({ source: 'materialized_summary', computedAt: new Date(NOW.getTime() - 60_000).toISOString(), sourceVersion: STORICO_SUMMARY_SOURCE_VERSION });
    expect(summaryDoc.get).toHaveBeenCalledTimes(1);
    expect(reads.get).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(0);
  });

  it('recomputes a stale one from six reads launched together', async () => {
    storeSummary({ sourceVersion: 0 });
    let release: (value: unknown) => void = () => {};
    reads.get.mockImplementation((name: string) => (name === 'monthly-snapshots' ? new Promise((resolve) => (release = resolve)) : Promise.resolve(ROWS[name])));
    const pending = getStoricoSummary('u1', { now: NOW });
    await vi.waitFor(() => expect(reads.get.mock.calls.map(([name]) => name).sort()).toEqual(SIX));
    release(ROWS['monthly-snapshots']);

    const result = await pending;
    expect(result.freshness.source).toBe('live_recompute');
    expect(result.headerDescription).toBe('dal mag 2025 · 14 rilevazioni');
    expect(result.strip.map((figure) => figure.value)).toEqual([12000, 3000]);
  });

  it('writes after the response, under the write time of the read, a document Firestore accepts', async () => {
    storeSummary({ invalidatedAt: new Date(NOW.getTime() - 1000) });
    const result = await getStoricoSummary('u1', { now: NOW });
    expect(result.freshness.source).toBe('live_recompute');
    expect(summaryDoc.update).not.toHaveBeenCalled();

    await afterCallbacks[0]();
    const [written, precondition] = summaryDoc.update.mock.calls[0];
    expect(precondition).toEqual({ lastUpdateTime: UPDATE_TIME });
    expect(written).toMatchObject({ userId: 'u1', computedAt: NOW, sourceVersion: STORICO_SUMMARY_SOURCE_VERSION, invalidatedAt: null, debug: { snapshotCount: 14, expenseCount: 28 } });
    const holdsUndefined = (value: unknown): boolean => value === undefined || (typeof value === 'object' && value !== null && !(value instanceof Date) && Object.values(value).some(holdsUndefined));
    expect(holdsUndefined(written.payload)).toBe(false);
  });

  it('creates the document of an account that never had one, an empty account included', async () => {
    reads.get.mockImplementation(async (name: string) => (name === 'assetAllocationTargets' ? { exists: false } : { docs: [] }));
    const result = await getStoricoSummary('u1', { now: NOW });
    expect(result.evoluzione).toBeNull();
    await afterCallbacks[0]();
    expect(summaryDoc.create).toHaveBeenCalledTimes(1);
    expect(summaryDoc.create.mock.calls[0][0].payload).not.toHaveProperty('headerDescription');
  });

  it.each(SIX)('fails, and stores nothing, when «%s» was not read', async (missing) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    reads.get.mockImplementation(async (name: string) => {
      if (name === missing) throw new Error('offline');
      return ROWS[name];
    });
    await expect(getStoricoSummary('u1', { now: NOW })).rejects.toThrow();
    expect(afterCallbacks).toHaveLength(0);
    error.mockRestore();
  });
});
