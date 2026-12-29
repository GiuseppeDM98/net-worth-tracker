/**
 * `Promise.all` for writes that do not depend on each other: it rejects with the first failure like
 * `Promise.all`, but only once EVERY write has ended.
 *
 * WHY: the caller marks the page summaries stale in a `finally`. With `Promise.all` that runs at the
 * first failure, while the other batches are still landing, and a summary recomputed in between would
 * be stored as fresh without them.
 */
export async function settleAll<T extends readonly unknown[]>(writes: readonly [...{ [K in keyof T]: Promise<T[K]> }]): Promise<T> {
  const settled = await Promise.allSettled(writes);
  const failed = settled.find((result) => result.status === 'rejected');
  if (failed) throw (failed as PromiseRejectedResult).reason;
  return settled.map((result) => (result as PromiseFulfilledResult<unknown>).value) as unknown as T;
}
