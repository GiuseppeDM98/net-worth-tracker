/**
 * The session cookie's rules, read by the server that writes it and by the browser that asks for it.
 *
 * The cookie tells a server PAGE who is signed in (the document request carries no Authorization header). It is
 * never an identity for an `/api/*` route: those keep the Bearer token, so no request the browser sends by
 * itself can read or change anything through them (doc/guide/server.md).
 */

/** The session cookie. `__Host-`: Secure, Path=/, no Domain — the browser refuses it otherwise. */
export const SESSION_COOKIE_NAME = '__Host-nwt-session';
/** Firebase's ceiling for a session cookie is two weeks. */
export const SESSION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;
/** The demo is one account for every visitor: a revocation would sign them all out, so its control is the hour. */
export const DEMO_SESSION_LIFETIME_MS = 60 * 60 * 1000;

export function sessionLifetimeMs(isDemo: boolean): number {
  return isDemo ? DEMO_SESSION_LIFETIME_MS : SESSION_LIFETIME_MS;
}

/** What `GET /api/auth/session` answers about the cookie the browser holds. */
export interface SessionStatus {
  uid: string;
  issuedAt: number;
  expiresAt: number;
}

/** Whether a request that changes the cookie comes from the app's own pages: `Origin`'s host is the `Host`. */
export function isSameOriginRequest(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Mint when there is no cookie, when it names someone else, or when less than half its life is left. */
export function shouldMintSession(current: SessionStatus | null, uid: string, now: number): boolean {
  if (!current || current.uid !== uid) return true;
  return current.expiresAt - now < (current.expiresAt - current.issuedAt) / 2;
}

/** Only the literal `'false'` switches the sync off (the rollback of a deploy); the removal with nobody signed in stays. */
export function isServerSessionEnabled(flag: string | undefined = process.env.NEXT_PUBLIC_SERVER_SESSION): boolean {
  return flag !== 'false';
}
