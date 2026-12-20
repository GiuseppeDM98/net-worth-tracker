/**
 * The month notes' route (app/api/cron/month-notes/route.ts), on a pinned Italian day, with the REAL ledger on
 * an in-memory Firestore. GET: nothing read outside the first three days or with the AI off, the demo account skipped,
 * each (account, month) closed once, a failed attempt freed, an account's failure kept to itself, no claim after
 * 200 seconds. POST: a development server only, then every refusal in its order.
 *
 * The note itself is mocked (`writeMonthNoteFor`): nothing here calls the model.
 * Seen red (2026-12-20) with the accounts read before the gate, a quiet month released, a retry confirmed, the loop
 * stopped by a throw, the ledger asked by POST, and either gate of POST dropped.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { createFakeAdminDb, type FakeAdminDb } from './fixtures/fakeAdminDb';
import { story } from './fixtures/monthShockStories';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const { holder, getUserByEmail, writeMonthNoteFor, completeMarketFact, readMonthNote, withdrawMonthNote } = vi.hoisted(() => ({
  holder: { db: null as unknown },
  getUserByEmail: vi.fn(),
  writeMonthNoteFor: vi.fn(),
  completeMarketFact: vi.fn(),
  readMonthNote: vi.fn(),
  withdrawMonthNote: vi.fn(),
}));
vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: { verifyIdToken: vi.fn(), getUserByEmail },
  get adminDb() {
    return holder.db;
  },
}));
vi.mock('@/lib/server/monthNoteService', () => ({ writeMonthNoteFor, completeMarketFact, createMarketFactLookup: () => 'the shared lookup' }));
vi.mock('@/lib/server/monthNoteStore', () => ({ readMonthNote, withdrawMonthNote }));

type RouteHandler = (request: NextRequest) => Promise<Response>;
const ROUTE = 'http://localhost/api/cron/month-notes';
const SECRET = { authorization: 'Bearer test-cron-secret' };
const DEED = detectMonthShocks(story('deed'));
const NOTE = { text: 'Il rogito ha pesato.', marketFact: null };

let GET: RouteHandler;
let POST: RouteHandler;
let db: FakeAdminDb;

beforeAll(async () => {
  ({ GET, POST } = await import('@/app/api/cron/month-notes/route'));
}, 60_000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubEnv('CRON_SECRET', 'test-cron-secret');
  vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-user');
  vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'true');
  vi.stubEnv('ANTHROPIC_API_KEY', 'not-a-key');
  for (const method of ['info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => undefined);
  db = createFakeAdminDb();
  holder.db = db;
  db.docs.set('users/user-a', {});
  getUserByEmail.mockResolvedValue({ uid: 'user-a' });
  readMonthNote.mockResolvedValue(null);
  completeMarketFact.mockResolvedValue('settled');
  writeMonthNoteFor.mockResolvedValue({ outcome: 'written', result: DEED, note: NOTE });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const mock of [getUserByEmail, writeMonthNoteFor, completeMarketFact, readMonthNote, withdrawMonthNote]) mock.mockReset();
});

/** Anywhere in the hour of 21:00 UTC: 22:30 or 23:30 in Rome, the same Italian day. */
const atCronHour = (isoDay: string) => vi.setSystemTime(new Date(`${isoDay}T21:30:00Z`));
const ledger = (userId = 'user-a') => db.docs.get(`emailDeliveries/${userId}_month-note_2026-11`);
const tally = (counts: Partial<Record<'written' | 'quiet' | 'skipped' | 'errors' | 'left', number>> = {}) => ({ written: 0, quiet: 0, skipped: 0, errors: 0, left: 0, ...counts });

async function run() {
  const response = await GET(new NextRequest(ROUTE, { headers: SECRET }));
  expect(response.status).toBe(200);
  return ((await response.json()) as { notes: Record<string, number> }).notes;
}

describe('when the cron reads nothing', () => {
  it('answers 401 without the secret', async () => {
    atCronHour('2026-12-01');
    expect((await GET(new NextRequest(ROUTE))).status).toBe(401);
    expect((await GET(new NextRequest(ROUTE, { headers: { authorization: 'Bearer wrong' } }))).status).toBe(401);
    expect(db.reads.size).toBe(0);
  });

  it.each([
    ['after the third day', '2026-12-04', null],
    ['with the AI off', '2026-12-01', ['NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false']],
    ['without the key', '2026-12-01', ['ANTHROPIC_API_KEY', '']],
  ] as const)('%s', async (_when, day, env) => {
    atCronHour(day);
    if (env) vi.stubEnv(env[0], env[1]);
    expect(await run()).toEqual(tally());
    expect(db.reads.size).toBe(0);
  });

  it('for the demo account, which is never claimed', async () => {
    atCronHour('2026-12-01');
    db.docs.set('users/demo-user', {});
    expect(await run()).toEqual(tally({ written: 1, skipped: 1 }));
    expect(writeMonthNoteFor).toHaveBeenCalledTimes(1);
    expect(ledger('demo-user')).toBeUndefined();
  });
});

describe('one account, one month', () => {
  it.each(['written', 'written-app', 'quiet'] as const)('%s: closed, and not read again the next day', async (outcome) => {
    atCronHour('2026-12-01');
    writeMonthNoteFor.mockResolvedValue({ outcome, result: DEED, note: null });
    expect(await run()).toEqual(tally(outcome === 'quiet' ? { quiet: 1 } : { written: 1 }));
    expect(writeMonthNoteFor).toHaveBeenCalledWith('user-a', expect.objectContaining({ year: 2026, month: 11 }), expect.any(Date), { isLastAttempt: false, comesBack: true, marketFact: 'the shared lookup' });
    expect(ledger()).toMatchObject({ kind: 'month-note', status: 'sent' });
    atCronHour('2026-12-02');
    expect(await run()).toEqual(tally({ skipped: 1 }));
    expect(writeMonthNoteFor).toHaveBeenCalledTimes(1);
  });

  it.each(['retry', 'no-snapshot'] as const)('%s: freed for the next day, the third its last attempt', async (outcome) => {
    writeMonthNoteFor.mockResolvedValue({ outcome, result: null, note: null });
    for (const day of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      atCronHour(day);
      expect(await run()).toEqual(tally({ skipped: 1 }));
      expect(ledger()).toBeUndefined();
    }
    expect(writeMonthNoteFor.mock.calls.map(([, , , options]) => options.isLastAttempt)).toEqual([false, false, true]);
  });

  it('whose search is pending: written, then asked again alone until it is settled', async () => {
    atCronHour('2026-12-01');
    writeMonthNoteFor.mockResolvedValue({ outcome: 'written-pending', result: DEED, note: NOTE });
    expect(await run()).toEqual(tally({ written: 1 }));
    expect(ledger()).toBeUndefined();
    readMonthNote.mockResolvedValue(NOTE);
    completeMarketFact.mockResolvedValueOnce('pending');
    atCronHour('2026-12-02');
    expect(await run()).toEqual(tally({ skipped: 1 }));
    expect(ledger()).toBeUndefined();
    atCronHour('2026-12-03');
    expect(await run()).toEqual(tally({ skipped: 1 }));
    expect(ledger()?.status).toBe('sent');
    expect(completeMarketFact.mock.calls.map(([note, options]) => [note, options.isLastAttempt])).toEqual([[NOTE, false], [NOTE, true]]);
    expect(writeMonthNoteFor).toHaveBeenCalledTimes(1);
  });

  // The note read dropped: the claim of the first day is stale on the second, and the note is written over.
  it('whose confirm failed after the write: closed the next day, the note left as it is', async () => {
    atCronHour('2026-12-01');
    db.failWrite = (_path, data) => data.status === 'sent';
    expect(await run()).toEqual(tally({ written: 1 }));
    expect(ledger()?.status).toBe('sending');
    db.failWrite = null;
    readMonthNote.mockResolvedValue(NOTE);
    atCronHour('2026-12-02');
    expect(await run()).toEqual(tally({ skipped: 1 }));
    expect(writeMonthNoteFor).toHaveBeenCalledTimes(1);
    expect(ledger()?.status).toBe('sent');
  });
});

describe('many accounts', () => {
  beforeEach(() => {
    atCronHour('2026-12-01');
    for (const id of ['user-b', 'user-c']) db.docs.set(`users/${id}`, {});
  });

  it('are served past the one that fails, which is freed', async () => {
    writeMonthNoteFor.mockRejectedValueOnce(new Error('Firestore down'));
    expect(await run()).toEqual(tally({ written: 2, errors: 1 }));
    expect(ledger()).toBeUndefined();
    expect(ledger('user-c')?.status).toBe('sent');
  });

  it('are served past the one whose claim fails', async () => {
    db.failWrite = (path) => path.includes('user-a');
    expect(await run()).toEqual(tally({ written: 2, errors: 1 }));
  });

  it('are no longer claimed after 200 seconds, and are counted', async () => {
    writeMonthNoteFor.mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 201_000);
      return { outcome: 'written', result: DEED, note: NOTE };
    });
    expect(await run()).toEqual(tally({ written: 1, left: 2 }));
    expect(ledger('user-b')).toBeUndefined();
  });
});

describe('the manual command', () => {
  const BODY = { email: 'persona-a@example.com', period: '2026-11' };
  const post = async (body: unknown, headers: Record<string, string> = SECRET) => {
    const response = await POST(new NextRequest(ROUTE, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const nothingDone = () => {
    expect(getUserByEmail).not.toHaveBeenCalled();
    expect(writeMonthNoteFor).not.toHaveBeenCalled();
    expect(db.docs.size).toBe(1);
  };

  beforeEach(() => {
    atCronHour('2026-12-20');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');
  });

  it.each(['test', 'production'] as const)('does not exist on a %s build, the secret right', async (environment) => {
    vi.stubEnv('NODE_ENV', environment);
    expect((await post({ ...BODY, dryRun: false })).status).toBe(404);
    // Before the secret is read: a 401 would say that there is something here.
    expect((await post(BODY, {})).status).toBe(404);
    nothingDone();
    expect(readMonthNote).not.toHaveBeenCalled();
  });

  it('refuses a wrong secret, a bad body and a month not closed, before it looks for anyone', async () => {
    expect((await post(BODY, {})).status).toBe(401);
    expect((await post('not json')).status).toBe(400);
    expect((await post({ ...BODY, period: '2026-13' })).status).toBe(400);
    expect((await post({ ...BODY, email: 'nobody' })).status).toBe(400);
    expect((await post({ ...BODY, period: '2026-12' })).status).toBe(400);
    nothingDone();
  });

  it('refuses an unknown account and the demo', async () => {
    getUserByEmail.mockRejectedValueOnce(new Error('auth/user-not-found'));
    expect((await post(BODY)).status).toBe(404);
    getUserByEmail.mockResolvedValueOnce({ uid: 'demo-user' });
    expect((await post(BODY)).status).toBe(403);
    expect(writeMonthNoteFor).not.toHaveBeenCalled();
  });

  it('is a dry run unless told otherwise, and records nothing', async () => {
    writeMonthNoteFor.mockResolvedValue({ outcome: 'dry', result: DEED, note: null });
    readMonthNote.mockResolvedValue(NOTE);
    const { status, body } = await post(BODY);
    expect(status).toBe(200);
    expect(writeMonthNoteFor.mock.calls[0][3]).toMatchObject({ dryRun: true });
    expect(body).toMatchObject({ outcome: 'dry', also: null, text: null });
    expect(String(body.headline)).toMatch(/^Dicembre 2026: spese per/);
    expect(ledger()).toBeUndefined();
  });

  it('writes with one attempt, and never over a note without `replace`', async () => {
    readMonthNote.mockResolvedValue(NOTE);
    expect((await post({ ...BODY, dryRun: false })).status).toBe(409);
    expect(writeMonthNoteFor).not.toHaveBeenCalled();
    expect((await post({ ...BODY, dryRun: false, replace: true })).body).toMatchObject({ outcome: 'written', text: NOTE.text });
    expect(ledger()).toMatchObject({ status: 'sent', manual: true });
  });

  // One attempt on an empty month (a failed text writes the code's lines), none to spend over a note that exists.
  it('gives a failed text the last word only where there is no note yet', async () => {
    await post({ ...BODY, dryRun: false });
    readMonthNote.mockResolvedValue(NOTE);
    await post({ ...BODY, dryRun: false, replace: true });
    expect(writeMonthNoteFor.mock.calls.map((call) => call[3].isLastAttempt)).toEqual([true, false]);
    writeMonthNoteFor.mockResolvedValue({ outcome: 'retry', result: DEED, note: null });
    db.docs.clear();
    expect((await post({ ...BODY, dryRun: false, replace: true })).body).toMatchObject({ outcome: 'retry', text: null });
    expect(ledger()).toBeUndefined();
  });

  it('names its database, and writes on a real one only when told so', async () => {
    expect((await post(BODY)).body).toMatchObject({ database: 'emulators' });
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', '');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '');
    vi.stubEnv('FIREBASE_ADMIN_PROJECT_ID', 'the-real-one');
    expect((await post(BODY)).body).toMatchObject({ database: 'the-real-one' });
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '{"project_id":"of-the-key"}');
    expect((await post(BODY)).body).toMatchObject({ database: 'of-the-key' });
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '');
    writeMonthNoteFor.mockClear();
    const refused = await post({ ...BODY, dryRun: false });
    expect([refused.status, refused.body.error]).toEqual([409, expect.stringContaining('the-real-one')]);
    expect(writeMonthNoteFor).not.toHaveBeenCalled();
    expect((await post({ ...BODY, dryRun: false, real: true })).body).toMatchObject({ outcome: 'written', database: 'the-real-one' });
  });

  // Quiet now may be a typo corrected, or an instrument deleted since: the second must not cost a good note.
  it('takes away the note of a month with no jolt any more only when asked by name', async () => {
    readMonthNote.mockResolvedValue(NOTE);
    writeMonthNoteFor.mockResolvedValue({ outcome: 'quiet', result: { ...DEED, shocks: [] }, note: null });
    const again = (remove?: boolean) => post({ ...BODY, dryRun: false, replace: true, remove });
    expect((await again()).body).toMatchObject({ outcome: 'stale' });
    expect(withdrawMonthNote).not.toHaveBeenCalled();
    expect((await again(true)).body).toMatchObject({ outcome: 'removed' });
    expect(withdrawMonthNote.mock.calls).toEqual([['user-a', '2026-11', new Date()]]);
    readMonthNote.mockResolvedValue(null);
    expect((await again(true)).body).toMatchObject({ outcome: 'quiet' });
    readMonthNote.mockResolvedValue(NOTE);
    writeMonthNoteFor.mockResolvedValue({ outcome: 'written', result: DEED, note: NOTE });
    expect((await again(true)).body).toMatchObject({ outcome: 'written' });
    expect(withdrawMonthNote).toHaveBeenCalledTimes(1);
  });

  it('does not ask the ledger: a month the cron closed as quiet is written all the same', async () => {
    db.docs.set('emailDeliveries/user-a_month-note_2026-11', { status: 'sent' });
    expect((await post({ ...BODY, dryRun: false })).body).toMatchObject({ outcome: 'written' });
    expect(ledger()).toMatchObject({ status: 'sent', manual: true });
  });

  it.each([
    ['NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false'],
    ['ANTHROPIC_API_KEY', ''],
  ])('with the AI off (%s) writes nothing, and still answers a dry run', async (name, value) => {
    vi.stubEnv(name, value);
    expect((await post({ ...BODY, dryRun: false })).status).toBe(409);
    nothingDone();
    writeMonthNoteFor.mockResolvedValue({ outcome: 'dry', result: DEED, note: null });
    expect((await post(BODY)).body.headline).toContain('Dicembre 2026');
  });
});
