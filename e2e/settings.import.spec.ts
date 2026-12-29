/**
 * Impostazioni › Spese › «Import CSV», at 1440 on the base account: the import survives a trip to another tab,
 * whose panel unmounts the tile, and «Annulla import» still takes its rows back (2026-12-29).
 *
 * WHY A BROWSER: the state lives in the real `SpeseTab`, which the real page keeps mounted; the Vitest file
 * mounts the tile under a host of its own. Seen red with the page mounting Spese only while it is the open tab.
 * One row in a category the seed holds: nothing is left when the undo has run.
 */
import { test, expect } from '@playwright/test';
import { dropStoricoSummary } from './storicoSummary';

const CSV = 'data;importo;tipo;categoria;sottocategoria;note;valuta\r\n2024-02-03;54,90;variable;Alimentari;;Il fenicottero importato;EUR';

test('an import is still undoable after a trip to another tab', async ({ page }) => {
  await page.goto('/dashboard/settings');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await tab('Spese').click({ timeout: 60_000 });
  await page.getByLabel('Carica file CSV storico spese').setInputFiles({ name: 'fenicottero.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: 'Importa 1 voci' }).click();
  const undo = page.getByRole('button', { name: 'Annulla import' });
  await expect(undo).toBeVisible({ timeout: 30_000 });

  await tab('Aspetto').click();
  await expect(undo).toHaveCount(0);
  await tab('Spese').click();
  await undo.click();
  await expect(page.getByText('Import annullato: 1 transazioni rimosse.')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Carica file CSV' })).toBeVisible();
  await dropStoricoSummary('test-user-1');
});
