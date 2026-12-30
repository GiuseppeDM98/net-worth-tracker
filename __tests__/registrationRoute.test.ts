/**
 * The registration, decided on the server (lib/server/registration.ts, app/api/auth/register/route.ts) and
 * required by every private route (`requireFirebaseAuth`).
 *
 * Mutations that turn it red: the address taken from the body; the claim written before the record; the other
 * claims dropped; the age of a refused user ignored; a document taken as proof; the check of the claim removed from
 * requireFirebaseAuth; a private route verifying the token by itself.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HOUR = 60 * 60 * 1000;
const admin = vi.hoisted(() => ({
  documents: new Map<string, Record<string, unknown>>(),
  calls: [] as string[],
  isDatabaseDown: false,
  auth: {
    verifyIdToken: vi.fn(),
    getUser: vi.fn(),
    deleteUser: vi.fn(),
    setCustomUserClaims: vi.fn(),
  },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => {
  const reference = (path: string) => ({
    path,
    get: async () => ({ exists: admin.documents.has(path), ref: reference(path) }),
  });
  return {
    adminAuth: admin.auth,
    adminDb: {
      collection: (name: string) => ({ doc: (id: string) => reference(`${name}/${id}`) }),
      runTransaction: async (run: (transaction: unknown) => Promise<void>) => admin.isDatabaseDown ? Promise.reject(new Error('unavailable')) : run({
        getAll: async (...references: Array<ReturnType<typeof reference>>) => Promise.all(references.map((one) => one.get())),
        set: ({ path }: { path: string }, data: Record<string, unknown>) => {
          admin.calls.push(`write ${path}`);
          admin.documents.set(path, data);
        },
      }),
    },
  };
});

import { POST } from '@/app/api/auth/register/route';
import { requireFirebaseAuth } from '@/lib/server/apiAuth';

const UID = 'uid-1';

function register(body: unknown = {}, token: string | null = 'token') {
  return POST(new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  }));
}

function authUser(overrides: Record<string, unknown> = {}) {
  admin.auth.getUser.mockResolvedValue({
    uid: UID,
    email: 'Capibara@Example.com',
    displayName: undefined,
    customClaims: undefined,
    metadata: { creationTime: new Date().toUTCString() },
    ...overrides,
  });
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_REGISTRATIONS_ENABLED', 'true');
  vi.stubEnv('NEXT_PUBLIC_REGISTRATION_WHITELIST_ENABLED', 'true');
  vi.stubEnv('REGISTRATION_WHITELIST', 'capibara@example.com');
  admin.documents.clear();
  admin.calls.length = 0;
  admin.isDatabaseDown = false;
  admin.auth.verifyIdToken.mockReset().mockResolvedValue({ uid: UID });
  admin.auth.deleteUser.mockReset().mockResolvedValue(undefined);
  admin.auth.setCustomUserClaims.mockReset().mockImplementation(async () => {
    admin.calls.push('claim');
  });
  authUser();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/auth/register', () => {
  it('should write the record and the 60/40 allocation, then the claim, for an address on the list', async () => {
    const response = await register({ displayName: ' Capibara ' });

    expect(response.status).toBe(200);
    expect(admin.calls).toEqual([`write users/${UID}`, `write assetAllocationTargets/${UID}`, 'claim']);
    expect(admin.documents.get(`users/${UID}`)).toMatchObject({ email: 'Capibara@Example.com', displayName: 'Capibara' });
    expect(admin.documents.get(`assetAllocationTargets/${UID}`)).toMatchObject({
      userId: UID,
      targets: { equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } },
    });
    expect(admin.auth.setCustomUserClaims).toHaveBeenCalledExactlyOnceWith(UID, { registered: true });
  });

  it('should take the name from the Auth profile when the request has none: a registration finished later', async () => {
    authUser({ displayName: 'Capibara' });
    await register();

    expect(admin.documents.get(`users/${UID}`)).toMatchObject({ displayName: 'Capibara' });
  });

  it('should refuse and delete a user just created whose own address is not on the list, whatever the body says', async () => {
    authUser({ email: 'tapiro@example.com' });
    const response = await register({ email: 'capibara@example.com' });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'registration/not-allowed' });
    expect(admin.auth.deleteUser).toHaveBeenCalledExactlyOnceWith(UID);
    expect(admin.calls).toEqual([]);
  });

  it('should refuse without deleting a user created days ago: it may be a real account', async () => {
    authUser({ email: 'tapiro@example.com', metadata: { creationTime: new Date(Date.now() - 48 * HOUR).toUTCString() } });

    expect((await register()).status).toBe(403);
    expect(admin.auth.deleteUser).not.toHaveBeenCalled();
  });

  it('should only add the claim, beside the others, to an account on the list that has its documents', async () => {
    admin.documents.set(`users/${UID}`, {});
    admin.documents.set(`assetAllocationTargets/${UID}`, {});
    authUser({ customClaims: { demo: true } });

    expect((await register()).status).toBe(200);
    expect(admin.calls).toEqual(['claim']);
    expect(admin.auth.setCustomUserClaims).toHaveBeenCalledWith(UID, { demo: true, registered: true });
  });

  it.each([['just created', 0], ['days old', 48]])('should refuse a user off the list, %s, who has a record, deleting nothing', async (_age, hours) => {
    admin.documents.set(`users/${UID}`, { email: 'tapiro@example.com' });
    authUser({ email: 'tapiro@example.com', metadata: { creationTime: new Date(Date.now() - hours * HOUR).toUTCString() } });

    expect((await register()).status).toBe(403);
    expect(admin.auth.setCustomUserClaims).not.toHaveBeenCalled();
    expect(admin.auth.deleteUser).not.toHaveBeenCalled();
  });

  it('should refuse with the reason a user another tab has just had deleted', async () => {
    admin.auth.getUser.mockRejectedValue(Object.assign(new Error('gone'), { code: 'auth/user-not-found' }));

    const response = await register();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'registration/not-allowed' });
  });

  it('should do nothing for who is registered already', async () => {
    authUser({ customClaims: { registered: true } });

    expect((await register()).status).toBe(200);
    expect(admin.calls).toEqual([]);
  });

  it('should answer 500, mark nobody and delete nobody when the record cannot be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    admin.isDatabaseDown = true;

    expect((await register()).status).toBe(500);
    expect(admin.auth.setCustomUserClaims).not.toHaveBeenCalled();
    expect(admin.auth.deleteUser).not.toHaveBeenCalled();
  });

  it('should finish on the next call a registration whose claim could not be set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    admin.auth.setCustomUserClaims.mockRejectedValueOnce(new Error('unavailable'));
    expect((await register()).status).toBe(500);

    expect((await register()).status).toBe(200);
    expect(admin.calls).toEqual([`write users/${UID}`, `write assetAllocationTargets/${UID}`, 'claim']);
  });

  it('should ask for a token', async () => {
    expect((await register({}, null)).status).toBe(401);
  });
});

describe('requireFirebaseAuth', () => {
  it('should be the only way to read a token, but for the registration and the session cookie', () => {
    const readers = ['app/api', 'lib/server']
      .flatMap((folder) => readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((file) => `${folder}/${file.replaceAll('\\', '/')}`))
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => /verifyIdToken\(|verifyCaller\(/.test(readFileSync(file, 'utf8')));

    expect(readers.sort()).toEqual(['app/api/auth/register/route.ts', 'lib/server/apiAuth.ts', 'lib/server/session.ts']);
  });

  const request = new NextRequest('http://localhost/api/goals', { headers: { Authorization: 'Bearer token' } });

  it('should let a registered user in', async () => {
    admin.auth.verifyIdToken.mockResolvedValue({ uid: UID, registered: true });

    await expect(requireFirebaseAuth(request)).resolves.toMatchObject({ uid: UID });
  });

  it('should refuse a valid token without the claim', async () => {
    await expect(requireFirebaseAuth(request)).rejects.toMatchObject({ status: 403 });
  });
});
