/**
 * A category created from inside the expense form is the one the form shows selected (2026-12): «Nuova
 * Spesa» → the type → «Aggiungi categoria» on the name typed in the combobox → «Crea Categoria» → back on
 * the form with «Prova categoria» in the field, no second pick. The category is the test's own and is
 * deleted in `afterAll` through the Firestore emulator's REST API, in the worker's project.
 *
 * Seen red by leaving the selection out of the form's handler: the field stays «Seleziona».
 */
import { expect, test } from '@playwright/test';
import { FIRESTORE_DOCUMENTS } from './emulator';

const NAME = 'Prova categoria';
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

/** Every document of `expenseCategories` named NAME, whoever owns it: the fixture account's one is the test's. */
async function categoryDocuments(): Promise<string[]> {
  const res = await fetch(`${FIRESTORE_DOCUMENTS}:runQuery`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'expenseCategories' }],
        where: { fieldFilter: { field: { fieldPath: 'name' }, op: 'EQUAL', value: { stringValue: NAME } } },
      },
    }),
  });
  const rows = (await res.json()) as Array<{ document?: { name: string } }>;
  return rows.flatMap((row) => (row.document ? [row.document.name.split('/').pop() as string] : []));
}

async function removeTestCategory(): Promise<void> {
  for (const id of await categoryDocuments()) {
    await fetch(`${FIRESTORE_DOCUMENTS}/expenseCategories/${id}`, { method: 'DELETE', headers: ADMIN });
  }
}

test.beforeAll(removeTestCategory);
test.afterAll(removeTestCategory);

test('the category created from the form is selected on return', async ({ page }) => {
  await page.goto('/dashboard/cashflow');
  await page.getByRole('button', { name: 'Nuova Spesa' }).filter({ visible: true }).click();

  const form = page.getByRole('dialog').filter({ hasText: /Nuova voce/i });
  // The opening animation of the modal can swallow the first press: press until the second step shows.
  await expect(async () => {
    await form.getByRole('radio', { name: /^Spesa non necessaria/ }).click({ timeout: 2_000 });
    await expect(form.locator('#categoryId')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await form.locator('#categoryId').click();
  await form.locator('#categoryId').fill(NAME);
  await page.getByRole('button', { name: `Aggiungi categoria "${NAME}"` }).click();

  const nested = page.getByRole('dialog').filter({ hasText: 'Nuova categoria' });
  await nested.getByRole('button', { name: 'Crea Categoria' }).click();
  await expect(nested).toBeHidden({ timeout: 30_000 });

  await expect(form.locator('#categoryId')).toHaveValue(NAME, { timeout: 15_000 });
});
