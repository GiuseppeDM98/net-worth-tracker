/**
 * Changing account with something half done on the page, at 1440px on the base account and a second one shared
 * with it (`secondAccount.ts`; doc/guide/account-condiviso-demo.md).
 *
 * WHY IT EXISTS: the account switches without leaving the page, so a component kept across the switch carries the
 * first account's answers to a `ownerId` that is now the second's — and the next write lands there. Only a browser
 * has the switch, the cache and the page together. FIRE's is in `fire.spec.ts`, Impostazioni's in `settings.spec.ts`.
 *
 * Each seen red without the key on the account (2026-12-19). The second visit is the one that counts: the first time an account is opened its skeleton unmounts the form.
 */
import { test, expect, type Page } from '@playwright/test';
import { card, installFakeStream, openAssistant, plantFixture, proposalBlock, removeFixture, resetFixture, send, THREAD_ID, UID } from './assistantRegister';
import { openConsulente } from './consulentePath';
import { plantSecondAccount, removeSecondAccount, SECOND_ACCOUNT, switchToOwnAccount, switchToSecondAccount } from './secondAccount';

const storedDraft = (page: Page, prefix: string, owner: string) => page.evaluate((key) => window.localStorage.getItem(key), `${prefix}:${owner}`);

test.beforeAll(async () => {
  await plantSecondAccount();
  await plantFixture();
});
test.beforeEach(resetFixture);
test.afterAll(async () => {
  await removeFixture();
  await removeSecondAccount();
});

test('Assistente: una scheda proposta sul primo conto non si può confermare sul secondo', async ({ page }) => {
  test.setTimeout(120_000);
  await installFakeStream(page, () => `Ecco la riga.\n\n${proposalBlock({ amount: 40 })}`);
  await openAssistant(page);
  await send(page, 'ho fatto benzina 40');
  await expect(card(page, 'expense:0')).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(new RegExp(`thread=${THREAD_ID}`));

  await switchToSecondAccount(page);
  await expect(page.getByRole('list', { name: 'Domande suggerite' })).toBeVisible({ timeout: 60_000 });
  await expect(card(page, 'expense:0')).toHaveCount(0);
  await expect(page).not.toHaveURL(/thread=/);

  // Back home: an empty chat, the conversation still among the saved ones.
  await switchToOwnAccount(page);
  await expect(page.getByRole('list', { name: 'Domande suggerite' })).toBeVisible({ timeout: 60_000 });

  // A reload on the conversation's address still opens it.
  await page.goto(`/dashboard/assistant?thread=${THREAD_ID}`, { waitUntil: 'load' });
  await expect(card(page, 'expense:0')).toBeVisible({ timeout: 60_000 });

  // The account changed on ANOTHER page, then «back» onto that address: the thread is read for the second account,
  // which the server refuses, never served from what the first one had read.
  await page.locator('[data-sidebar="content"]').getByRole('link', { name: 'Patrimonio' }).click();
  await page.waitForURL(/\/dashboard\/assets/);
  await switchToSecondAccount(page);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`thread=${THREAD_ID}`));
  await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible({ timeout: 60_000 });
  await expect(card(page, 'expense:0')).toHaveCount(0);
});

test('Compravendita: la bozza del primo conto non diventa quella del secondo', async ({ page }) => {
  test.setTimeout(120_000);
  const draft = (owner: string) => storedDraft(page, 'real-estate-operation-draft', owner);
  const first = page.getByRole('region', { name: /^Passo 1 di \d+: Operazione/ });
  await page.goto('/dashboard/assets/compravendita', { waitUntil: 'load' });
  await expect(first).toBeVisible({ timeout: 60_000 });
  await switchToSecondAccount(page);
  await expect.poll(() => draft(SECOND_ACCOUNT), { timeout: 60_000 }).not.toBeNull();
  const untouched = await draft(SECOND_ACCOUNT);

  await switchToOwnAccount(page);
  await expect(first).toBeVisible({ timeout: 60_000 });
  const before = await draft(UID);
  await first.getByRole('radio', { checked: false }).last().click();
  await expect.poll(() => draft(UID)).not.toBe(before);

  await switchToSecondAccount(page);
  await expect(first).toBeVisible({ timeout: 60_000 });
  expect(await draft(SECOND_ACCOUNT)).toBe(untouched);
  expect(await draft(UID)).not.toBe(before);
});

test('Consulente: le risposte del primo conto non passano al percorso del secondo', async ({ page }) => {
  test.setTimeout(120_000);
  const age = page.locator('#consulente-age');
  await openConsulente(page);
  await switchToSecondAccount(page);
  await expect(page.getByRole('heading', { name: /Passo 1 di 8/ })).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => storedDraft(page, 'allocation-advice-draft', SECOND_ACCOUNT)).not.toBeNull();
  const untouched = await storedDraft(page, 'allocation-advice-draft', SECOND_ACCOUNT);

  await switchToOwnAccount(page);
  await expect(age).toBeVisible({ timeout: 60_000 });
  await age.fill('47');
  await expect.poll(() => storedDraft(page, 'allocation-advice-draft', UID)).toContain('47');

  await switchToSecondAccount(page);
  await expect(age).toBeVisible({ timeout: 60_000 });
  await expect(age).not.toHaveValue('47');
  expect(await storedDraft(page, 'allocation-advice-draft', SECOND_ACCOUNT)).toBe(untouched);
});

test('Piano di accumulo: tornando su un conto il percorso si riapre, non resta in attesa', async ({ page }) => {
  test.setTimeout(120_000);
  const first = page.getByRole('region', { name: /^Passo 1 di 8/ });
  await page.goto('/dashboard/allocation/piano', { waitUntil: 'load' });
  await expect(first).toBeVisible({ timeout: 60_000 });
  await switchToSecondAccount(page);
  await expect(first).toBeVisible({ timeout: 60_000 });
  await switchToOwnAccount(page);
  await expect(first).toBeVisible({ timeout: 30_000 });
});

test('Rendimenti: il periodo scelto su un conto non sopravvive al cambio', async ({ page }) => {
  test.setTimeout(120_000);
  const ytd = page.getByRole('radio', { name: 'YTD' }).filter({ visible: true });
  const other = page.getByRole('radio', { name: '1 anno' }).filter({ visible: true });
  await page.goto('/dashboard/performance', { waitUntil: 'load' });
  await expect(ytd).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  // The custom range lives in the same state as the choice of the period: one key holds both, the choice is what shows.
  await switchToSecondAccount(page);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await switchToOwnAccount(page);
  await other.click({ timeout: 60_000 });
  await expect(other).toHaveAttribute('aria-checked', 'true');
  await switchToSecondAccount(page);
  await switchToOwnAccount(page);
  await expect(ytd).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
});
