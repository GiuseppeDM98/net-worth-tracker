/**
 * The browser's half of the session cookie: it cannot see it (HttpOnly), so it asks the server what it holds.
 *
 * The last call wins, because the cookie must end up saying what Auth said last. A new call aborts a sync still on
 * its way — a mint answered after the removal would put back the cookie of somebody who has just signed out — and a
 * sync waits for a removal, never the other way round: a removal leaves at once, also when the network hangs.
 *
 * Reached only through `import()` (contexts/AuthContext.tsx): on no page's first load.
 */
import { isServerSessionEnabled, shouldMintSession, type SessionStatus } from '@/lib/utils/serverSession';

const SESSION_URL = '/api/auth/session';

let lastSync = new AbortController();
/** Settled once every removal asked so far is over. */
let removals: Promise<unknown> = Promise.resolve();

/** `keepalive`: it outlives a page closed right after the sign-out. */
async function sendRemoval(): Promise<void> {
  try {
    const answer = await fetch(SESSION_URL, { method: 'DELETE', credentials: 'same-origin', keepalive: true });
    if (!answer.ok) console.warn('[session] The removal was refused:', answer.status);
  } catch (error) {
    console.warn('[session] Could not clear the server session:', error);
  }
}

/** Leaves at once; the next sync waits for it. */
function removeCookie(): Promise<void> {
  const removal = sendRemoval();
  removals = Promise.all([removals, removal]);
  return removal;
}

/** Bring the cookie in line with the SDK's user. Never throws: the app runs the same without it. */
export async function syncServerSession(
  user: { uid: string; getIdToken: () => Promise<string> },
  now: () => number = Date.now,
): Promise<void> {
  if (!isServerSessionEnabled()) return;
  lastSync.abort();
  lastSync = new AbortController();
  const { signal } = lastSync;
  let current: SessionStatus | null = null;
  try {
    await removals;
    const status = await fetch(SESSION_URL, { credentials: 'same-origin', cache: 'no-store', signal });
    current = status.ok ? ((await status.json()) as { session: SessionStatus | null }).session : null;
    if (!shouldMintSession(current, user.uid, now())) return;
    const minted = await fetch(SESSION_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await user.getIdToken() }),
      signal,
    });
    if (minted.ok) return;
    console.warn('[session] The mint was refused:', minted.status);
  } catch (error) {
    if (!signal.aborted) console.warn('[session] Could not sync the server session:', error);
  }
  // No mint, and the server said whose the cookie is: better none than somebody else's.
  if (current && current.uid !== user.uid && !signal.aborted) await removeCookie();
}

/** Remove the cookie: no user in this document. Never throws; the flag does not switch it off. */
export function clearServerSession(): Promise<void> {
  lastSync.abort();
  return removeCookie();
}
