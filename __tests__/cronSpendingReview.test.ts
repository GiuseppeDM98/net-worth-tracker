/**
 * The spending review's cron, on a pinned Italian day, with the REAL ledger on an in-memory
 * Firestore: nothing read outside the first three days of a month, the month just closed on the 1st,
 * the demo account skipped, each (account, month) sent once — a failed send frees the month, a
 * confirm that fails after the send does not — and an account with the review off skipped before
 * any claim.
 *
 * The email itself is mocked (`buildAndSendSpendingReview`): nothing here sends or calls the model.
 * Seen red (2026-11-29) with the due check skipped, with the confirm inside the `try` that releases,
 * and with the claim taken before the switch is read.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { createFakeAdminDb, type FakeAdminDb } from './fixtures/fakeAdminDb';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const { holder, getSettingsAdminMock, reviewMock } = vi.hoisted(() => ({
  holder: { db: null as unknown },
  getSettingsAdminMock: vi.fn(),
  reviewMock: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: { verifyIdToken: vi.fn() },
  get adminDb() {
    return holder.db;
  },
}));
vi.mock('@/lib/server/monthlyEmailService', () => ({ getSettingsAdmin: getSettingsAdminMock }));
vi.mock('@/lib/server/spendingReviewEmailService', () => ({ buildAndSendSpendingReview: reviewMock }));

type CronRouteHandler = (request: NextRequest) => Promise<Response>;
const MODULE_LOAD_TIMEOUT_MS = 60_000;
const RECIPIENTS = ['persona-a@example.com'];

let GET: CronRouteHandler;
let db: FakeAdminDb;

beforeAll(async () => {
  ({ GET } = await import('@/app/api/cron/spending-review/route'));
}, MODULE_LOAD_TIMEOUT_MS);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubEnv('CRON_SECRET', 'test-cron-secret');
  vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-user');
  db = createFakeAdminDb();
  holder.db = db;
  db.docs.set('users/user-a', {});
  getSettingsAdminMock.mockResolvedValue({ spendingReviewEmailEnabled: true, monthlyEmailRecipients: RECIPIENTS });
  reviewMock.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

/** The cron fires inside the hour of 20:00 UTC: 21:30 or 22:30 in Rome, the same Italian day. */
function atCronHour(isoDay: string) {
  vi.setSystemTime(new Date(`${isoDay}T20:30:00Z`));
}

async function run(): Promise<{ emails: { sent: number; skipped: number; errors: number } }> {
  const response = await GET(
    new NextRequest('http://localhost/api/cron/spending-review', { headers: { authorization: 'Bearer test-cron-secret' } }),
  );
  expect(response.status).toBe(200);
  return response.json();
}

const ledger = (id: string) => db.docs.get(`emailDeliveries/${id}`);

describe('what the review cron sends, and when — C1', () => {
  it('answers 401 without the secret', async () => {
    atCronHour('2026-11-01');
    const response = await GET(new NextRequest('http://localhost/api/cron/spending-review'));
    expect(response.status).toBe(401);
    expect(reviewMock).not.toHaveBeenCalled();
  });

  it('reads no account and sends nothing on 15 November', async () => {
    atCronHour('2026-11-15');
    const body = await run();
    expect(db.reads.get('users')).toBeUndefined();
    expect(getSettingsAdminMock).not.toHaveBeenCalled();
    expect(reviewMock).not.toHaveBeenCalled();
    expect(body.emails).toEqual({ sent: 0, skipped: 0, errors: 0 });
  });

  it('sends October on 1 November, the demo account skipped', async () => {
    atCronHour('2026-11-01');
    db.docs.set('users/demo-user', {});
    const body = await run();
    expect(reviewMock).toHaveBeenCalledTimes(1);
    expect(reviewMock).toHaveBeenCalledWith('user-a', RECIPIENTS, 2026, 10, expect.any(Date));
    expect(getSettingsAdminMock).not.toHaveBeenCalledWith('demo-user');
    expect(body.emails).toEqual({ sent: 1, skipped: 1, errors: 0 });
    expect(ledger('user-a_spending-review_2026-10')?.status).toBe('sent');
  });

  it('sends nothing on a second run the same day', async () => {
    atCronHour('2026-11-01');
    await run();
    const second = await run();
    expect(reviewMock).toHaveBeenCalledTimes(1);
    expect(second.emails).toEqual({ sent: 0, skipped: 1, errors: 0 });
  });

  it('frees the month when the send throws, and the next run sends it', async () => {
    atCronHour('2026-11-01');
    reviewMock.mockRejectedValueOnce(new Error('Resend down'));
    const first = await run();
    expect(first.emails.errors).toBe(1);
    expect(ledger('user-a_spending-review_2026-10')).toBeUndefined();
    atCronHour('2026-11-02');
    const second = await run();
    expect(second.emails.sent).toBe(1);
  });

  it('frees the month when it had no spending row', async () => {
    atCronHour('2026-11-01');
    reviewMock.mockResolvedValueOnce(false);
    const first = await run();
    expect(first.emails.skipped).toBe(1);
    expect(ledger('user-a_spending-review_2026-10')).toBeUndefined();
  });

  it('does NOT free the month when the confirm fails after the send, and counts it sent', async () => {
    atCronHour('2026-11-01');
    db.failWrite = (_path, data) => data.status === 'sent';
    const first = await run();
    expect(first.emails).toEqual({ sent: 1, skipped: 0, errors: 0 });
    expect(ledger('user-a_spending-review_2026-10')?.status).toBe('sending');
    db.failWrite = null;
    await run();
    expect(reviewMock).toHaveBeenCalledTimes(1);
  });
});

describe('the switch before the claim — C2', () => {
  it('skips an account with the review off, and takes no claim', async () => {
    atCronHour('2026-11-01');
    getSettingsAdminMock.mockResolvedValue({ monthlyEmailEnabled: true, spendingReviewEmailEnabled: false, monthlyEmailRecipients: RECIPIENTS });
    const body = await run();
    expect(reviewMock).not.toHaveBeenCalled();
    expect(body.emails).toEqual({ sent: 0, skipped: 1, errors: 0 });
    expect(db.reads.get('emailDeliveries')).toBeUndefined();
    expect(ledger('user-a_spending-review_2026-10')).toBeUndefined();
  });
});
