/**
 * The four guided paths on a tablet, both ways up (owner, 2026-12-27): the header keeps its way out. Landscape draws
 * the header's other row, so the phone's spec says nothing about it. No test writes anything.
 */
import { expect, test } from '@playwright/test';

const PATHS = [
  { href: '/dashboard/assets/compravendita', link: 'Torna a Patrimonio' },
  { href: '/dashboard/primi-passi', link: 'Torna alla Panoramica' },
  { href: '/dashboard/allocation/piano', link: 'Torna ad Accumulo' },
  { href: '/dashboard/allocation/consulente', link: "Torna all'Allocazione" },
];

for (const path of PATHS) {
  test(`«${path.link}» is on screen at tablet width`, async ({ page }) => {
    await page.goto(path.href, { waitUntil: 'load' });
    await expect(page.getByRole('status', { name: 'Caricamento' })).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByRole('link', { name: path.link, exact: true }).filter({ visible: true })).toBeVisible();
  });
}
