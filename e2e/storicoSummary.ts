/**
 * Storico's summary stage, held still: what the page draws from the server while its own reads of Firestore
 * wait at a gate (`history.summary{,.mobile,.hof.mobile}.spec.ts`). On the emulators the stage lasts a few
 * milliseconds, so the reads are HELD, never raced.
 *
 * A helper, not a spec: the filename is collected by no project.
 */
import type { Page } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

/** Every read of the client SDK, whatever the emulator's host and the worker's project. */
const FIRESTORE_CHANNEL = /google\.firestore\.v1\.Firestore/;
export const SUMMARY_ROUTE = '/api/history/summary';

/** Drops the stored summary, so the next request recomputes it on the rows the page reads. */
export async function dropStoricoSummary(uid: string): Promise<void> {
  const response = await fetch(`${FIRESTORE_DOCUMENTS}/storicoSummaries/${uid}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  if (!response.ok) throw new Error(`storicoSummaries/${uid} not deleted: ${response.status}`);
}

/** Holds the browser's reads of Firestore until the returned function is called. Before `goto`. */
export async function holdReads(page: Page): Promise<() => Promise<void>> {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(FIRESTORE_CHANNEL, async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  return async () => {
    release();
  };
}
