/**
 * The Consulente's conditional patch (lib/server/allocationAdvice/store.ts, 2026-12-08): a write that names its
 * path and what must still hold is read and written in ONE transaction, and writes nothing on a document that is
 * gone, another path's, or no longer what the caller read. The run's tests fake the store whole: this is the one
 * place its own lines run. `adminDb` is faked: one document, a transaction that reads and updates it.
 *
 * Mutations that turn it red: the `createdAt` comparison dropped; `onlyIf` ignored; the update moved outside the
 * transaction; `updatedAt` stamped on a patch that asked to keep it.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { store, plainUpdates, transactions } = vi.hoisted(() => ({
  store: { data: null as Record<string, unknown> | null },
  plainUpdates: [] as Array<Record<string, unknown>>,
  transactions: [] as Array<{ read: boolean; updates: Array<Record<string, unknown>> }>,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => {
  const ref = {
    update: async (data: Record<string, unknown>) => {
      plainUpdates.push(data);
    },
  };
  return {
    adminDb: {
      collection: () => ({ doc: () => ref }),
      runTransaction: async (run: (transaction: unknown) => Promise<boolean>) => {
        const record = { read: false, updates: [] as Array<Record<string, unknown>> };
        transactions.push(record);
        return run({
          get: async () => {
            record.read = true;
            return { exists: store.data !== null, data: () => store.data ?? undefined };
          },
          update: (_ref: unknown, data: Record<string, unknown>) => {
            // A transaction writes after it read, never before.
            if (!record.read) throw new Error('written before the read');
            record.updates.push(data);
          },
        });
      },
    },
  };
});

import { patchAllocationAdviceAdmin } from '@/lib/server/allocationAdvice/store';

const PATH = new Date('2026-06-15T10:00:00');
const OTHER_PATH = new Date('2026-06-15T10:30:00');
const stored = (over: Record<string, unknown> = {}) => ({ status: 'running', stage: 'instruments', answers: {}, createdAt: PATH, updatedAt: PATH, ...over });

beforeEach(() => {
  store.data = stored();
  plainUpdates.length = 0;
  transactions.length = 0;
});

describe('patchAllocationAdviceAdmin', () => {
  it('without a path or a condition it is a plain update, stamped', async () => {
    expect(await patchAllocationAdviceAdmin('u1', { stage: 'review' })).toBe(true);
    expect(transactions).toHaveLength(0);
    expect(plainUpdates).toHaveLength(1);
    expect(plainUpdates[0]).toMatchObject({ stage: 'review', updatedAt: expect.any(Date) });
  });

  it('on its own path it writes inside the transaction that read the document', async () => {
    expect(await patchAllocationAdviceAdmin('u1', { stage: 'review' }, { pathCreatedAt: PATH })).toBe(true);
    expect(plainUpdates).toHaveLength(0);
    expect(transactions).toEqual([{ read: true, updates: [expect.objectContaining({ stage: 'review', updatedAt: expect.any(Date) })] }]);
  });

  it('on a document another path replaced it writes nothing and says so', async () => {
    expect(await patchAllocationAdviceAdmin('u1', { status: 'failed', error: 'x' }, { pathCreatedAt: OTHER_PATH })).toBe(false);
    expect(plainUpdates).toHaveLength(0);
    expect(transactions).toEqual([{ read: true, updates: [] }]);
  });

  it('on a document that is gone it writes nothing', async () => {
    store.data = null;
    expect(await patchAllocationAdviceAdmin('u1', { stage: 'review' }, { pathCreatedAt: PATH })).toBe(false);
    expect(transactions).toEqual([{ read: true, updates: [] }]);
  });

  it('`onlyIf` is asked on the document as the store has it, and a no writes nothing', async () => {
    const seen: Array<{ status: string; stage: string | null }> = [];
    const onlyReady = (live: { status: string; stage: string | null }) => {
      seen.push({ status: live.status, stage: live.stage });
      return live.status === 'ready';
    };
    expect(await patchAllocationAdviceAdmin('u1', { applied: null }, { pathCreatedAt: PATH, onlyIf: onlyReady })).toBe(false);
    store.data = stored({ status: 'ready', stage: 'review' });
    expect(await patchAllocationAdviceAdmin('u1', { applied: null }, { onlyIf: onlyReady })).toBe(true);
    expect(seen).toEqual([{ status: 'running', stage: 'instruments' }, { status: 'ready', stage: 'review' }]);
    expect(transactions.map((row) => row.updates.length)).toEqual([0, 1]);
  });

  it('a patch that keeps `updatedAt` carries none, on either road', async () => {
    await patchAllocationAdviceAdmin('u1', { error: null }, { keepUpdatedAt: true });
    await patchAllocationAdviceAdmin('u1', { error: null }, { keepUpdatedAt: true, pathCreatedAt: PATH });
    expect(plainUpdates[0]).toEqual({ error: null });
    expect(transactions[0].updates[0]).toEqual({ error: null });
  });
});
