/**
 * The client's side of the month notes (lib/services/monthNotesService.ts): the stored dates come back as dates, and a
 * refused write carries the code `describeWriteError` turns into a sentence.
 * Seen red (2026-12-21) with the dates left as Timestamps with the code dropped, and
 * with no deadline on the request; no network left without its code (2026-12-21).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';

const { getDocs, collection, authenticatedFetch } = vi.hoisted(() => ({
  getDocs: vi.fn(),
  collection: vi.fn((_db: unknown, ...path: string[]) => path.join('/')),
  authenticatedFetch: vi.fn(),
}));
vi.mock('firebase/firestore', async (importOriginal) => ({ ...(await importOriginal<typeof import('firebase/firestore')>()), getDocs, collection }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch }));

import { getMonthNotes, removeMonthNote, restoreMonthNote, saveMonthNoteEdit } from '@/lib/services/monthNotesService';
import { describeWriteError } from '@/lib/utils/dialogNarrative';

const at = (iso: string) => Timestamp.fromDate(new Date(iso));

beforeEach(() => authenticatedFetch.mockReset().mockResolvedValue({ ok: true, status: 200 }));

describe('the month notes on the client', () => {
  it("reads the account's documents, every date a date", async () => {
    getDocs.mockResolvedValue({ docs: [{ data: () => ({ text: 'x', writtenAt: at('2027-01-01T21:00:00Z'), editedAt: at('2027-01-02T10:00:00Z') }) }] });
    expect(await getMonthNotes('u1')).toEqual([{ text: 'x', writtenAt: new Date('2027-01-01T21:00:00Z'), editedAt: new Date('2027-01-02T10:00:00Z') }]);
    expect(getDocs).toHaveBeenCalledWith('monthNotes/u1/months');
  });

  it('sends each write for the account owner', async () => {
    await saveMonthNoteEdit('u1', '2026-12', 'Mio.');
    await removeMonthNote('u1', '2026-12');
    await restoreMonthNote('u1', '2026-12');
    expect(authenticatedFetch.mock.calls.map(([url, init]) => [url, init.method, JSON.parse(init.body)])).toEqual([
      ['/api/month-notes/2026-12', 'PATCH', { userId: 'u1', text: 'Mio.' }],
      ['/api/month-notes/2026-12', 'DELETE', { userId: 'u1' }],
      ['/api/month-notes/2026-12', 'POST', { userId: 'u1' }],
    ]);
  });

  it('throws what the dialog can say', async () => {
    const sentenceOf = async (status: number) => {
      authenticatedFetch.mockResolvedValueOnce({ ok: false, status });
      return removeMonthNote('u1', '2026-12').then(() => 'written', describeWriteError);
    };
    expect(await sentenceOf(401)).toMatch(/^La sessione è scaduta/);
    expect(await sentenceOf(403)).toMatch(/^Non hai i permessi/);
    expect(await sentenceOf(404)).toMatch(/^Questo elemento non esiste più/);
    expect(await sentenceOf(400)).toMatch(/^Alcuni dati non sono validi/);
    expect(await sentenceOf(500)).not.toMatch(/month note|written/);
  });

  it('names the network when the request never left', async () => {
    for (const error of [new TypeError('Failed to fetch'), Object.assign(new Error('x'), { code: 'auth/network-request-failed' })]) {
      authenticatedFetch.mockRejectedValueOnce(error);
      expect(await removeMonthNote('u1', '2026-12').then(() => 'written', describeWriteError)).toBe('Nessuna connessione. Controlla la rete e riprova.');
    }
  });

  it('names the session when it ended under the page', async () => {
    const { authenticatedFetch: real } = await vi.importActual<typeof import('@/lib/utils/authFetch')>('@/lib/utils/authFetch');
    authenticatedFetch.mockImplementationOnce(real);
    expect(await removeMonthNote('u1', '2026-12').then(() => 'written', describeWriteError)).toMatch(/^La sessione è scaduta/);
    authenticatedFetch.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/user-token-expired' }));
    expect(await removeMonthNote('u1', '2026-12').then(() => 'written', describeWriteError)).toMatch(/^La sessione è scaduta/);
  });

  it('gives up on a server that never answers', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('late', 'TimeoutError')));
    authenticatedFetch.mockImplementationOnce(async (_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      return { ok: true, status: 200 };
    });
    expect(await removeMonthNote('u1', '2026-12').then(() => 'written', describeWriteError)).toBe('La richiesta ha impiegato troppo tempo. Riprova.');
    timeout.mockRestore();
  });
});
