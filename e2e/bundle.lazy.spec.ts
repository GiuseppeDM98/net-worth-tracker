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
 * - Cashflow: the movement dialogs are not in the page's first JavaScript but arrive while it is idle; one asked
 *   for before that opens when the code lands, and a later press, a row's detail, a new period, a switch of tab
 *   or a delete drop it; a failed download is asked for again by the next press.
 * - Patrimonio: its dialogs are not in the page's first JavaScript but arrive while it is idle; one asked for
 *   before its chunk has landed opens when it does, once, with the focus inside.
 *
 * - Storico and the Assistente: their dialogs are not in the page's first JavaScript but arrive while it is idle
 *   (Hall of Fame's in bundle.lazy.hof.spec.ts, on its own account).
 *
 * - Storico and FIRE: recharts and the plots are not in the page's first JavaScript (2026-12). They are asked for at
 *   mount, while idle, and the plot lands in the box its tile already holds. A download that failed is said in
 *   that box, and one «Riprova» draws every chart it stopped (seen red without the notice, 2026-12-27).
 *
 * - Impostazioni: the five non-default tabs are not in the page's first JavaScript but arrive while it is idle
 *   once the settings are read.
 *
 * Chunks are recognised by a string their module carries (`chunkProbe.ts`), on `next dev` (an area
 * run) and on the production build (the whole run, since 2026-11-16) alike: these tests prove the
 * laziness of an IMPORT; the sizes are `npm run perf:budget`'s, on the build.
 * Seen red on 2026-09-30 by putting each static import back (doc/guide/storico.md,
 * rendimenti.md and cashflow-analisi.md say how).
 */
import { test, expect } from '@playwright/test';
import { ASSET_DIALOG_SIGNATURE, ASSISTANT_MODALS_SIGNATURE, PDF_EXPORT_DIALOG_SIGNATURE, SNAPSHOT_SEARCH_DIALOG_SIGNATURE, DIVIDENDS_TAB_SIGNATURE, EVOLUZIONE_PLOT_SIGNATURE, EXPENSE_DIALOG_SIGNATURE, FLUSSO_TILE_SIGNATURE, LINK_SERIES_DIALOG_SIGNATURE, MONTE_CARLO_TAB_SIGNATURE, SERIES_DELETE_DIALOG_SIGNATURE, PDF_ENGINE_SIGNATURE, SANKEY_SIGNATURE, SETTINGS_GENERALE_TAB_SIGNATURE, SETTINGS_SPESE_TAB_SIGNATURE, TRANSACTION_DIALOG_SIGNATURE, UNDERWATER_CHART_SIGNATURE, holdChunks, layoutShiftSince, probeChunks, readChunk, recordLayoutShifts } from './chunkProbe';
import { afterIdle, atRest } from './atRest';
import { pointAdminAtEmulator } from './emulator';
import { LIBRARY_SIGNATURES } from '../lib/utils/perfBudget';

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

test('Impostazioni keeps its other tabs out of its first JavaScript and preloads them while idle', async ({ page }) => {
  test.setTimeout(150_000);
  const probes = [SETTINGS_SPESE_TAB_SIGNATURE, SETTINGS_GENERALE_TAB_SIGNATURE].map((signature) => probeChunks(page, signature));
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
    });
  });
  await page.goto('/dashboard/settings', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Target per classe', exact: true })).toBeVisible({ timeout: 60_000 });

  // No tab opened, and both tabs' code arrives anyway (the idle preload), outside the first JavaScript.
  for (const probe of probes) await expect.poll(async () => (await probe.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
  expect(initial.length).toBeGreaterThan(0);
  for (const probe of probes) expect((await probe.matching()).filter((url) => initial.includes(url))).toEqual([]);
});

for (const { area, path, signature, ready, open, title } of [
  {
    area: 'Storico',
    path: '/dashboard/history',
    signature: SNAPSHOT_SEARCH_DIALOG_SIGNATURE,
    ready: 'Verdetto sullo storico',
    open: async (page: import('@playwright/test').Page) => page.getByRole('button', { name: /aggiungi una nota$/ }).filter({ visible: true }).first().click(),
    title: 'Annota un mese',
  },
  {
    // Waited: the conversations are read once the header drops «Caricamento…»; the composer needs an API key, the preload does not.
    area: 'The Assistente',
    path: '/dashboard/assistant',
    signature: ASSISTANT_MODALS_SIGNATURE,
    ready: null,
    open: async (page: import('@playwright/test').Page) => {
      await page.getByRole('button', { name: "Altre azioni dell'assistente" }).filter({ visible: true }).click();
      await page.getByRole('menuitem', { name: /^Conversazioni/ }).click();
    },
    title: 'Riprendi una conversazione',
  },
]) {
  test(`${area} keeps its dialogs out of its first JavaScript and preloads them while idle`, async ({ page }) => {
    test.setTimeout(150_000);
    const chunk = probeChunks(page, signature);
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
      });
    });
    await page.goto(path, { waitUntil: 'load' });
    if (ready) await expect(page.getByRole('region', { name: ready })).toBeVisible({ timeout: 60_000 });
    else {
      await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText('Caricamento…')).toHaveCount(0, { timeout: 60_000 });
    }

    // Nothing pressed, and the code arrives anyway (the idle preload), outside the first JavaScript.
    await expect.poll(async () => (await chunk.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
    const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
    expect(initial.length).toBeGreaterThan(0);
    expect((await chunk.matching()).filter((url) => initial.includes(url))).toEqual([]);

    await open(page);
    await expect(page.getByRole('dialog', { name: title })).toBeVisible({ timeout: 60_000 });
  });
}

// The library is known by the string every chart of its writes, the one `perf:budget` counts its copies by.
for (const { area, path, verdict, tile } of [
  { area: 'Storico', path: '/dashboard/history', verdict: 'Verdetto sullo storico', tile: 'Evoluzione del patrimonio' },
  { area: 'FIRE', path: '/dashboard/fire-simulations', verdict: 'Verdetto sul FIRE', tile: 'Traguardo FIRE' },
]) {
  test(`${area} keeps recharts out of its first JavaScript, and its chart lands in the box the tile held`, async ({ page }) => {
    test.setTimeout(150_000);
    await recordLayoutShifts(page);
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
      });
    });
    const held = await holdChunks(page, LIBRARY_SIGNATURES.recharts);
    // Not `load`: the held chunk may be requested before it, and it would then never fire.
    await page.goto(path, { waitUntil: 'domcontentloaded' });

    // Read first: with recharts back in the first JavaScript, the held chunk would keep the page from ever drawing.
    const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
    expect(initial.length).toBeGreaterThan(0);
    const bodies = await Promise.all(initial.map(async (url) => (await page.request.get(url)).text()));
    expect(initial.filter((_, i) => bodies[i].includes(LIBRARY_SIGNATURES.recharts))).toEqual([]);

    // The figures are there without the chart, over an empty box.
    await expect(page.getByRole('region', { name: verdict })).toBeVisible({ timeout: 60_000 });
    const region = page.getByRole('region', { name: tile, exact: true });
    await expect(region.getByText(/\d[\s\u00a0]*€/).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    await expect(region.locator('svg.recharts-surface')).toHaveCount(0);
    const box = region.locator('div.absolute.inset-0');
    await atRest(page);
    const before = await box.boundingBox();
    expect(before!.height).toBeGreaterThan(100);
    const since = await page.evaluate(() => performance.now());
    held.release();

    await expect(box.locator('svg.recharts-surface').first()).toBeVisible({ timeout: 90_000 });
    await atRest(page);
    expect(await layoutShiftSince(page, since)).toBe(0);
    expect(await box.boundingBox()).toEqual(before);
  });
}

test('Storico keeps the last dialog asked for before the code lands', async ({ page }) => {
  test.setTimeout(150_000);
  const held = await holdChunks(page, SNAPSHOT_SEARCH_DIALOG_SIGNATURE);
  // Not `load`: a held chunk requested before it would keep it from firing.
  await page.goto('/dashboard/history', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto sullo storico' })).toBeVisible({ timeout: 60_000 });
  const note = page.getByRole('button', { name: /aggiungi una nota$/ }).filter({ visible: true }).first();
  await page.getByRole('button', { name: 'Aggiungi uno snapshot passato' }).filter({ visible: true }).first().click();
  await note.click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Esporta CSV' }).filter({ visible: true }).first().focus();
  held.release();
  await expect(page.getByRole('dialog', { name: 'Annota un mese' })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(note).toBeFocused();
});

// «Esporta PDF» holds its dialog's state inside its button: the two directions of «the latest press wins» are its own.
for (const [first, then, title] of [
  ['Esporta PDF', 'Aggiungi uno snapshot passato', 'Crea uno snapshot a mano'],
  ['Aggiungi uno snapshot passato', 'Esporta PDF', 'Esporta un report'],
] as const) {
  test(`Storico drops «${first}» for «${then}» while the code is on its way`, async ({ page }) => {
    test.setTimeout(150_000);
    const chunks = [PDF_EXPORT_DIALOG_SIGNATURE, SNAPSHOT_SEARCH_DIALOG_SIGNATURE].map((signature) => probeChunks(page, signature));
    const held = await holdChunks(page, [PDF_EXPORT_DIALOG_SIGNATURE, SNAPSHOT_SEARCH_DIALOG_SIGNATURE]);
    await page.goto('/dashboard/history', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('region', { name: 'Verdetto sullo storico' })).toBeVisible({ timeout: 60_000 });
    const button = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
    await button(first).click();
    await button(then).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(1);
    // The focus leaves the pressed button: only the dialog's own «give it back» can return it there.
    await button('Esporta CSV').focus();
    held.release();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible({ timeout: 90_000 });
    // Both codes have landed and been evaluated: the dropped dialog would be on screen by now.
    for (const chunk of chunks) await settleDialogChunk(page, chunk);
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(button(then)).toBeFocused();
  });
}

test('Cashflow asks for a tab\'s code again at the next press when its download failed', async ({ page }) => {
  test.setTimeout(150_000);
  let failing = true;
  let refused = 0;
  const chunks = probeChunks(page, DIVIDENDS_TAB_SIGNATURE);
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
    const chunk = await readChunk(route);
    if (!chunk) return;
    const { response, body } = chunk;
    if (failing && body.includes(DIVIDENDS_TAB_SIGNATURE)) {
      refused++;
      await route.abort();
    } else await route.fulfill({ response, body });
  });
  await page.goto('/dashboard/cashflow?tab=dividends', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(0);
  // The idle preload starts only once Tracciamento has its rows (its panel stays in the DOM, hidden): wait for
  // them, for the idle callback and for the runtime's own retry, so that only the press can fetch the code.
  await expect(page.locator('#cashflow-tab-panel-tracking section[aria-label="Cashflow del periodo"]')).toBeAttached({ timeout: 60_000 });
  await afterIdle(page);
  await expect.poll(() => chunks.pending(), { timeout: 30_000 }).toBe(0);
  await page.waitForTimeout(2_000);
  const tiles = page.getByRole('tabpanel', { name: 'Dividendi' }).locator('section[aria-label]');
  await expect(tiles).toHaveCount(0);
  await expect(page.getByRole('tabpanel', { name: 'Dividendi' }).getByText('Questa parte della pagina non si è scaricata.')).toBeVisible();
  failing = false;
  await page.getByRole('tab', { name: 'Dividendi' }).filter({ visible: true }).click();
  await expect(tiles.first()).toBeVisible({ timeout: 60_000 });
});

test('Storico says a chart did not download, and one press draws every chart', async ({ page }) => {
  test.setTimeout(150_000);
  let failing = true;
  let refused = 0;
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
    const chunk = await readChunk(route);
    if (!chunk) return;
    const { response, body } = chunk;
    if (failing && body.includes(EVOLUZIONE_PLOT_SIGNATURE)) {
      refused++;
      await route.abort();
    } else await route.fulfill({ response, body });
  });
  await page.goto('/dashboard/history', { waitUntil: 'domcontentloaded' });
  const evoluzione = page.locator('section[aria-label="Evoluzione del patrimonio"]');
  await expect(evoluzione.getByText('Il grafico non si è scaricato.')).toBeVisible({ timeout: 90_000 });
  expect(refused).toBeGreaterThan(0);
  const notices = page.getByText('Il grafico non si è scaricato.');
  // They share one download: Composizione, on the same first screen, failed with it.
  await expect(notices).toHaveCount(2);

  // Still offline: the notice stays, and the button is the same one, with the focus.
  const retry = evoluzione.getByRole('button', { name: 'Riprova' });
  const before = refused;
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => refused, { timeout: 60_000 }).toBeGreaterThan(before);
  await expect(retry).toBeFocused({ timeout: 30_000 });

  failing = false;
  await page.keyboard.press('Enter');
  await expect(evoluzione.locator('.recharts-area-curve').first()).toBeVisible({ timeout: 60_000 });
  await expect(notices).toHaveCount(0);
  // The keyboard goes on from the chart, not from the top of the page.
  expect(await evoluzione.evaluate((tile) => tile.contains(document.activeElement))).toBe(true);
});

test('FIRE says a whole tab did not download, and «Riprova» opens it', async ({ page }) => {
  test.setTimeout(150_000);
  let failing = true;
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
    const chunk = await readChunk(route);
    if (!chunk) return;
    const { response, body } = chunk;
    if (failing && body.includes(MONTE_CARLO_TAB_SIGNATURE)) await route.abort();
    else await route.fulfill({ response, body });
  });
  await page.goto('/dashboard/fire-simulations', { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Monte Carlo' }).filter({ visible: true }).click({ timeout: 60_000 });
  const panel = page.getByRole('tabpanel', { name: 'Monte Carlo' });
  const notice = panel.getByText('Questa parte della pagina non si è scaricata.');
  await expect(notice).toBeVisible({ timeout: 90_000 });

  failing = false;
  await panel.getByRole('button', { name: 'Riprova' }).focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('section[aria-label]').first()).toBeVisible({ timeout: 60_000 });
  await expect(notice).toHaveCount(0);
  expect(await panel.evaluate((node) => node.contains(document.activeElement))).toBe(true);
});

/** A movement of the current month on the base account, removed by `finally`. */
async function plantExpense(id: string, fields: Record<string, unknown> = {}) {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT }));
  const ref = db.collection('expenses').doc(id);
  const now = new Date();
  await ref.set({
    userId: 'test-user-1', type: 'fixed', categoryId: 'seed-cat-home', categoryName: 'Casa', amount: -50, currency: 'EUR',
    notes: 'Ornitorinco', date: new Date(now.getFullYear(), now.getMonth(), Math.min(5, now.getDate()), 12),
    createdAt: now, updatedAt: now, ...fields,
  });
  return ref;
}

/** Tracciamento up, with its dialog chunk held back before the first navigation. */
async function openCashflowHeld(page: import('@playwright/test').Page) {
  const held = await holdChunks(page, EXPENSE_DIALOG_SIGNATURE);
  // Not `load`: a held chunk requested before it would keep it from firing.
  await page.goto('/dashboard/cashflow', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  return held;
}

/** The code has landed and been evaluated: a dialog still asked for would be on screen by now. */
async function settleDialogChunk(page: import('@playwright/test').Page, chunk: ReturnType<typeof probeChunks>) {
  await expect.poll(async () => (await chunk.matching()).length, { timeout: 90_000 }).toBeGreaterThan(0);
  await expect.poll(() => chunk.pending(), { timeout: 30_000 }).toBe(0);
  await afterIdle(page);
}

test('Cashflow keeps the movement dialogs out of its first JavaScript, preloads them while idle and opens one asked for early', async ({ page, context }) => {
  test.setTimeout(150_000);
  const probes = [EXPENSE_DIALOG_SIGNATURE, SERIES_DELETE_DIALOG_SIGNATURE, LINK_SERIES_DIALOG_SIGNATURE].map((signature) => probeChunks(page, signature));
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __initialScripts: string[] }).__initialScripts = [...document.scripts].map((script) => script.src).filter(Boolean);
    });
  });
  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  // Nothing pressed, and the three dialogs' code arrives anyway, outside the first JavaScript.
  for (const probe of probes) await expect.poll(async () => (await probe.matching()).length, { timeout: 60_000 }).toBeGreaterThan(0);
  const initial = await page.evaluate(() => (window as unknown as { __initialScripts: string[] }).__initialScripts ?? []);
  expect(initial.length).toBeGreaterThan(0);
  for (const probe of probes) expect((await probe.matching()).filter((url) => initial.includes(url))).toEqual([]);

  const early = await context.newPage();
  const held = await openCashflowHeld(early);
  await early.getByRole('button', { name: 'Nuova Spesa' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await expect(early.getByRole('dialog')).toHaveCount(0);
  held.release();
  await expect(early.getByRole('dialog').getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toBeVisible({ timeout: 90_000 });
  await expect(early.getByRole('dialog')).toHaveCount(1);
  await expect.poll(() => early.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
});

test('Cashflow keeps the last dialog asked for before the code lands', async ({ page }) => {
  test.setTimeout(150_000);
  // A series row: its question and the form are two dialogs, so without the drop both would open.
  const ref = await plantExpense('e2e-lazy-ultimo', { isRecurring: true, recurringParentId: 'e2e-lazy-ultimo-parent', recurringDay: 5, recurringFrequency: 'monthly' });
  try {
    const held = await openCashflowHeld(page);
    await page.locator('[data-expense-id="e2e-lazy-ultimo"]').filter({ visible: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Elimina Ornitorinco o la sua serie' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nuova Spesa' }).click();
    held.release();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toBeVisible({ timeout: 90_000 });
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nuova Spesa' })).toBeFocused();
  } finally {
    await ref.delete();
  }
});

test('Cashflow drops a dialog still on its way when the tab is switched', async ({ page }) => {
  test.setTimeout(150_000);
  const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
  const held = await openCashflowHeld(page);
  await page.getByRole('button', { name: 'Nuova Spesa' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  await page.getByRole('tab', { name: 'Budget' }).click();
  held.release();
  await settleDialogChunk(page, chunk);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Tracciamento' }).click();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

/** The table view of Movimenti, the desktop's second list. */
const openTable = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Tabella', exact: true }).or(page.getByRole('radio', { name: 'Tabella' })).or(page.getByRole('tab', { name: 'Tabella' })).first().click();

/** The delete's write (a transaction, `documents:commit`) held until `finish`, so a press can land between the confirm and its end. */
async function holdWrites(page: import('@playwright/test').Page) {
  let finish = () => {};
  let held = 0;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  await page.route(/google\.firestore\.v1\.Firestore\/(Write|Commit)|documents:commit/, async (route) => { held++; await finished; await route.continue(); });
  // `held()` proves the write really is waiting: a glob that matched nothing would leave the test green.
  return { finish: () => finish(), held: () => held };
}

test('Cashflow drops an edit waiting when its row\'s delete is confirmed', async ({ page }) => {
  test.setTimeout(150_000);
  const ref = await plantExpense('e2e-lazy-elimina');
  try {
    const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
    const held = await openCashflowHeld(page);
    await openTable(page);
    const table = page.getByRole('table');
    const edit = table.getByRole('button', { name: 'Modifica Ornitorinco', exact: true });
    const writes = await holdWrites(page);
    await edit.click();
    await table.getByRole('button', { name: 'Elimina Ornitorinco', exact: true }).click();
    await table.getByRole('button', { name: 'Premi di nuovo per eliminare Ornitorinco' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    // The code lands while the delete is still on its way: only the drop at the confirm can hold the form back.
    await expect.poll(() => writes.held()).toBeGreaterThan(0);
    held.release();
    await settleDialogChunk(page, chunk);
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    writes.finish();
    await expect(edit).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await ref.delete();
  }
});

test('Cashflow drops an edit asked for while its row is being deleted', async ({ page }) => {
  test.setTimeout(150_000);
  const ref = await plantExpense('e2e-lazy-elimina-dopo');
  try {
    const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
    const held = await openCashflowHeld(page);
    const row = page.locator('[data-expense-id="e2e-lazy-elimina-dopo"]').filter({ visible: true });
    const writes = await holdWrites(page);
    await row.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Elimina Ornitorinco' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Premi di nuovo per eliminare Ornitorinco' }).click();
    // The row is still listed while the write is on its way: opened again, «Modifica» asks for the form.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => writes.held()).toBeGreaterThan(0);
    await row.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Modifica Ornitorinco' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    writes.finish();
    await expect(row).toHaveCount(0, { timeout: 30_000 });
    held.release();
    await settleDialogChunk(page, chunk);
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  } finally {
    await ref.delete();
  }
});

test('Cashflow drops the waiting form when a row\'s detail is opened', async ({ page }) => {
  test.setTimeout(150_000);
  const ref = await plantExpense('e2e-lazy-dettaglio');
  try {
    const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
    const held = await openCashflowHeld(page);
    const row = page.locator('[data-expense-id="e2e-lazy-dettaglio"]').filter({ visible: true });
    await row.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Modifica Ornitorinco' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    await row.click();
    held.release();
    await settleDialogChunk(page, chunk);
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Modifica Ornitorinco' })).toBeVisible();
  } finally {
    await ref.delete();
  }
});

test('Cashflow asks for a dialog\'s code again when its download failed', async ({ page }) => {
  test.setTimeout(150_000);
  let failing = true;
  let refused = 0;
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
    const chunk = await readChunk(route);
    if (!chunk) return;
    const { response, body } = chunk;
    if (failing && body.includes(EXPENSE_DIALOG_SIGNATURE)) {
      refused++;
      await route.abort();
    } else await route.fulfill({ response, body });
  });
  await page.goto('/dashboard/cashflow', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
  // The idle preload fails first, so the first press is the one that mounts the dialog, and fails too.
  await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(2_000);
  const beforePress = refused;
  await page.getByRole('button', { name: 'Nuova Spesa' }).click();
  await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(beforePress);
  // Past the runtime's own retry: what follows can only come from the second press.
  await page.waitForTimeout(2_000);
  // Named, not counted: `next dev` draws its own error overlay as a dialog.
  await expect(page.getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toHaveCount(0);
  failing = false;
  await page.getByRole('button', { name: 'Nuova Spesa' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toBeVisible({ timeout: 60_000 });
});

test('Cashflow\'s table forgets a series question whose list emptied before the code landed', async ({ page }) => {
  test.setTimeout(150_000);
  const ref = await plantExpense('e2e-lazy-vuota', { isRecurring: true, recurringParentId: 'e2e-lazy-vuota-parent', recurringDay: 5, recurringFrequency: 'monthly' });
  try {
    const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
    const held = await openCashflowHeld(page);
    await openTable(page);
    await page.getByRole('table').getByRole('button', { name: 'Elimina Ornitorinco o la sua serie' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    const search = page.getByRole('textbox', { name: 'Cerca nelle note, categoria, sottocategoria o importo' });
    await search.fill('zzzz');
    await expect(page.getByRole('table')).toHaveCount(0);
    held.release();
    await settleDialogChunk(page, chunk);
    await search.fill('');
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  } finally {
    await ref.delete();
  }
});

test('Cashflow\'s table drops its series question when another dialog is asked for', async ({ page }) => {
  test.setTimeout(150_000);
  const ref = await plantExpense('e2e-lazy-serie', { isRecurring: true, recurringParentId: 'e2e-lazy-serie-parent', recurringDay: 5, recurringFrequency: 'monthly' });
  try {
    const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
    const held = await openCashflowHeld(page);
    await openTable(page);
    await page.getByRole('table').getByRole('button', { name: 'Elimina Ornitorinco o la sua serie' }).click();
    await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Nuova Spesa' }).click();
    held.release();
    await settleDialogChunk(page, chunk);
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Che cosa vuoi registrare?' })).toBeVisible();
  } finally {
    await ref.delete();
  }
});

test('Cashflow drops a form still on its way when the period moves', async ({ page }) => {
  test.setTimeout(150_000);
  const chunk = probeChunks(page, EXPENSE_DIALOG_SIGNATURE);
  const held = await openCashflowHeld(page);
  await page.getByRole('button', { name: 'Nuova Spesa' }).click();
  await expect.poll(() => held.held(), { timeout: 90_000 }).toBeGreaterThan(0);
  const picker = page.getByRole('combobox', { name: /^Periodo selezionato:/ }).filter({ visible: true }).first();
  await picker.click();
  await page.getByRole('button', { name: "Quest'anno" }).click();
  held.release();
  await settleDialogChunk(page, chunk);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

for (const [opener, heading] of [
  ['the table\'s trash', 'Elimina una voce o la serie'],
  ['«Collega la serie a un conto…»', 'Collega la serie a un conto'],
] as const) {
  test(`Cashflow asks for the code again from ${opener} when its download failed`, async ({ page }) => {
    test.setTimeout(150_000);
    const ref = await plantExpense('e2e-lazy-retry', { isRecurring: true, recurringParentId: 'e2e-lazy-retry-parent', recurringDay: 5, recurringFrequency: 'monthly' });
    try {
      let failing = true;
      let refused = 0;
      await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
        const chunk = await readChunk(route);
        if (!chunk) return;
        const { response, body } = chunk;
        if (failing && body.includes(EXPENSE_DIALOG_SIGNATURE)) {
          refused++;
          await route.abort();
        } else await route.fulfill({ response, body });
      });
      await page.goto('/dashboard/cashflow', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 60_000 });
      await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(0);
      await page.waitForTimeout(2_000);
      const press = async () => {
        if (heading === 'Elimina una voce o la serie') {
          await page.getByRole('table').getByRole('button', { name: 'Elimina Ornitorinco o la sua serie' }).click();
        } else {
          await page.locator('[data-expense-id="e2e-lazy-retry"]').filter({ visible: true }).click();
          await page.getByRole('dialog').getByRole('button', { name: 'Collega la serie a un conto…' }).click();
        }
      };
      if (heading === 'Elimina una voce o la serie') await openTable(page);
      const beforePress = refused;
      await press();
      await expect.poll(() => refused, { timeout: 90_000 }).toBeGreaterThan(beforePress);
      await page.waitForTimeout(2_000);
      await expect(page.getByRole('heading', { name: heading })).toHaveCount(0);
      failing = false;
      await press();
      await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 60_000 });
    } finally {
      await ref.delete();
    }
  });
}
