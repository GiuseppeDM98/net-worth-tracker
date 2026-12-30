/**
 * The Panoramica's figures in the HTML: what the browser says of itself, what the server hands the page, and
 * which of the three pictures stands on screen meanwhile (doc/guide/panoramica.md § The figures in the HTML).
 */
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/**
 * Who is looking at which account, said by the browser: `<viewerUid>:<ownerUid>`. The session cookie is
 * HttpOnly and the choice of the account lives in the browser: this one the page itself writes and deletes, offline
 * too. A request, never authority: the server checks both halves at every render.
 */
export const ACTIVE_ACCOUNT_COOKIE_NAME = 'nwt-active-account';
/** As long as the session cookie at its longest: past it the server has no session to match. */
const ACTIVE_ACCOUNT_MAX_AGE_SECONDS = 14 * 24 * 60 * 60;
/** Two uids of Firebase's longest (128 characters), escaped, stay far under it. */
const MAX_VALUE_CHARS = 600;

export function serializeActiveAccount(viewerUid: string, ownerUid: string): string {
  return `${encodeURIComponent(viewerUid)}:${encodeURIComponent(ownerUid)}`;
}

/** The two uids, or `null` for anything that is not exactly what `serializeActiveAccount` writes. */
export function parseActiveAccount(value: string | undefined): { viewerUid: string; ownerUid: string } | null {
  if (!value || value.length > MAX_VALUE_CHARS) return null;
  const parts = value.split(':');
  if (parts.length !== 2) return null;
  try {
    const [viewerUid, ownerUid] = parts.map(decodeURIComponent);
    return viewerUid && ownerUid ? { viewerUid, ownerUid } : null;
  } catch {
    return null;
  }
}

/**
 * The line for `document.cookie`: the account being looked at, or the removal with `null`. The outer escape is
 * the transport's, which Next removes once when it reads the value.
 */
export function activeAccountCookieLine(account: { viewerUid: string; ownerUid: string } | null, isHttps: boolean): string {
  const value = account ? encodeURIComponent(serializeActiveAccount(account.viewerUid, account.ownerUid)) : '';
  const maxAge = account ? ACTIVE_ACCOUNT_MAX_AGE_SECONDS : 0;
  return `${ACTIVE_ACCOUNT_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${isHttps ? '; Secure' : ''}`;
}

/** What the server hands the page: plain JSON. */
export interface PanoramicaSeed {
  viewerUid: string;
  ownerId: string;
  viewerName: string | null;
  /** The server's clock at the render: the stage's «now». */
  renderedAt: number;
  overview: DashboardOverviewPayload;
}

/** `page`: the Panoramica itself · `seed`: the stage with the server's figures · `wait`: the auth wait. */
export type SeedStage = 'page' | 'seed' | 'wait';

export function resolveSeedStage(input: {
  seed: Pick<PanoramicaSeed, 'viewerUid' | 'ownerId'> | null;
  authSettled: boolean;
  viewerUid: string | null;
  ownerId: string | null;
  /** Auth resolved with a user and the persisted cache restored: what `ProtectedRoute` waits for. */
  gateOpen: boolean;
  /** The seed has been through the query cache. */
  seeded: boolean;
  /** The page is on screen already (an arrival inside the app, Auth quicker than the server): it never goes back to the stage. */
  hasShownPage: boolean;
}): SeedStage {
  const { seed } = input;
  const matches =
    !!seed &&
    (!input.authSettled || (seed.viewerUid === input.viewerUid && (input.ownerId === null || input.ownerId === seed.ownerId)));
  if (input.gateOpen && (input.hasShownPage || !matches || input.seeded)) return 'page';
  return matches ? 'seed' : 'wait';
}

/**
 * Whether the seed's payload replaces the one the query cache holds. Written ONCE per server render: the back
 * button mounts the router's kept copy of the page again, with the seed of then, and writing it a second time
 * would date old figures «now» — over a write made meanwhile, or over its invalidation. And never over a payload the
 * server computed later.
 *
 * @param cachedUpdatedAt - `freshness.updatedAt` of the payload in the cache
 * @param lastRenderedAt - `renderedAt` of the last seed this document looked at (0 for none)
 */
export function shouldWriteSeed(
  seed: { renderedAt: number; overview: { freshness: { updatedAt: string } } },
  cachedUpdatedAt: string | undefined,
  lastRenderedAt: number,
): boolean {
  if (seed.renderedAt <= lastRenderedAt) return false;
  return cachedUpdatedAt === undefined || !(Date.parse(cachedUpdatedAt) > Date.parse(seed.overview.freshness.updatedAt));
}
