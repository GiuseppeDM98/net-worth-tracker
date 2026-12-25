/**
 * The three writes of a month's note (app/api/month-notes/[period]/route.ts) down to the stored document: `adminDb` is a
 * map of paths. Invented names.
 * Seen red (2026-12-21) with: the trim dropped; `assertNotDemo` removed; the AI switch ignored; the document deleted
 * instead of marked; a removed note edited; `assertCanAccessAccount` removed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

vi.mock('server-only', () => ({}));
const { docs, transactions } = vi.hoisted(() => ({ docs: new Map<string, Record<string, unknown>>(), transactions: { count: 0 } }));
vi.mock('@/lib/firebase/admin', () => {
  const at = (path: string): Record<string, unknown> => ({
    doc: (id: string) => at(`${path}/${id}`),
    collection: (id: string) => at(`${path}/${id}`),
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
    path,
  });
  type Ref = { path: string; get: () => Promise<unknown> };
  const runTransaction = async (body: (transaction: unknown) => Promise<void>) => {
    transactions.count += 1;
    await body({
      get: (ref: Ref) => ref.get(),
      // As Firestore does: `FieldValue.delete()` takes the field away (two sentinels are equal to `toEqual`).
      update: ({ path }: Ref, data: Record<string, unknown>) => {
        const kept = Object.entries({ ...docs.get(path), ...data }).filter(([, value]) => !(value instanceof FieldValue && value.isEqual(FieldValue.delete())));
        docs.set(path, Object.fromEntries(kept));
      },
      delete: ({ path }: Ref) => void docs.delete(path),
    });
  };
  return {
    adminDb: { collection: (id: string) => at(id), runTransaction },
    // The token IS the uid; «falso» is one Firebase refuses.
    adminAuth: {
      verifyIdToken: async (token: string) => {
        if (token === 'falso') throw new Error('bad token');
        return { uid: token, registered: true };
      },
    },
  };
});

import { DELETE, PATCH, POST } from '@/app/api/month-notes/[period]/route';

const PATH = 'monthNotes/owner/months/2026-12';
const STORED = { text: 'Del modello.', origin: 'ai' };
const HANDLERS = { PATCH, DELETE, POST };
type Method = keyof typeof HANDLERS;
const METHODS = Object.keys(HANDLERS) as Method[];

interface Call {
  as?: string | null;
  period?: string;
  body?: unknown;
}

async function call(method: Method, { as = 'owner', period = '2026-12', body = { userId: 'owner', text: 'Mio.' } }: Call = {}) {
  const request = new NextRequest(`http://localhost/api/month-notes/${period}`, {
    method,
    headers: as ? { authorization: `Bearer ${as}` } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const response = await HANDLERS[method](request, { params: Promise.resolve({ period }) });
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  docs.clear();
  docs.set(PATH, { ...STORED });
  docs.set('account-access/owner', { memberUids: ['membro'] });
  transactions.count = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('an edit', () => {
  it('stores the trimmed text, who and when, beside the text of the model', async () => {
    expect(await call('PATCH', { body: { userId: 'owner', text: '  Mio.  ' } })).toEqual({ status: 200, body: { success: true } });
    expect(docs.get(PATH)).toEqual({ ...STORED, editedText: 'Mio.', editedAt: expect.any(Timestamp), editedBy: 'owner' });
    expect(transactions.count).toBe(1);
  });

  it('is 1 to 600 characters', async () => {
    for (const text of ['', '   ', 'x'.repeat(601), 7, undefined]) expect((await call('PATCH', { body: { userId: 'owner', text } })).status, String(text)).toBe(400);
    expect(docs.get(PATH)).toEqual(STORED);
    expect((await call('PATCH', { body: { userId: 'owner', text: 'x'.repeat(600) } })).status).toBe(200);
  });

  it('is refused on a removed note', async () => {
    const removed = { ...STORED, removedAt: Timestamp.now(), removedBy: 'owner' };
    docs.set(PATH, removed);
    expect(await call('PATCH')).toEqual({ status: 404, body: { error: 'Nota non trovata' } });
    expect(docs.get(PATH)).toEqual(removed);
  });
});

describe('a removal and its undo', () => {
  it('mark the document and unmark it; nothing is deleted', async () => {
    expect((await call('DELETE')).status).toBe(200);
    expect(docs.get(PATH)).toEqual({ ...STORED, removedAt: expect.any(Timestamp), removedBy: 'owner' });
    expect((await call('POST')).status).toBe(200);
    expect(docs.get(PATH)).toEqual(STORED);
  });
});

describe('every write', () => {
  it('is open to a member of the account, who is the one recorded', async () => {
    for (const method of METHODS) expect((await call(method, { as: 'membro' })).status, method).toBe(200);
    await call('DELETE', { as: 'membro' });
    expect(docs.get(PATH)).toMatchObject({ editedBy: 'membro', removedBy: 'membro' });
  });

  it('answers 401 with no token or a bad one, 403 to a stranger, 404 for a month with no note', async () => {
    for (const method of METHODS) {
      expect((await call(method, { as: null })).status, method).toBe(401);
      expect((await call(method, { as: 'falso' })).status, method).toBe(401);
      expect((await call(method, { as: 'estraneo' })).status, method).toBe(403);
      expect((await call(method, { period: '2026-11' })).status, method).toBe(404);
    }
    expect(docs.get(PATH)).toEqual(STORED);
    expect(docs.has('monthNotes/owner/months/2026-11')).toBe(false);
  });

  it('answers 400 to a period or a body it cannot read', async () => {
    for (const method of METHODS) {
      for (const period of ['2026-13', '2026-00', '2026-1', '2026-12-01', 'oggi']) expect((await call(method, { period })).status, `${method} ${period}`).toBe(400);
      for (const body of ['non json', '{}', '{"userId":""}']) expect((await call(method, { body })).status, `${method} ${body}`).toBe(400);
    }
    expect(docs.get(PATH)).toEqual(STORED);
  });

  it('is refused to the demo account, with nothing written', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'owner');
    for (const method of METHODS) expect(await call(method), method).toEqual({ status: 403, body: { error: 'Non disponibile in demo' } });
    expect(docs.get(PATH)).toEqual(STORED);
  });

  it('is refused with the AI switched off, with nothing written', async () => {
    vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false');
    for (const method of METHODS) expect((await call(method)).status, method).toBe(403);
    expect(docs.get(PATH)).toEqual(STORED);
  });
});
