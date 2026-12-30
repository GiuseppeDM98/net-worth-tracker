/**
 * The demo account is written by nobody who signs in (2026-12-07). Its password is in the public bundle, so the
 * client's gates (`useDemoMode`) are a courtesy: until this guard, any visitor could write the demo's data through
 * the Admin routes and spend the owner's model credits with the demo's token.
 *
 * Two halves:
 *  1. `assertNotDemo`, the server's refusal — a custom claim `demo` on the token, or the uid of
 *     `NEXT_PUBLIC_DEMO_USER_ID`, on the caller OR on the account acted upon.
 *  2. The MAP: every mutating handler of `app/api` calls it, or is listed in `DEMO_OPEN` with the reason it stays
 *     open. A new route that writes and forgets the guard turns this file red; so does an entry left behind.
 *
 * `assertCanAccessAccount` is NOT the place of the refusal: the demo reads like any account, and the read routes that
 * persist a server summary (the overview) go through it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => ({ adminAuth: {}, adminDb: {} }));

import { DEMO_REFUSAL_MESSAGE, assertNotDemo, getApiAuthErrorResponse } from '@/lib/server/apiAuth';

const token = (fields: Record<string, unknown>): DecodedIdToken => ({ uid: 'visitor', ...fields }) as unknown as DecodedIdToken;

/** The status and the body the route would answer, or null when the guard lets the request through. */
async function refusalOf(run: () => void): Promise<{ status: number; error: string } | null> {
  try {
    run();
    return null;
  } catch (error) {
    const response = getApiAuthErrorResponse(error);
    if (!response) throw error;
    return { status: response.status, error: ((await response.json()) as { error: string }).error };
  }
}

describe('assertNotDemo', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('lets an ordinary account through, with or without a demo configured', async () => {
    expect(await refusalOf(() => assertNotDemo(token({}), 'visitor'))).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-uid');
    expect(await refusalOf(() => assertNotDemo(token({}), 'visitor'))).toBeNull();
    expect(await refusalOf(() => assertNotDemo(token({})))).toBeNull();
  });

  it('refuses a token that carries the claim, whatever its uid', async () => {
    expect(await refusalOf(() => assertNotDemo(token({ demo: true }), 'visitor'))).toEqual({ status: 403, error: DEMO_REFUSAL_MESSAGE });
  });

  it('reads the claim strictly: only the boolean true', async () => {
    expect(await refusalOf(() => assertNotDemo(token({ demo: 'true' }), 'visitor'))).toBeNull();
    expect(await refusalOf(() => assertNotDemo(token({ demo: false }), 'visitor'))).toBeNull();
  });

  it('refuses the configured demo uid as the caller and as the account acted upon', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo-uid');
    expect(await refusalOf(() => assertNotDemo(token({ uid: 'demo-uid' })))).toEqual({ status: 403, error: DEMO_REFUSAL_MESSAGE });
    expect(await refusalOf(() => assertNotDemo(token({ uid: 'a-member' }), 'demo-uid'))).toEqual({ status: 403, error: DEMO_REFUSAL_MESSAGE });
  });

  it('answers in the words the app already used', () => {
    expect(DEMO_REFUSAL_MESSAGE).toBe('Non disponibile in demo');
  });
});

// ── The map of the routes ───────────────────────────────────────────────────────────────────────

const API_ROOT = join(process.cwd(), 'app', 'api');
const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];

/**
 * The mutating handlers that stay open to the demo, each with its reason. Keys are `<route>#<METHOD>`,
 * the route as a path under `app/api` with forward slashes.
 */
const DEMO_OPEN: Record<string, string> = {
  'auth/check-registration#POST': 'asked before anyone is signed in: no account, no token',
  'auth/register#POST': 'registers the caller: on the demo it writes the claim every account needs, and no data',
  'auth/session#POST': 'mints the visitor’s own session cookie: none of the account’s data changes',
  'auth/session#DELETE': 'removes the visitor’s own session cookie: none of the account’s data changes',
  'performance/yields#POST': 'a read sent as a POST: it computes the yields and writes nothing',
  'dashboard/overview/invalidate#POST': 'marks the server-owned summary stale: none of the account’s data changes',
};

function listRouteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listRouteFiles(path);
    return name === 'route.ts' ? [path] : [];
  });
}

/** `account/members` for `<root>/account/members/route.ts`. */
const routeKey = (file: string): string => file.slice(API_ROOT.length + 1, -'/route.ts'.length).replace(/\\/g, '/');

/** Each exported handler with the source from its declaration to the next export. */
function handlersOf(source: string): Array<{ method: string; body: string }> {
  const starts = [...source.matchAll(/^export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/gm)];
  return starts.map((match) => {
    const from = match.index ?? 0;
    const next = source.slice(from + 1).search(/^export /m);
    return { method: match[1], body: next === -1 ? source.slice(from) : source.slice(from, from + 1 + next) };
  });
}

describe('every route that writes refuses the demo', () => {
  const handlers = listRouteFiles(API_ROOT)
    // A cron answers a secret, never a visitor's token.
    .filter((file) => !routeKey(file).startsWith('cron/'))
    .flatMap((file) => handlersOf(readFileSync(file, 'utf8')).map((handler) => ({ key: `${routeKey(file)}#${handler.method}`, ...handler })))
    .filter((handler) => MUTATING.includes(handler.method));

  it('finds the handlers it is meant to read', () => {
    // A positive anchor: an empty list would make every check below pass.
    expect(handlers.length).toBeGreaterThan(25);
    expect(handlers.map((handler) => handler.key)).toContain('asset-transactions#POST');
  });

  it('calls assertNotDemo in each mutating handler, or names why it stays open', () => {
    const unguarded = handlers.filter((handler) => !(handler.key in DEMO_OPEN) && !handler.body.includes('assertNotDemo(')).map((handler) => handler.key);
    expect(unguarded).toEqual([]);
  });

  it('keeps no entry in the open list for a handler that is gone or guarded', () => {
    const stale = Object.keys(DEMO_OPEN).filter((key) => {
      const handler = handlers.find((candidate) => candidate.key === key);
      return !handler || handler.body.includes('assertNotDemo(');
    });
    expect(stale).toEqual([]);
  });

  it('leaves the snapshot route open to the cron: the guard sits in the branch of a visitor’s token', () => {
    const snapshot = handlers.find((handler) => handler.key === 'portfolio/snapshot#POST');
    const tokenBranch = snapshot?.body.slice(snapshot.body.indexOf('if (!cronSecret)')) ?? '';
    expect(tokenBranch.indexOf('assertNotDemo(')).toBeGreaterThan(-1);
    expect(tokenBranch.indexOf('assertNotDemo(')).toBeLessThan(tokenBranch.indexOf('}'));
  });

  it.each([
    ['canAccessAccount', 'memberUids'],
    ['assertCanAccessAccount', 'canAccessAccount('],
  ])('does not put the refusal inside %s: the demo reads like any account', (name, landmark) => {
    const source = readFileSync(join(process.cwd(), 'lib', 'server', 'apiAuth.ts'), 'utf8').replace(/\r\n/g, '\n');
    const from = source.indexOf(`export async function ${name}(`);
    // To the function's closing brace: the next export's own comment speaks of the demo.
    const body = source.slice(from, source.indexOf('\n}\n', from));
    expect(from).toBeGreaterThan(-1);
    expect(body).toContain(landmark);
    expect(body).not.toMatch(/demo/i);
  });
});
