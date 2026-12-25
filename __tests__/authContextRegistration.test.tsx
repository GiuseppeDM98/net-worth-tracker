/**
 * Who reaches the pages (contexts/AuthContext.tsx): a user whose token carries `registered`, at once; anybody else
 * after /api/auth/register has said yes, and never when it says no or does not answer.
 *
 * Mutations that turn it red: the hold removed; the token not minted again; the session left open on a failure, or
 * closed whoever is in it; the registration asked twice, or shared with a token
 * left as it was; the last announcement ignored; the previous user left on
 * the pages; an unreadable token held; a form that does not wait for the registration; the name saved after the
 * request, or without waiting for it.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  auth: { currentUser: null as unknown },
  announce: vi.fn<(user: unknown) => void>(),
}));
const sdk = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(async () => undefined),
}));

vi.mock('@/lib/firebase/config', () => ({ auth: session.auth, db: {} }));
vi.mock('firebase/auth', () => ({
  ...sdk,
  onAuthStateChanged: (_auth: unknown, listener: (user: unknown) => void) => {
    session.announce.mockImplementation(listener);
    return () => undefined;
  },
  GoogleAuthProvider: class {},
}));

import { AuthProvider, useAuth } from '@/contexts/AuthContext';

type Forms = ReturnType<typeof useAuth>;

const server = vi.fn();
const accepted = { ok: true, json: async () => ({ registered: true }) };
const refused = { ok: false, status: 403, json: async () => ({ code: 'registration/not-allowed' }) };

function aUser(uid: string, registered: boolean) {
  let claims: Record<string, unknown> = registered ? { registered: true } : {};
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: uid,
    getIdTokenResult: vi.fn(async () => ({ claims })),
    getIdToken: vi.fn(async (isForced?: boolean) => {
      if (isForced) claims = { registered: true };
      return 'token';
    }),
  };
}

/** Auth's own order: the current user changes, then the listener hears of it. */
function becomeCurrent(user: unknown): void {
  session.auth.currentUser = user;
  session.announce(user);
}

/** Lets the promises of the listener settle. */
const settled = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

function render() {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
  return { auth: () => result.current, uid: () => result.current.user?.uid ?? null };
}

beforeEach(() => {
  vi.clearAllMocks();
  session.auth.currentUser = null;
  sdk.signOut.mockImplementation(async () => becomeCurrent(null));
  server.mockReset().mockResolvedValue(accepted);
  vi.stubGlobal('fetch', server);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('who Auth announces', () => {
  it('should reach the pages without asking the server when registered', async () => {
    const pages = render();
    act(() => becomeCurrent(aUser('lontra', true)));
    await settled();

    expect(pages.uid()).toBe('lontra');
    expect(server).not.toHaveBeenCalled();
  });

  it('should reach the pages when the token cannot be read: the rules decide', async () => {
    server.mockRejectedValue(new TypeError('Failed to fetch'));
    const pages = render();
    const offline = aUser('lontra', true);
    offline.getIdTokenResult.mockRejectedValue(new Error('offline'));
    act(() => becomeCurrent(offline));
    await settled();

    expect(pages.uid()).toBe('lontra');
  });

  it('should be held until the server registers them, on a token minted after it', async () => {
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    const pages = render();
    const newcomer = aUser('capibara', false);
    act(() => becomeCurrent(newcomer));
    await settled();
    expect(pages.uid()).toBeNull();

    answer.resolve(accepted);
    await settled();
    expect(pages.uid()).toBe('capibara');
    expect(newcomer.getIdToken).toHaveBeenLastCalledWith(true);
    expect(server).toHaveBeenCalledExactlyOnceWith('/api/auth/register', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer token' }),
    }));
  });

  it.each([
    ['refuses them', () => server.mockResolvedValue(refused)],
    ['fails', () => server.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })],
    ['does not answer', () => server.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('should never reach the pages, and be signed out, when the server %s', async (_outcome, answer) => {
    answer();
    const pages = render();
    act(() => becomeCurrent(aUser('tapiro', false)));
    await settled();

    expect(sdk.signOut).toHaveBeenCalledTimes(1);
    expect(pages.uid()).toBeNull();
    expect(pages.auth().loading).toBe(false);
  });

  it('should take the previous user off the pages while a new one is held', async () => {
    const pages = render();
    act(() => becomeCurrent(aUser('lontra', true)));
    await settled();
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    act(() => becomeCurrent(aUser('capibara', false)));
    await settled();

    expect(pages.uid()).toBeNull();
    answer.resolve(accepted);
    await settled();
  });

  it('should leave in who came in meanwhile, whatever happens to the one being registered', async () => {
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    const pages = render();
    act(() => becomeCurrent(aUser('tapiro', false)));
    await settled();
    act(() => becomeCurrent(aUser('lontra', true)));
    await settled();
    expect(pages.uid()).toBe('lontra');

    answer.resolve(refused);
    await settled();
    expect(sdk.signOut).not.toHaveBeenCalled();
    expect(pages.uid()).toBe('lontra');
  });

  it('should mint again the token of a second sign-in of the user being registered', async () => {
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    const pages = render();
    act(() => becomeCurrent(aUser('capibara', false)));
    await settled();
    const again = aUser('capibara', false);
    sdk.signInWithPopup.mockResolvedValue({ user: again });
    let signingIn: Promise<void> = Promise.resolve();
    act(() => { signingIn = pages.auth().signInWithGoogle(); });
    answer.resolve(accepted);
    await act(() => signingIn);

    expect(again.getIdToken).toHaveBeenCalledWith(true);
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('should not hand over a registration that ends after somebody else came in', async () => {
    const answer = Promise.withResolvers<unknown>();
    server.mockReturnValue(answer.promise);
    const pages = render();
    act(() => becomeCurrent(aUser('capibara', false)));
    await settled();
    act(() => becomeCurrent(aUser('lontra', true)));
    await settled();
    answer.resolve(accepted);
    await settled();

    expect(pages.uid()).toBe('lontra');
  });
});

describe('the forms', () => {
  it.each([
    ['Google', sdk.signInWithPopup, (auth: Forms) => auth.signInWithGoogle()],
    ['the password', sdk.signInWithEmailAndPassword, (auth: Forms) => auth.signIn('tapiro@example.com', 'Test1234!')],
  ])('should give the refusal to the form that signed them in with %s, asking the server once', async (_way, method, enter) => {
    server.mockResolvedValue(refused);
    method.mockImplementation(async () => {
      const user = aUser('tapiro', false);
      becomeCurrent(user);
      return { user };
    });
    const pages = render();
    let outcome: unknown;
    await act(async () => {
      outcome = await enter(pages.auth()).catch((error: unknown) => error);
    });

    expect(outcome).toMatchObject({ code: 'registration/not-allowed' });
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('should create no user for an address the first check refuses', async () => {
    server.mockResolvedValue(refused);
    const pages = render();
    await act(async () => {
      await expect(pages.auth().signUp('tapiro@example.com', 'Test1234!')).rejects.toMatchObject({ code: 'registration/not-allowed' });
    });

    expect(sdk.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('should tell the email form that the registration failed, the name typed saved in the profile', async () => {
    server.mockResolvedValueOnce(accepted).mockResolvedValue(refused);
    const user = aUser('tapiro', false);
    sdk.createUserWithEmailAndPassword.mockImplementation(async () => {
      becomeCurrent(user);
      return { user };
    });
    const pages = render();
    let outcome: unknown;
    await act(async () => {
      outcome = await pages.auth().signUp('tapiro@example.com', 'Test1234!', 'Tapiro Prova').catch((error: unknown) => error);
    });

    expect(outcome).toMatchObject({ code: 'registration/not-allowed' });
    expect(server).toHaveBeenCalledTimes(2);
    expect(sdk.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Tapiro Prova' });
  });

  it('should ask to be registered once the name is in the profile, or could not be', async () => {
    const saving = Promise.withResolvers<undefined>();
    sdk.updateProfile.mockReturnValueOnce(saving.promise);
    const user = aUser('capibara', false);
    sdk.createUserWithEmailAndPassword.mockImplementation(async () => {
      becomeCurrent(user);
      return { user };
    });
    const pages = render();
    let signingUp: Promise<void> = Promise.resolve();
    act(() => { signingUp = pages.auth().signUp('capibara@example.com', 'Test1234!', 'Capibara Prova'); });
    await settled();
    expect(server.mock.calls.map(([url]) => url)).toEqual(['/api/auth/check-registration']);

    saving.reject(new Error('offline'));
    await act(() => signingUp);
    await settled();
    expect(server).toHaveBeenLastCalledWith('/api/auth/register', expect.anything());
    expect(pages.uid()).toBe('capibara');
  });

  it('should register by email with the name typed, on the document and in the profile', async () => {
    const user = aUser('capibara', false);
    sdk.createUserWithEmailAndPassword.mockImplementation(async () => {
      becomeCurrent(user);
      return { user };
    });
    const pages = render();
    await act(() => pages.auth().signUp('Capibara@Example.com', 'Test1234!', 'Capibara Prova'));
    await settled();

    expect(JSON.parse(server.mock.lastCall?.[1].body)).toEqual({ displayName: 'Capibara Prova' });
    expect(sdk.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Capibara Prova' });
    expect(pages.uid()).toBe('capibara');
  });
});
