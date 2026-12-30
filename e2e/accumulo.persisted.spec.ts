/**
 * Allocazione › Accumulo reopened: the verdict stands on the persisted model portfolio, and the model's actions wait
 * for its reread (doc/guide/cache-persistita.md § Every load rereads what it restored).
 *
 * WHY A BROWSER: the hold is Vitest's (`portafoglioModelloTile.test.tsx`, and `accumuloTab.test.tsx` for the model reread
 * alone: here the plans are reread with it, and their hold covers the tile too); only a real reload says that the model IS
 * on disk, that the tab paints without asking the server, and that the actions come back by themselves. Firestore's
 * channel is held behind a gate, as in `cashflow.reread-hold.spec.ts`: the wait lasts as long as the test needs.
 *
 * Base account, a model planted and removed. SEEN RED (2026-12-30) with `['model-portfolio']` out of the persisted
 * prefixes: the query is not on disk.
 */

import { test, expect } from '@playwright/test';
import { clearPlanPathDraft, plantModel, removeModel, removeOwnerPlans } from './accumuloFixture';
import { readPersistedQuery } from './persistedCache';
import { holdReads } from './storicoSummary';

test.beforeEach(async () => {
  await removeOwnerPlans();
  await plantModel('e2e-persisted');
});
test.afterEach(removeModel);

test('a reload shows Accumulo without the server, and the model’s actions wait for the reread', async ({ page }) => {
  await page.goto('/dashboard/allocation?tab=accumulo', { waitUntil: 'load' });
  const edit = page.locator('section[aria-label="Portafoglio modello"]').getByRole('button', { name: 'Modifica a mano' });
  await expect(edit).toBeEnabled({ timeout: 60_000 });
  await expect.poll(() => readPersistedQuery(page, ['model-portfolio']), { timeout: 10_000 }).not.toBeNull();
  await expect.poll(() => readPersistedQuery(page, ['accumulation-plans']), { timeout: 10_000 }).not.toBeNull();

  const release = await holdReads(page);
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto sul piano di accumulo' })).toContainText('Nessun piano di accumulo', { timeout: 8_000 });
  await expect(edit).toBeDisabled();

  await release();
  await expect(edit).toBeEnabled({ timeout: 60_000 });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

// The link is pressed while Accumulo's own reread is in flight: the path shares that read, and unanswered it would hand
// back the restored weights. Seen red (2026-12-30) with the mark not looked at in PianoClient: the path opened.
test('«Crea piano» pressed during a reread nobody answers: the path says so, and opens on the new weights at «Riprova»', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/dashboard/allocation?tab=accumulo', { waitUntil: 'load' });
  const tile = page.locator('section[aria-label="Portafoglio modello"]');
  await expect(tile).toContainText('70,0%', { timeout: 60_000 });
  await clearPlanPathDraft(page);
  await expect.poll(() => readPersistedQuery(page, ['model-portfolio']), { timeout: 10_000 }).not.toBeNull();
  await plantModel('e2e-elsewhere', 40);

  const release = await holdReads(page);
  await page.reload({ waitUntil: 'load' });
  await expect(tile).toContainText('70,0%', { timeout: 8_000 });
  await page.locator('section[aria-label="Accumulo"]').getByRole('link', { name: 'Crea piano' }).click();
  const retry = page.getByRole('button', { name: 'Riprova' });
  const firstStep = page.getByRole('region', { name: /^Passo 1 di 8/ });
  await expect(retry.or(firstStep)).toBeVisible({ timeout: 60_000 });
  await expect(firstStep).toHaveCount(0);

  await release();
  await retry.click();
  await expect(firstStep).toBeVisible({ timeout: 60_000 });
  await clearPlanPathDraft(page);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
