/**
 * Previdenza at 390px with TWO contributors — one contributor's sentence under the title, the other behind
 * «Il perché · l'altro fondo», no strip (doc/guide/previdenza.md § Composizione mobile).
 *
 * The base fixture (`scripts/seedPensionE2E.mts`) has one contributor, Marco, and `pension.mobile.spec.ts` plants
 * nothing: this file adds a second member with a fund and one contribution, and puts back what it read (after a run
 * killed midway the same seed clears them at the next one). Which fund
 * comes first is Vitest's (`pensionNarrative.test.ts`): here Anna's return is not a measure yet.
 * Seen red on 2026-12-24, one thing at a time: `restOnPhoneOnly` false (the button at 768) and true whatever the
 * strip (the whole sentence beside the three cells of one contributor).
 */
import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const MEMBER_ID = 'e2e-member-ornitorinco';
const FUND_ID = 'e2e-pension-ornitorinco';
const ROW_ID = 'e2e-contribution-ornitorinco';

test.describe.configure({ timeout: 90_000 });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

const verdictOf = (page: Page) => page.getByRole('region', { name: 'Verdetto sul fondo pensione' });

async function openPension(page: Page) {
  await page.goto('/dashboard/pension', { waitUntil: 'load' });
  await expect(verdictOf(page).getByRole('heading', { level: 2 })).toBeVisible({ timeout: 45_000 });
}

test('with one contributor the title stands alone beside its three cells on a tablet too', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openPension(page);
  await expect(page.getByRole('list', { name: 'Le cifre del verdetto' }).getByRole('button')).toHaveCount(3);
  await expect(verdictOf(page).getByRole('button', { name: 'Il perché · le tre cause', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(verdictOf(page).getByText(/Il fondo di Marco vale/)).toBeHidden();
});

test.describe('with a second contributor', () => {
  let membersBefore: FirebaseFirestore.DocumentData[] = [];

  test.beforeAll(async () => {
    const db = await admin();
    const settings = db.collection('assetAllocationTargets').doc(UID);
    membersBefore = (await settings.get()).data()?.familyMembers ?? [];
    const now = new Date();
    await settings.update({ familyMembers: [...membersBefore, { id: MEMBER_ID, name: 'Anna', grossAnnualIncome: 30_000, isFirstEmploymentPost2007: false }] });
    await db.collection('assets').doc(FUND_ID).set({
      userId: UID, name: 'Fondo Ornitorinco', ticker: '', type: 'pensionFund', assetClass: 'equity', quantity: 5_000, currentPrice: 1, currency: 'EUR',
      isLiquid: false, allocationRole: 'frozen', pensionFundDetails: { familyMemberId: MEMBER_ID }, lastPriceUpdate: now, createdAt: now, updatedAt: now,
    });
    await db.collection('pensionContributions').doc(ROW_ID).set({
      userId: UID, assetId: FUND_ID, source: 'voluntary', amount: 200, date: now, taxYear: now.getFullYear(), deductible: true, createdAt: now, updatedAt: now,
    });
  });

  test.afterAll(async () => {
    const db = await admin();
    await db.collection('pensionContributions').doc(ROW_ID).delete();
    await db.collection('assets').doc(FUND_ID).delete();
    await db.collection('assetAllocationTargets').doc(UID).update({ familyMembers: membersBefore });
  });

  test('keeps one sentence on a phone and says there is another fund; whole from 768', async ({ page }) => {
    await openPension(page);
    const verdict = verdictOf(page);
    const marco = verdict.getByText(/Il fondo di Marco vale/);
    const anna = verdict.getByText(/Il fondo di Anna vale/);
    const perche = verdict.getByRole('button', { name: "Il perché · l'altro fondo", exact: true });

    await expect(marco).toBeVisible();
    await expect(perche).toHaveAttribute('aria-expanded', 'false');
    await expect(anna).toBeHidden();
    await expect(page.getByRole('list', { name: 'Le cifre del verdetto' })).toHaveCount(0);
    await perche.click();
    await expect(anna).toBeVisible();

    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(perche).toHaveCount(0);
    await expect(marco).toBeVisible();
    await expect(anna).toBeVisible();
  });
});
