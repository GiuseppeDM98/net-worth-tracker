/**
 * Hall of Fame's note windows are not in the page's first JavaScript (the Hall of Fame half of
 * `bundle.lazy.spec.ts`: a file of its own because the rankings live on the `hof` fixture account).
 * The test builds the rankings itself when the worker has none, as `hall-of-fame.hof.spec.ts` does.
 */
import { test, expect } from '@playwright/test';
import { HALL_OF_FAME_NOTE_DIALOG_SIGNATURE, probeChunks } from './chunkProbe';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

let builtHere = false;
test.afterEach(async () => {
  if (!builtHere) return;
  builtHere = false;
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  await getFirestore(getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT })).doc('hall-of-fame/hof-user').delete();
});

test('Hall of Fame keeps its note windows out of its first JavaScript and preloads them while idle', async ({ page }) => {
  test.setTimeout(150_000);
  const dialog = probeChunks(page, HALL_OF_FAME_NOTE_DIALOG_SIGNATURE);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
    });
  });
  await page.goto('/dashboard/hall-of-fame', { waitUntil: 'load' });
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible({ timeout: 60_000 });

  // Nothing pressed, and the code arrives anyway (the idle preload), outside the first JavaScript.
  await expect.poll(async () => (await dialog.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
  expect(initial.length).toBeGreaterThan(0);
  expect((await dialog.matching()).filter((url) => initial.includes(url))).toEqual([]);

  // The form needs the rankings document: built by the user's own button on a fresh worker, and removed again
  // so that `hall-of-fame.hof.spec.ts` still opens on the empty state the seed leaves.
  builtHere = await page.getByRole('heading', { level: 2, name: 'I record cominciano dal secondo snapshot' }).isVisible();
  if (builtHere) {
    await page.getByRole('button', { name: 'Aggiorna i record' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('heading', { level: 2, name: 'Il tuo mese migliore è marzo 2024' })).toBeVisible({ timeout: 30_000 });
  }
  await page.getByRole('button', { name: 'Aggiungi una nota', exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Aggiungi una nota' })).toBeVisible();
});
