/**
 * The test data write and delete snapshots and expenses around the services that invalidate: each run marks
 * the page summaries stale once, at its end — also when a write fails half way, after every other one has
 * ended. Seen red with either call dropped, out of its `finally`, and with `Promise.all` for `settleAll`.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const { order, fails } = vi.hoisted(() => ({ order: [] as string[], fails: { write: 0, delete: 0 } }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, name: string) => name),
  doc: vi.fn(),
  query: vi.fn((name: string) => name),
  where: vi.fn(),
  setDoc: vi.fn(async () => {
    if (--fails.write === 0) throw new Error('refused');
    order.push('write');
  }),
  getDocs: vi.fn(async () => ({ empty: false, size: 1, docs: [{ id: 'dummy-category-1', ref: 'r' }] })),
  writeBatch: vi.fn(() => ({ delete: vi.fn(), commit: async () => {
    if (--fails.delete === 0) throw new Error('refused');
    await new Promise((resolve) => setTimeout(resolve, 5));
    order.push('delete');
  } })),
}));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (userId: string, reason: string) => void order.push(`${userId} ${reason}`)),
}));

import { deleteAllDummyData } from '@/lib/services/dummyDataService';
import { generateDummySnapshots } from '@/lib/services/dummySnapshotGenerator';

beforeEach(() => {
  order.length = 0;
  fails.write = 0;
  fails.delete = 0;
});

it('invalidates once after the last test snapshot is written', async () => {
  await generateDummySnapshots({ userId: 'u1', initialNetWorth: 10000, monthlyGrowthRate: 1, numberOfMonths: 3 });
  expect(order).toEqual(['write', 'write', 'write', 'u1 dummy_snapshots_created']);
});

it('invalidates once after every batch of the deletion', async () => {
  await deleteAllDummyData('u1');
  expect(order).toEqual(['delete', 'delete', 'delete', 'u1 dummy_data_deleted']);
});

it('invalidates what a failed run had already written, and says the failure', async () => {
  fails.write = 3;
  await expect(generateDummySnapshots({ userId: 'u1', initialNetWorth: 10000, monthlyGrowthRate: 1, numberOfMonths: 3 })).rejects.toThrow('refused');
  expect(order).toEqual(['write', 'write', 'u1 dummy_snapshots_created']);
});

it('invalidates after the two deletions that went through when the first one fails', async () => {
  fails.delete = 1;
  await expect(deleteAllDummyData('u1')).rejects.toThrow('refused');
  expect(order).toEqual(['delete', 'delete', 'u1 dummy_data_deleted']);
});
