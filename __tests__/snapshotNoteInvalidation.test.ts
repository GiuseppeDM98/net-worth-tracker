/**
 * A snapshot's note is on Storico's first screen (the count, the marker, the tooltip): writing it or taking
 * it away marks the page summaries stale, after the write. Seen red with the call dropped.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { order } = vi.hoisted(() => ({ order: [] as string[] }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), doc: vi.fn(), getDocs: vi.fn(), query: vi.fn(), where: vi.fn(), orderBy: vi.fn(), deleteField: vi.fn(() => 'DELETE'),
  setDoc: vi.fn(async () => void order.push('write')),
}));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (userId: string, reason: string) => void order.push(`${userId} ${reason}`)),
}));

import { setDoc } from 'firebase/firestore';
import { updateSnapshotNote } from '@/lib/services/snapshotService';

beforeEach(() => void (order.length = 0));

describe('updateSnapshotNote', () => {
  it.each([['written', 'Il fenicottero.'], ['taken away', '  ']])('invalidates once a note is %s', async (_name, note) => {
    await updateSnapshotNote('u1', 2026, 3, note);
    expect(order).toEqual(['write', 'u1 snapshot_note_updated']);
  });

  it('invalidates nothing when the write fails, or the note is refused', async () => {
    vi.mocked(setDoc).mockRejectedValueOnce(new Error('permission-denied'));
    await expect(updateSnapshotNote('u1', 2026, 3, 'nota')).rejects.toThrow('permission-denied');
    await expect(updateSnapshotNote('u1', 2026, 3, 'x'.repeat(501))).rejects.toThrow('500');
    expect(order).toEqual([]);
  });
});
