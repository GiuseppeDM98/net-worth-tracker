/**
 * Analisi at 1440 while its reads are on their way: the first screen comes from the summary the server keeps
 * (`GET /api/analisi/summary`), nothing of it changes when the rows land, and a choice made meanwhile is kept
 * (2026-12-29).
 *
 * WHY A BROWSER: the stage, the route and the real rows together. The figures are `scripts/seedAnalisiE2E.mts`'s;
 * the stored summary is dropped before each test, so the server recomputes on the rows the page reads.
 *
 * Seen red with `useAnalisiSummary(ownerId, false)` (the held page shows its skeleton only), with the URL's focus out of
 * `opensOnDefault` (the bookmarked Scheda shows the summary), without the replay of a category pressed early and, the last
 * ones, with the guard out of `readList` or its `readInParts` ignored, and without `loadFailed` in the restore of the
 * URL's focus. That a read paused by the network keeps the page waiting is held by `__tests__/analisiPage.test.tsx`.
 */
import { test, expect, type Page } from '@playwright/test';
import { atRest } from './atRest';
import { ANALISI_SUMMARY_ROUTE, classificaOf, dropAnalisiSummary, expectHeldFirstScreen, holdReads, verdictOf, waitOf } from './analisiSummary';
import { persistedQueryKeys, readPersistedRecord } from './freshnessProbe';

const CURRENT_YEAR = new Date().getFullYear();
const HEADLINE = `Nel ${CURRENT_YEAR} spendi meno dell'anno scorso.`;
const headlineOf = (page: Page) => verdictOf(page).getByRole('heading', { level: 2 });
const axis = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true });
const schedaOf = (page: Page) => page.getByRole('region', { name: /^Scheda di / });
/** A tile only the page's own rows can draw. */
const periodoOf = (page: Page) => page.getByRole('region', { name: 'Periodo', exact: true });

test.setTimeout(120_000);
test.beforeEach(() => dropAnalisiSummary());

test('the held page shows the server’s figures, and the rows change none of them', async ({ page }) => {
  const release = await holdReads(page);
  await page.addInitScript(() => {
    const shifts: number[] = [];
    Object.assign(window, { __shifts: shifts });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => shifts.push((entry as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
  });
  const shifted = () => page.evaluate(() => (window as unknown as { __shifts: number[] }).__shifts.reduce((sum, value) => sum + value, 0));
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  await expect(headlineOf(page)).toHaveText(HEADLINE);
  await expect(verdictOf(page)).toContainText(/hai speso 780[\s ]*€/);
  const classifica = classificaOf(page);
  await expect(classifica.getByRole('list', { name: 'Spese per tipo' }).getByRole('listitem')).not.toHaveCount(0);
  await atRest(classifica);
  await expect(periodoOf(page)).toHaveCount(0);

  const read = async () => ({ verdict: await verdictOf(page).innerText(), classifica: await classifica.innerText() });
  const held = await read();
  const box = (await classifica.boundingBox())!;
  const shiftedWhileHeld = await shifted();
  // A mark on the node itself: a tile drawn anew would lose it, with the view the reader had picked on it.
  await classifica.evaluate((node) => node.setAttribute('data-held', ''));

  await release();
  await expect(periodoOf(page)).toBeVisible({ timeout: 60_000 });
  await expect(waitOf(page)).toHaveCount(0);
  await atRest(page.locator('main'));
  expect(await read()).toEqual(held);
  await expect(page.locator('section[data-held]')).toHaveCount(1);
  const settled = (await classifica.boundingBox())!;
  expect([settled.x, settled.y, settled.width]).toEqual([box.x, box.y, box.width]);
  // The placeholders are replaced, never slid across the page as its tiles.
  expect((await shifted()) - shiftedWhileHeld).toBeLessThan(0.01);
});

test('another period waits for the rows, the picker stays, and the choice is kept when they land', async ({ page }) => {
  const release = await holdReads(page);
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  await axis(page, 'Storico').click();
  await expect(headlineOf(page)).toHaveCount(0);
  await expect(classificaOf(page)).toHaveCount(0);
  await expect(waitOf(page)).toHaveCount(1);

  // The keyboard goes on from where the click left it.
  await expect(axis(page, 'Storico')).toBeFocused();
  await axis(page, 'Anno corrente').click();
  await expect(headlineOf(page)).toHaveText(HEADLINE);
  await axis(page, 'Storico').click();

  await release();
  await expect(periodoOf(page)).toContainText('Storico completo', { ignoreCase: true, timeout: 60_000 });
  await expect(axis(page, 'Storico')).toBeChecked();
});

test('a category pressed before the rows are in opens its Scheda when they land', async ({ page }) => {
  const release = await holdReads(page);
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  await classificaOf(page).getByRole('button', { name: /^Casa, / }).click();
  await expect(headlineOf(page)).toHaveCount(0);
  await expect(schedaOf(page)).toHaveCount(0);

  await release();
  await expect(schedaOf(page)).toBeVisible({ timeout: 60_000 });
  await expect(schedaOf(page)).toContainText('Casa');
  await expect(schedaOf(page)).toBeInViewport();
  await expect(headlineOf(page)).toHaveText(HEADLINE);
});

test('a bookmarked Scheda never shows the summary', async ({ page }) => {
  const release = await holdReads(page);
  const answered = page.waitForResponse((response) => response.url().includes(ANALISI_SUMMARY_ROUTE) && response.ok());
  await page.goto('/dashboard/analisi?focusType=variable&focusCat=e2e-cat-alimentari');
  await (await answered).finished();
  // The skeleton is here on purpose.
  await atRest(page.locator('main'), { skeletons: false });
  await expect(waitOf(page)).toHaveCount(1);
  await expect(headlineOf(page)).toHaveCount(0);
  await release();
  await expect(schedaOf(page)).toContainText('Alimentari', { timeout: 60_000 });
});

/** The browser has kept these reads of the page: a later visit finds them, whatever the network does. */
async function untilKept(page: Page, prefixes: string[]): Promise<void> {
  await expect
    .poll(async () => {
      const kept = persistedQueryKeys(await readPersistedRecord(page)).map(([prefix]) => prefix);
      return prefixes.filter((prefix) => !kept.includes(prefix));
    }, { timeout: 15_000 })
    .toEqual([]);
}

test('a second visit opens on the browser’s own copy and does not ask the server', async ({ page }) => {
  await page.goto('/dashboard/analisi');
  await expect(periodoOf(page)).toBeVisible({ timeout: 60_000 });
  await untilKept(page, ['expenses', 'settings', 'expense-categories']);
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(ANALISI_SUMMARY_ROUTE)) asked.push(request.url());
  });
  await page.reload();
  // The positive anchor: the whole page is there, so whatever it meant to ask it has asked.
  await expect(periodoOf(page)).toBeVisible({ timeout: 60_000 });
  await atRest(page.locator('main'));
  expect(asked).toEqual([]);
});

// After ten seconds without the server the SDK answers from the browser's own copy, here empty.
test('rows that never arrive are said as not read, never as nothing recorded', async ({ page }) => {
  const release = await holdReads(page);
  let sawNothingRecorded = false;
  await page.exposeFunction('__sawNothingRecorded', () => {
    sawNothingRecorded = true;
  });
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('Nessun dato disponibile')) (window as unknown as { __sawNothingRecorded(): void }).__sawNothingRecorded();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  await expect(page.getByText('I movimenti non sono stati letti', { exact: false })).toBeVisible({ timeout: 60_000 });
  expect(sawNothingRecorded).toBe(false);

  // Pressed with no network, «Riprova» waits: never «Nessun dato disponibile», which the notice had just denied.
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Riprova', exact: true }).click();
  await expect(page.getByText('I movimenti non sono stati letti', { exact: false })).toHaveCount(0);
  await expect(waitOf(page)).toHaveCount(1);
  expect(sawNothingRecorded).toBe(false);

  // The connection is back, and the read with it.
  await release();
  await page.context().setOffline(false);
  await expect(periodoOf(page)).toBeVisible({ timeout: 60_000 });
  await expect(headlineOf(page)).toHaveText(HEADLINE);
});

test('a bookmarked Scheda survives a failed read', async ({ page }) => {
  const release = await holdReads(page);
  await page.goto('/dashboard/analisi?focusType=variable&focusCat=e2e-cat-alimentari');
  await expect(page.getByText('I movimenti non sono stati letti', { exact: false })).toBeVisible({ timeout: 60_000 });
  await release();
  await page.getByRole('button', { name: 'Riprova', exact: true }).click();
  await expect(schedaOf(page)).toContainText('Alimentari', { timeout: 60_000 });
  await expect(schedaOf(page)).toBeInViewport();
});

// Cashflow reads a window: after it the browser holds a part of the rows, and nothing says so.
test('a part of the rows, kept from Cashflow, is never compared as if it were all of them', async ({ page }) => {
  await page.goto('/dashboard/cashflow');
  await expect(verdictOf(page)).toBeVisible({ timeout: 60_000 });
  // The other reads of Analisi are kept: its rows alone will be missing.
  await untilKept(page, ['settings', 'expense-categories']);
  await holdReads(page);
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  await expect(headlineOf(page)).toHaveText(HEADLINE);
  await expect(page.getByText('I movimenti non sono stati letti', { exact: false })).toBeVisible({ timeout: 60_000 });
  await expect(periodoOf(page)).toHaveCount(0);
});
