/**
 * lib/services/analisiSummaryService.ts — one read when the stored summary is fresh, the settings and ONE ranged
 * query otherwise, the write after the response, nothing served with a missing input. The Admin SDK is a table
 * of collections.
 *
 * Seen red with the clock read in place of `now` in the window.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const { reads, summaryDoc, afterCallbacks, bounds } = vi.hoisted(() => ({
  reads: { get: vi.fn() },
  summaryDoc: { get: vi.fn(), update: vi.fn(), create: vi.fn() },
  afterCallbacks: [] as Array<() => unknown>,
  bounds: [] as Array<[field: string, op: string, value: unknown]>,
}));
vi.mock('next/server', () => ({ after: (callback: () => unknown) => void afterCallbacks.push(callback) }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => {
      if (name === 'analisiSummaries') return { doc: () => summaryDoc };
      const query = {
        where: (field: string, op: string, value: unknown) => {
          bounds.push([field, op, value]);
          return query;
        },
        orderBy: () => query,
        get: () => reads.get(name),
        doc: () => ({ get: () => reads.get(name) }),
      };
      return query;
    },
  },
}));

import { Timestamp } from 'firebase-admin/firestore';
import { ANALISI_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';
import { getAnalisiSummary } from '@/lib/services/analisiSummaryService';
import { computeAnalisiFigures } from '@/lib/utils/analisiFigures';
import { composeAnalisiFirstScreen } from '@/lib/utils/analisiFirstScreen';
import { analisiInput, analisiRows, at } from './fixtures/analisiFirstScreen';

const NOW = at('2026-06-15T12:00:00');
const UPDATE_TIME = { seconds: 7, nanoseconds: 0 };
const BOTH = ['assetAllocationTargets', 'expenses'];
const STORED = { year: 2026, hasRows: true, verdict: { headline: 'Tenuto.', tone: 'neutral', sentence: [] }, strip: [], scope: null };

const ROWS: Record<string, unknown> = {
  assetAllocationTargets: { exists: true, data: () => ({ cashflowHistoryStartYear: 2025 }) },
  expenses: { docs: analisiRows().map((row) => ({ id: row.id, data: () => row })) },
};

function storeSummary(overrides: Record<string, unknown> = {}) {
  const computedAt = new Date(NOW.getTime() - 60_000);
  summaryDoc.get.mockResolvedValue({
    exists: true,
    updateTime: UPDATE_TIME,
    data: () => ({ userId: 'u1', payload: STORED, computedAt, updatedAt: computedAt, sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION, invalidatedAt: null, ...overrides }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  afterCallbacks.length = 0;
  bounds.length = 0;
  summaryDoc.get.mockResolvedValue({ exists: false });
  summaryDoc.update.mockResolvedValue(undefined);
  summaryDoc.create.mockResolvedValue(undefined);
  reads.get.mockImplementation(async (name: string) => ROWS[name]);
});

describe('getAnalisiSummary', () => {
  it('serves a fresh summary with ONE read and writes nothing', async () => {
    storeSummary();
    const result = await getAnalisiSummary('u1', { now: NOW });
    expect(result.verdict.headline).toBe('Tenuto.');
    expect(result.freshness.source).toBe('materialized_summary');
    expect(summaryDoc.get).toHaveBeenCalledTimes(1);
    expect(reads.get).not.toHaveBeenCalled();
    expect(afterCallbacks).toHaveLength(0);
  });

  it('recomputes a stale one from the two reads, on the page’s own functions', async () => {
    storeSummary({ sourceVersion: 0 });
    const { freshness, ...payload } = await getAnalisiSummary('u1', { now: NOW });
    expect(reads.get.mock.calls.map(([name]) => name).sort()).toEqual(BOTH);
    expect(freshness.source).toBe('live_recompute');
    const input = analisiInput();
    expect(payload).toEqual(JSON.parse(JSON.stringify(composeAnalisiFirstScreen(computeAnalisiFigures(input), input.period, input.today, input.historyStartYear))));
  });

  // Half past midnight in Rome on 1 January is still last year in UTC, where the server runs.
  it('asks ONE range of the owner’s rows, two Italian calendar years', async () => {
    await getAnalisiSummary('u1', { now: at('2027-01-01T00:30:00') });
    expect(bounds).toEqual([
      ['userId', '==', 'u1'],
      ['date', '>=', Timestamp.fromDate(at('2026-01-01T00:00:00'))],
      ['date', '<=', Timestamp.fromDate(at('2027-12-31T23:59:59.999'))],
    ]);
  });

  it('starts from last year without a setting', async () => {
    reads.get.mockImplementation(async (name: string) => (name === 'expenses' ? ROWS.expenses : { exists: false }));
    const result = await getAnalisiSummary('u1', { now: NOW });
    expect(result.verdict.headline).toBe("Nel 2026 spendi meno dell'anno scorso.");
  });

  it('writes after the response, under the write time of the read, a document Firestore accepts', async () => {
    storeSummary({ invalidatedAt: new Date(NOW.getTime() - 1000) });
    await getAnalisiSummary('u1', { now: NOW });
    expect(summaryDoc.update).not.toHaveBeenCalled();

    await afterCallbacks[0]();
    const [written, precondition] = summaryDoc.update.mock.calls[0];
    expect(precondition).toEqual({ lastUpdateTime: UPDATE_TIME });
    expect(written).toMatchObject({ userId: 'u1', computedAt: NOW, sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION, invalidatedAt: null, debug: { expenseCount: analisiRows().length } });
    const holdsUndefined = (value: unknown): boolean => value === undefined || (typeof value === 'object' && value !== null && !(value instanceof Date) && Object.values(value).some(holdsUndefined));
    expect(holdsUndefined(written.payload)).toBe(false);
  });

  it('says an account with no row has none', async () => {
    reads.get.mockImplementation(async (name: string) => (name === 'expenses' ? { docs: [] } : { exists: false }));
    expect((await getAnalisiSummary('u1', { now: NOW })).hasRows).toBe(false);
  });

  it.each(BOTH)('fails, and stores nothing, when «%s» was not read', async (missing) => {
    reads.get.mockImplementation(async (name: string) => {
      if (name === missing) throw new Error('offline');
      return ROWS[name];
    });
    await expect(getAnalisiSummary('u1', { now: NOW })).rejects.toThrow();
    expect(afterCallbacks).toHaveLength(0);
  });
});
