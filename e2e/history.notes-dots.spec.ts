/**
 * Storico — the markers of the user's notes on Evoluzione's curve, at 1440 on the base account: two groups per noted
 * month (the ring's pass and the dot's), none without a note, and the note in the tooltip of its month. Seen red
 * with every month drawn as noted. Then «Dettaglio», whose code is on demand, draws its two bar charts.
 *
 * No seed writes a note: the spec plants one on each of the account's two latest snapshots (the seed
 * writes two; an emulator kept from month to month holds more) and takes them away.
 */
import { test, expect, type Page } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { atRest } from './atRest';
import { PROJECT_ID, pointAdminAtEmulator } from './emulator';
import { dropStoricoSummary } from './storicoSummary';

pointAdminAtEmulator();

async function latestTwo() {
  const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: PROJECT_ID }));
  const { docs } = await db.collection('monthly-snapshots').where('userId', '==', 'test-user-1').get();
  const order = (doc: (typeof docs)[number]) => doc.data().year * 12 + doc.data().month;
  return docs.sort((a, b) => order(b) - order(a)).slice(0, 2);
}

async function openCurve(page: Page) {
  await page.goto('/dashboard/history', { waitUntil: 'load' });
  const evoluzione = page.locator('section[aria-label="Evoluzione del patrimonio"]');
  await expect(evoluzione.locator('.recharts-area-curve').first()).toBeVisible({ timeout: 60_000 });
  return evoluzione;
}

test.beforeAll(async () => {
  const docs = await latestTwo();
  expect(docs).toHaveLength(2);
  await Promise.all(docs.map((doc) => doc.ref.update({ note: `Il fenicottero del ${doc.data().month}.` })));
});
test.afterAll(async () => {
  await Promise.all((await latestTwo()).map((doc) => doc.ref.update({ note: FieldValue.delete() })));
  await dropStoricoSummary('test-user-1');
});

test('every noted month has its marker and its note in the tooltip, and without notes there is none', async ({ page }) => {
  const evoluzione = await openCurve(page);
  await expect(evoluzione.locator('.evoluzione-note-dot')).toHaveCount(4);
  const dots = evoluzione.locator('.evoluzione-note-dot circle');
  await expect(dots).toHaveCount(2);
  await dots.first().scrollIntoViewIfNeeded();
  await atRest(page);
  await dots.first().hover({ force: true });
  await expect(evoluzione.locator('.recharts-tooltip-wrapper')).toContainText('Il fenicottero del');

  await page.getByRole('button', { name: /^Dettaglio/ }).click();
  for (const name of ['Variazione anno su anno', 'Risparmio e mercato per mese']) {
    await expect(page.getByRole('region', { name, exact: true }).locator('svg.recharts-surface')).toBeVisible({ timeout: 60_000 });
  }

  await Promise.all((await latestTwo()).map((doc) => doc.ref.update({ note: FieldValue.delete() })));
  const bare = await openCurve(page);
  // The persisted cache shows the old notes first; the fresh read takes them away.
  await expect(bare.locator('.evoluzione-note-dot')).toHaveCount(0);
});
