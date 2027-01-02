/**
 * Impostazioni's five non-default tabs are chunks of their own (2026-12): a deep link to one of them
 * draws the page first and the tab's panel, with the page's skeleton in it, until the code lands.
 * The chunk is held, so that wait is measured and not raced. Seen red with `SettingsTabFallback`
 * returning the bare skeleton with no `SettingsTabPanel` (the tab's `aria-controls` names nothing).
 */
import { expect, test } from '@playwright/test';
import { afterIdle, settledBox } from './atRest';
import { SETTINGS_GENERALE_TAB_SIGNATURE, SETTINGS_SPESE_TAB_SIGNATURE, holdChunks, probeChunks, readChunk } from './chunkProbe';

const CASES = [
  { tab: 'spese', label: 'Spese', signature: SETTINGS_SPESE_TAB_SIGNATURE, tile: 'Conti di default' },
  { tab: 'generale', label: 'Preferenze', signature: SETTINGS_GENERALE_TAB_SIGNATURE, tile: 'Calcolo dei rendimenti' },
] as const;

for (const { tab, label, signature, tile } of CASES) {
  test(`Impostazioni shows the panel of «${label}» while its code is on the way`, async ({ page }) => {
    test.setTimeout(150_000);
    const held = await holdChunks(page, signature);
    // Not `load`: a held chunk requested before it would keep it from firing.
    await page.goto(`/dashboard/settings?tab=${tab}`, { waitUntil: 'domcontentloaded' });

    const selected = page.getByRole('tab', { name: label }).filter({ visible: true });
    await expect(selected).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    // The panel the tab names is there, and holds the skeleton.
    await expect.poll(async () => {
      const id = await selected.getAttribute('aria-controls');
      return id ? page.locator(`[id="${id}"] [aria-busy="true"] [role="status"]`).count() : 0;
    }, { timeout: 60_000 }).toBeGreaterThan(0);
    // Polled: the request leaves from the mount's effect, after the placeholder is already drawn.
    await expect.poll(() => held.held(), { timeout: 90_000, message: 'the tab\'s chunk is held while the placeholder is measured' }).toBeGreaterThan(0);
    const bar = page.getByRole('tablist', { name: 'Sezioni delle Impostazioni' }).filter({ visible: true });
    // At rest: the page rises 4px in 350ms as it enters.
    const before = (await settledBox(bar, { skeletons: false })).y;

    held.release();
    await expect(page.getByRole('region', { name: tile, exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.locator('[aria-busy="true"] [role="status"]')).toHaveCount(0);
    expect(Math.abs((await settledBox(bar)).y - before)).toBeLessThan(1);
  });
}

test('Impostazioni asks for a tab\'s code again at the next press when its download failed', async ({ page }) => {
  test.setTimeout(150_000);
  let failing = true;
  let refused = 0;
  const chunks = probeChunks(page, SETTINGS_SPESE_TAB_SIGNATURE);
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
    const chunk = await readChunk(route);
    if (!chunk) return;
    const { response, body } = chunk;
    if (failing && body.includes(SETTINGS_SPESE_TAB_SIGNATURE)) {
      refused++;
      await route.abort();
    } else await route.fulfill({ response, body });
  });
  await page.goto('/dashboard/settings?tab=spese', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(0);
  // Past the idle preload, then past the runtime's own retry of a failed chunk: what follows comes from the press alone.
  await afterIdle(page);
  await expect.poll(() => chunks.pending(), { timeout: 30_000 }).toBe(0);
  await page.waitForTimeout(2_000);
  const tile = page.getByRole('region', { name: 'Conti di default', exact: true });
  await expect(tile).toHaveCount(0);
  // The notice belongs to its tab: another one, opened meanwhile, does not carry it.
  const notice = page.getByText('Questa parte della pagina non si è scaricata.');
  await expect(notice).toBeVisible();
  await page.getByRole('tab', { name: 'Aspetto' }).filter({ visible: true }).click();
  await expect(page.getByRole('region', { name: 'Modalità', exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(notice).toHaveCount(0);
  failing = false;
  await page.getByRole('tab', { name: 'Spese' }).filter({ visible: true }).click();
  await expect(tile).toBeVisible({ timeout: 60_000 });
});
