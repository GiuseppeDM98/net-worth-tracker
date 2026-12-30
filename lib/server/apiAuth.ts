import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { ACCOUNT_ACCESS_COLLECTION } from '@/types/account';
import { isDemoUid } from '@/lib/utils/demoAccount';

class ApiAuthError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiAuthError';
    this.status = status;
  }
}

/**
 * Verify the Firebase ID token attached to a request, registered or not. Only the route that registers
 * calls it directly: every other private one goes through `requireFirebaseAuth`. (/api/auth/session takes the token
 * from the body, and lib/server/session.ts verifies it.)
 *
 * Why this exists:
 * - App Router route handlers use the Admin SDK, which bypasses Firestore rules
 * - Any route that trusts client-provided userId/resource IDs must authenticate first
 * - Centralizing this avoids slightly different auth checks across handlers
 */
export async function verifyCaller(
  request: NextRequest
): Promise<DecodedIdToken> {
  const authorization = request.headers.get('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    throw new ApiAuthError(401, 'Missing Authorization bearer token');
  }

  const idToken = authorization.slice('Bearer '.length).trim();

  if (!idToken) {
    throw new ApiAuthError(401, 'Missing Firebase ID token');
  }

  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch (error) {
    console.error('[apiAuth] Failed to verify Firebase ID token:', error);
    throw new ApiAuthError(401, 'Invalid or expired Firebase ID token');
  }
}

/**
 * The caller of a private route: a valid token of a REGISTERED user. A Firebase user alone is not enough,
 * because Auth creates one for whoever asks; the claim is written by lib/server/registration.ts and read by
 * `firestore.rules` too.
 *
 * @throws ApiAuthError(401) without a valid token, (403) when its user is not registered
 */
export async function requireFirebaseAuth(request: NextRequest): Promise<DecodedIdToken> {
  const decodedToken = await verifyCaller(request);
  if (decodedToken.registered !== true) {
    throw new ApiAuthError(403, 'Authenticated user is not registered');
  }
  return decodedToken;
}

/**
 * Whether `uid` may act on `ownerUserId`'s account: they ARE the owner, or the owner granted them delegated
 * access (shared account). Membership is read from `account-access/{ownerUserId}.memberUids`; the owner's own case
 * answers WITHOUT a Firestore read, so the common path costs nothing. The one test for the API routes
 * (`assertCanAccessAccount`) and for the page rendered with the account's figures (lib/server/panoramicaSeed.ts).
 */
export async function canAccessAccount(uid: string, ownerUserId: string): Promise<boolean> {
  if (uid === ownerUserId) return true;

  const accessSnap = await adminDb
    .collection(ACCOUNT_ACCESS_COLLECTION)
    .doc(ownerUserId)
    .get();

  const memberUids: unknown = accessSnap.exists
    ? accessSnap.data()?.memberUids
    : undefined;

  return Array.isArray(memberUids) && memberUids.includes(uid);
}

/**
 * Enforce `canAccessAccount` for the caller: the delegation-aware auth check for any route whose data is scoped
 * to a data-owner rather than the caller.
 *
 * @throws ApiAuthError(400) if ownerUserId is missing
 * @throws ApiAuthError(403) if the caller is neither the owner nor a member
 */
export async function assertCanAccessAccount(
  decodedToken: DecodedIdToken,
  ownerUserId: string | null | undefined
): Promise<void> {
  if (!ownerUserId) {
    throw new ApiAuthError(400, 'User ID is required');
  }

  if (!(await canAccessAccount(decodedToken.uid, ownerUserId))) {
    throw new ApiAuthError(
      403,
      'Authenticated user does not have access to requested account'
    );
  }
}

/** The body of the 403 a write or a model call answers on the demo account. */
export const DEMO_REFUSAL_MESSAGE = 'Non disponibile in demo';

/**
 * Whether the caller signed in as the shared demo account: the custom claim `demo` on its token (the
 * one `firestore.rules` reads, set once on the demo user by the seed script) or the uid of
 * `NEXT_PUBLIC_DEMO_USER_ID`. Either is enough — the claim reaches a token at its next refresh, the
 * uid is there from the first request.
 */
export function isDemoToken(decodedToken: DecodedIdToken): boolean {
  return decodedToken.demo === true || isDemoUid(decodedToken.uid);
}

/**
 * Refuse a WRITE or a MODEL CALL on the demo account (2026-12-07).
 *
 * The demo's password is in the public bundle, so a gate in the client stops nobody: until this
 * guard a visitor could rewrite the demo's ledger through the Admin routes, or spend the model's
 * credits with the demo's token. Every mutating handler of `app/api` calls it after its access check
 * (`__tests__/demoGuard.test.ts` is the map, with the short list of the ones that stay open).
 *
 * It is NOT part of `assertCanAccessAccount`: the demo reads like any account, and the read routes
 * that persist a server-owned summary (the overview's, Storico's) must keep answering it.
 *
 * @param ownerUserId - the account acted upon, when the route has one: a member acting on the demo
 *   account is refused like the demo itself
 * @throws ApiAuthError(403) with `DEMO_REFUSAL_MESSAGE`
 */
export function assertNotDemo(decodedToken: DecodedIdToken, ownerUserId?: string | null): void {
  if (isDemoToken(decodedToken) || isDemoUid(ownerUserId)) {
    throw new ApiAuthError(403, DEMO_REFUSAL_MESSAGE);
  }
}

/**
 * Constant-time comparison for the shared cron secret.
 *
 * Hashing both sides first makes timingSafeEqual usable with inputs of
 * different lengths (it throws on length mismatch) without leaking length.
 * Returns false when the env secret is not configured: a missing secret
 * must never mean "open access".
 */
export function verifyCronSecret(provided: string | null | undefined): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || !provided) {
    return false;
  }
  const providedHash = createHash('sha256').update(provided).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

export function getApiAuthErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof ApiAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  return null;
}
