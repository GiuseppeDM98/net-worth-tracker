/**
 * The store of the month's notes (lib/server/monthNoteStore.ts): where a note lives, and what comes back of it.
 * `adminDb` is a map of paths. The path is the one `firestore.rules` opens to the client and the mirror copies: a note
 * written elsewhere is read by nobody, with every other test green. Invented figures.
 * Seen red (2026-12-20) with the collection renamed and with the stored dates left as Timestamps.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';
import type { MonthNote } from '@/types/monthNote';

vi.mock('server-only', () => ({}));
const { docs } = vi.hoisted(() => ({ docs: new Map<string, Record<string, unknown>>() }));
vi.mock('@/lib/firebase/admin', () => {
  const at = (path: string): Record<string, unknown> => ({
    doc: (id: string) => at(`${path}/${id}`),
    collection: (id: string) => at(`${path}/${id}`),
    get: async () => ({ data: () => docs.get(path) }),
    set: async (data: Record<string, unknown>) => void docs.set(path, data),
  });
  return { adminDb: { collection: (id: string) => at(id) } };
});

import { readMonthNote, writeMonthNote } from '@/lib/server/monthNoteStore';

const NOTE: MonthNote = {
  userId: 'u1', year: 2026, month: 12, origin: 'ai', text: 'Il notaio ha pesato.', marketFact: null, model: 'claude-sonnet-5-5',
  facts: { year: 2026, month: 12, netWorth: { start: 100000, end: 90000, delta: -10000 }, shocks: [], purchases: [], parts: { savings: -10000, market: 0, taxes: 0, pension: 0, debtPrincipal: 0, properties: 0, unexplained: 0 } },
  writtenAt: new Date('2027-01-01T21:00:00Z'),
};
const PATH = 'monthNotes/u1/months/2026-12';

beforeEach(() => docs.clear());

describe('a stored note', () => {
  it('lives where the rules let its account read it', async () => {
    await writeMonthNote(NOTE, '2026-12');
    expect([...docs.keys()]).toEqual([PATH]);
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
    const [, block] = rules.match(/match \/monthNotes\/\{userId\}\/months\/\{month\} \{([^}]*)\}/) ?? [];
    expect(block.trim().split(/\n\s*/)).toEqual(['allow read: if canAccess(userId);', 'allow write: if false;']);
  });

  it('comes back as it was written, its dates as dates', async () => {
    await writeMonthNote(NOTE, '2026-12');
    expect(docs.get(PATH)!.writtenAt).toBeInstanceOf(Timestamp);
    expect(await readMonthNote('u1', '2026-12')).toEqual(NOTE);
    docs.set(PATH, { ...docs.get(PATH)!, editedAt: Timestamp.fromDate(new Date('2027-01-05T10:00:00Z')), removedAt: Timestamp.fromDate(new Date('2027-01-06T10:00:00Z')) });
    expect(await readMonthNote('u1', '2026-12')).toMatchObject({ editedAt: new Date('2027-01-05T10:00:00Z'), removedAt: new Date('2027-01-06T10:00:00Z') });
  });

  it('is null where there is none, and replaces the whole of the one before', async () => {
    expect(await readMonthNote('u1', '2026-11')).toBeNull();
    docs.set(PATH, { editedText: 'mio' });
    await writeMonthNote(NOTE, '2026-12');
    expect(docs.get(PATH)).not.toHaveProperty('editedText');
  });
});
