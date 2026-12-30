import 'server-only';
import { cookies } from 'next/headers';
import { canAccessAccount } from '@/lib/server/apiAuth';
import { readServerSession } from '@/lib/server/session';
import { getDashboardOverview } from '@/lib/services/dashboardOverviewService';
import { ACTIVE_ACCOUNT_COOKIE_NAME, parseActiveAccount, type PanoramicaSeed } from '@/lib/utils/panoramicaSeed';
import { isServerSessionEnabled, SESSION_COOKIE_NAME } from '@/lib/utils/serverSession';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/**
 * The overview for the HTML of `/dashboard`, or `null`: the page then waits for Auth as every other does.
 *
 * Three guards stand between one user's figures and another's screen: the session's uid must be the viewer the
 * browser itself names, the owner is authorised at every render by the API routes' own test, and reading the
 * request's cookies makes the answer `private, no-store`, kept by no cache.
 */
export async function readPanoramicaSeed(): Promise<PanoramicaSeed | null> {
  if (!isServerSessionEnabled()) return null;
  const jar = await cookies();
  // The browser's own word first: without it nothing is verified and nothing is read.
  const active = parseActiveAccount(jar.get(ACTIVE_ACCOUNT_COOKIE_NAME)?.value);
  if (!active) return null;
  const session = await readServerSession(jar.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.uid !== active.viewerUid) return null;
  try {
    if (!(await canAccessAccount(session.uid, active.ownerUid))) return null;
    const now = new Date();
    const overview = await getDashboardOverview(active.ownerUid, { now });
    return {
      viewerUid: session.uid,
      ownerId: active.ownerUid,
      viewerName: session.name,
      renderedAt: now.getTime(),
      // What the API route sends: JSON, so a date is a string here as it is there.
      overview: JSON.parse(JSON.stringify(overview)) as DashboardOverviewPayload,
    };
  } catch (error) {
    // The message alone: never the payload, never a cookie.
    console.error('[panoramicaSeed] The seed could not be read:', error instanceof Error ? error.message : error);
    return null;
  }
}
