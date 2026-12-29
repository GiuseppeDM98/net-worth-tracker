/**
 * «Il perché» opened on the server's first screen stays open when the reads land, at 390 on the Hall of Fame
 * account: 47 months, a history whose verdict is cut (the base account's is whole).
 *
 * Seen red with the summary stage on a tree of its own (`key` on its `RowAnswers`) for the node, and with the
 * stage's verdict given no `restCollapse` for the button.
 */
import { test, expect } from '@playwright/test';
import { dropStoricoSummary, holdReads } from './storicoSummary';

test.setTimeout(120_000);

test('the rest opened while the page was reading stays open, with the focus on its button', async ({ page }) => {
  await dropStoricoSummary('hof-user');
  const release = await holdReads(page);
  await page.goto('/dashboard/history');
  const verdict = page.getByRole('region', { name: 'Verdetto sullo storico' });
  const perche = verdict.getByRole('button', { name: /^Il perché · il mese migliore/ });
  await expect(perche).toBeVisible({ timeout: 60_000 });
  await expect(verdict.getByText(/versamenti inclusi/)).toBeVisible();
  await perche.click();
  await expect(verdict.getByText(/Nell'ultimo anno/)).toBeVisible();
  const held = await verdict.getByText(/Nell'ultimo anno/).innerText();
  await perche.focus();

  await release();
  // The page's own rows are there: the reads have landed.
  await expect(page.getByRole('heading', { name: 'Il resto della pagina' })).toBeVisible({ timeout: 60_000 });
  await expect(perche).toHaveAttribute('aria-expanded', 'true');
  await expect(perche).toBeFocused();
  expect(await verdict.getByText(/Nell'ultimo anno/).innerText()).toBe(held);
});
