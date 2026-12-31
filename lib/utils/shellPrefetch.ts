/**
 * Whether the shell's links may prefetch the other routes. Next prefetches every link in view as
 * soon as the page hydrates, client chunks included, and on a slow line that download shares the
 * bandwidth with the page's own reads. So the links wait (`SceneLink`) until the page has its
 * figures (`ShellPrefetchGate`).
 *
 * Module state: one per document, `false` on the server, and it never goes back to `false`, so a
 * navigation inside the app finds the links already prefetching.
 */

/** How long no query must have been fetching before the shell may prefetch. */
export const SHELL_PREFETCH_QUIET_MS = 1000;
/** A page that never falls quiet (a read retried for ever) does not hold the prefetch for good. */
export const SHELL_PREFETCH_MAX_WAIT_MS = 20_000;

let ready = false;
const listeners = new Set<() => void>();

export function isShellPrefetchReady(): boolean {
  return ready;
}

/** Once per document; never goes back. */
export function markShellPrefetchReady(): void {
  if (ready) return;
  ready = true;
  listeners.forEach((listener) => listener());
}

export function subscribeShellPrefetch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For the tests only. */
export function resetShellPrefetchForTests(): void {
  ready = false;
  listeners.clear();
}
