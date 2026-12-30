/**
 * When the session cookie is asked for and removed (contexts/AuthContext.tsx): asked when idle for whoever the pages
 * were given, removed when they go away, removed once by a document that opens signed out.
 *
 * Mutations that turn it red: the pending request not cancelled at the next announcement; the removal of a document
 * that opens signed out dropped, or counted before it is sent; the sync scheduled before the registration is decided;
 * the pending request left alive at unmount.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  auth: { currentUser: null as unknown },
  announce: vi.fn<(user: unknown) => void>(),
  signOut: vi.fn(),
}));
const cookie = vi.hoisted(() => ({ syncServerSession: vi.fn(async () => undefined), clearServerSession: vi.fn(async () => undefined) }));

vi.mock('@/lib/firebase/config', () => ({ auth: session.auth, db: {} }));
vi.mock('@/lib/utils/serverSessionClient', () => cookie);
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, listener: (user: unknown) => void) => {
    session.announce.mockImplementation(listener);
    return () => undefined;
  },
  signOut: session.signOut,
  updateProfile: vi.fn(async () => undefined),
  GoogleAuthProvider: class {},
}));

import { AuthProvider, useAuth } from '@/contexts/AuthContext';

const server = vi.fn();

function aUser(uid: string, registered = true) {
  let claims: Record<string, unknown> = registered ? { registered: true } : {};
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: uid,
    getIdTokenResult: async () => ({ claims }),
    getIdToken: async (isForced?: boolean) => {
      if (isForced) claims = { registered: true };
      return 'token';
    },
  };
}

/** Auth announces somebody, or nobody, and what does not wait for the clock settles. */
async function announce(user: unknown): Promise<void> {
  await act(async () => {
    session.auth.currentUser = user;
    session.announce(user);
    await vi.advanceTimersByTimeAsync(0);
  });
}

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const render = () => renderHook(() => useAuth(), { wrapper: AuthProvider });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  session.auth.currentUser = null;
  session.signOut.mockImplementation(async () => {
    session.auth.currentUser = null;
    session.announce(null);
  });
  vi.stubGlobal('fetch', server);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the session cookie of the document', () => {
  it('should be asked for once, when idle, for the user the pages were given', async () => {
    render();
    const user = aUser('lontra');
    await announce(user);
    await pass(1499);
    expect(cookie.syncServerSession).not.toHaveBeenCalled();

    await pass(1);
    expect(cookie.syncServerSession).toHaveBeenCalledExactlyOnceWith(user);
    expect(cookie.clearServerSession).not.toHaveBeenCalled();
  });

  it('should be removed at once, and never asked for, when the user goes away before the browser is idle', async () => {
    render();
    await announce(aUser('lontra'));
    await pass(1000);
    await announce(null);
    expect(cookie.clearServerSession).toHaveBeenCalledTimes(1);

    await pass(5000);
    expect(cookie.syncServerSession).not.toHaveBeenCalled();
    expect(cookie.clearServerSession).toHaveBeenCalledTimes(1);
  });

  it('should be removed once, when idle, by a document that opens signed out', async () => {
    render();
    await announce(null);
    await pass(1499);
    expect(cookie.clearServerSession).not.toHaveBeenCalled();
    await pass(1);
    expect(cookie.clearServerSession).toHaveBeenCalledTimes(1);

    await announce(null);
    await pass(5000);
    expect(cookie.clearServerSession).toHaveBeenCalledTimes(1);
  });

  it('should be asked for the second user alone when one follows another', async () => {
    render();
    const second = aUser('capibara');
    await announce(aUser('lontra'));
    await announce(second);
    await pass(5000);

    expect(cookie.syncServerSession).toHaveBeenCalledExactlyOnceWith(second);
  });

  it('should not be asked for while the registration is being decided', async () => {
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    render();
    const newcomer = aUser('capibara', false);
    await announce(newcomer);
    await pass(5000);
    expect(cookie.syncServerSession).not.toHaveBeenCalled();

    answer.resolve({ ok: true, json: async () => ({ registered: true }) });
    await pass(5000);
    expect(cookie.syncServerSession).toHaveBeenCalledExactlyOnceWith(newcomer);
  });

  it('should never be asked for who is refused, and the removal the document owed still leaves', async () => {
    server.mockResolvedValue({ ok: false, status: 403, json: async () => ({ code: 'registration/not-allowed' }) });
    render();
    await announce(null);
    await announce(aUser('tapiro', false));
    await pass(5000);

    expect(session.signOut).toHaveBeenCalledTimes(1);
    expect(cookie.syncServerSession).not.toHaveBeenCalled();
    expect(cookie.clearServerSession).toHaveBeenCalledTimes(1);
  });

  it('should ask for nothing once the provider is gone', async () => {
    const { unmount } = render();
    await announce(aUser('lontra'));
    unmount();
    await pass(5000);

    expect(cookie.syncServerSession).not.toHaveBeenCalled();
  });
});
