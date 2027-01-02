/** The phone shell's glyphs, shared by the 390 and the portrait-tablet Egeo specs (a helper, not a spec). */
import { expect, type Page } from '@playwright/test';
import { atRest } from './atRest';
import { readNavGlyphs, settle, setAccountColorTheme, startWith } from './themeEgeo';

/** The pill's links, «Altro»'s, and the account menu's Impostazioni inside it. */
export async function readPhoneShell(page: Page, theme: 'default' | 'egeo') {
  await setAccountColorTheme(theme);
  await startWith(page, theme, 'light');
  await page.goto('/dashboard');
  await settle(page);
  const pill = page.locator('nav[data-nav="pill"] a');
  // The costume's drawings are fetched on demand: wait for the first one.
  await expect(pill.first().locator('svg:not(.lucide)')).toHaveCount(theme === 'egeo' ? 1 : 0);
  const bar = await readNavGlyphs(pill);
  await page.locator('nav[data-nav="pill"]').getByRole('button', { name: 'Altro' }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu secondario' });
  await expect(drawer).toBeVisible();
  await atRest(page);
  const routes = await readNavGlyphs(drawer.locator('a'));
  await drawer.getByRole('button', { name: 'Opzioni account' }).click();
  const menu = page.locator('[data-slot="dropdown-menu-content"] a');
  await expect(menu).toBeVisible();
  await atRest(page);
  return { bar, routes, menu: await readNavGlyphs(menu) };
}
