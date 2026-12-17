/**
 * The yearly budget review's invites at 1440, on the base account (2026-12-17,
 * doc/guide/revisione-budget.md § Gli inviti).
 *
 * WHY IT EXISTS: Vitest holds the rule, the tile and the card; what only a browser on the emulators knows is the
 * path across two pages — the tile on Cashflow › Budget opens the Assistente, which sends the review ONCE and takes
 * `?revisione=budget` out of the URL (a reload sends nothing); the year the server marks puts both invites away;
 * «Non ora» lives in this browser and hides the tile only; outside the window there is no invite and the
 * Assistente never reads the budgets.
 *
 * The page's clock is frozen (`page.clock.setFixedTime`): 15 January 2026 inside the window, 15 March outside it.
 * The stream is ALWAYS faked (`e2e/assistantRegister.ts`): it answers with a table of two cards and marks
 * `reviewedYear: 2025` before `done`, as the route does. `budgets/test-user-1` is planted before each test without
 * `reviewedYear` and deleted after.
 *
 * Mutations seen red (2026-12-17): the path across the pages — the send made from the effect without removing the
 * parameter (the reload sent a second request); «Non ora» — the snooze hiding the Assistente's card too; 15 March —
 * the window dropped from `resolveBudgetReviewInvite` (the tile on 15 March).
 */

import { test, expect, type Page } from '@playwright/test';
import {
  REVIEW_FOOD_ITEM, REVIEW_HEALTH_ITEM, card, installFakeStream, openAssistant, plantFixture, plantReviewBudgets,
  removeFixture, removeReviewBudgets, resetFixture, reviewAnswer, storedBudgets,
} from './assistantRegister';

const IN_WINDOW = new Date('2026-01-15T12:00:00+01:00');
const OUT_OF_WINDOW = new Date('2026-03-15T12:00:00+01:00');
const PROMPT = 'Rivediamo i budget del 2025.';
const SNOOZE_KEY = 'budget_review_snoozed_test-user-1_2025';

test.beforeAll(async () => {
  await plantFixture();
});
test.beforeEach(async () => {
  await resetFixture();
  await plantReviewBudgets();
});
test.afterEach(async () => {
  await removeReviewBudgets();
});
test.afterAll(async () => {
  await removeFixture();
});

const inviteTile = (page: Page) => page.getByRole('region', { name: 'Revisione dei budget' });
const inviteCard = (page: Page) => page.getByRole('group', { name: 'Revisione dei budget' });

/** Cashflow › Budget with the configuration read: the two planted budgets in «Per categoria». */
async function openBudgetTab(page: Page): Promise<void> {
  await page.goto('/dashboard/cashflow?tab=budget');
  const perCategoria = page.getByRole('region', { name: 'Per categoria' });
  await expect(perCategoria).toBeVisible({ timeout: 60_000 });
  await expect(perCategoria.getByText('Salute').first()).toBeVisible({ timeout: 30_000 });
}

test('the tile opens the Assistente, which sends the review once; the year marked puts both invites away', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(IN_WINDOW);
  const recorder = await installFakeStream(page, () => reviewAnswer());
  await openBudgetTab(page);

  const tile = inviteTile(page);
  await expect(tile).toBeVisible();
  await expect(tile).toContainText('anno 2025');
  await tile.getByRole('link', { name: 'Inizia la revisione' }).click();

  await expect(page).toHaveURL(/\/dashboard\/assistant/, { timeout: 60_000 });
  await expect(card(page, 'budget:0')).toBeVisible({ timeout: 60_000 });
  await expect(card(page, 'budget:1')).toBeVisible();
  expect(new URL(page.url()).searchParams.has('revisione'), 'the parameter left the URL').toBe(false);
  expect(recorder.requests).toHaveLength(1);
  expect(recorder.requests[0].prompt).toBe(PROMPT);
  expect(recorder.requests[0].route?.intent).toBe('budget_review');
  expect(recorder.requests[0].route?.period).toEqual({ kind: 'year', year: 2025 });

  await card(page, 'budget:0').getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(card(page, 'budget:0').getByRole('button', { name: 'Conferma', exact: true })).toHaveCount(0, { timeout: 30_000 });
  await expect.poll(async () => (await storedBudgets()).amounts[REVIEW_FOOD_ITEM], { timeout: 15_000 }).toBe(460);
  const stored = await storedBudgets();
  expect(stored.amounts[REVIEW_HEALTH_ITEM]).toBe(100);
  expect(stored.reviewedYear).toBe(2025);

  await page.reload();
  await openAssistant(page);
  await page.waitForTimeout(1500);
  expect(recorder.requests, 'a reload sends nothing').toHaveLength(1);

  await page.getByRole('button', { name: 'Nuova conversazione', exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole('list', { name: 'Domande suggerite' }).getByRole('button')).toHaveCount(4, { timeout: 30_000 });
  await expect(inviteCard(page)).toHaveCount(0);

  await openBudgetTab(page);
  await expect(inviteTile(page)).toHaveCount(0);
});

test('«Non ora» hides the tile for good in this browser; the Assistente still invites, and only its button sends', async ({ page }) => {
  test.setTimeout(150_000);
  await page.clock.setFixedTime(IN_WINDOW);
  const recorder = await installFakeStream(page, () => reviewAnswer());
  await openBudgetTab(page);

  await inviteTile(page).getByRole('button', { name: 'Non ora' }).click();
  await expect(inviteTile(page)).toHaveCount(0);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), SNOOZE_KEY)).not.toBeNull();
  await page.reload();
  await openBudgetTab(page);
  await expect(inviteTile(page)).toHaveCount(0);

  await openAssistant(page);
  const invite = inviteCard(page);
  await expect(invite).toBeVisible({ timeout: 30_000 });
  await page.getByRole('list', { name: 'Domande suggerite' }).getByRole('button').first().click();
  await page.waitForTimeout(500);
  expect(recorder.requests, 'a suggestion only writes the composer').toHaveLength(0);

  await invite.getByRole('button', { name: 'Inizia la revisione' }).click();
  await expect(card(page, 'budget:0')).toBeVisible({ timeout: 60_000 });
  expect(recorder.requests).toHaveLength(1);
  expect(recorder.requests[0].prompt).toBe(PROMPT);
  expect(recorder.requests[0].route?.intent).toBe('budget_review');
  expect(recorder.requests[0].route?.period).toEqual({ kind: 'year', year: 2025 });
});

test('on 15 March neither page invites', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(OUT_OF_WINDOW);
  const recorder = await installFakeStream(page, () => reviewAnswer());
  await openBudgetTab(page);
  await expect(inviteTile(page)).toHaveCount(0);

  await openAssistant(page);
  await expect(page.getByRole('list', { name: 'Domande suggerite' }).getByRole('button')).toHaveCount(4, { timeout: 60_000 });
  await expect(inviteCard(page)).toHaveCount(0);
  expect(recorder.requests).toHaveLength(0);
});
