/**
 * lib/server/materializedSummary.ts — when a page summary may be served, how a recomputed one is written,
 * how a mutation marks them stale, on a kind of its own (version 3, TTL one hour).
 *
 * Seen red without the test of the Italian day (`isPageSummaryStale`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';

const { afterCallbacks, updateMock, createMock, setMock, collectionMock } = vi.hoisted(() => {
  const update = vi.fn();
  const create = vi.fn();
  const set = vi.fn();
  return {
    afterCallbacks: [] as Array<() => unknown>,
    updateMock: update,
    createMock: create,
    setMock: set,
    collectionMock: vi.fn((name: string) => ({
      doc: (id: string) => ({ update, create, set: (...args: unknown[]) => set(`${name}/${id}`, ...args) }),
    })),
  };
});
vi.mock('next/server', () => ({ after: (callback: () => unknown) => void afterCallbacks.push(callback) }));
vi.mock('@/lib/firebase/admin', () => ({ adminDb: { collection: collectionMock } }));

import {
  isPageSummaryStale,
  markPageSummariesStale,
  persistPageSummaryAfterResponse,
  type StoredPageSummary,
} from '@/lib/server/materializedSummary';
import type { PageSummaryKind } from '@/lib/services/pageSummaryKinds';

const KIND: PageSummaryKind = { collection: 'provaSummaries', sourceVersion: 3, ttlMs: 60 * 60 * 1000, label: 'prova' };
const rome = (wall: string) => fromZonedTime(wall, 'Europe/Rome');
const NOON = rome('2026-05-12T12:00:00');
const minutesBefore = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000);

function stored(overrides: Partial<StoredPageSummary<unknown>> = {}): StoredPageSummary<unknown> {
  const computedAt = minutesBefore(NOON, 10);
  return { userId: 'u1', payload: { ok: true }, computedAt, updatedAt: computedAt, sourceVersion: 3, invalidatedAt: null, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  afterCallbacks.length = 0;
  updateMock.mockResolvedValue(undefined);
  createMock.mockResolvedValue(undefined);
  setMock.mockResolvedValue(undefined);
});

describe('isPageSummaryStale', () => {
  it('serves a summary of today, of this version, never invalidated and inside the TTL', () => {
    expect(isPageSummaryStale(stored({ computedAt: minutesBefore(NOON, 59) }), KIND, NOON)).toBe(false);
  });

  it.each([
    ['without a payload', stored({ payload: null }), NOON],
    ['of another source version', stored({ sourceVersion: 2 }), NOON],
    ['invalidated since it was computed', stored({ invalidatedAt: minutesBefore(NOON, 1) }), NOON],
    ['older than the TTL', stored({ computedAt: minutesBefore(NOON, 61) }), NOON],
    // Twenty minutes old, well inside the TTL: only the Italian day tells.
    ['computed at 23:50 and asked at 00:10', stored({ computedAt: rome('2026-05-11T23:50:00') }), rome('2026-05-12T00:10:00')],
  ])('refuses one %s', (_name, summary, now) => {
    expect(isPageSummaryStale(summary, KIND, now)).toBe(true);
  });

  it('keeps one computed across midnight UTC on the same Italian day', () => {
    expect(isPageSummaryStale(stored({ computedAt: rome('2026-05-12T01:50:00') }), KIND, rome('2026-05-12T02:10:00'))).toBe(false);
  });
});

describe('persistPageSummaryAfterResponse', () => {
  const READ_AT = { seconds: 1, nanoseconds: 0 } as unknown as FirebaseFirestore.Timestamp;

  it('writes nothing before the response, then updates under the write time of the read', async () => {
    persistPageSummaryAfterResponse(KIND, 'u1', stored(), READ_AT);
    expect(updateMock).not.toHaveBeenCalled();
    await afterCallbacks[0]();
    expect(collectionMock).toHaveBeenCalledWith('provaSummaries');
    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ sourceVersion: 3 }), { lastUpdateTime: READ_AT });
    expect(createMock).not.toHaveBeenCalled();
  });

  it('creates the document when the read found none', async () => {
    persistPageSummaryAfterResponse(KIND, 'u1', stored(), null);
    await afterCallbacks[0]();
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it.each([[6], [9]])('says a lost race (code %i) as information, never as a failure', async (code) => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    updateMock.mockRejectedValue(Object.assign(new Error('race'), { code }));
    persistPageSummaryAfterResponse(KIND, 'u1', stored(), READ_AT);
    await afterCallbacks[0]();
    expect(info).toHaveBeenCalledWith('[prova] Summary changed during the recompute, not persisted:', 'u1');
    expect(warn).not.toHaveBeenCalled();
    info.mockRestore();
    warn.mockRestore();
  });

  it('logs any other failure and never throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    updateMock.mockRejectedValue(new Error('offline'));
    persistPageSummaryAfterResponse(KIND, 'u1', stored(), READ_AT);
    await afterCallbacks[0]();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('markPageSummariesStale', () => {
  it('marks every kind with its own version, and one that fails does not stop the others', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setMock.mockRejectedValueOnce(new Error('offline'));
    await markPageSummariesStale([KIND, { ...KIND, collection: 'altraSummaries', sourceVersion: 8 }], 'u1', 'expense_created');
    expect(setMock.mock.calls.map(([path, doc, options]) => [path, (doc as { sourceVersion: number }).sourceVersion, options])).toEqual([
      ['provaSummaries/u1', 3, { merge: true }],
      ['altraSummaries/u1', 8, { merge: true }],
    ]);
    expect(setMock.mock.calls[1][1]).toMatchObject({ userId: 'u1', lastInvalidationReason: 'expense_created', invalidatedAt: expect.any(Date) });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
