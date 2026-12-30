/**
 * Authentication Context Provider
 *
 * Provides authentication state and methods to the entire application.
 *
 * Supports:
 * - Email/password authentication (sign in, sign up)
 * - Google OAuth authentication
 *
 * Existing in Firebase Auth is not being registered: Auth creates a user for whoever asks. A user reaches the
 * pages when their token carries the claim `registered` (or cannot be read); whoever lacks it is held while
 * /api/auth/register decides on the server (lib/server/registration.ts). The pages go to the dashboard as soon
 * as `user` exists, so a refused one stays on the form and reads why. The hold lives on what Auth announces, not
 * on a popup: a reload, a second tab or a late answer from Google pass through it too.
 *
 * What needs the Firestore SDK lives in lib/services/userRecordService.ts, reached only through `import()`: this
 * file is on the root layout's static graph, which never loads it (__tests__/firestoreOffTheRoot.test.ts)
 */
'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  signInWithPopup,
  GoogleAuthProvider,
  updateProfile,
} from 'firebase/auth';
import { auth } from '@/lib/firebase/auth';
import { User } from '@/types/assets';
import { resolveDisplayName, type UserDocumentName } from '@/lib/utils/authProfile';
import { isDemoUid } from '@/lib/utils/demoAccount';
import { whenIdle } from '@/lib/utils/whenIdle';

/**
 * The Firestore half of the user's record, loaded when it runs. Module-level: an `import()` written
 * inside a component makes the React Compiler skip it whole.
 */
const loadUserRecords = () => import('@/lib/services/userRecordService');

/** The session cookie's requests, loaded when one is due: they are on no page's first load. */
const loadServerSession = () => import('@/lib/utils/serverSessionClient');

// Neither throws: the app runs the same without the cookie, and a file that did not arrive is tried again by the
// next document, as a request that failed is.
function syncSessionCookie(firebaseUser: FirebaseUser): void {
  loadServerSession()
    .then((session) => session.syncServerSession(firebaseUser))
    .catch((error: unknown) => console.warn('[session] Could not load the sync:', error));
}

function clearSessionCookie(): void {
  loadServerSession()
    .then((session) => session.clearServerSession())
    .catch((error: unknown) => console.warn('[session] Could not load the removal:', error));
}

/**
 * Authentication context interface
 *
 * Provides authentication state and methods for sign in, sign up, and sign out.
 */
interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

/**
 * Builds an Error that carries a machine-readable `code`, the way Firebase's own errors do.
 *
 * Why it matters: the pages translate a code into an Italian sentence through
 * `describeAuthError` (lib/utils/authNarrative.ts). A plain `new Error(message)` would
 * leave them nothing to map, so the reader would get either the provider's English string
 * or a cause-free fallback.
 */
function withCode(message: string, code: string): Error & { code: string } {
  const failure = new Error(message) as Error & { code: string };
  failure.code = code;
  return failure;
}

/**
 * Hands the pages what Auth knows, nobody included, and opens the gate — nothing is awaited in front of
 * the shell. React batches the two calls into ONE commit, so the sidebar's profile and the page arrive
 * together (the benchmark's auth marker counts on it, scripts/perfBenchmark.mjs).
 */
function admitUser(
  firebaseUser: FirebaseUser | null,
  setUser: Dispatch<SetStateAction<User | null>>,
  setLoading: Dispatch<SetStateAction<boolean>>,
): void {
  setUser(
    firebaseUser && {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
    },
  );
  setLoading(false);

  if (firebaseUser && !firebaseUser.displayName) {
    void completeDisplayName(firebaseUser, setUser);
  }
}

/**
 * The displayName fallback for email/password users, run AFTER the gate has opened.
 *
 * Google users carry the name in the Auth profile; email/password users only in `users/{uid}`.
 * This read used to be awaited before `setLoading(false)` — a Firestore round trip in front of
 * every page, sidebar included, until 2026-09-28. Now it lands when it arrives (the Panoramica's greeting
 * gains the name a frame later; its `useMemo` already depends on `user?.displayName`), and the
 * Auth profile learns it once, so from the next sign-in there is nothing to read. It never
 * throws: a name that cannot be read is not a failed sign-in.
 */
async function completeDisplayName(
  firebaseUser: FirebaseUser,
  setUser: Dispatch<SetStateAction<User | null>>,
): Promise<void> {
  let userDocument: UserDocumentName | null = null;
  try {
    userDocument = await (await loadUserRecords()).readUserDocumentName(firebaseUser.uid);
  } catch (error) {
    console.error('Error fetching user displayName from Firestore:', error);
    return;
  }

  const { displayName, shouldBackfillAuthProfile } = resolveDisplayName(
    { displayName: firebaseUser.displayName },
    userDocument,
  );
  if (!displayName) return;

  // Only while the same user is still signed in: a sign-out that raced this read must not
  // bring the name back onto a null user.
  setUser((current) =>
    current && current.uid === firebaseUser.uid ? { ...current, displayName } : current,
  );

  // The demo account is read-only by contract («nessuna modifica viene salvata»): its Auth
  // profile stays as it is, and the fallback simply runs again next time.
  if (!shouldBackfillAuthProfile || isDemoUid(firebaseUser.uid)) return;
  try {
    await updateProfile(firebaseUser, { displayName });
  } catch (error) {
    // Best effort: the name is already on screen, and the fallback covers the next sign-in.
    console.warn('Could not copy displayName into the Auth profile:', error);
  }
}

/** The name typed in the registration form, by email: Auth announces the new user before anyone can add it. */
const namesBySignUp = new Map<string, string>();

/** The registrations under way, by uid: the listener and the form that started the sign-in await the same one. */
const registrations = new Map<string, Promise<void>>();

/**
 * Signs out this user and nobody else: while their registration is being decided the form can be left and
 * reopened, and somebody else may have come in.
 */
async function closeSessionOf(firebaseUser: FirebaseUser): Promise<void> {
  if (auth.currentUser?.uid === firebaseUser.uid) await firebaseSignOut(auth);
}

/**
 * Whether the token in memory says the user is registered: the network is asked only when it has expired. A token that cannot be read (offline, expired) lets them in: what they
 * may read is decided by the rules and the server, not here.
 */
async function isRegistered(firebaseUser: FirebaseUser): Promise<boolean> {
  try {
    return (await firebaseUser.getIdTokenResult()).claims.registered === true;
  } catch {
    return true;
  }
}

/**
 * Asks the server to register a user who is not, then mints the token that carries the claim. Any failure closes
 * the session: the next sign-in starts again from here. Refused, they are out.
 */
async function register(firebaseUser: FirebaseUser): Promise<void> {
  const displayName = namesBySignUp.get((firebaseUser.email ?? '').toLowerCase());
  // First, and best effort: kept in the Auth profile the name survives a registration that is finished later, on
  // another page, where the form's is gone (registerUser reads it there).
  if (displayName) await updateProfile(firebaseUser, { displayName }).catch(() => undefined);
  let response: Response;
  try {
    response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await firebaseUser.getIdToken()}` },
      body: JSON.stringify({ displayName }),
    });
  } catch {
    await closeSessionOf(firebaseUser);
    throw withCode('The registration was not answered.', 'auth/network-request-failed');
  }

  if (!response.ok) {
    const { code } = await response.json().catch(() => ({}));
    await closeSessionOf(firebaseUser);
    throw withCode(`Registration failed: ${response.status}`, typeof code === 'string' ? code : 'registration/failed');
  }

  try {
    await firebaseUser.getIdToken(true);
  } catch {
    await closeSessionOf(firebaseUser);
    throw withCode('The registered token was not minted.', 'auth/network-request-failed');
  }
}

/** Resolves when the user is registered, now or already; rejects when they are out. */
async function ensureRegistered(firebaseUser: FirebaseUser): Promise<void> {
  if (await isRegistered(firebaseUser)) return;

  const underWay = registrations.get(firebaseUser.uid);
  if (underWay) {
    await underWay;
    // A second sign-in of the same user has a token of its own, minted before the claim.
    if (!(await isRegistered(firebaseUser))) await firebaseUser.getIdToken(true);
    return;
  }
  const registration = register(firebaseUser).finally(() => registrations.delete(firebaseUser.uid));
  registrations.set(firebaseUser.uid, registration);
  return registration;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signIn: async () => {},
  signUp: async () => {},
  signInWithGoogle: async () => {},
  signOut: async () => {},
});

/**
 * Hook to access authentication context
 *
 * Must be used within an AuthProvider component.
 * Throws error if used outside of AuthProvider to catch setup mistakes early.
 *
 * @returns AuthContextType with user state and auth methods
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Which announcement of Auth is the last: a registration that ends after another one hands over nobody.
  const lastAnnouncement = useRef(0);
  // The session cookie (doc/guide/server.md): whether this document had a user, whether it has already asked for
  // the removal a document that opens signed out owes, and what cancels a request still waiting for the browser.
  const hadUser = useRef(false);
  const clearedAtBoot = useRef(false);
  const cancelIdle = useRef<(() => void) | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      lastAnnouncement.current += 1;
      const announcement = lastAnnouncement.current;
      const isLast = () => announcement === lastAnnouncement.current;
      // What was waiting was about whoever Auth announced before: a sync for a user who went away never runs.
      cancelIdle.current?.();
      cancelIdle.current = null;

      if (firebaseUser && !(await isRegistered(firebaseUser))) {
        // Whoever the pages had is no longer the one Auth reads as.
        if (isLast()) setUser(null);
        const isIn = await ensureRegistered(firebaseUser).then(() => true, () => false);
        // A failure closes the session, and Auth announces nobody.
        if (!isIn) return;
      }
      if (!isLast()) return;
      admitUser(firebaseUser, setUser, setLoading);

      if (firebaseUser) {
        hadUser.current = true;
        cancelIdle.current = whenIdle(() => syncSessionCookie(firebaseUser));
      } else if (hadUser.current) {
        // The user of this document went away: «Esci» here or in another tab, a session that ended by itself.
        hadUser.current = false;
        clearSessionCookie();
      } else if (!clearedAtBoot.current) {
        // A document that opens signed out: a cookie an earlier sign-out could not remove (offline) goes now.
        cancelIdle.current = whenIdle(() => {
          clearedAtBoot.current = true;
          clearSessionCookie();
        });
      }
    });

    return () => {
      cancelIdle.current?.();
      unsubscribe();
    };
  }, []);

  /**
   * Sign in existing user with email and password. Existing in Auth is not enough: a user made around the app,
   * or left half-way by a registration, is registered or refused here.
   */
  const signIn = async (email: string, password: string) => {
    const { user: firebaseUser } = await signInWithEmailAndPassword(auth, email, password);
    await ensureRegistered(firebaseUser);
  };

  /**
   * Register new user with email and password
   *
   * The first check asks before anything exists, so that a refused address leaves no Auth user behind. It is a
   * courtesy: what decides is /api/auth/register, on the address of the Auth user.
   */
  const signUp = async (email: string, password: string, displayName?: string) => {
    let response: Response;
    try {
      response = await fetch('/api/auth/check-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch {
      // The request never reached the route: report it in the provider's own vocabulary
      // so describeAuthError() can say "nessuna connessione" rather than falling back to
      // a cause-free sentence.
      throw withCode('Unable to verify registration permissions.', 'auth/network-request-failed');
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw withCode(
        body.message || 'Unable to verify registration permissions.',
        typeof body.code === 'string' ? body.code : 'registration/failed',
      );
    }

    if (displayName) namesBySignUp.set(email.trim().toLowerCase(), displayName);
    const { user: firebaseUser } = await createUserWithEmailAndPassword(auth, email, password);
    await ensureRegistered(firebaseUser);
  };

  /**
   * Sign in or register with Google
   *
   * The popup creates the Auth user of a new address before anyone has checked it (a Firebase limitation).
   */
  const signInWithGoogle = async () => {
    const { user: firebaseUser } = await signInWithPopup(auth, new GoogleAuthProvider());
    await ensureRegistered(firebaseUser);
  };

  /**
   * Sign out current user
   */
  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const value = {
    user,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
