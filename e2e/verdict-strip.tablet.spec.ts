/**
 * The strip from `tablet:` up is the drawing of before (2026-12-23; DESIGN.md → Page Verdict): one row, 22px
 * figures, at 768×1024 and at 1024×768 (projects `tablet` and `tablet-landscape`). Base account.
 *
 * Seen red on 2026-12-23 with the twelve columns left on at every width.
 */
import { test } from '@playwright/test';
import { expectStripOnOneRow, STRIP_SURFACES } from './verdictStripFit';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const surface of STRIP_SURFACES) {
  test(`${surface.name}: the strip is one row of 22px figures`, async ({ page }) => {
    test.setTimeout(90_000);
    await surface.open(page);
    await expectStripOnOneRow(page, surface.name);
  });
}
