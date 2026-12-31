/**
 * The costume's first pass on a tablet (both `tablet` projects run this file, DESIGN.md → The Costume Rule, 2026-11-22):
 * at 1024×768 a target of the icon rail follows the costume's `--radius` (Egeo 5px, Orbita 0px); at 768×1024 the
 * Cashflow phone tab takes the chip radius (Egeo its 6px, Orbita 0px); nothing overflows at either.
 *
 * The account's `colorTheme` is written for the run and put back (`e2e/themeEgeo.ts`).
 *
 * Seen red on 2026-11-22 with `TabletRail` portalled to `<body>`, out of `CostumeScope`. The modal case
 * (2026-11-23): in landscape with `data-costume-frame` dropped from `dialog.tsx`, in portrait with `drawer.tsx`
 * back to its literal 10px corner. The flat rows (2026-12-31): with the `!` taken off `INDEX_CLASS`.
 */
import { expect, test } from '@playwright/test';
import { restoreColorTheme, settle, setAccountColorTheme, startWith } from './themeEgeo';
import { COSTUMES, TILE_IMAGE, cornerOf, expectNoHorizontalOverflow, rowOf, type Costume } from './themeCostume';
import { atRest } from './atRest';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

const RAIL: Partial<Record<Costume, string>> = { egeo: '5px', orbita: '0px' };
const TAB: Partial<Record<Costume, string>> = { egeo: '6px', orbita: '0px' };
const FRAME: Partial<Record<Costume, string>> = { egeo: '4px', orbita: '0px' };

test.afterAll(restoreColorTheme);

for (const costume of COSTUMES) {
  test(`${costume}: the rail's target in landscape, the Cashflow tab in portrait, no overflow`, async ({ page }) => {
    await setAccountColorTheme(costume);
    await startWith(page, costume, 'light');
    await page.goto('/dashboard/cashflow?tab=tracking');
    await settle(page);

    const { width } = page.viewportSize()!;
    if (width > 900) {
      expect(await cornerOf(page, 'nav[data-nav="rail"] a')).toBe(rowOf(RAIL, costume));
    } else {
      expect(await cornerOf(page, 'main [role="tablist"][class*="desktop:hidden"] > [role="tab"]')).toBe(rowOf(TAB, costume));
    }
    await expectNoHorizontalOverflow(page);
  });

  // In landscape the rows of «Il resto» are lines of ONE card: the costume's shape and border, which beat a utility,
  // must leave them flat (2026-12-31, the independent reading: every row had come back a box, 54px tall).
  test(`${costume}: a closed row of the landscape index is flat, and a tile of its own upright`, async ({ page }) => {
    await setAccountColorTheme(costume);
    await startWith(page, costume, 'light');
    await page.goto('/dashboard');
    await settle(page);
    // Both costumes draw no shadow: one to come would, and a row must stay without it.
    await page.addStyleTag({ content: '[data-costume-scope] { --costume-tile-shadow: rgb(1, 2, 3) 0px 0px 0px 2px !important; }' });
    await atRest(page);

    const rows = await page.locator('#page-main section[id][data-tile]:has(> h3 > button[aria-expanded="false"])').evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        return { border: style.borderTopWidth, radius: style.borderTopLeftRadius, height: Math.round(node.getBoundingClientRect().height), shadowed: style.boxShadow.includes('rgb(1, 2, 3)') };
      }),
    );
    expect(rows.length).toBeGreaterThan(1);
    const { width } = page.viewportSize()!;
    const expected = width > 900 ? { border: '0px', radius: '0px', height: 52, shadowed: false } : { border: '1px', radius: rowOf(FRAME, costume), height: 54, shadowed: true };
    for (const row of rows) expect(row).toEqual(expected);
  });

  // 2026-11-23: the same form is a dialog at 1024×768 and a drawer at 768×1024 (`ResponsiveModal` turns at 769px),
  // either way a tile lifted off the page. No control opens it in landscape (the rail has no «+»), so the spec
  // dispatches the event the page's own controls dispatch. Closed unsent.
  test(`${costume}: «Nuova Spesa» wears the frame — a dialog in landscape, a drawer in portrait`, async ({ page }) => {
    await setAccountColorTheme(costume);
    await startWith(page, costume, 'light');
    await page.goto('/dashboard/cashflow?tab=tracking');
    await settle(page);

    const { width } = page.viewportSize()!;
    const slot = width > 900 ? 'dialog-content' : 'drawer-content';
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('cashflow:add-expense')));
    const modal = page.locator(`[data-slot="${slot}"]`);
    await expect(modal).toBeVisible();
    await atRest(page);

    const style = await modal.evaluate((node) => {
      const computed = getComputedStyle(node);
      return { frame: node.hasAttribute('data-costume-frame'), radius: computed.borderTopLeftRadius, image: computed.backgroundImage };
    });
    expect(style.frame).toBe(true);
    expect(style.radius).toBe(rowOf(FRAME, costume));
    expect(style.image).toMatch(rowOf(TILE_IMAGE, costume));
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });
}
