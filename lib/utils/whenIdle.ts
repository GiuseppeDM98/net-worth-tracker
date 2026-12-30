/**
 * Run something once the browser is idle, off the page's critical path. `requestIdleCallback` where it exists (not
 * in Safari: a short timeout there).
 *
 * @returns a function that cancels it, if it has not run yet
 */
export function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => run(), { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 1500);
  return () => window.clearTimeout(id);
}
