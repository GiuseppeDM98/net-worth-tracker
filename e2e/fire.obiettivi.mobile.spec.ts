/**
 * FIRE › Obiettivi at 390px — the verdict keeps the count and its first group, the other goals wait behind
 * «Il perché · gli altri obiettivi» (doc/guide/fire-obiettivi.md § Composizione mobile).
 *
 * What only a browser can prove: the button is there, closed, and names its own panel; a tap shows the other
 * groups; a reload finds it closed (it is the visit's, never remembered); from 768 the paragraph is whole and
 * there is no button. The words belong to Vitest (`goalsNarrative.test.ts`).
 *
 * The base account (`test@example.com`) has no goals and the feature off: this file plants an account of its
 * own and three goals on it, and puts back what it read (after a run killed midway
 * `scripts/seedPensionE2E.mts` clears them at the next one).
 * Seen red on 2026-12-24, one thing at a time: the `PageVerdict` without `restCollapse`, the controller without
 * `restId`, the controller without `restOnPhoneOnly`, the target's line without `ifOverflow`.
 */
import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const CASH_ID = 'e2e-goals-conto';
const YEAR = new Date().getFullYear();

test.describe.configure({ timeout: 90_000 });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

let goalsBefore: FirebaseFirestore.DocumentData | undefined;
let enabledBefore: boolean | undefined;

/** 10% and 4% of an account of 250.000 €, and 8% that already exceeds its target: late, in time, reached. */
const GOALS = [
  { name: 'Casa Fenicottero', targetAmount: 200_000, targetDate: `${YEAR + 3}-06-30`, monthlyContribution: 300, percentage: 10 },
  { name: 'Auto Ornitorinco', targetAmount: 12_000, targetDate: `${YEAR + 4}-06-30`, monthlyContribution: 200, percentage: 4 },
  { name: 'Fondo Narvalo per le emergenze', targetAmount: 10_000, targetDate: `${YEAR + 1}-06-30`, monthlyContribution: 0, percentage: 8 },
];

test.beforeAll(async () => {
  const db = await admin();
  const goals = db.collection('goalBasedInvesting').doc(UID);
  const settings = db.collection('assetAllocationTargets').doc(UID);
  goalsBefore = (await goals.get()).data();
  enabledBefore = (await settings.get()).data()?.goalBasedInvestingEnabled;
  const now = new Date();
  await db.collection('assets').doc(CASH_ID).set({
    userId: UID, name: 'Conto Fenicottero', ticker: '', type: 'cash', assetClass: 'cash', quantity: 250_000, currentPrice: 1, currency: 'EUR',
    lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
  await goals.set({
    userId: UID,
    goals: GOALS.map(({ name, targetAmount, targetDate, monthlyContribution }, i) => ({
      id: `e2e-goal-${i}`, name, targetAmount, targetDate, monthlyContribution, priority: 'media', color: '#3B82F6', createdAt: now, updatedAt: now,
    })),
    assignments: GOALS.map((goal, i) => ({ goalId: `e2e-goal-${i}`, assetId: CASH_ID, percentage: goal.percentage })),
    updatedAt: now,
  });
  await settings.set({ goalBasedInvestingEnabled: true }, { merge: true });
});

test.afterAll(async () => {
  const db = await admin();
  const { FieldValue } = await import('firebase-admin/firestore');
  const goals = db.collection('goalBasedInvesting').doc(UID);
  // The flag first: cut short between the two, the goals are still there for the seed to recognise.
  await db.collection('assetAllocationTargets').doc(UID).update({ goalBasedInvestingEnabled: enabledBefore ?? FieldValue.delete() });
  if (goalsBefore) await goals.set(goalsBefore);
  else await goals.delete();
  await db.collection('assets').doc(CASH_ID).delete();
});

const verdictOf = (page: Page) => page.getByRole('region', { name: 'Verdetto sugli obiettivi' });

async function openGoals(page: Page) {
  await page.getByRole('tab', { name: 'Obiettivi' }).click();
  await expect(verdictOf(page).getByRole('heading', { level: 2, name: 'Un obiettivo su due è in ritardo' })).toBeVisible({ timeout: 45_000 });
}

test('keeps the count and the late goal, the others behind «Il perché», closed again at the next visit', async ({ page }) => {
  await page.goto('/dashboard/fire-simulations', { waitUntil: 'load' });
  await openGoals(page);
  const verdict = verdictOf(page);
  const others = verdict.getByText(/Auto Ornitorinco è in rotta per giugno \d{4}/);
  const perche = verdict.getByRole('button', { name: 'Il perché · gli altri obiettivi', exact: true });

  await expect(verdict.getByText(/Casa Fenicottero richiede/)).toBeVisible();
  await expect(perche).toHaveAttribute('aria-expanded', 'false');
  await expect(perche).toHaveAttribute('aria-controls', 'obv-perche-panel');
  await expect(others).toBeHidden();
  expect(Math.round((await perche.boundingBox())!.height)).toBeGreaterThanOrEqual(44);

  await perche.click();
  await expect(perche).toHaveAttribute('aria-expanded', 'true');
  await expect(others).toBeVisible();
  await expect(verdict.locator('#obv-perche-panel')).toContainText('Fondo Narvalo per le emergenze è raggiunto.');

  await page.reload({ waitUntil: 'load' });
  await openGoals(page);
  await expect(perche).toHaveAttribute('aria-expanded', 'false');
  await expect(others).toBeHidden();
});

test('draws the target of a goal its pace never comes near, the line the footer names', async ({ page }) => {
  await page.goto('/dashboard/fire-simulations', { waitUntil: 'load' });
  await openGoals(page);
  await page.locator('#goals-traiettoria-trigger').click();
  const tile = page.getByRole('region', { name: 'Traiettoria di Casa Fenicottero' });
  await expect(tile).toContainText('Tratteggiata orizzontale: il target; verticale: la scadenza.');
  await expect(tile.locator('.recharts-area-curve')).toBeVisible();
  // One horizontal and one vertical, inside the plot: the target is 200.000 €, the projection stops far below.
  const lines = tile.locator('.recharts-reference-line line');
  await expect(lines).toHaveCount(2);
  const isHorizontal = await lines.evaluateAll((all) => all.map((line) => line.getAttribute('y1') === line.getAttribute('y2')));
  expect(isHorizontal.sort()).toEqual([false, true]);
});

test('prints the whole paragraph from 768, with no button', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/dashboard/fire-simulations', { waitUntil: 'load' });
  await openGoals(page);
  await expect(verdictOf(page).getByText(/Auto Ornitorinco è in rotta per giugno \d{4}/)).toBeVisible();
  await expect(verdictOf(page).getByRole('button', { name: /^Il perché/ })).toHaveCount(0);
});
