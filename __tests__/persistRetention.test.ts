/**
 * What of the persisted cache is written and what is restored, by age and by key (lib/constants/persistCache.ts):
 * a copy lives seven days whatever the visits since, and of Rendimenti's metrics only an owner's newest key is kept.
 *
 * SEEN RED (2026-12-30): the owner test dropped from `isSupersededQuery`; its `dataUpdatedAt` compared with `<`; the
 * prune made on the record's own `timestamp`.
 */
import { describe, expect, it, vi } from 'vitest';
import { isWithinRetention, PERSIST_CACHE_MAX_AGE_MS, pruneExpiredQueries, shouldPersistQuery, type PersistCandidate } from '@/lib/constants/persistCache';
import { queryKeys } from '@/lib/query/queryKeys';

const NOW = new Date('2026-12-15T12:00:00.000Z').getTime();
const DAY = 24 * 60 * 60 * 1000;
const DEMO = 'demo-uid';

/** The keys that would be written, out of a whole cache of successful reads. */
function written(cache: PersistCandidate[]): string[] {
  return cache.filter((entry) => shouldPersistQuery({ ...entry, status: 'success' }, () => cache, NOW, DEMO)).map((entry) => entry.queryKey.join('/'));
}

describe('isWithinRetention', () => {
  it('should keep a copy up to seven days old, and no older', () => {
    expect(isWithinRetention(NOW - PERSIST_CACHE_MAX_AGE_MS + 1000, NOW)).toBe(true);
    expect(isWithinRetention(NOW - PERSIST_CACHE_MAX_AGE_MS - 1000, NOW)).toBe(false);
  });

  // Seen red with the future let through (2026-12-30).
  it('should refuse a copy dated in the future, from a clock put right since', () => {
    expect(isWithinRetention(NOW + 1000, NOW)).toBe(false);
    expect(isWithinRetention(NOW, NOW)).toBe(true);
  });

  it('should refuse a query that was never read', () => {
    expect(isWithinRetention(0, NOW)).toBe(false);
  });
});

describe('shouldPersistQuery', () => {
  const read = { queryKey: queryKeys.assets.all('u1'), dataUpdatedAt: NOW - DAY, status: 'success' };

  it('should write a successful read of the allowlist, and look at no other query for it', () => {
    const family = vi.fn(() => []);
    expect(shouldPersistQuery(read, family, NOW, DEMO)).toBe(true);
    expect(family).not.toHaveBeenCalled();
  });

  it('should write neither an error, nor the demo account, nor a key off the allowlist, nor an old copy', () => {
    const refused = [
      { ...read, status: 'error' },
      { ...read, queryKey: queryKeys.assets.all(DEMO) },
      { ...read, queryKey: queryKeys.assistant.threads('u1') },
      { ...read, dataUpdatedAt: NOW - 8 * DAY },
    ];
    for (const candidate of refused) expect(shouldPersistQuery(candidate, () => [], NOW, DEMO), JSON.stringify(candidate)).toBe(false);
  });

  it('should write only the newest metrics of an owner, one each for two owners', () => {
    const older = { queryKey: queryKeys.performance.data('u1', 'key-a'), dataUpdatedAt: NOW - 2 * DAY };
    const newer = { queryKey: queryKeys.performance.data('u1', 'key-b'), dataUpdatedAt: NOW - DAY };
    const other = { queryKey: queryKeys.performance.data('u2', 'key-c'), dataUpdatedAt: NOW - 3 * DAY };
    expect(written([older, newer, other])).toEqual([newer, other].map((entry) => entry.queryKey.join('/')));
  });

  it('should write every other key of a family, the yields of two days included', () => {
    const monday = { queryKey: queryKeys.performance.yields('u1', 'monday'), dataUpdatedAt: NOW - 2 * DAY };
    const tuesday = { queryKey: queryKeys.performance.yields('u1', 'tuesday'), dataUpdatedAt: NOW - DAY };
    expect(written([monday, tuesday])).toHaveLength(2);
  });
});

describe('pruneExpiredQueries', () => {
  it('should drop the copies past the retention from a record saved a minute ago, and touch nothing else', () => {
    const client = {
      timestamp: NOW - 60_000,
      buster: '2',
      clientState: { mutations: [], queries: [{ queryKey: ['assets', 'u1'], state: { dataUpdatedAt: NOW - 6 * DAY } }, { queryKey: ['snapshots', 'u1'], state: { dataUpdatedAt: NOW - 8 * DAY } }] },
    };
    const pruned = pruneExpiredQueries(client, NOW);
    expect(pruned.clientState.queries.map((query) => query.queryKey[0])).toEqual(['assets']);
    expect(pruned).toMatchObject({ timestamp: client.timestamp, buster: '2', clientState: { mutations: [] } });
  });
});
