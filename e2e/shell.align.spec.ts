/**
 * The collapsed 1440 sidebar holds each icon in the middle of its 44px button, and the account's avatar whole.
 * Seen red (2027-01-02) on the code before: the label shrank to nothing and the gap did not, so every icon sat 4px
 * left, and the avatar and the chevron were cut.
 */
import { expect, test } from '@playwright/test';
import { settle } from './themeEgeo';

test('the icon rail: every drawing in the middle of its button, nothing cut', async ({ page }) => {
  await page.goto('/dashboard');
  await settle(page);
  await page.getByRole('button', { name: 'Comprimi sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Espandi sidebar' })).toBeVisible();

  const buttons = page.locator('[data-sidebar="menu-button"]');
  await expect(buttons).toHaveCount(12);
  // Polled: the sidebar's width is a transition.
  await expect
    .poll(() =>
      buttons.evaluateAll((nodes) =>
        nodes
          .map((node) => {
            const box = node.getBoundingClientRect();
            // One pixel is a text kept for a screen reader alone.
            const drawn = [...node.children].filter((child) => child.getBoundingClientRect().width > 1);
            const first = drawn[0].getBoundingClientRect();
            const last = drawn[drawn.length - 1].getBoundingClientRect();
            const offCentre = Math.round((first.left + last.right) / 2 - (box.left + box.right) / 2);
            const cut = drawn.some((child) => {
              const inner = child.getBoundingClientRect();
              return inner.left < box.left - 0.5 || inner.right > box.right + 0.5;
            });
            return { width: Math.round(box.width), drawn: drawn.length, offCentre, cut };
          })
          .filter((button) => button.width !== 44 || button.drawn !== 1 || Math.abs(button.offCentre) > 1 || button.cut),
      ),
    )
    .toEqual([]);
  // The account's button keeps its name, though it draws the avatar alone.
  await expect(page.locator('[data-sidebar="footer"] [data-sidebar="menu-button"]')).toHaveAccessibleName(/test@example\.com/);
});
