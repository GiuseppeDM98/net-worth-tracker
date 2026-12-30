/**
 * The server's figures on a phone: the verdict already cut as the page cuts it (owner, 2026-12-30), so nothing on the first
 * screen moves when the page takes the stage's place. Seen red with the sentence whole on the stage; with the stage inside
 * the template's fade; with the page's verdict entering again.
 */
import { test } from '@playwright/test';
import { expectVerdictLandsInPlace } from './seededOverview';

test('at 390 the title, the figures and «Il perché» stay where the server put them', async ({ page }) => {
  test.setTimeout(120_000);
  await expectVerdictLandsInPlace(page);
});
