/**
 * The rules of the Panoramica's figures in the HTML (lib/utils/panoramicaSeed.ts): what the browser says of
 * itself, which picture stands on screen, and when the server's payload enters the cache.
 *
 * Mutations that turn it red: an owner not known yet read as another owner; `hasShownPage` ignored (a late answer brings the stage back); a seed
 * written twice; a seed written over a payload computed later.
 */
import { describe, expect, it } from 'vitest';
import {
  activeAccountCookieLine,
  parseActiveAccount,
  resolveSeedStage,
  serializeActiveAccount,
  shouldWriteSeed,
  type SeedStage,
} from '@/lib/utils/panoramicaSeed';

describe('the active account', () => {
  it('should come back as it was written, also with a uid that holds the separator', () => {
    expect(parseActiveAccount('a:b')).toEqual({ viewerUid: 'a', ownerUid: 'b' });
    expect(parseActiveAccount(serializeActiveAccount('sso:mario', 'a%b'))).toEqual({ viewerUid: 'sso:mario', ownerUid: 'a%b' });
  });

  it.each([
    ['nothing', undefined],
    ['an empty text', ''],
    ['no separator', 'ab'],
    ['three parts', 'a:b:c'],
    ['no viewer', ':b'],
    ['no owner', 'a:'],
    ['a broken escape', 'a:%E0%A4%A'],
    ['601 characters', `a:${'b'.repeat(599)}`],
  ])('should be nobody with %s', (_label, value) => {
    expect(parseActiveAccount(value)).toBeNull();
  });

  it('should be written for fourteen days and removed at once, secure only over https', () => {
    expect(activeAccountCookieLine({ viewerUid: 'v:1', ownerUid: 'o' }, true)).toBe(
      'nwt-active-account=v%253A1%3Ao; Path=/; Max-Age=1209600; SameSite=Lax; Secure',
    );
    expect(activeAccountCookieLine(null, false)).toBe('nwt-active-account=; Path=/; Max-Age=0; SameSite=Lax');
  });
});

describe('resolveSeedStage', () => {
  const seed = { viewerUid: 'viewer', ownerId: 'owner' };
  const LOADING = { authSettled: false, viewerUid: null, ownerId: null, gateOpen: false, seeded: false, hasShownPage: false };
  const SETTLED = { ...LOADING, authSettled: true, viewerUid: 'viewer', ownerId: 'owner' };
  const OPEN = { ...SETTLED, gateOpen: true };

  it.each<[string, Parameters<typeof resolveSeedStage>[0], SeedStage]>([
    ['a seed while Auth resolves', { seed, ...LOADING }, 'seed'],
    ['Auth settled on the viewer, the owner not known yet', { seed, ...SETTLED, ownerId: null }, 'seed'],
    ['the gate open, the seed not in the cache yet', { seed, ...OPEN }, 'seed'],
    ['the seed in the cache', { seed, ...OPEN, seeded: true }, 'page'],
    ['Auth settled with nobody', { seed, ...SETTLED, viewerUid: null, ownerId: null }, 'wait'],
    ['another viewer, the cache still restoring', { seed, ...SETTLED, viewerUid: 'other' }, 'wait'],
    ['another viewer, the gate open', { seed, ...OPEN, viewerUid: 'other' }, 'page'],
    ['another account, the cache still restoring', { seed, ...SETTLED, ownerId: 'other' }, 'wait'],
    ['another account, the gate open', { seed, ...OPEN, ownerId: 'other' }, 'page'],
    ['no seed while Auth resolves', { seed: null, ...LOADING }, 'wait'],
    ['no seed, the gate open', { seed: null, ...OPEN }, 'page'],
    ['a seed that lands on a page already shown', { seed, ...OPEN, hasShownPage: true }, 'page'],
    ['an arrival inside the app, before the server answers', { seed: null, ...OPEN, hasShownPage: true }, 'page'],
  ])('should answer for %s', (_label, input, expected) => {
    expect(resolveSeedStage(input)).toBe(expected);
  });
});

describe('shouldWriteSeed', () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 9, 11, hour)).toISOString();
  const seed = { renderedAt: 5_000, overview: { freshness: { updatedAt: at(10) } } };

  it('should write the server’s payload over nothing, over an older one and over the same', () => {
    expect(shouldWriteSeed(seed, undefined, 0)).toBe(true);
    expect(shouldWriteSeed(seed, at(9), 4_999)).toBe(true);
    expect(shouldWriteSeed(seed, at(10), 0)).toBe(true);
  });

  it('should not write a render already seen: «back» mounts the copy the router kept', () => {
    expect(shouldWriteSeed(seed, at(9), 5_000)).toBe(false);
    expect(shouldWriteSeed(seed, undefined, 6_000)).toBe(false);
  });

  it('should not write over a payload computed later', () => {
    expect(shouldWriteSeed(seed, at(11), 0)).toBe(false);
  });
});
