/**
 * Egeo's navigation on a tablet: in landscape (1024×768) the icon rail with its Impostazioni, upright (768×1024)
 * the pill and the drawer. Every route wears its page's emblem in the box lucide's icon had.
 * The account's `colorTheme` is written for the run and put back (`e2e/themeEgeo.ts`).
 *
 * Seen red (2027-01-02) with no `className` passed to the emblem's `svg` (upright: the pill and the drawer) and with
 * `<item.icon />` back in `TabletRail.tsx` (landscape: the rail sizes its own `svg`).
 */
import { expect, test, type Page } from '@playwright/test';
import { expectEmblemGlyphs, readNavGlyphs, restoreColorTheme, settle, setAccountColorTheme, startWith } from './themeEgeo';
import { readPhoneShell } from './themeEgeoShell';

test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.afterAll(restoreColorTheme);

async function readRail(page: Page, theme: 'default' | 'egeo') {
  await setAccountColorTheme(theme);
  await startWith(page, theme, 'light');
  await page.goto('/dashboard');
  await settle(page);
  const links = page.locator('nav[data-nav="rail"] a');
  await expect(links.first().locator('svg:not(.lucide)')).toHaveCount(theme === 'egeo' ? 1 : 0);
  return readNavGlyphs(links);
}

test('the navigation draws the page emblems where lucide drew', async ({ page }) => {
  if (page.viewportSize()!.width >= 1000) {
    const standard = await readRail(page, 'default');
    expectEmblemGlyphs(await readRail(page, 'egeo'), standard, 12, 20);
    return;
  }
  const standard = await readPhoneShell(page, 'default');
  const egeo = await readPhoneShell(page, 'egeo');
  expectEmblemGlyphs(egeo.bar, standard.bar, 3, 20);
  expectEmblemGlyphs(egeo.routes, standard.routes, 8, 20);
  expectEmblemGlyphs(egeo.menu, standard.menu, 1, 16);
});
