/**
 * Whom the server renders the Panoramica for (lib/server/panoramicaSeed.ts): the most serious thing that can go
 * wrong is one user's figures in another's page.
 *
 * Mutations that turn it red: the comparison between the session's uid and the viewer the browser names dropped;
 * the grant not asked; the payload handed over without the JSON round trip.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => new Map<string, string>());
const admin = vi.hoisted(() => ({ verifySessionCookie: vi.fn(), grant: vi.fn(), collection: vi.fn() }));
const getDashboardOverview = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined) }) }));
vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: { verifySessionCookie: admin.verifySessionCookie },
  adminDb: { collection: admin.collection },
}));
vi.mock('@/lib/services/dashboardOverviewService', () => ({ getDashboardOverview }));

import { readPanoramicaSeed } from '@/lib/server/panoramicaSeed';
import { ACTIVE_ACCOUNT_COOKIE_NAME, serializeActiveAccount } from '@/lib/utils/panoramicaSeed';
import { SESSION_COOKIE_NAME } from '@/lib/utils/serverSession';

const VIEWER = 'sso:mario';

function browserSays(active: string | null, session: string | null = 'signed') {
  jar.clear();
  if (active) jar.set(ACTIVE_ACCOUNT_COOKIE_NAME, active);
  if (session) jar.set(SESSION_COOKIE_NAME, session);
}

beforeEach(() => {
  vi.clearAllMocks();
  admin.verifySessionCookie.mockImplementation(async (value: string) => {
    if (value !== 'signed') throw Object.assign(new Error('refused'), { code: 'auth/session-cookie-expired' });
    return { uid: VIEWER, name: 'Mario', registered: true, iat: 1_000, exp: 5_000 };
  });
  admin.collection.mockReturnValue({ doc: () => ({ get: admin.grant }) });
  admin.grant.mockResolvedValue({ exists: false, data: () => undefined });
  getDashboardOverview.mockResolvedValue({ freshness: { updatedAt: '2026-10-11T10:00:00.000Z' }, snapshotAt: new Date('2026-10-11T10:00:00.000Z') });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('readPanoramicaSeed', () => {
  it('should hand the viewer their own account, as the JSON the API sends', async () => {
    browserSays(serializeActiveAccount(VIEWER, VIEWER));

    const seed = await readPanoramicaSeed();

    expect(getDashboardOverview).toHaveBeenCalledExactlyOnceWith(VIEWER, { now: expect.any(Date) });
    expect(seed).toMatchObject({ viewerUid: VIEWER, ownerId: VIEWER, viewerName: 'Mario', overview: { snapshotAt: '2026-10-11T10:00:00.000Z' } });
    expect(admin.grant).not.toHaveBeenCalled();
  });

  it('should ask nothing without the browser’s own word', async () => {
    browserSays(null);

    expect(await readPanoramicaSeed()).toBeNull();
    expect(admin.verifySessionCookie).not.toHaveBeenCalled();
  });

  it.each([
    ['a session of somebody else', serializeActiveAccount('other', 'other'), 'signed'],
    ['somebody else’s session asked for the viewer’s own account', serializeActiveAccount('other', VIEWER), 'signed'],
    ['no session', serializeActiveAccount(VIEWER, VIEWER), null],
    ['a session refused', serializeActiveAccount(VIEWER, VIEWER), 'expired'],
  ])('should read no overview with %s', async (_label, active, session) => {
    browserSays(active, session);

    expect(await readPanoramicaSeed()).toBeNull();
    expect(getDashboardOverview).not.toHaveBeenCalled();
  });

  it('should hand a shared account to a member alone', async () => {
    browserSays(serializeActiveAccount(VIEWER, 'owner'));
    expect(await readPanoramicaSeed()).toBeNull();
    expect(getDashboardOverview).not.toHaveBeenCalled();

    admin.grant.mockResolvedValue({ exists: true, data: () => ({ memberUids: [VIEWER] }) });
    expect(await readPanoramicaSeed()).toMatchObject({ viewerUid: VIEWER, ownerId: 'owner' });
  });

  it('should leave the page its wait when the overview cannot be read, and log the message alone', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    getDashboardOverview.mockRejectedValue(new Error('Firestore is away'));
    browserSays(serializeActiveAccount(VIEWER, VIEWER));

    expect(await readPanoramicaSeed()).toBeNull();
    expect(logged).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'Firestore is away');
  });

  it('should render for nobody with the session switched off', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_SESSION', 'false');
    browserSays(serializeActiveAccount(VIEWER, VIEWER));

    expect(await readPanoramicaSeed()).toBeNull();
  });
});
