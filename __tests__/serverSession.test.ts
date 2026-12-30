/**
 * The session cookie's rules (lib/utils/serverSession.ts).
 *
 * Mutations that turn it red: `hostname` compared in place of `host`; half of the longest lifetime in place of half
 * of the cookie's own.
 */
import { describe, expect, it } from 'vitest';
import {
  DEMO_SESSION_LIFETIME_MS,
  SESSION_LIFETIME_MS,
  isSameOriginRequest,
  isServerSessionEnabled,
  sessionLifetimeMs,
  shouldMintSession,
} from '@/lib/utils/serverSession';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 5, 12);

/** A cookie of this lifetime with this much left to live. */
const cookie = (uid: string, lifetime: number, left: number) => ({
  uid,
  issuedAt: NOW + left - lifetime,
  expiresAt: NOW + left,
});

describe('isSameOriginRequest', () => {
  it.each([
    ['the same host', 'https://app.example.org', 'app.example.org', true],
    ['the same host and port', 'http://localhost:3100', 'localhost:3100', true],
    ['another host', 'https://example.org', 'app.example.org', false],
    ['another port', 'http://localhost:3101', 'localhost:3100', false],
    ['no Origin', null, 'app.example.org', false],
    ['no Host', 'https://app.example.org', null, false],
    ['a malformed Origin', 'null', 'app.example.org', false],
  ])('should read %s', (_case, origin, host, expected) => {
    expect(isSameOriginRequest(origin, host)).toBe(expected);
  });
});

describe('shouldMintSession', () => {
  it.each([
    ['no cookie', null, true],
    ['another uid with 10 days left of 14', cookie('tapiro', SESSION_LIFETIME_MS, 10 * DAY), true],
    ['6 days left of 14', cookie('lontra', SESSION_LIFETIME_MS, 6 * DAY), true],
    ['8 days left of 14', cookie('lontra', SESSION_LIFETIME_MS, 8 * DAY), false],
    ['20 minutes left of the demo’s hour', cookie('lontra', DEMO_SESSION_LIFETIME_MS, 20 * MINUTE), true],
    ['40 minutes left of the demo’s hour', cookie('lontra', DEMO_SESSION_LIFETIME_MS, 40 * MINUTE), false],
  ])('should decide on %s', (_case, current, expected) => {
    expect(shouldMintSession(current, 'lontra', NOW)).toBe(expected);
  });
});

describe('the lifetime and the switch', () => {
  it('should last 14 days for an account and an hour for the demo', () => {
    expect(sessionLifetimeMs(false)).toBe(14 * DAY);
    expect(sessionLifetimeMs(true)).toBe(60 * MINUTE);
  });

  it.each([[undefined, true], ['true', true], ['', true], ['0', true], ['false', false]])(
    'should read the flag %s as %s',
    (flag, expected) => {
      expect(isServerSessionEnabled(flag)).toBe(expected);
    },
  );
});
