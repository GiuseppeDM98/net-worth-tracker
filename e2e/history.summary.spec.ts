/**
 * Storico at 1440 while its reads are on their way: the first screen comes from the summary the server keeps
 * (`GET /api/history/summary`), and nothing of it changes when the reads land (2026-12-29).
 *
 * WHY A BROWSER: the stage, the route and the real rows together — the server's figures equal to the page's,
 * the tile that does not move, a note that reaches the summary through the app's own save. Base account; the
 * stored summary is dropped before each test, so the server recomputes on the rows the page reads.
 *
 * Seen red with `useStoricoSummary(ownerId, false)` (the held page shows its skeleton only), with the summary stage on
 * a tree of its own, without the key of its index and, the note, with the invalidation taken out of
 * `updateSnapshotNote`.
 */
import { test, expect, type Page } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { atRest } from './atRest';
import { PROJECT_ID, pointAdminAtEmulator } from './emulator';
import { persistedQueryKeys, readPersistedRecord } from './freshnessProbe';
import { dropStoricoSummary, holdReads, SUMMARY_ROUTE } from './storicoSummary';

pointAdminAtEmulator();
const UID = 'test-user-1';
const db = () => getFirestore(getApps()[0] ?? initializeApp({ projectId: PROJECT_ID }));

const verdictOf = (page: Page) => page.getByRole('region', { name: 'Verdetto sullo storico' });
const evoluzioneOf = (page: Page) => page.getByRole('region', { name: 'Evoluzione del patrimonio' });
const waitOf = (page: Page) => page.locator('main').getByRole('status', { name: 'Caricamento' });
const noteButtonOf = (page: Page) => evoluzioneOf(page).getByRole('button', { name: /not[ae] tu[ae] · / });
/** The one sentence that changes when the reads land. */
const NOTE_WAITS = 'potrai aggiungerne una a dati caricati';

test.setTimeout(120_000);
test.beforeEach(() => dropStoricoSummary(UID));

test('the held page shows the server’s figures, and the reads change none of them', async ({ page }) => {
  const release = await holdReads(page);
  await page.addInitScript(() => {
    const shifts: number[] = [];
    Object.assign(window, { __shifts: shifts });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => shifts.push((entry as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
  });
  const shifted = () => page.evaluate(() => (window as unknown as { __shifts: number[] }).__shifts.reduce((sum, value) => sum + value, 0));
  await page.goto('/dashboard/history');
  await expect(verdictOf(page)).toBeVisible({ timeout: 60_000 });
  // The reads have not answered: the rest of the page is still due, and the note says why it is off.
  await expect(waitOf(page)).toHaveCount(1);
  await expect(noteButtonOf(page)).toBeDisabled();
  await expect(noteButtonOf(page)).toContainText(NOTE_WAITS);
  const evoluzione = evoluzioneOf(page);
  await expect(evoluzione.locator('.recharts-area-curve').first()).toBeVisible({ timeout: 60_000 });
  await atRest(evoluzione);
  await expect(evoluzione).toContainText(/\d[\s ]*€/);

  const read = async () => ({ verdict: await verdictOf(page).innerText(), evoluzione: (await evoluzione.innerText()).replace(NOTE_WAITS, 'aggiungi una nota'), header: await page.locator('main h1').filter({ visible: true }).first().locator('..').innerText() });
  const held = await read();
  const box = await evoluzione.boundingBox();
  const shiftedWhileHeld = await shifted();
  // A mark on the node itself: a tile drawn anew would lose it, and count its figure up a second time.
  await evoluzione.evaluate((node) => node.setAttribute('data-held', ''));

  await release();
  await expect(waitOf(page)).toHaveCount(0, { timeout: 60_000 });
  await expect(noteButtonOf(page)).toBeEnabled();
  await atRest(page.locator('main'));
  expect(await read()).toEqual(held);
  await expect(page.locator('section[data-held]')).toHaveCount(1);
  const settled = await evoluzione.boundingBox();
  expect([settled!.x, settled!.y, settled!.width]).toEqual([box!.x, box!.y, box!.width]);
  // The placeholders are replaced, never slid across the page as its tiles (0,2 without the key of their index).
  expect((await shifted()) - shiftedWhileHeld).toBeLessThan(0.01);
});

test('a second visit opens on the browser’s own copy and does not ask the server', async ({ page }) => {
  await page.goto('/dashboard/history');
  await expect(noteButtonOf(page)).toBeEnabled({ timeout: 60_000 });
  const six = ['snapshots', 'assets', 'settings', 'expenses', 'asset-transactions', 'pension-contributions'];
  await expect
    .poll(async () => {
      const kept = persistedQueryKeys(await readPersistedRecord(page)).map(([prefix]) => prefix);
      return six.filter((prefix) => !kept.includes(prefix));
    }, { timeout: 15_000 })
    .toEqual([]);

  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(SUMMARY_ROUTE)) asked.push(request.url());
  });
  await page.reload();
  // The positive anchor: the whole page is there, so whatever it meant to ask it has asked.
  await expect(noteButtonOf(page)).toBeEnabled({ timeout: 60_000 });
  await atRest(page.locator('main'));
  expect(asked).toEqual([]);
});

test('a note saved in the page is in the server’s first screen at the next cold visit', async ({ page, browser }) => {
  const snapshots = await db().collection('monthly-snapshots').where('userId', '==', UID).get();
  const latest = snapshots.docs.sort((a, b) => b.data().year * 12 + b.data().month - (a.data().year * 12 + a.data().month))[0];
  try {
    await page.goto('/dashboard/history');
    await expect(evoluzioneOf(page)).toBeVisible({ timeout: 60_000 });
    await expect(noteButtonOf(page)).toBeEnabled({ timeout: 60_000 });
    // A fresh summary without the note is on the server: only an invalidation can replace it today.
    const summary = () => db().collection('storicoSummaries').doc(UID).get();
    await expect.poll(async () => (await summary()).data()?.payload?.evoluzione?.noteCount, { timeout: 15_000 }).toBe(0);

    await noteButtonOf(page).click();
    const dialog = page.getByRole('dialog', { name: 'Annota un mese' });
    await dialog.getByPlaceholder('Es. marzo 2024').click();
    await dialog.getByRole('button', { name: / - / }).first().click();
    await dialog.getByLabel('Nota', { exact: true }).fill('Il fenicottero di casa.');
    await dialog.getByRole('button', { name: 'Salva', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => (await latest.ref.get()).data()?.note).toBe('Il fenicottero di casa.');

    // Another browser: signed in, nothing of the page kept.
    const context = await browser.newContext();
    const cold = await context.newPage();
    const release = await holdReads(cold);
    await cold.goto('/dashboard/history');
    await expect(evoluzioneOf(cold)).toBeVisible({ timeout: 60_000 });
    await expect(waitOf(cold)).toHaveCount(1);
    await expect(evoluzioneOf(cold).getByText('con nota', { exact: true })).toBeVisible();
    await expect(evoluzioneOf(cold)).toContainText('1 nota tua');
    await release();
    await context.close();
  } finally {
    await latest.ref.update({ note: FieldValue.delete() });
    await dropStoricoSummary(UID);
  }
});
