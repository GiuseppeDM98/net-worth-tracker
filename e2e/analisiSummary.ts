/**
 * Analisi's summary stage, held still (`summary.analisi{,.mobile}.spec.ts`): what the page draws from the server
 * while its own reads of Firestore wait at a gate (`holdReads`, shared with Storico's).
 *
 * A helper, not a spec: the filename is collected by no project.
 */
import { expect, type Page } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

export { holdReads } from './storicoSummary';
export const ANALISI_UID = 'test-user-analisi';
export const ANALISI_SUMMARY_ROUTE = '/api/analisi/summary';

/** Drops the stored summary, so the next request recomputes it on the rows the page reads. */
export async function dropAnalisiSummary(uid = ANALISI_UID): Promise<void> {
  const response = await fetch(`${FIRESTORE_DOCUMENTS}/analisiSummaries/${uid}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  if (!response.ok) throw new Error(`analisiSummaries/${uid} not deleted: ${response.status}`);
}

export const verdictOf = (page: Page) => page.getByRole('region', { name: 'Verdetto del periodo' });
export const classificaOf = (page: Page) => page.getByRole('region', { name: 'Dove vanno i soldi', exact: true });
/** The one announced wait of the page. */
export const waitOf = (page: Page) => page.locator('main').getByRole('status', { name: 'Caricamento' });

/** The first screen is on its way out of the server, and the page's reads are not in. */
export async function expectHeldFirstScreen(page: Page): Promise<void> {
  await expect(classificaOf(page)).toBeVisible({ timeout: 60_000 });
  await expect(waitOf(page)).toHaveCount(1);
}
