import { NextRequest, NextResponse } from 'next/server';
import { mintServerSession, readServerSession } from '@/lib/server/session';
import { parseOr400, sessionMintSchema } from '@/lib/server/validation';
import { SESSION_COOKIE_NAME, isSameOriginRequest, type SessionStatus } from '@/lib/utils/serverSession';

/**
 * /api/auth/session — the browser's session cookie: minted (POST), described (GET), removed (DELETE).
 *
 * The only route that touches the cookie, and even here it authorises nothing: the mint asks for an ID token in
 * the body, the status answers only what the cookie says of itself. The two that change it ask for the app's own
 * origin, because a cookie, unlike a Bearer token, travels with any site's request.
 */

/** Read by the browser and by any cache on the way: an answer about a session is kept by nobody. */
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

function cookieOptions(maxAge: number) {
  return { name: SESSION_COOKIE_NAME, httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge } as const;
}

function answer(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}

function withoutCookie(response: NextResponse): NextResponse {
  response.cookies.set({ ...cookieOptions(0), value: '' });
  return response;
}

function crossOriginRefusal(request: NextRequest): NextResponse | null {
  if (isSameOriginRequest(request.headers.get('origin'), request.headers.get('host'))) return null;
  return answer({ error: 'Cross-origin request refused' }, 403);
}

/** Body `{ idToken }` → 200 `{ uid }` with the cookie; 400 without a token, 401 when it is not good. */
export async function POST(request: NextRequest) {
  const refusal = crossOriginRefusal(request);
  if (refusal) return refusal;

  const body = parseOr400(sessionMintSchema, await request.json().catch(() => null));
  if (!body.ok) {
    body.response.headers.set('Cache-Control', PRIVATE_HEADERS['Cache-Control']);
    return body.response;
  }

  try {
    const { cookie, uid, maxAgeSeconds } = await mintServerSession(body.data.idToken);
    const response = answer({ uid });
    response.cookies.set({ ...cookieOptions(maxAgeSeconds), value: cookie });
    return response;
  } catch (error) {
    console.error('[session] mint refused:', error);
    return answer({ error: 'Invalid or expired Firebase ID token' }, 401);
  }
}

/** 200 `{ session }`: who the cookie names and until when, or `null` — and a cookie that names nobody is removed. */
export async function GET(request: NextRequest) {
  const value = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!value) return answer({ session: null });

  const session = await readServerSession(value, { checkRevoked: true });
  if (!session) return withoutCookie(answer({ session: null }));

  const status: SessionStatus = { uid: session.uid, issuedAt: session.issuedAt, expiresAt: session.expiresAt };
  return answer({ session: status });
}

/** 200 `{ ok: true }`, the cookie removed — whether there was one or not. */
export async function DELETE(request: NextRequest) {
  return crossOriginRefusal(request) ?? withoutCookie(answer({ ok: true }));
}
