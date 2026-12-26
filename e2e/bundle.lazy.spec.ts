/**
 * What a page downloads, and when, at 1440 on the base account (2026-09-30).
 *
 * - Storico: the PDF engine (`@react-pdf/renderer` and pdfkit, 513 KB gz in the production build of
 *   2026-09-26) is NOT in the page's JavaScript; it is requested when «Esporta PDF» is pressed.
 * - Rendimenti: the Dettaglio's plots are not in the page but are fetched while it is idle
 *   (`lazyComponent` + `usePreloadWhenIdle`), so opening the Dettaglio draws them in that render —
 *   no Suspense fallback held ~300 ms, the defect of `next/dynamic` measured the same day.
 * - Analisi: the Flusso is content of «Dettaglio» (2026-11-12): its tile is not in the page's first
 *   JavaScript but arrives while the page is idle, so opening «Dettaglio» draws it with no placeholder.
 *   From 640px the Flusso draws the Sankey, so its chunk (`@nivo/sankey`, d3-sankey) DOES arrive — the
 *   positive anchor of `bundle.lazy.mobile.spec.ts`, where it must not — and the chart replaces its
 *   placeholder without moving anything: the placeholder is the plot's own height.
 * - Patrimonio: its dialogs are not in the page's first JavaScript but arrive while it is idle; one asked for
 *   before its chunk has landed opens when it does, once, with the focus inside.
 *
 * Chunks are recognised by a string their module carries (`chunkProbe.ts`), on `next dev` (an area
 * run) and on the production build (the whole run, since 2026-11-16) alike: these tests prove the
 * laziness of an IMPORT; the sizes are `npm run perf:budget`'s, on the build.
 * Seen red on 2026-09-30 by putting each static import back (doc/guide/storico.md,
 * rendimenti.md and cashflow-analisi.md say how).
 */
import { test, expect } from '@playwright/test';
import { ASSET_DIALOG_SIGNATURE, FLUSSO_TILE_SIGNATURE, PDF_ENGINE_SIGNATURE, SANKEY_SIGNATURE, TRANSACTION_DIALOG_SIGNATURE, UNDERWATER_CHART_SIGNATURE, holdChunks, layoutShiftSince, probeChunks, recordLayoutShifts } from './chunkProbe';
import { afterIdle } from './atRest';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

test('Storico downloads the PDF engine when «Esporta PDF» is pressed, not with the page', async ({ page }) => {
  test.setTimeout(150_000); // the engine's first compile in `next dev` is the long wait below
  const pdfEngine = probeChunks(page, PDF_ENGINE_SIGNATURE);
  await page.goto('/dashboard/history', { waitUntil: 'load' });

  // The page is up and its header action is live: every chunk the page needs has arrived.
  const exportButton = page.getByRole('button', { name: 'Esporta PDF' }).filter({ visible: true });
  await expect(exportButton).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole('region', { name: 'Verdetto sullo storico' })).toBeVisible({ timeout: 60_000 });
  expect(await pdfEngine.matching()).toEqual([]);

  await exportButton.click();
  await expect(page.getByRole('dialog', { name: 'Esporta un report' })).toBeVisible();
  // `next dev` compiles the engine on its first request: the wait is the compiler's, not the app's.
  await expect.poll(async () => (await pdfEngine.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
});

test('Rendimenti preloads the Dettaglio\'s plots while idle, so opening it draws them with no placeholder', async ({ page }) => {
  test.setTimeout(120_000);
  const underwater = probeChunks(page, UNDERWATER_CHART_SIGNATURE);
  await page.goto('/dashboard/performance', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Rendimento', exact: true })).toBeVisible({ timeout: 60_000 });

  // Nothing opened yet, and the chart's chunk arrives anyway: the idle preload (`usePreloadWhenIdle`).
  await expect.poll(async () => (await underwater.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  // The chart's import asks for more than the chunk that carries its name: opened with one still on the wire, it
  // draws its placeholder (2026-12-24: one red in a full run; seen every time with the other chunks held).
  await expect.poll(() => underwater.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page); // the chunks evaluated, not only received

  // Watch from before the press whether a placeholder EVER appears in the underwater tile: read after
  // the chart is visible, a count of skeletons is 0 whether or not one was shown first.
  await page.evaluate(() => {
    const w = window as unknown as { __sawPlaceholder: boolean };
    w.__sawPlaceholder = false;
    new MutationObserver(() => {
      if (document.querySelector('section[aria-label="Sotto il massimo (underwater)"] [data-slot="skeleton"]')) w.__sawPlaceholder = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: /^Dettaglio/ }).click();
  await expect(page.getByRole('img', { name: /^Distanza dal massimo/ })).toBeVisible();
  // Drawn in the render that opened the disclosure: no placeholder was ever put in its place.
  expect(await page.evaluate(() => (window as unknown as { __sawPlaceholder: boolean }).__sawPlaceholder)).toBe(false);
});

test('Analisi keeps the Flusso out of its first JavaScript, preloads it while idle and opens «Dettaglio» with no placeholder', async ({ page }) => {
  test.setTimeout(120_000);
  const flussoTile = probeChunks(page, FLUSSO_TILE_SIGNATURE);
  // The scripts the document carried when it was parsed: the page's first JavaScript.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
    });
  });
  await page.goto('/dashboard/analisi', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });

  // Nothing opened yet, and the tile's chunk arrives anyway: the idle preload (`usePreloadWhenIdle`).
  await expect.poll(async () => (await flussoTile.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
  expect((await flussoTile.matching()).filter((url) => initial.includes(url))).toEqual([]);
  // The tile's import asks for more than the chunk that carries its name: the race the Rendimenti test above lost
  // on 2026-12-24, closed here too.
  await expect.poll(() => flussoTile.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page); // the chunks evaluated, not only received

  // Watch from before the press whether the Flusso's fallback EVER appears in «Dettaglio».
  await page.evaluate(() => {
    const w = window as unknown as { __sawPlaceholder: boolean };
    w.__sawPlaceholder = false;
    new MutationObserver(() => {
      if (document.querySelector('[data-dettaglio-flusso] > [data-slot="skeleton"]')) w.__sawPlaceholder = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Dettaglio', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Flusso', exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __sawPlaceholder: boolean }).__sawPlaceholder)).toBe(false);
});

test('Analisi at 1440 downloads the Sankey and draws it in the box its placeholder held', async ({ page }) => {
  // `next dev` compiles the route and the chart on first request: the default 30 s is too tight in a
  // full run on a loaded machine (seen 2026-09-30).
  test.setTimeout(120_000);
  const sankey = probeChunks(page, SANKEY_SIGNATURE);
  await recordLayoutShifts(page);
  // Held back until the placeholder has been measured: from 640px the chunk is requested when
  // FlussoTile's module is evaluated, before the page's reads return and the tile draws.
  const sankeyChunk = await holdChunks(page, SANKEY_SIGNATURE);
  // Not `load`: the held chunk is requested before the load event, which would then never fire.
  await page.goto('/dashboard/analisi', { waitUntil: 'domcontentloaded' });
  // The Flusso is in «Dettaglio» (2026-11-12): opened first, once the page is up.
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Dettaglio', exact: true }).click();

  const flusso = page.getByRole('region', { name: 'Flusso', exact: true });
  const placeholder = flusso.locator('[data-slot="skeleton"]');
  await expect(placeholder).toBeVisible({ timeout: 60_000 });
  const placeholderBox = await placeholder.boundingBox();
  const since = await page.evaluate(() => performance.now());
  sankeyChunk.release();

  const chart = flusso.getByRole('img', { name: /^Flusso del periodo/ });
  await expect(chart).toBeVisible({ timeout: 90_000 });
  expect((await sankey.matching()).length).toBeGreaterThan(0);

  // Two readings of «nothing moved»: the browser's own layout-shift score since the placeholder was
  // measured, and the chart's height against the placeholder's (each seen red alone, 2026-09-30).
  expect(await layoutShiftSince(page, since)).toBe(0);
  const chartBox = await chart.boundingBox();
  expect(Math.abs((chartBox?.height ?? 0) - (placeholderBox?.height ?? -1))).toBeLessThan(1);
});

test('Patrimonio keeps its dialogs out of its first JavaScript, preloads them while idle and opens one asked for early', async ({ page, context }) => {
  test.setTimeout(150_000);
  const assetDialog = probeChunks(page, ASSET_DIALOG_SIGNATURE);
  const transactionDialog = probeChunks(page, TRANSACTION_DIALOG_SIGNATURE);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
    });
  });
  await page.goto('/dashboard/assets', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto del portafoglio' })).toBeVisible({ timeout: 60_000 });

  // Nothing pressed, and both dialogs' code arrives anyway (the idle preload), outside the first JavaScript.
  await expect.poll(async () => (await assetDialog.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await transactionDialog.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
  expect(initial.length).toBeGreaterThan(0);
  expect((await assetDialog.matching()).filter((url) => initial.includes(url))).toEqual([]);
  expect((await transactionDialog.matching()).filter((url) => initial.includes(url))).toEqual([]);

  // A second page, the chunk held back: the button is pressed before the code is there.
  const early = await context.newPage();
  const held = await holdChunks(early, ASSET_DIALOG_SIGNATURE);
  // Not `load`: a held chunk requested before it would keep it from firing.
  await early.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
  await expect(early.getByRole('region', { name: 'Verdetto del portafoglio' })).toBeVisible({ timeout: 60_000 });
  await early.getByRole('button', { name: 'Aggiungi asset' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await expect(early.getByRole('dialog')).toHaveCount(0);
  held.release();

  const dialog = early.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Che cosa vuoi aggiungere?' })).toBeVisible({ timeout: 90_000 });
  await expect(dialog.getByText('Patrimonio · Passo 1 di 2')).toBeVisible();
  await expect(dialog).toHaveCount(1);
  await expect.poll(() => early.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
});

test('Patrimonio keeps one dialog when two are asked for before the code lands, and gives the focus back to the last button', async ({ page }) => {
  test.setTimeout(150_000);
  const held = await holdChunks(page, ASSET_DIALOG_SIGNATURE);
  await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del portafoglio' })).toBeVisible({ timeout: 60_000 });
  const movements = page.getByRole('button', { name: 'Movimenti di Vanguard FTSE All-World' });
  const add = page.getByRole('button', { name: 'Aggiungi asset' });

  // The second press wins: nothing covers the page while the code is on its way.
  await add.click();
  await movements.click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The tab already shown changes nothing: the dialog asked for is still coming.
  await page.getByRole('tab', { name: 'Posizioni' }).click();
  // The focus moves elsewhere before the dialog is there.
  await add.focus();
  held.release();

  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Movimenti' })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await expect(movements).toBeFocused();
});

test('Patrimonio drops a dialog still on its way when the tab is switched', async ({ page }) => {
  test.setTimeout(150_000);
  const chunk = probeChunks(page, ASSET_DIALOG_SIGNATURE);
  const held = await holdChunks(page, ASSET_DIALOG_SIGNATURE);
  await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del portafoglio' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Movimenti di Vanguard FTSE All-World' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await page.getByRole('tab', { name: 'Andamento' }).click();
  held.release();
  // The code has landed and been evaluated: a dialog still asked for would be on screen by now.
  await expect.poll(async () => (await chunk.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
  await expect.poll(() => chunk.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

for (const [button, heading] of [
  ['Registra operazione su', 'Registra operazione'],
  ['Calcola plusvalenze di', 'Quanto costa vendere'],
] as const) {
  test(`Patrimonio gives the focus back to «${button}» when its dialog landed late`, async ({ page }) => {
    test.setTimeout(150_000);
    const held = await holdChunks(page, ASSET_DIALOG_SIGNATURE);
    await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('region', { name: 'Verdetto del portafoglio' })).toBeVisible({ timeout: 60_000 });
    const opener = page.getByRole('button', { name: `${button} Vanguard FTSE All-World` });
    await opener.click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Aggiungi asset' }).focus();
    held.release();
    await expect(page.getByRole('dialog', { name: new RegExp(heading, 'i') })).toBeVisible({ timeout: 90_000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}

for (const [when, pressedAfterConfirm] of [['before', false], ['after', true]] as const) {
test(`Patrimonio drops a dialog asked for ${when} the confirm when an instrument is deleted`, async ({ page }) => {
  test.setTimeout(150_000);
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT }));
  const ref = db.collection('assets').doc('e2e-lazy-ornitorinco');
  const now = new Date();
  // Never bought, so its trash deletes it; removed again in `finally`.
  await ref.set({
    userId: 'test-user-1', ticker: 'ORNL', name: 'Ornitorinco', type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 0, currentPrice: 100, isLiquid: true, autoUpdatePrice: false, createdEmpty: true,
    allocationRole: 'tradable', createdAt: now, updatedAt: now, lastPriceUpdate: now,
  });
  try {
    const chunk = probeChunks(page, ASSET_DIALOG_SIGNATURE);
    const held = await holdChunks(page, ASSET_DIALOG_SIGNATURE);
    await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
    const row = page.getByRole('table').getByRole('row').filter({ hasText: 'Ornitorinco' });
    await expect(row).toBeVisible({ timeout: 60_000 });
    // The DELETE is held so that a press can land between the confirm and its answer.
    let answer = () => {};
    const released = new Promise<void>((resolve) => { answer = resolve; });
    await page.route('**/api/assets/e2e-lazy-ornitorinco', async (route) => { await released; await route.continue(); });
    const edit = row.getByRole('button', { name: 'Modifica Ornitorinco' });
    if (!pressedAfterConfirm) await edit.click();
    await row.getByRole('button', { name: 'Elimina Ornitorinco' }).click();
    await row.getByRole('button', { name: /^Premi di nuovo per eliminare Ornitorinco/ }).click();
    if (pressedAfterConfirm) await edit.click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    answer();
    await expect(row).toHaveCount(0, { timeout: 30_000 });
    held.release();
    await expect.poll(async () => (await chunk.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
    await expect.poll(() => chunk.pending(), { timeout: 30_000 }).toBe(0);
    await afterIdle(page);
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  } finally {
    await ref.delete();
  }
});
}
