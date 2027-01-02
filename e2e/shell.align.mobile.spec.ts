/**
 * «Altro»: every route of the drawer starts on one vertical line, the Assistente after its hairline too.
 * Seen red (2027-01-02) on the code before: the Assistente's list carried a margin of its own, 4px.
 */
import { expect, test } from '@playwright/test';
import { atRest } from './atRest';
import { settle } from './themeEgeo';

test('the drawer’s routes are aligned', async ({ page }) => {
  await page.goto('/dashboard');
  await settle(page);
  await page.locator('nav[data-nav="pill"]').getByRole('button', { name: 'Altro' }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu secondario' });
  await expect(drawer).toBeVisible();
  await atRest(page);

  const lefts = await drawer
    .locator('nav a svg')
    .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)));
  expect(lefts).toHaveLength(8);
  expect(new Set(lefts).size, lefts.join(', ')).toBe(1);
});
