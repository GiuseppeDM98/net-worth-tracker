/**
 * lib/services/costCenterService.ts — a renamed centre reads its rows before it takes the new name: a read nobody answers
 * leaves both on the old one, and saving again carries the name over. Seen red with the rows read after the centre.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const { getDocs, updateDoc, updates } = vi.hoisted(() => ({ getDocs: vi.fn(), updateDoc: vi.fn(), updates: [] as unknown[] }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  doc: (_db: unknown, _name: string, id: string) => ({ id }),
  getDocs,
  updateDoc,
  writeBatch: () => ({ update: (ref: { id: string }, data: unknown) => void updates.push([ref.id, data]), commit: async () => {} }),
}));

import { updateCostCenter } from '@/lib/services/costCenterService';
import type { CostCenter, CostCenterFormData } from '@/types/costCenters';

const CENTRE = { id: 'c1', userId: 'u1', name: 'Tana' } as CostCenter;
const rename = (name: string) => updateCostCenter(CENTRE, { name } as CostCenterFormData);

beforeEach(() => {
  vi.clearAllMocks();
  updates.length = 0;
});

it('writes nothing when its rows are not answered', async () => {
  getDocs.mockResolvedValue({ docs: [{ id: 'r1', data: () => ({}) }], metadata: { fromCache: true } });
  await expect(rename('Tana Okapi')).rejects.toThrow();
  expect(updateDoc).not.toHaveBeenCalled();
});

it('renames the centre and its rows', async () => {
  getDocs.mockResolvedValue({ docs: [{ id: 'r1', data: () => ({ date: new Date(2026, 0, 10, 12), createdAt: new Date(2026, 0, 10, 12), updatedAt: new Date(2026, 0, 10, 12) }) }], metadata: { fromCache: false } });
  await rename('Tana Okapi');
  expect(updateDoc).toHaveBeenCalledOnce();
  expect(updates).toEqual([['r1', { costCenterName: 'Tana Okapi' }]]);
});

it('reads no row when the name stays', async () => {
  await rename('Tana');
  expect(getDocs).not.toHaveBeenCalled();
});
