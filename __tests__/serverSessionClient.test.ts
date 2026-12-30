/**
 * The browser's half of the session cookie (lib/utils/serverSessionClient.ts), `fetch` stubbed.
 *
 * Mutations that turn it red: the uid comparison dropped from `shouldMintSession`; the flag tested in
 * `clearServerSession` too; a sync no longer aborted by a removal, or no longer waiting for one; a refused mint that
 * says nothing, or leaves somebody else's cookie.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearServerSession, syncServerSession } from '@/lib/utils/serverSessionClient';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5, 12);
const now = () => NOW;

const server = vi.fn();
const user = { uid: 'lontra', getIdToken: vi.fn(async () => 'token') };

const holding = (uid: string | null) => ({
  ok: true,
  json: async () => ({ session: uid && { uid, issuedAt: NOW - 4 * DAY, expiresAt: NOW + 10 * DAY } }),
});
const methods = () => server.mock.calls.map(([, init]) => init.method ?? 'GET');

beforeEach(() => {
  vi.clearAllMocks();
  server.mockReset().mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal('fetch', server);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('syncServerSession', () => {
  it.each([
    ['there is no session', null],
    ['the cookie names somebody else, however long it has left', 'tapiro'],
  ])('should ask, then mint with the token, when %s', async (_case, uid) => {
    server.mockResolvedValueOnce(holding(uid));
    await syncServerSession(user, now);

    expect(methods()).toEqual(['GET', 'POST']);
    expect(server.mock.calls.every(([url]) => url === '/api/auth/session')).toBe(true);
    expect(JSON.parse(server.mock.calls[1][1].body)).toEqual({ idToken: 'token' });
  });

  it('should only ask when the cookie names the user and has 10 days left', async () => {
    server.mockResolvedValueOnce(holding('lontra'));
    await syncServerSession(user, now);

    expect(methods()).toEqual(['GET']);
    expect(user.getIdToken).not.toHaveBeenCalled();
  });

  it('should send nothing with the flag off, while the removal still leaves', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_SESSION', 'false');
    await syncServerSession(user, now);
    expect(server).not.toHaveBeenCalled();

    await clearServerSession();
    expect(methods()).toEqual(['DELETE']);
  });

  it.each([
    ['remove a cookie that names somebody else', 'tapiro', ['GET', 'POST', 'DELETE']],
    ['leave the browser without one, as it was', null, ['GET', 'POST']],
  ])('should, when the mint is refused, say so and %s', async (_case, uid, expected) => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    server.mockResolvedValueOnce(holding(uid)).mockResolvedValueOnce({ ok: false, status: 401 });
    await syncServerSession(user, now);

    expect(methods()).toEqual(expected);
    expect(warning).toHaveBeenCalledExactlyOnceWith(expect.any(String), 401);
  });

  it('should remove a cookie that names somebody else when the token cannot be had', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    server.mockResolvedValueOnce(holding('tapiro'));
    await syncServerSession({ uid: 'lontra', getIdToken: () => Promise.reject(new Error('offline')) }, now);

    expect(methods()).toEqual(['GET', 'DELETE']);
  });

  it('should warn and carry on when the network fails', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    server.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(syncServerSession(user, now)).resolves.toBeUndefined();
    await expect(clearServerSession()).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledTimes(2);
  });
});

describe('clearServerSession', () => {
  it('should send one DELETE that outlives the page', async () => {
    await clearServerSession();

    expect(server).toHaveBeenCalledExactlyOnceWith('/api/auth/session', expect.objectContaining({ method: 'DELETE', keepalive: true }));
  });

  it('should leave at once while a sync is on its way, and let that sync put nothing back', async () => {
    const hanging = (_url: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    server.mockResolvedValueOnce(holding(null)).mockImplementationOnce(hanging);
    const syncing = syncServerSession(user, now);
    await vi.waitFor(() => expect(methods()).toEqual(['GET', 'POST']));
    const clearing = clearServerSession();
    expect(methods()).toEqual(['GET', 'POST', 'DELETE']);

    await Promise.all([syncing, clearing]);
    expect(methods()).toEqual(['GET', 'POST', 'DELETE']);
    // A sync given up on purpose is not a failure.
    expect(warning).not.toHaveBeenCalled();
  });

  it('should stop a sync that was still waiting for the token', async () => {
    const token = Promise.withResolvers<string>();
    server.mockResolvedValueOnce(holding(null));
    const syncing = syncServerSession({ uid: 'lontra', getIdToken: () => token.promise }, now);
    await vi.waitFor(() => expect(methods()).toEqual(['GET']));
    await new Promise((resolve) => setTimeout(resolve));
    await clearServerSession();
    token.resolve('token');
    await syncing;

    const signals = server.mock.calls.filter(([, init]) => init.method === 'POST').map(([, init]) => init.signal.aborted);
    expect(signals).toEqual([true]);
  });

  it('should be over, however many were asked, before the next user is asked about', async () => {
    const first = Promise.withResolvers<unknown>();
    server.mockReturnValueOnce(first.promise);
    void clearServerSession();
    await clearServerSession();
    const syncing = syncServerSession(user, now);
    await new Promise((resolve) => setTimeout(resolve));
    expect(methods()).toEqual(['DELETE', 'DELETE']);

    first.resolve({ ok: true });
    await syncing;
    expect(methods()).toEqual(['DELETE', 'DELETE', 'GET', 'POST']);
  });

  it('should be over before the next user is asked about, when a refused mint started it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const removal = Promise.withResolvers<unknown>();
    server.mockResolvedValueOnce(holding('tapiro')).mockResolvedValueOnce({ ok: false, status: 401 }).mockReturnValueOnce(removal.promise);
    const refused = syncServerSession(user, now);
    await vi.waitFor(() => expect(methods()).toEqual(['GET', 'POST', 'DELETE']));
    const next = syncServerSession({ uid: 'capibara', getIdToken: async () => 'token' }, now);
    await new Promise((resolve) => setTimeout(resolve));
    expect(methods()).toEqual(['GET', 'POST', 'DELETE']);

    removal.resolve({ ok: true });
    await Promise.all([refused, next]);
    expect(methods()).toEqual(['GET', 'POST', 'DELETE', 'GET', 'POST']);
  });

  it('should be over before the next user is asked about', async () => {
    const removal = Promise.withResolvers<unknown>();
    server.mockReturnValueOnce(removal.promise).mockResolvedValueOnce(holding('lontra'));
    void clearServerSession();
    const syncing = syncServerSession(user, now);
    await new Promise((resolve) => setTimeout(resolve));
    expect(methods()).toEqual(['DELETE']);

    removal.resolve({ ok: true });
    await syncing;
    expect(methods()).toEqual(['DELETE', 'GET']);
  });
});
