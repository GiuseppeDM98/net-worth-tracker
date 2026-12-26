/**
 * At 390 the Flusso of Analisi is a share bar and rows, never a Sankey (the 640px legibility
 * threshold, doc/guide/cashflow-analisi.md) — and since 2026-09-30 the phone does not
 * DOWNLOAD the Sankey either: `@nivo/sankey` and d3-sankey sit behind a `lazyComponent` in
 * `FlussoTile.tsx`, requested only where the chart is drawn. Base account (`mobile` project); the
 * positive anchor — the same chunk arriving at 1440 — is `bundle.lazy.spec.ts`.
 *
 * Seen red on 2026-09-30 by putting the static import back in `FlussoTile.tsx`: the chunk arrived at 390.
 *
 * Also here, because it is the base account at 390: Cashflow › Dividendi's lazy tab lands on the
 * placeholder the page drew for its chunk, the phone's axis row — the period pill and the «+»,
 * in the verdict's `axis` slot since 2026-10-12 — included (`lazyTabLanding.ts`).
 *
 * Also Cashflow's movement dialog still on its way: the filters drawer and «Altro» drop it.
 */
import { test, expect } from '@playwright/test';
import { EXPENSE_DIALOG_SIGNATURE, SANKEY_SIGNATURE, holdChunks, probeChunks } from './chunkProbe';
import { afterIdle } from './atRest';
import { expectAccumuloTabLandsInPlace, expectDividendsTabLandsInPlace, expectPageLandsInPlace } from './lazyTabLanding';

test('Analisi at 390 draws the Flusso as a bar and rows and never downloads the Sankey', async ({ page }) => {
  const sankey = probeChunks(page, SANKEY_SIGNATURE);
  await page.goto('/dashboard/analisi', { waitUntil: 'load' });

  // The phone's drawing of the Flusso is on screen: the page, and the tile's own chunks, are all in.
  // Inside «Dettaglio» since 2026-11-12: closed, the legend is not in the DOM and the absence of
  // the chart below would pass empty — «Dettaglio» opens first.
  await page.getByRole('button', { name: 'Dettaglio', exact: true }).click({ timeout: 60_000 });
  const flusso = page.getByRole('region', { name: 'Flusso', exact: true });
  await expect(flusso.getByRole('list', { name: 'Quote del flusso' })).toBeVisible({ timeout: 60_000 });
  await expect(flusso.getByRole('img', { name: /^Flusso del periodo/ })).toHaveCount(0);

  expect(await sankey.matching()).toEqual([]);
});

test('Cashflow › Dividendi at 390 lands on the placeholder the page drew for its chunk, axis row included', async ({ page }) => {
  test.setTimeout(120_000);
  await expectDividendsTabLandsInPlace(page);
});

// The bar has two shapes and three heights: both tablets and the desktop are measured here too, by viewport.
for (const [name, url, tablist] of [
  ['Cashflow', '/dashboard/cashflow', 'Sezioni di Cashflow'],
  ['Patrimonio', '/dashboard/assets', 'Sezioni di Patrimonio'],
  ['Allocazione', '/dashboard/allocation', 'Sezioni di Allocazione'],
  ['Impostazioni', '/dashboard/settings', 'Sezioni delle Impostazioni'],
]) {
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    test(`${name} at ${width}: the content starts where its placeholder did`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await expectPageLandsInPlace(page, url, tablist);
    });
  }
}

test('Allocazione › Accumulo at 390 lands where the page drew its placeholder, the tab bar on screen', async ({ page }) => {
  await expectAccumuloTabLandsInPlace(page);
});

test('Cashflow at 390 drops a form still on its way when the filters are opened', async ({ page }) => {
  test.setTimeout(150_000);
  const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
  const held = await holdChunks(page, EXPENSE_DIALOG_SIGNATURE);
  // Not `load`: a held chunk requested before it would keep it from firing.
  await page.goto('/dashboard/cashflow', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  await page.locator('#trk-movimenti-trigger').click();
  await page.getByRole('button', { name: 'Aggiungi nuova voce' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Filtri' }).click();
  held.release();
  await expect.poll(async () => (await chunk.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
  await expect.poll(() => chunk.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page);
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toHaveCount(0);
});

test('Cashflow at 390 drops a form still on its way when «Altro» is opened', async ({ page }) => {
  test.setTimeout(150_000);
  const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
  const held = await holdChunks(page, EXPENSE_DIALOG_SIGNATURE);
  await page.goto('/dashboard/cashflow', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Aggiungi nuova voce' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Altro' }).click();
  held.release();
  await expect.poll(async () => (await chunk.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
  await expect.poll(() => chunk.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page);
  await expect(page.getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toHaveCount(0);
});
