/**
 * The Egeo costume at 390 (DESIGN.md → The Costume Rule): the ground, the gold cap on the tiles, the frieze
 * under the sticky header — on an OPAQUE `--background` strip, so no row shows through it —, an 18px temple
 * beside the phone's title and the verdict in Marcellus at 24px (the page-verdict's own size below 1440).
 * The account's `colorTheme` is written for the run and put back (`e2e/themeEgeo.ts`).
 *
 * On paper the pill draws lucide's icons; seen red (2027-01-02) with the emblem's `print:hidden` dropped.
 * The pill and the drawer draw the page emblems; seen red (2027-01-02) with no `className` passed to the emblem's `svg`.
 * Seen red (2026-11-22) with `--costume-header-band-height: 0px`.
 */
import { expect, test } from '@playwright/test';
import { expectEmblemGlyphs, readNavGlyphs, restoreColorTheme, settle, setAccountColorTheme, startWith, styleOf } from './themeEgeo';
import { readPhoneShell } from './themeEgeoShell';

const MODES = ['light', 'dark'] as const;
const MARCELLUS = /^"?Marcellus/;

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test.beforeAll(async () => {
  await setAccountColorTheme('egeo');
});
test.afterAll(restoreColorTheme);

for (const mode of MODES) {
  test(`/dashboard · ${mode}: ground, cap, frieze, temple and a 24px headline`, async ({ page }) => {
    await startWith(page, 'egeo', mode);
    await page.goto('/dashboard');
    await settle(page);

    const ground = await styleOf(page, '#page-main', ['background-image']);
    if (mode === 'light') expect(ground?.['background-image']).toMatch(/^repeating-linear-gradient/);
    else expect(ground?.['background-image']).toBe('none');

    const tile = await styleOf(page, '#page-main [data-tile], main [data-tile]', ['border-top-left-radius', 'background-image']);
    expect(tile?.['border-top-left-radius']).toBe('4px');
    expect(tile?.['background-image']).toMatch(/^linear-gradient/);

    // The band: 7px of frieze on the opaque page colour (the header is sticky below 1440).
    const band = await styleOf(page, '.costume-header-band', ['height', 'background-color']);
    expect(band?.height).toBe('7px');
    expect(band?.['background-color']).toBe((await styleOf(page, 'html', ['background-color']))?.['background-color']);

    // The temple beside the phone's title: the element right before the visible `h1`'s wrapper content.
    const emblem = () => page.locator('main h1').filter({ visible: true }).first().locator('xpath=preceding-sibling::*[1]').evaluate((node) => ({
      tag: node.tagName.toLowerCase(),
      hidden: node.getAttribute('aria-hidden'),
      width: node.getAttribute('width'),
    }));
    await expect.poll(emblem).toEqual({ tag: 'svg', hidden: 'true', width: '18' });

    const verdict = await styleOf(page, 'main section[style*="page-verdict"] h2', ['font-family', 'font-size']);
    expect(verdict?.['font-family']).toMatch(MARCELLUS);
    expect(verdict?.['font-size']).toBe('24px');

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('the pill, the drawer and its account menu draw the page emblems where lucide drew', async ({ page }) => {
  const standard = await readPhoneShell(page, 'default');
  const egeo = await readPhoneShell(page, 'egeo');
  expectEmblemGlyphs(egeo.bar, standard.bar, 3, 20);
  expectEmblemGlyphs(egeo.routes, standard.routes, 8, 20);
  expectEmblemGlyphs(egeo.menu, standard.menu, 1, 16);

  // Paper, upright: the pill is what a sheet carries, and it draws lucide's icons again.
  await page.keyboard.press('Escape');
  await page.goto('/dashboard');
  await settle(page);
  await page.emulateMedia({ media: 'print' });
  for (const item of await readNavGlyphs(page.locator('nav[data-nav="pill"] a'))) expect(item.glyphs, item.href).toEqual([{ lucide: true, box: [20, 20] }]);
});
