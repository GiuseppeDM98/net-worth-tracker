/** The same as `overview.seeded.mobile.spec.ts`, at 768 and on the landscape stage of 1024. */
import { test } from '@playwright/test';
import { expectVerdictLandsInPlace } from './seededOverview';

test('on a tablet the title, the figures and «Il perché» stay where the server put them', async ({ page }) => {
  test.setTimeout(120_000);
  await expectVerdictLandsInPlace(page);
});
