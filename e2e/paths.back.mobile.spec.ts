/**
 * The four guided paths on a phone (owner, 2026-12-27): each keeps its way out in the header. Below `desktop:` the link
 * was hidden, and «Indietro» is off on a path's first screen, so only the bottom bar and the swipe led out.
 *
 * REGRESSION GUARD: red with `hidden desktop:inline-flex` back on the link of any path. No test writes anything.
 */
import { expect, test } from '@playwright/test';

const PATHS = [
  { href: '/dashboard/assets/compravendita', link: 'Torna a Patrimonio', to: '/dashboard/assets' },
  { href: '/dashboard/primi-passi', link: 'Torna alla Panoramica', to: '/dashboard' },
  { href: '/dashboard/allocation/piano', link: 'Torna ad Accumulo', to: '/dashboard/allocation?tab=accumulo' },
  { href: '/dashboard/allocation/consulente', link: "Torna all'Allocazione", to: '/dashboard/allocation' },
];

for (const path of PATHS) {
  test(`«${path.link}» is on screen at phone width and leads out`, async ({ page }) => {
    await page.goto(path.href, { waitUntil: 'load' });
    const back = page.getByRole('link', { name: path.link, exact: true }).filter({ visible: true });
    // The page's content, not only the header drawn over the skeleton.
    await expect(page.getByRole('status', { name: 'Caricamento' })).toHaveCount(0, { timeout: 60_000 });
    await expect(back).toBeVisible();
    // The touch target: 44px, the part of it that is `::after` included.
    expect(await back.evaluate((link) => link.clientHeight - parseFloat(getComputedStyle(link, '::after').top) - parseFloat(getComputedStyle(link, '::after').bottom))).toBeGreaterThanOrEqual(44);
    await back.click();
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search, { timeout: 30_000 }).toBe(path.to);
  });
}
