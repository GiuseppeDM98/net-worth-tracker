import 'server-only';
import { adminAuth } from '@/lib/firebase/admin';
import { isDemoToken } from '@/lib/server/apiAuth';
import { sessionLifetimeMs } from '@/lib/utils/serverSession';

/**
 * The session cookie on the server: minted from an ID token, read by a page. No `/api/*` route takes it as an
 * identity (`requireFirebaseAuth` reads the Bearer token alone).
 */
export interface ServerSession {
  uid: string;
  email: string | null;
  /** The name of the mint: a user renamed since reads the old one until the renewal. */
  name: string | null;
  issuedAt: number;
  expiresAt: number;
  isDemo: boolean;
}

/** What Auth says of a cookie that is simply no longer good: nobody needs to read it in the log. */
const ORDINARY_REFUSALS = ['auth/session-cookie-expired', 'auth/session-cookie-revoked', 'auth/user-disabled', 'auth/user-not-found'];

/** Who the cookie names, or `null`: absent, forged, expired — and, with `checkRevoked`, revoked or disabled. */
export async function readServerSession(
  cookieValue: string | undefined,
  options: { checkRevoked?: boolean } = {},
): Promise<ServerSession | null> {
  if (!cookieValue) return null;
  try {
    const decoded = await adminAuth.verifySessionCookie(cookieValue, options.checkRevoked ?? false);
    // As `requireFirebaseAuth`: an Auth user is not a registered one (doc/guide/accesso-registrazione.md).
    if (decoded.registered !== true) return null;
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: typeof decoded.name === 'string' ? decoded.name : null,
      issuedAt: decoded.iat * 1000,
      expiresAt: decoded.exp * 1000,
      isDemo: isDemoToken(decoded),
    };
  } catch (error) {
    // The answer is the same whatever the cause, nobody; a cause that is not the cookie's (Auth not answering) shows in the log alone.
    if (!ORDINARY_REFUSALS.includes((error as { code?: string }).code ?? '')) console.error('[session] cookie not read:', error);
    return null;
  }
}

/** A cookie for the bearer of this ID token; throws when the token is invalid, expired or revoked. */
export async function mintServerSession(
  idToken: string,
): Promise<{ cookie: string; uid: string; maxAgeSeconds: number }> {
  const decoded = await adminAuth.verifyIdToken(idToken, true);
  if (decoded.registered !== true) throw new Error('The user is not registered');
  const lifetime = sessionLifetimeMs(isDemoToken(decoded));
  const cookie = await adminAuth.createSessionCookie(idToken, { expiresIn: lifetime });
  return { cookie, uid: decoded.uid, maxAgeSeconds: lifetime / 1000 };
}
