/**
 * Patrimonio › Posizioni in two stages (2026-12, lib/utils/patrimonioStages.ts): the verdict as soon as
 * the assets and the overview are read, over the grid's skeleton; the tiles and the phone's strip, whole,
 * when the last read of the stage lands — and the verdict does not move when they do.
 *
 * WHY A BROWSER: the rule is Vitest's (`patrimonioStages.test.ts`, the 32 combinations); only a layout
 * says that the verdict keeps its place while what stands under it is replaced. The stage lasts a few
 * milliseconds on the emulators, so the spec HOLDS one read: the loans' instalments, the only one of the
 * stage sent after the assets have answered (it asks by their ids), so the gate never catches the assets
 * with it. The snapshots' and the ledger meta's turn at the same stage is the Vitest file's.
 *
 * Base account. No seed writes a loan: one is planted with one linked instalment and both are removed.
 * The narrower passes resize the `desktop` project before its `goto`: the composition reads the width.
 *
 * SEEN RED (2026-12-28), one mutation at a time: `gridPending = false` (the skeleton gone and the tiles
 * drawn on the pending read), the page waiting on the whole stage (no verdict while held), the strip shown
 * before the grid and the strip absent until the grid (390: «Il perché» moved), the verdict's box keyed by
 * the stage (another node), its padding by the stage (moved); the failed overview's notice shown over the
 * skeleton (1024, 768 and 390), and the page back to its skeleton while the overview is read again.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { atRest } from './atRest';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const LOAN_ID = 'e2e-stages-loan';
const LOAN_NAME = 'Mutuo Ornitorinco';
const EXPENSE_ID = 'e2e-stages-instalment';
/** Every read of the client SDK, whatever the emulator's host and the worker's project. */
const FIRESTORE_CHANNEL = /google\.firestore\.v1\.Firestore/;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

/** Removes what this file plants, and the Panoramica's summary computed with it: these writes go around the app. */
async function clean() {
  const db = await admin();
  await db.collection('expenses').doc(EXPENSE_ID).delete();
  await db.collection('assets').doc(LOAN_ID).delete();
  await db.collection('dashboardOverviewSummaries').doc(UID).delete();
}

test.beforeAll(async () => {
  await clean();
  const db = await admin();
  const now = new Date();
  await db.collection('assets').doc(LOAN_ID).set({
    userId: UID,
    ticker: '',
    name: LOAN_NAME,
    type: 'loan',
    assetClass: 'cash',
    currency: 'EUR',
    quantity: 5000,
    currentPrice: 1,
    isLiquid: false,
    autoUpdatePrice: false,
    stampDutyExempt: true,
    debtInterestRate: 3,
    lastPriceUpdate: now,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('expenses').doc(EXPENSE_ID).set({
    userId: UID,
    type: 'debt',
    categoryId: 'e2e-stages-category',
    categoryName: LOAN_NAME,
    amount: -100,
    currency: 'EUR',
    date: now,
    notes: 'Rata Ornitorinco',
    debtAssetId: LOAN_ID,
    debtPrincipalRepaid: 80,
    debtInterestPaid: 20,
    createdAt: now,
    updatedAt: now,
  });
});

test.afterAll(clean);

interface Gate {
  release: () => void;
  held: () => number;
  /** Set when a held request also asked for the assets: the stage could then never be reached. */
  caughtAssets: () => boolean;
}

/** Holds every Firestore request that asks for the loans' instalments, until released. */
async function holdInstalments(page: Page): Promise<Gate> {
  let release: () => void = () => {};
  let held = 0;
  let caughtAssets = false;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(FIRESTORE_CHANNEL, async (route) => {
    const body = decodeURIComponent((route.request().postData() ?? '').replace(/\+/g, ' '));
    if (body.includes('debtAssetId')) {
      held++;
      if (/"collectionId"\s*:\s*"assets"/.test(body)) caughtAssets = true;
      await gate;
    }
    await route.continue().catch(() => {});
  });
  return { release, held: () => held, caughtAssets: () => caughtAssets };
}

/** The overview failed: the notice comes with the tiles, never over their skeleton (it pushed it down). */
for (const viewport of [
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`at ${viewport.width} a failed overview is said when the tiles land, not before`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await page.route('**/api/dashboard/overview*', (route) => route.abort());
    const gate = await holdInstalments(page);
    await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });
    const notice = page.getByText('Il riepilogo del patrimonio non è stato letto', { exact: false });
    await expect.poll(gate.held, { timeout: 60_000 }).toBeGreaterThan(0);
    // Longer than the overview's own retries: the notice has had its time to come.
    await page.waitForTimeout(4000);
    await expect(notice).toHaveCount(0);
    await expect(page.locator('#patrimonio-strumenti')).toHaveCount(0);
    // The page is there, its bar and its actions live, over the whole skeleton.
    await expect(page.getByRole('tab', { name: 'Andamento' })).toBeEnabled();
    gate.release();
    await expect(notice).toBeVisible({ timeout: 60_000 });
    const tile = page.locator('#patrimonio-strumenti');
    await expect(tile).toBeVisible();
    // Closing the asset dialog reads the overview again, and it fails again: the page must not go back to its
    // skeleton, which would unmount the tiles and any dialog opened meanwhile.
    await tile.evaluate((node) => node.setAttribute('data-probe', 'kept'));
    const reread = page.waitForRequest('**/api/dashboard/overview*');
    await page.getByRole('button', { name: 'Aggiungi asset' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await reread;
    await page.waitForTimeout(3000);
    await expect(tile).toHaveAttribute('data-probe', 'kept');
    await expect(notice).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
}

/** Both boxes in one `evaluate`: two `boundingBox()` calls would read two frames. */
const boxesOf = (verdict: Locator) =>
  verdict.evaluate((section) => {
    const box = section.getBoundingClientRect();
    const heading = section.querySelector('h2')!.getBoundingClientRect();
    const why = section.querySelector('button[aria-expanded]')?.getBoundingClientRect();
    return {
      // «Il perché» too (below `desktop:`): the strip lands in the room it was kept, not over the button.
      why: why ? { x: why.x, y: why.y } : null,
      section: { x: box.x, y: box.y, width: box.width, height: box.height },
      heading: { x: heading.x, y: heading.y, width: heading.width, height: heading.height },
    };
  });

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  /** Below `desktop:`: the strip, «Il perché», the tiles as rows with their own ids. */
  const compact = viewport.width < 1440;

  test(`at ${viewport.width} the verdict stands before the tiles, and does not move when they land`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    const gate = await holdInstalments(page);
    await page.goto('/dashboard/assets', { waitUntil: 'domcontentloaded' });

    const panel = page.getByRole('tabpanel', { name: 'Posizioni' });
    const verdict = page.locator('section[aria-label="Verdetto del portafoglio"]');
    const skeleton = panel.getByRole('status', { name: 'Caricamento' });
    const strip = page.getByRole('list', { name: 'Le cifre del verdetto' });
    const tile = page.locator('#patrimonio-patrimonio');

    // Held: the answer, over the skeleton; no tile on the read still pending.
    await expect(verdict.locator('h2')).toBeVisible({ timeout: 60_000 });
    await expect(verdict).toContainText(/\d[\s ]*€/);
    await expect(skeleton).toBeVisible();
    // Polled: this stage may first stand on the snapshots or the ledger's meta, the instalments asked a moment later.
    await expect.poll(gate.held, { message: 'the instalments are the read being held' }).toBeGreaterThan(0);
    expect(gate.caughtAssets(), 'the held request also asked for the assets: the gate no longer isolates the instalments').toBe(false);
    await expect(tile).toHaveCount(0);
    await expect(strip).toHaveCount(0);
    await expect(page.getByText('Il registro delle operazioni non è ancora attivo')).toHaveCount(0);
    await atRest(page, { skeletons: false });
    const before = await boxesOf(verdict);
    expect(before.why !== null, 'the button is measured wherever it is drawn').toBe(compact);
    // The same node must be there after the release: a remount would announce the verdict twice.
    await verdict.evaluate((section) => section.setAttribute('data-probe', 'held'));

    gate.release();
    await expect(skeleton).toHaveCount(0, { timeout: 60_000 });
    await expect(tile).toBeVisible();
    await expect(page.locator(compact ? '#patrimonio-strumenti' : '#strumenti')).toBeVisible();
    // The tile fed by the read that was held.
    await expect(compact ? page.locator(`#patrimonio-mutuo-${LOAN_ID}`) : page.getByRole('region', { name: 'Prestito' })).toBeVisible();
    if (compact) await expect(strip).toBeVisible();
    await atRest(page);
    expect(await boxesOf(verdict)).toEqual(before);
    await expect(verdict).toHaveAttribute('data-probe', 'held');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
}
