/**
 * Tracciamento's empty period on a phone (390): the Movimenti row, opened in place, says «Nessun movimento
 * registrato nel periodo.» and carries ONE button, «Aggiungi una voce», which opens the add form; the form
 * closed without saving leaves the period as it was, and the page never scrolls sideways
 * (doc/guide/cashflow-tracciamento.md § The empty period).
 *
 * The seed's rows all sit in the current month, so the period is a month six months back, chosen through the
 * tile's own picker. Seen red by dispatching another event name from the button (the form never opens).
 */
import { expect, test } from '@playwright/test';

/** «Mag 2026», the label the picker gives a month — six months before today, on the Italian calendar. */
function monthSixBack(): string {
  const date = new Date();
  date.setMonth(date.getMonth() - 6, 1);
  const short = date.toLocaleDateString('it-IT', { month: 'short', timeZone: 'Europe/Rome' }).replace('.', '');
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} ${date.getFullYear()}`;
}

test('an empty month offers «Aggiungi una voce», which opens the form and leaves the period empty when closed', async ({ page }) => {
  await page.goto('/dashboard/cashflow');
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 30_000 });
  const movimenti = page.locator('#trk-movimenti-trigger');
  await movimenti.click();
  await expect(movimenti).toHaveAttribute('aria-expanded', 'true');

  const tile = page.getByRole('region', { name: 'Movimenti' });
  await tile.getByRole('combobox', { name: /^Periodo dei movimenti:/ }).click();
  await page.getByRole('button', { name: monthSixBack(), exact: true }).click();

  await expect(tile.getByText('Nessun movimento registrato nel periodo.')).toBeVisible();
  const add = tile.getByRole('button', { name: 'Aggiungi una voce' });
  await expect(add).toBeVisible();
  expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await add.click();
  const form = page.getByRole('dialog');
  await expect(form).toContainText(/Nuova voce/i);
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();

  // Closed without saving: still an empty period, still one button.
  await expect(tile.getByText('Nessun movimento registrato nel periodo.')).toBeVisible();
  await expect(tile.getByRole('button', { name: 'Aggiungi una voce' })).toHaveCount(1);

  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const limit = main.getBoundingClientRect().left + main.clientWidth + 1;
    const culprits = Array.from(main.querySelectorAll('*'))
      .filter((el) => !el.closest('.sr-only') && el.getBoundingClientRect().right > limit)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')}`);
    return { scroll: main.scrollWidth - main.clientWidth, culprits };
  });
  expect(overflow).toEqual({ scroll: 0, culprits: [] });
});
