/**
 * The first steps' path at 390 (2026-12-15, doc/guide/primi-passi.md): its three screens and the done card fit
 * the phone's width, and every footer button is a thumb's target.
 *
 * The seeded account has data, so `patchOverview` drives the five flags the steps are read from: all open walks
 * the three screens with «Più tardi», all done shows the done card. Nothing is written. The overflow guard is
 * the one of `accumulo.mobile.spec.ts` (AGENTS.md → Tailwind Breakpoints).
 *
 * Seen red by giving the card a fixed width.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { patchOverview } from './overviewFixture';
import { atRest } from './atRest';

/** The house floor for a touch target (PRODUCT.md → Accessibility & Inclusion). */
const TOUCH_FLOOR = 44;

const ALL_OPEN = { assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false };
const ALL_DONE = { assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, snapshotCount: 1, hasExpenses: true };

/** Elements past the right edge of `main`, named. */
async function measureOverflow(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('no <main> in the dashboard shell');
    const limit = main.getBoundingClientRect().left + main.clientWidth + 1;
    const offenders = Array.from(main.querySelectorAll<HTMLElement>('*'))
      .filter((el) => el.offsetWidth > 0 && !el.closest('.sr-only') && !el.closest('.overflow-x-auto') && el.getBoundingClientRect().right > limit)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(el.getBoundingClientRect().right - limit)}px`);
    return { scrollWidth: main.scrollWidth, clientWidth: main.clientWidth, offenders };
  });
}

async function expectFits(page: Page, card: Locator, name: string): Promise<void> {
  // A card measured while it still settles reads 43,99998 px for a 44 px button (2026-12-15, a full run).
  await atRest(card);
  const overflow = await measureOverflow(page);
  expect(overflow.offenders, `${name}: ${overflow.offenders.join(', ')}`).toEqual([]);
  expect(overflow.scrollWidth, name).toBeLessThanOrEqual(overflow.clientWidth);
  const buttons = card.getByRole('button').or(card.getByRole('link'));
  const count = await buttons.count();
  expect(count, `${name}: buttons`).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const box = await buttons.nth(i).boundingBox();
    expect(box, `${name}: button ${i}`).not.toBeNull();
    expect(box!.height, `${name}: button ${i}`).toBeGreaterThanOrEqual(TOUCH_FLOOR);
  }
}

const stepCard = (page: Page, position: number, theme: string) => page.getByRole('region', { name: `Passo ${position} di 3: ${theme}` });

test.describe('the first steps, composed for a phone', () => {
  test('the three screens fit 390 and their buttons are thumb targets', async ({ page }) => {
    await patchOverview(page, { flags: ALL_OPEN });
    await page.goto('/dashboard/primi-passi');

    const screens: Array<[number, string]> = [[1, 'lo strumento'], [2, 'la voce'], [3, 'lo snapshot']];
    for (const [position, theme] of screens) {
      const card = stepCard(page, position, theme);
      await expect(card).toBeVisible({ timeout: position === 1 ? 45_000 : 10_000 });
      await expectFits(page, card, `screen ${position}`);
      if (position < 3) await card.getByRole('button', { name: 'Più tardi' }).click();
    }
  });

  test('the done card fits 390 and its links are thumb targets', async ({ page }) => {
    await patchOverview(page, { flags: ALL_DONE });
    await page.goto('/dashboard/primi-passi');

    const done = page.getByRole('region', { name: 'Primi passi' });
    await expect(done).toContainText('I primi passi sono fatti.', { timeout: 45_000 });
    await expectFits(page, done, 'done card');
  });
});
