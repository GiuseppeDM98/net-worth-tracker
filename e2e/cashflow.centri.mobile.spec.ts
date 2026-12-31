/**
 * Cashflow › Centri di Costo at 390 — what only a phone shows.
 *
 * 1. The detail LANDS like a page. The row that opens it sits below the fold, and `main` —
 *    the dashboard's scroll container, not the document — kept its offset: the detail mounted
 *    far down its own length, with the back link, the verdict and the actions out of sight
 *    (measured on a lived account, 2026-09-18).
 * 2. Nothing the page prints leaves `main` sideways, and every control of the detail is a
 *    44px target — «Mostra altre» was 36.
 * 3. Past 160 characters the list's verdict and a centre's are ONE sentence with a figure (since 2026-12-23),
 *    the other facts behind «Il perché», named by what they are.
 *
 * 4. «Collega spese…» has a row of its own on a phone, and shares one row with the other three on a tablet;
 *    at 360 the other three share one row on an archived center too (planted by the test).
 *
 * Runs on the Centri fixture account (`centri-mobile` project — scripts/seedCostCentersE2E.mts).
 *
 * Since 2026-10-12 Centri and Movimenti collegati are closed rows below `desktop:`
 * (doc/guide/centri-di-costo.md § Composizione mobile): each test opens the row before reading it,
 * and Back finds the list's row still open (the memory is the list's, not the detail's).
 */

import { test, expect } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

test.describe('Centri di Costo — mobile', () => {
  test.setTimeout(120_000);

  test('the detail opens at the top of the page, whatever the list was scrolled to', async ({ page }) => {
    await page.goto('/dashboard/cashflow?tab=cost-centers');
    await expect(page.getByRole('region', { name: 'Verdetto sui centri di costo' })).toBeVisible({ timeout: 60_000 });

    // The list is a closed row: open it, its aside («in ordine di costo») beside the eyebrow.
    const centri = page.locator('#cdc-centri-trigger');
    await expect(centri).toContainText('in ordine di costo');
    await centri.click();
    await expect(centri).toHaveAttribute('aria-expanded', 'true');
    const row = page.getByRole('region', { name: 'Centri', exact: true }).getByRole('button', { name: /^Apri Fenicottero/ });
    await row.scrollIntoViewIfNeeded();
    // Positive anchor: the defect only exists when the list IS scrolled at the moment of the tap.
    expect(await page.evaluate(() => document.querySelector('main')!.scrollTop)).toBeGreaterThan(0);
    await row.click();

    await expect(page.getByRole('region', { name: 'Verdetto su Fenicottero' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('main')!.scrollTop)).toBe(0);
    await expect(page.getByRole('button', { name: 'Centri di costo', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Elimina centro di costo', exact: true })).toBeInViewport();

    // Back finds the list with its rows as they were: the memory is the list's own
    // (`mobile-sections:cashflow:cost-centers`), not the detail's. Seen red on 2026-10-12 with
    // that key cleared before going back (the row came back closed).
    await page.goBack();
    await expect(page.getByRole('region', { name: 'Verdetto sui centri di costo' })).toBeVisible();
    await expect(page.locator('#cdc-centri-trigger')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('region', { name: 'Centri', exact: true }).getByRole('button', { name: /^Apri Fenicottero/ })).toBeVisible();
  });

  // Seen red on 2026-12-23 with `leadLength` dropped from the two builders (the whole paragraph in view, no button).
  test('the list and the detail keep one sentence in view, the rest behind «Il perché»', async ({ page }) => {
    await page.goto('/dashboard/cashflow?tab=cost-centers');
    const list = page.getByRole('region', { name: 'Verdetto sui centri di costo' });
    await expect(list).toBeVisible({ timeout: 60_000 });
    await expect(list.getByText(/^2 centri attivi per .* in totale: .*\.$/)).toBeVisible();
    // Whatever the day, the idle centre is behind; the ceiling with it, until 31 December books the instalment.
    const listWhy = list.getByRole('button', { name: /^Il perché · (il tetto e )?(i centri fermi|il centro fermo)$/ });
    await expect(listWhy).toHaveAttribute('aria-expanded', 'false');
    await expect(list.locator('#cdc-perche-panel')).toBeHidden();
    await listWhy.click();
    await expect(list.locator('#cdc-perche-panel')).toBeVisible();
    await expect(list.locator('#cdc-perche-panel')).toContainText(/ferm[oi] da /);

    // From 1 to 14 January Fenicottero's only booked row (15 January) is still ahead: no lifetime cost. On 31
    // December its instalment is booked, and a ceiling crossed for real reads within 160 characters: whole.
    const [, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()).split('-').map(Number);
    if ((month === 1 && day < 15) || (month === 12 && day === 31)) return;
    await page.goto('/dashboard/cashflow?tab=cost-centers&center=e2e-cc-fenicottero');
    const detail = page.getByRole('region', { name: 'Verdetto su Fenicottero' });
    await expect(detail).toBeVisible({ timeout: 60_000 });
    await expect(detail.getByText(/su 1000\s?€, .*\.$/)).toBeVisible();
    const detailWhy = detail.getByRole('button', { name: 'Il perché · il costo di sempre', exact: true });
    await expect(detailWhy).toHaveAttribute('aria-expanded', 'false');
    await expect(detail.locator('#cdc-centro-perche-panel')).toBeHidden();
    await detailWhy.click();
    await expect(detail.locator('#cdc-centro-perche-panel')).toBeVisible();
    await expect(detail.locator('#cdc-centro-perche-panel')).toContainText(/In tutto ti è costato .* da gennaio \d{4}\./);

    // A tablet prints the whole paragraph, on the detail and on the list (owner, 2026-12-23).
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(detailWhy).toHaveCount(0);
    await expect(detail.getByText(/100\s?€ oltre\. In tutto ti è costato /)).toBeVisible();
    await page.goto('/dashboard/cashflow?tab=cost-centers');
    await expect(list.getByText(/^2 centri attivi per .* ferm[oi] da /)).toBeVisible({ timeout: 60_000 });
    await expect(listWhy).toHaveCount(0);
  });

  // Seen red on 2026-12-31 before the fix: the row's `flex-1` beat `basis-full`, and the four sat two by two.
  test('«Collega spese…» takes a row of its own above the other three on a phone, not on a tablet', async ({ page }) => {
    await page.goto('/dashboard/cashflow?tab=cost-centers&center=e2e-cc-fenicottero');
    const link = page.getByRole('button', { name: 'Collega spese', exact: true });
    await expect(link).toBeVisible({ timeout: 60_000 });
    const others = ['Modifica centro di costo', 'Archivia il centro di costo', 'Elimina centro di costo'].map((name) =>
      page.getByRole('button', { name, exact: true }),
    );
    // Retried whole: the boxes are read one by one, and the page is still settling when it first shows.
    await expect(async () => {
      const linkBox = (await link.boundingBox())!;
      const boxes = await Promise.all(others.map(async (button) => (await button.boundingBox())!));
      // The three share one row, under the first button, which spans from the first to the last of them.
      for (const box of boxes) {
        expect(box.y).toBeGreaterThanOrEqual(linkBox.y + linkBox.height);
        expect(box.y).toBeCloseTo(boxes[0].y, 0);
      }
      const last = boxes[boxes.length - 1];
      expect(linkBox.x).toBeCloseTo(boxes[0].x, 0);
      expect(linkBox.x + linkBox.width).toBeCloseTo(last.x + last.width, 0);
    }).toPass({ timeout: 10_000 });

    // Seen red on 2026-12-31 with `max-sm:` dropped from the button's class.
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect
      .poll(async () => {
        const tops = await Promise.all([link, ...others].map(async (button) => Math.round((await button.boundingBox())!.y)));
        return new Set(tops).size;
      })
      .toBe(1);

    // An archived center reads «Ripristina», the longest of the three: they still share a row at 360. A center of its
    // own, planted and removed, so that the two of the fixture are never touched. Seen red on 2026-12-31 without `px-2`.
    pointAdminAtEmulator();
    const { initializeApp, getApps } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT }));
    const now = new Date();
    const gru = db.collection('costCenters').doc('e2e-cc-gru');
    await gru.set({ userId: 'test-user-centri', name: 'Gru', color: 'chart-5', archivedAt: now, createdAt: now, updatedAt: now });
    try {
      await page.setViewportSize({ width: 360, height: 844 });
      await page.goto('/dashboard/cashflow?tab=cost-centers&center=e2e-cc-gru');
      const restore = page.getByRole('button', { name: 'Ripristina il centro di costo', exact: true });
      await expect(restore).toBeVisible({ timeout: 60_000 });
      const three = [others[0], restore, others[2]];
      await expect(async () => {
        const tops = await Promise.all(three.map(async (button) => Math.round((await button.boundingBox())!.y)));
        expect(new Set(tops).size).toBe(1);
      }).toPass({ timeout: 10_000 });
    } finally {
      await gru.delete();
    }
  });

  test('the detail neither overflows main nor ships a target under 44px', async ({ page }) => {
    // Ornitorinco holds 27 rows: more than one page, so «Mostra altre» — the control that was
    // 36px — is on screen. Positive anchor first: without it the 44px check asserts nothing.
    await page.goto('/dashboard/cashflow?tab=cost-centers&center=e2e-cc-ornitorinco');
    const movimenti = page.getByRole('region', { name: 'Movimenti collegati' });
    await expect(movimenti).toBeVisible({ timeout: 60_000 });
    // A closed row of the detail (`cost-centers-center`, its own memory): open it first.
    const movimentiTrigger = page.locator('#cdc-centro-movimenti-trigger');
    await expect(movimentiTrigger).toContainText(/\d+ (voci|voce)/);
    await movimentiTrigger.click();
    await expect(movimentiTrigger).toHaveAttribute('aria-expanded', 'true');
    await expect(movimenti.getByRole('button', { name: /^Mostra altre/ })).toBeVisible();

    const report = await page.evaluate(() => {
      const main = document.querySelector('main')!;
      const edge = main.getBoundingClientRect().left + main.clientWidth;
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
      };
      const name = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? el.tagName;
      return {
        overflowing: [...main.querySelectorAll('*')].filter(visible).filter((el) => el.getBoundingClientRect().right > edge + 1).map(name),
        // The detail's own controls: everything under the tab bar, which belongs to the Cashflow shell.
        small: [...main.querySelectorAll('[role="tabpanel"][data-state="active"] button')]
          .filter(visible)
          .map((el) => ({ name: name(el), h: Math.round(el.getBoundingClientRect().height) }))
          .filter((target) => target.h < 44),
      };
    });
    expect(report.overflowing).toEqual([]);
    expect(report.small).toEqual([]);
  });
});
