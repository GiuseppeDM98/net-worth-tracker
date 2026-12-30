/**
 * /api/auth/session: the cookie is minted from a good, registered, non-revoked ID token posted by the app's own
 * pages, and by nothing else.
 *
 * Mutations that turn it red: the origin test dropped from POST or from DELETE; `false` passed to `verifyIdToken` or
 * to `verifySessionCookie`; `httpOnly` dropped; the claim `registered` not asked, at the mint or at the read; any other
 * route, or `requireFirebaseAuth`, reading a cookie, itself or through a module it imports; the claim `demo` not read, at the
 * mint or at a page's read; a page's read that asks Auth for the revocation, or loses the name or the email.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { staticRouteTo } from './staticImportGraph';

vi.mock('server-only', () => ({}));

const adminAuth = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  createSessionCookie: vi.fn(),
  verifySessionCookie: vi.fn(),
}));
vi.mock('@/lib/firebase/admin', () => ({ adminAuth, adminDb: {} }));

import { DELETE, GET, POST } from '@/app/api/auth/session/route';
import { readServerSession } from '@/lib/server/session';

const URL_ = 'http://localhost:3100/api/auth/session';
const OWN = { host: 'localhost:3100', origin: 'http://localhost:3100' };
const COOKIE = '__Host-nwt-session';
const HOUR_MS = 60 * 60 * 1000;

const post = (body: unknown, headers: Record<string, string> = OWN) =>
  POST(new NextRequest(URL_, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const read = (cookie?: string) =>
  GET(new NextRequest(URL_, { headers: { host: OWN.host, ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}) } }));
const remove = (headers: Record<string, string> = OWN) => DELETE(new NextRequest(URL_, { method: 'DELETE', headers }));

const setCookie = (response: Response) => response.headers.get('set-cookie');

function expectNoAdminCall(): void {
  for (const call of Object.values(adminAuth)) expect(call).not.toHaveBeenCalled();
}

function expectKeptByNobody(response: Response): void {
  expect(response.headers.get('cache-control')).toBe('private, no-store');
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-user');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  adminAuth.verifyIdToken.mockResolvedValue({ uid: 'user-1', registered: true });
  adminAuth.createSessionCookie.mockResolvedValue('minted');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('every other route', () => {
  const root = path.resolve(__dirname, '..');
  const routes = readdirSync(path.join(root, 'app/api'), { recursive: true, encoding: 'utf8' })
    .map((file) => `app/api/${file.replaceAll('\\', '/')}`)
    .filter((file) => file.endsWith('/route.ts'));

  it('should not reach what reads the cookie, through any module it imports', () => {
    const readers = ['lib/server/session.ts', 'next/headers'];
    const reaching = routes.filter((route) => readers.some((reader) => staticRouteTo(reader, route) !== null));

    expect(reaching).toEqual(['app/api/auth/session/route.ts']);
  });

  it('should read no cookie, nor should any module under app/api and lib but the cookie’s own', () => {
    const modules = ['app/api', 'lib']
      .flatMap((folder) => readdirSync(path.join(root, folder), { recursive: true, encoding: 'utf8' }).map((file) => `${folder}/${file.replaceAll('\\', '/')}`))
      .filter((file) => /\.tsx?$/.test(file));
    const readingACookie = modules.filter((file) =>
      /\bcookies\b|verifySessionCookie|next\/headers|import\(['"]@\/lib\/server\/session|\.get\(\s*['"`]cookie/i.test(readFileSync(path.join(root, file), 'utf8')));

    expect(routes.length).toBeGreaterThan(40);
    expect(readingACookie).toEqual(['app/api/auth/session/route.ts', 'lib/server/panoramicaSeed.ts', 'lib/server/session.ts']);
  });
});

describe('POST', () => {
  it.each([
    ['no Origin', { host: OWN.host }],
    ['a foreign Origin', { host: OWN.host, origin: 'https://example.org' }],
  ])('should refuse %s before asking who it is', async (_case, headers) => {
    const response = await post({ idToken: 'good' }, headers as Record<string, string>);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Cross-origin request refused' });
    expect(setCookie(response)).toBeNull();
    expectNoAdminCall();
    expectKeptByNobody(response);
  });

  it.each([
    ['no token', {}],
    ['an empty token', { idToken: '' }],
    ['a token that is not a string', { idToken: 7 }],
    ['a token too long to be one', { idToken: 'x'.repeat(4097) }],
    ['a body that is not JSON', 'tapiro'],
  ])('should answer 400 to %s', async (_case, body) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    expectNoAdminCall();
    expectKeptByNobody(response);
  });

  it('should answer 401, and set nothing, to a token that is invalid, expired or revoked', async () => {
    adminAuth.verifyIdToken.mockRejectedValue(new Error('auth/id-token-revoked'));
    const response = await post({ idToken: 'revoked' });

    expect(adminAuth.verifyIdToken).toHaveBeenCalledExactlyOnceWith('revoked', true);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Invalid or expired Firebase ID token' });
    expect(setCookie(response)).toBeNull();
    expect(adminAuth.createSessionCookie).not.toHaveBeenCalled();
    expectKeptByNobody(response);
  });

  it('should answer 401, and set nothing, to a user who is not registered', async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: 'tapiro' });
    const response = await post({ idToken: 'good' });

    expect(response.status).toBe(401);
    expect(setCookie(response)).toBeNull();
    expect(adminAuth.createSessionCookie).not.toHaveBeenCalled();
  });

  it('should set a cookie only the server can read, for 14 days, on this host alone', async () => {
    const response = await post({ idToken: 'good' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ uid: 'user-1' });
    expect(adminAuth.createSessionCookie).toHaveBeenCalledExactlyOnceWith('good', { expiresIn: 14 * 24 * HOUR_MS });
    const cookie = setCookie(response);
    expect(cookie).toContain(`${COOKIE}=minted;`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=lax');
    expect(cookie).toContain('Path=/;');
    expect(cookie).toContain('Max-Age=1209600');
    expect(cookie).not.toContain('Domain');
    expectKeptByNobody(response);
  });

  it('should give the demo an hour', async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: 'demo-user', registered: true });
    const response = await post({ idToken: 'good' });

    expect(adminAuth.createSessionCookie).toHaveBeenCalledExactlyOnceWith('good', { expiresIn: 3_600_000 });
    expect(setCookie(response)).toContain('Max-Age=3600');
  });

  it('should give the hour to whoever carries the claim of the demo, whatever the configured uid', async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: 'another-demo', registered: true, demo: true });

    expect(setCookie(await post({ idToken: 'good' }))).toContain('Max-Age=3600');
  });
});

describe('GET', () => {
  it('should name nobody without a cookie, asking nobody', async () => {
    const response = await read();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ session: null });
    expect(setCookie(response)).toBeNull();
    expectNoAdminCall();
    expectKeptByNobody(response);
  });

  it('should say who the cookie names and until when, the revocation checked', async () => {
    adminAuth.verifySessionCookie.mockResolvedValue({ uid: 'user-1', registered: true, email: 'lontra@example.com', iat: 1000, exp: 5000 });
    const response = await read('planted');

    expect(adminAuth.verifySessionCookie).toHaveBeenCalledExactlyOnceWith('planted', true);
    // The email stays on the server: the browser asks only whether to mint again.
    expect(await response.json()).toEqual({ session: { uid: 'user-1', issuedAt: 1_000_000, expiresAt: 5_000_000 } });
    expect(setCookie(response)).toBeNull();
    expectKeptByNobody(response);
  });

  it.each([
    ['refused', () => adminAuth.verifySessionCookie.mockRejectedValue(Object.assign(new Error('revoked'), { code: 'auth/session-cookie-revoked' }))],
    ['of a user who is not registered', () => adminAuth.verifySessionCookie.mockResolvedValue({ uid: 'tapiro', iat: 1000, exp: 5000 })],
  ])('should remove a cookie %s', async (_case, answer) => {
    answer();
    const response = await read('planted');

    expect(await response.json()).toEqual({ session: null });
    expect(setCookie(response)).toContain(`${COOKIE}=;`);
    expect(setCookie(response)).toContain('Max-Age=0');
    expectKeptByNobody(response);
  });
});

describe('what a page reads', () => {
  it('should know who the cookie names without asking Auth about a revocation', async () => {
    adminAuth.verifySessionCookie.mockResolvedValue({ uid: 'user-1', registered: true, email: 'lontra@example.com', name: 'Lontra Prova', iat: 1000, exp: 5000 });

    expect(await readServerSession('planted')).toEqual({
      uid: 'user-1', email: 'lontra@example.com', name: 'Lontra Prova', issuedAt: 1_000_000, expiresAt: 5_000_000, isDemo: false,
    });
    expect(adminAuth.verifySessionCookie).toHaveBeenCalledExactlyOnceWith('planted', false);
  });

  it.each([
    ['its uid', { uid: 'demo-user' }],
    ['its claim', { uid: 'another-demo', demo: true }],
  ])('should recognise the demo by %s, and do without a name or an email', async (_case, who) => {
    adminAuth.verifySessionCookie.mockResolvedValue({ ...who, registered: true, iat: 1000, exp: 5000 });

    expect(await readServerSession('planted')).toMatchObject({ isDemo: true, name: null, email: null });
  });

  it('should read nobody without a cookie, asking nobody', async () => {
    expect(await readServerSession(undefined)).toBeNull();
    expectNoAdminCall();
  });
});

describe('the log of a cookie not read', () => {
  it.each([
    ['say nothing of a revoked one', 'auth/session-cookie-revoked', 0],
    ['say that Auth did not answer', 'auth/internal-error', 1],
  ])('should %s', async (_case, code, lines) => {
    adminAuth.verifySessionCookie.mockRejectedValue(Object.assign(new Error(code), { code }));
    await read('planted');

    expect(console.error).toHaveBeenCalledTimes(lines);
  });
});

describe('DELETE', () => {
  it('should refuse a foreign Origin', async () => {
    const response = await remove({ host: OWN.host, origin: 'https://example.org' });

    expect(response.status).toBe(403);
    expect(setCookie(response)).toBeNull();
    expectKeptByNobody(response);
  });

  it('should remove the cookie with the attributes it was set with, asking nobody', async () => {
    const response = await remove();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const cookie = setCookie(response);
    expect(cookie).toContain(`${COOKIE}=;`);
    expect(cookie).toContain('Max-Age=0');
    // Without these two the browser refuses the whole `__Host-` line, and the cookie stays.
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('Path=/;');
    expectNoAdminCall();
    expectKeptByNobody(response);
  });
});
