/**
 * Storico's verdict at 390 on a history longer than a year (2026-12-24): the Hall of Fame account's 47 monthly
 * snapshots — the base account has less than a year, where the paragraph has no yearly rate and nothing binding.
 * Under the title stay the growth and its rate, with the base «versamenti inclusi» in view (DESIGN.md → The
 * Binding-Clause Rule); the best month and the last year wait behind «Il perché». The composition of the page is
 * `mobile-composition.history.mobile.spec.ts`'s.
 *
 * Seen red on 2026-12-24 with the best month pushed before the cut again (lib/utils/storicoNarrative.ts).
 */

import { test, expect } from '@playwright/test';

test.setTimeout(90_000);

test('the growth and its rate stay under the title, the milestones and the last year behind «Il perché»', async ({ page }) => {
  await page.goto('/dashboard/history');
  const verdict = page.getByRole('region', { name: 'Verdetto sullo storico' });
  await verdict.waitFor({ timeout: 60_000 });

  await expect(verdict.getByText(/versamenti inclusi/)).toBeVisible();
  const perche = verdict.getByRole('button', { name: /^Il perché · il mese migliore/ });
  await expect(perche).toHaveAttribute('aria-expanded', 'false');
  await expect(verdict.getByText(/Il mese migliore/)).toBeHidden();

  await perche.click();
  await expect(verdict.getByText(/Il mese migliore/)).toBeVisible();
  await expect(verdict.getByText(/Nell'ultimo anno/)).toBeVisible();
});
