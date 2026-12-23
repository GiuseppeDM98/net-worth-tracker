/**
 * The strip under a phone's verdict, packed (2026-12-23; DESIGN.md → Page Verdict): at 390 and at 360 — the
 * narrowest phone the app declares — no label and no figure leaves its cell, the figures are 18px (16px in a cell
 * under 100px) and Patrimonio's two cells share a row. Base account; the caps by glyphs are
 * `__tests__/verdictStrip.test.ts`'s, Hall of Fame's strip is checked in `mobile-composition.hof.mobile.spec.ts`,
 * the 16px of a quarter in `overview.mobile.spec.ts` (none of these four draws one).
 *
 * Seen red on 2026-12-23: every cell `max-tablet:col-span-3`; the figure left at 22px.
 */
import { test, expect } from '@playwright/test';
import { expectStripFits, PHONES, STRIP_SURFACES } from './verdictStripFit';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const surface of STRIP_SURFACES) {
  test(`${surface.name}: every cell holds what it prints at 390 and at 360`, async ({ page }) => {
    test.setTimeout(90_000);
    await surface.open(page);
    for (const phone of PHONES) {
      await page.setViewportSize(phone);
      const cells = await expectStripFits(page, `${surface.name} @ ${phone.width}`);
      if (surface.name === 'Patrimonio') {
        expect(cells).toHaveLength(2);
        expect(cells[0].top, `the two cells share a row at ${phone.width}`).toBe(cells[1].top);
      }
    }
  });
}
