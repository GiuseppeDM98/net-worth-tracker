/**
 * Allocazione › Consulente, «Applica» creates the plan of accumulation (2026-11-20, 1440px): the
 * report's operating plan becomes an ACTIVE plan with ONE click — the tick on «Applica» shows the
 * summary, the instrument to create with ticker · price · date and the account; the click writes the
 * targets, creates the instrument at 0 quotes, writes and activates the plan (or replaces a draft,
 * or revises the active plan) and the model. On an applied report «Crea il piano di accumulo» does
 * the same alone. A second press never creates the instrument twice.
 *
 * The base account (`test@example.com`). Each test plants a `ready` (or `applied`) report with an
 * operating plan on the seed's instruments — «Vanguard FTSE All-World» bought, «Apple Inc.» partly
 * sold in month 2, «ETF airone» new — and the quote route is ALWAYS faked: no market is called, no
 * model either (the run route is not touched by these tests). `afterEach` puts the account back as
 * `emulators:seed` left it: the plans and their lock, the instrument the click created, the targets
 * and the investment account, the model, the advice document.
 */

import { test, expect, type Page } from '@playwright/test';
import { reconcileOperatingPlan, type OperatingPlanFacts } from '../lib/utils/operatingPlan';
import { bookCard, expectPage, openReport, plant, rememberHeld, restoreHeld } from './consulenteReport';
import { removeOwnerPlans, seedAccumuloFixture } from './accumuloFixture';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const NEW_ISIN = 'IE000AIRO001';
const NEW_SYMBOL = 'AIRO.MI';
const NEW_NAME = 'ETF airone';
/** What `emulators:seed` writes in `assetAllocationTargets/test-user-1` (scripts/seedEmulator.ts). */
const SEED_TARGETS = {
  equity: { targetPercentage: 60, subTargets: { World: { targetPercentage: 80 }, 'Single Stock': { targetPercentage: 20 } } },
  bonds: { targetPercentage: 30 },
  crypto: { targetPercentage: 10 },
};

test.describe.configure({ mode: 'serial' });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore, Timestamp, FieldValue } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return { db: getFirestore(app), Timestamp, FieldValue };
}

type SeedRows = Parameters<typeof reconcileOperatingPlan>[0]['rows'];
const SEED_ROWS: SeedRows = [
  { ref: 'S1', action: 'buy', targetPercentage: 60, reason: 'Il nucleo azionario.' },
  { ref: 'S2', action: 'sell', targetPercentage: 0, sellQuantity: 5, sellMonth: 2, reason: 'Troppo concentrato.' },
  { ref: 'N1', action: 'buy', targetPercentage: 40, reason: 'La parte che manca.' },
];
/** The swap (owner, 2026-11-20): 5 Apple sold in month 1, the proceeds buy the new ETF at once; the rates buy VWCE. */
const SWAP_ROWS: SeedRows = [
  { ref: 'S1', action: 'buy', targetPercentage: 100, reason: 'Il nucleo azionario.' },
  { ref: 'S2', action: 'sell', targetPercentage: 0, sellQuantity: 5, reinvestInto: 'N1', reason: 'Lo sostituisce.' },
  { ref: 'N1', action: 'buy', targetPercentage: 0, reason: 'Comprato con la vendita.' },
];

const PINNED_NAME = 'Alfa';
const PINNED_TICKER = 'ALFA.MI';
/** The user's two specific assets of «Single Stock», 60 and 40 in it, beside the ETF: 30 of 100 split 18 and 12. */
const PINNED_ROWS: SeedRows = [
  { ref: 'S1', action: 'buy', targetPercentage: 70, reason: 'Il nucleo azionario.' },
  { ref: 'S2', action: 'buy', targetPercentage: 18, reason: 'Scelta tua.' },
  { ref: 'N1', action: 'buy', targetPercentage: 12, reason: 'Scelta tua.' },
];
const SEED_HELD: OperatingPlanFacts['held'] = {
  S1: { quantity: 20, priceEur: 110, valueEur: 2200, keep: false, tax: { kind: 'exempt' } },
  S2: { quantity: 10, priceEur: 175, valueEur: 1750, keep: false, tax: { kind: 'exempt' } },
};
/** The instruments as the hand-off writes them for a ticker of the user's: `pinnedTicker`, a stock until the quote says otherwise. */
const PINNED_FACTS: OperatingPlanFacts = {
  instruments: [
    { ref: 'S1', kind: 'held', name: 'Vanguard FTSE All-World', assetClass: 'equity', assetId: 'seed-vwce' },
    { ref: 'S2', kind: 'held', name: 'Apple Inc.', assetClass: 'equity', assetId: 'seed-aapl', wanted: { pct: 60, group: 'equity|Single Stock' } },
    {
      ref: 'N1', kind: 'new', name: PINNED_NAME, assetClass: 'equity', symbols: [PINNED_TICKER], wanted: { pct: 40, group: 'equity|Single Stock' },
      prefill: { name: PINNED_NAME, ticker: PINNED_TICKER, type: 'stock', assetClass: 'equity', subCategory: 'Single Stock', pinnedTicker: true },
    },
  ],
  held: SEED_HELD,
};

/** The operating plan on the seed: 60 on VWCE, 5 Apple sold in month 2, 40 on the new ETF; one stored correction. */
function seedOperatingPlan(rows: SeedRows = SEED_ROWS, facts?: OperatingPlanFacts) {
  const plan = reconcileOperatingPlan(
    {
      summary: 'Il piano piantato per «Applica».',
      monthlyInflowEur: 1000,
      months: 12,
      rows,
      reviewMonth: 6,
      reviewReason: 'A metà strada.',
      departures: [],
    },
    facts ?? {
      instruments: [
        { ref: 'S1', kind: 'held', name: 'Vanguard FTSE All-World', assetClass: 'equity', assetId: 'seed-vwce' },
        { ref: 'S2', kind: 'held', name: 'Apple Inc.', assetClass: 'equity', assetId: 'seed-aapl' },
        {
          ref: 'N1', kind: 'new', name: NEW_NAME, assetClass: 'equity', symbols: [NEW_SYMBOL],
          prefill: { name: NEW_NAME, ticker: '', isin: NEW_ISIN, type: 'etf', assetClass: 'equity', subCategory: '' },
        },
      ],
      held: SEED_HELD,
    },
  );
  expect(plan.usable).toBe(true);
  return JSON.parse(JSON.stringify({ ...plan, corrections: ['Vanguard FTSE All-World: quota portata dal 70% al 60%.'] }));
}

/** A report (`ready` or `applied`) with the operating plan stored on it, `reportFinishedAt` its own. */
async function plantWithPlan(status: 'ready' | 'applied', rows?: SeedRows, facts?: OperatingPlanFacts) {
  await plant(status, 'headings');
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const reportFinishedAt = (await ref.get()).get('report.finishedAt');
  const now = Timestamp.fromDate(new Date());
  await ref.update({ operatingPlan: { status: 'ready', plan: seedOperatingPlan(rows, facts), error: null, model: 'opus-finto', startedAt: now, finishedAt: now, reportFinishedAt } });
}

/** The quote route faked: every symbol at 50 €, its last trade `ageDays` old. */
async function fakeQuotes(page: Page, ageDays: number) {
  await page.route('**/api/prices/quote*', (route) => {
    const symbol = new URL(route.request().url()).searchParams.get('ticker') ?? '';
    route.fulfill({ json: { symbol, price: 50, currency: 'EUR', quotedAt: new Date(Date.now() - ageDays * 86_400_000).toISOString() } });
  });
}

async function setInvestmentAccount(id: string | null) {
  const { db, FieldValue } = await admin();
  await db.collection('assetAllocationTargets').doc(UID).update({ investmentCashAssetId: id ?? FieldValue.delete() });
}

async function assetsWithIsin() {
  const { db } = await admin();
  const snap = await db.collection('assets').where('userId', '==', UID).where('isin', '==', NEW_ISIN).get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Record<string, unknown> & { id: string });
}

/** What the click created for the user's own ticker: it has no ISIN, so `afterEach` does not find it. */
async function pinnedAssets() {
  const { db } = await admin();
  return (await db.collection('assets').where('userId', '==', UID).where('ticker', '==', PINNED_TICKER).get()).docs;
}

async function ownerPlans() {
  const { db } = await admin();
  const snap = await db.collection('accumulationPlans').where('userId', '==', UID).get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Record<string, unknown> & { id: string });
}

/** Opens «Applica», unticks the goals (this suite asserts the plan, not the goal document) and waits for the tick's build. */
async function openApply(page: Page, status: 'ready' | 'applied' = 'ready') {
  await openReport(page, '?pagina=applica');
  await expectPage(page, /· Applica$/, 'applica');
  const card = bookCard(page);
  if (status === 'ready') {
    const goals = card.locator('#apply-goals');
    if ((await goals.getAttribute('data-state')) === 'checked' && (await goals.isEnabled())) await goals.click();
  }
  return card;
}

test.beforeAll(rememberHeld);
test.afterAll(restoreHeld);

test.beforeEach(async () => {
  await setInvestmentAccount('seed-cash');
});

test.afterEach(async () => {
  await removeOwnerPlans();
  const { db } = await admin();
  for (const asset of await assetsWithIsin()) await db.collection('assets').doc(asset.id).delete();
  await db.collection('assetAllocationTargets').doc(UID).update({ targets: SEED_TARGETS });
  await setInvestmentAccount(null);
  await db.collection('modelPortfolios').doc(UID).delete();
  await restoreHeld();
});

test('the tick shows the plan with the new instrument priced; one click creates it, activates the plan and writes the model', async ({ page }) => {
  await plantWithPlan('ready');
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText(/^Il piano di accumulo: 12 mesi da .* al mese: prima rata .*, 1 strumento da creare, 1 vendita/)).toBeVisible({ timeout: 30_000 });
  await expect(card.getByText(new RegExp(`^${NEW_NAME} · ${NEW_SYMBOL.replace('.', '\\.')} · 50,00\\s*€ · \\d\\d/\\d\\d/\\d{4}$`))).toBeVisible();
  await expect(card.getByText("Corretto dall'app")).toBeVisible();
  await expect(card.locator('#apply-plan')).toBeEnabled();
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  await expect(card.getByRole('link', { name: 'Apri Accumulo' })).toHaveAttribute('href', '/dashboard/allocation?tab=accumulo');

  const created = await assetsWithIsin();
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({ ticker: NEW_SYMBOL, quantity: 0, createdEmpty: true, autoUpdatePrice: true });
  const plans = await ownerPlans();
  expect(plans).toHaveLength(1);
  expect(plans[0].status).toBe('active');
  const disposals = plans[0].disposals as Array<{ assetId: string; monthIndex: number }>;
  expect(disposals.find((d) => d.assetId === 'seed-aapl')?.monthIndex).toBe(2);
  expect(plans[0].advisorNotes).toEqual(expect.arrayContaining(['Vanguard FTSE All-World: quota portata dal 70% al 60%.']));
  const { db } = await admin();
  const model = await db.collection('modelPortfolios').doc(UID).get();
  expect(model.exists).toBe(true);
  expect((model.get('weights') as Array<{ assetId: string }>).map((w) => w.assetId)).toContain(created[0].id);
  const advice = await db.collection('allocationAdvice').doc(UID).get();
  expect(advice.get('applied.planId')).toBe(plans[0].id);
  expect(advice.get('applied.planAction')).toBe('create');
});

test('a stale quote on every symbol → «senza prezzo»; the plan is still created, the instrument not auto-priced', async ({ page }) => {
  await plantWithPlan('ready');
  await fakeQuotes(page, 9);
  const card = await openApply(page);
  await expect(card.getByText(`${NEW_NAME} · senza prezzo: nessun listino ha un prezzo degli ultimi 5 giorni. Il piano lo compra quando gli dai un ticker in Patrimonio.`)).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  const created = await assetsWithIsin();
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({ autoUpdatePrice: false, quantity: 0 });
  const plans = await ownerPlans();
  expect(plans.map((p) => p.status)).toEqual(['active']);
  expect((plans[0].positions as Array<{ buyAssetId: string }>).some((p) => p.buyAssetId === created[0].id)).toBe(true);
});

test('no investment account → the select; the click saves the chosen one and keeps the targets written', async ({ page }) => {
  await setInvestmentAccount(null);
  await plantWithPlan('ready');
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText('Da quale conto?')).toBeVisible({ timeout: 30_000 });
  await expect(card.locator('#apply-plan')).toBeDisabled();
  await card.getByRole('combobox', { name: 'Da quale conto?' }).click();
  await page.getByRole('option', { name: 'Conto Corrente' }).click();
  await expect(card.locator('#apply-plan')).toBeEnabled();
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  const { db } = await admin();
  const settings = await db.collection('assetAllocationTargets').doc(UID).get();
  expect(settings.get('investmentCashAssetId')).toBe('seed-cash');
  // The proposal's two classes, written by the same click: the account's write did not rebuild them away.
  expect(settings.get('targets.equity.targetPercentage')).toBe(70);
  expect(settings.get('targets.bonds.targetPercentage')).toBe(30);
});

test('a draft open → «al posto della bozza»; after the click ONE plan, active', async ({ page }) => {
  await seedAccumuloFixture({ status: 'draft' });
  await plantWithPlan('ready');
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText(/^Il piano di accumulo, al posto della bozza che hai in Accumulo: /)).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Bozza sostituita e piano attivato.')).toBeVisible({ timeout: 30_000 });
  const plans = await ownerPlans();
  expect(plans).toHaveLength(1);
  expect(plans[0].status).toBe('active');
});

test('an active plan → «Rivede il piano…»; the click adds a revision with the Consulente\'s positions', async ({ page }) => {
  await seedAccumuloFixture();
  await plantWithPlan('ready');
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText(/^Rivede il piano di accumulo attivo: /)).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano rivisto.')).toBeVisible({ timeout: 30_000 });
  const plans = await ownerPlans();
  expect(plans).toHaveLength(1);
  expect((plans[0].revisions as unknown[] | undefined)?.length ?? 0).toBeGreaterThan(0);
  const created = await assetsWithIsin();
  expect(created).toHaveLength(1);
  // What the revised instalments buy: the Consulente's two instruments, nothing he holds (the weights of the ones
  // to hold are their weights of today, so the engine gives them no money).
  type Line = { assetId: string; status: string };
  const openLines = (plans[0].installments as Array<{ lines: Line[] }>).flatMap((instalment) => instalment.lines).filter((line) => line.status === 'planned');
  expect([...new Set(openLines.map((line) => line.assetId))].sort()).toEqual([created[0].id, 'seed-vwce'].sort());
});

test('an applied report with a plan and none recorded → «Crea il piano di accumulo» → «Piano creato»', async ({ page }) => {
  await plantWithPlan('applied');
  await fakeQuotes(page, 0);
  const card = await openApply(page, 'applied');
  const create = card.getByRole('button', { name: 'Crea il piano di accumulo' });
  await expect(create).toBeEnabled({ timeout: 30_000 });
  await create.click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  const plans = await ownerPlans();
  expect(plans.map((p) => p.status)).toEqual(['active']);
  const { db } = await admin();
  expect((await db.collection('allocationAdvice').doc(UID).get()).get('applied.planId')).toBe(plans[0].id);
});

// On an applied report the plan goes toward the targets SAVED today, not the report's (2026-11-20): the owner
// may have changed them since. The report proposes no cash; the saved targets keep 1% of it, so the plan's
// reserve is above 0 only when it reads them. Mutation that turns it red: build on the proposal's targets
// whatever the document's status (ConsulenteReport's `planTargets`).
test('an applied report: the plan goes toward the targets saved today, not the report\'s', async ({ page }) => {
  await plantWithPlan('applied');
  const { db } = await admin();
  await db.collection('assetAllocationTargets').doc(UID).update({ targets: { ...SEED_TARGETS, equity: { ...SEED_TARGETS.equity, targetPercentage: 59 }, cash: { targetPercentage: 1 } } });
  await fakeQuotes(page, 0);
  const card = await openApply(page, 'applied');
  const create = card.getByRole('button', { name: 'Crea il piano di accumulo' });
  await expect(create).toBeEnabled({ timeout: 30_000 });
  await create.click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  const plans = await ownerPlans();
  expect(plans).toHaveLength(1);
  expect((plans[0].liquidity as { reserveEur: number }).reserveEur).toBeGreaterThan(0);
});

test('the instrument already among the assets under another name (a first press that failed) → not created again', async ({ page }) => {
  const { db, Timestamp } = await admin();
  const now = Timestamp.fromDate(new Date());
  await db.collection('assets').doc('e2e-airone-before').set({
    userId: UID, ticker: NEW_SYMBOL, name: 'Airone creato prima', isin: NEW_ISIN, type: 'etf', assetClass: 'equity', currency: 'EUR',
    quantity: 0, currentPrice: 50, createdEmpty: true, allocationRole: 'tradable', isLiquid: true, autoUpdatePrice: true,
    lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
  await plantWithPlan('ready');
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText(/^Il piano di accumulo: 12 mesi da /)).toBeVisible({ timeout: 30_000 });
  await expect(card.getByText(/da creare/)).toHaveCount(0);
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });
  const same = await assetsWithIsin();
  expect(same.map((a) => a.id)).toEqual(['e2e-airone-before']);
  const plans = await ownerPlans();
  expect((plans[0].positions as Array<{ buyAssetId: string; targetPercentage: number }>).find((p) => p.buyAssetId === 'e2e-airone-before')?.targetPercentage).toBeGreaterThan(0);
});

// The swap (owner, 2026-11-20). Mutation that turns it red: the swap not carried onto the plan's sale.
// Month 1 here also buys with the rata, so it reads «Da fare»: «Scambio da fare» is a month of swaps alone (unit tests).
test('a swap → the summary names it; the plan sells and buys the new ETF in month 1, and the Calendario shows it there', async ({ page }) => {
  await plantWithPlan('ready', SWAP_ROWS);
  await fakeQuotes(page, 0);
  const card = await openApply(page);
  await expect(card.getByText(/, scambio a .*: vendi Apple Inc. e compri ETF airone/)).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });

  const created = await assetsWithIsin();
  expect(created).toHaveLength(1);
  const plans = await ownerPlans();
  expect(plans).toHaveLength(1);
  const disposals = plans[0].disposals as Array<{ assetId: string; monthIndex: number; reinvestAssetId?: string }>;
  expect(disposals.find((d) => d.assetId === 'seed-aapl')).toMatchObject({ monthIndex: 1, reinvestAssetId: created[0].id });
  const installments = plans[0].installments as Array<{ index: number; lines: Array<{ assetId: string; plannedQuantity: number; swap?: boolean }> }>;
  const swapLine = installments[0].lines.find((line) => line.swap);
  expect(swapLine).toMatchObject({ assetId: created[0].id });
  expect(swapLine!.plannedQuantity).toBeGreaterThan(0);
  // No rata ever buys the new ETF: its quota is the swap alone.
  expect(installments.flatMap((i) => i.lines).filter((line) => line.assetId === created[0].id && !line.swap)).toEqual([]);

  await page.goto('/dashboard/allocation?tab=accumulo');
  await page.getByRole('region', { name: 'Questo mese' }).getByRole('button', { name: 'Calendario' }).click();
  const dialog = page.getByRole('dialog', { name: 'Calendario' });
  await dialog.getByRole('listitem').first().getByRole('button').click();
  await expect(dialog.getByText(NEW_NAME).first()).toBeVisible({ timeout: 15_000 });
});

// Money and exposure (2026-12-03): 28 € of 100 in a fund that invests 90 in equities and 60 in bonds. Mutations that turn
// it red: the targets written as money (`buildTargetsFromProposal` at the click); the mix left out of the created asset.
test('a fund with leverage: the report says the exposure, the click writes it in the targets and on the instrument', async ({ page }) => {
  const mix = { composition: [{ assetClass: 'equity' as const, percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds' as const, percentage: 40 }], leverageRatio: 1.5 };
  await plantWithPlan('ready', SEED_ROWS, {
    instruments: [
      { ref: 'S1', kind: 'held', name: 'Vanguard FTSE All-World', assetClass: 'equity', assetId: 'seed-vwce' },
      { ref: 'S2', kind: 'held', name: 'Apple Inc.', assetClass: 'equity', assetId: 'seed-aapl' },
      { ref: 'N1', kind: 'new', name: NEW_NAME, assetClass: 'equity', symbols: [NEW_SYMBOL], prefill: { name: NEW_NAME, ticker: '', isin: NEW_ISIN, type: 'etf', assetClass: 'equity', subCategory: 'Efficiente', ...mix } },
    ],
    held: SEED_HELD,
  });
  const { db } = await admin();
  const advice = db.collection('allocationAdvice').doc(UID);
  const report = (await advice.get()).get('report');
  report.proposal.classes[0].subTargets = [{ name: 'World', targetPercentage: 60 }, { name: 'Efficiente', targetPercentage: 40, instrument: `${NEW_NAME} (AIRO, ${NEW_ISIN})` }];
  await advice.update({
    'report.proposal': report.proposal,
    'instruments.candidates': { sleeves: [{ assetClass: 'equity', subTarget: 'Efficiente', candidates: [{ name: NEW_NAME, isin: NEW_ISIN, ticker: 'AIRO', exchange: 'Borsa Italiana', note: 'Finto.', exposure: { equity: 90, bonds: 60 } }] }] },
  });
  await fakeQuotes(page, 0);

  await openReport(page, '?pagina=allocazione');
  const block = bookCard(page).locator('[data-proposal-exposure]').first();
  await expect(block).toContainText('per 100 € investiti, 90 € in Azioni e 60 € in Obbligazioni');
  await expect(block).toContainText('114,0%');

  const card = await openApply(page);
  await expect(card.getByText(/sommano 114,0%/)).toBeVisible();
  await expect(card.getByText(/1 strumento da creare/)).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
  await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });

  const targets = (await db.collection('assetAllocationTargets').doc(UID).get()).get('targets');
  expect(targets.equity).toMatchObject({ targetPercentage: 67.2, subTargets: { World: 62.5, Efficiente: 37.5 } });
  expect(targets.bonds.targetPercentage).toBe(46.8);
  const created = await assetsWithIsin();
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({ type: 'etf', subCategory: 'Efficiente', ...mix });

  // The Piano of Allocazione buys it, and names the leverage the orders reach (2026-12-03; since 2026-12-08 the
  // amounts are the class plan's and nothing is sold to pay for it). Mutation that turns it red:
  // the page's gate back to `hasLeveragedExposure` alone — the class plan names no leverage.
  await page.goto('/dashboard/allocation');
  await expect(page.getByText(/compra .*la leva risultante è 1,\d+×/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/parte di un ordine da/).first()).toBeVisible();
  // The targets do not name real estate: the house is not what pays for it.
  await expect(page.getByRole('list', { name: 'Operazioni del ribilanciamento' })).not.toContainText('Immobili');
});

// A fund ALREADY HELD whose bond leg has no sub-category, and a proposal that divides Obbligazioni (owner, 2026-12-07):
// the page says before the click which name the leg takes, the click writes it on the instrument and the same row in
// the targets. Mutations that turn it red: the service not called in `save` (the leg stays nameless, the row holds 0 €);
// the row named after the sleeve instead of the fund's ticker.
test('a held fund whose leg has no name: «Applica» names the leg in Patrimonio and writes the same row in the targets', async ({ page }) => {
  const HELD_ID = 'e2e-ornitorinco-9060';
  const HELD_NAME = 'ETF ornitorinco 90/60';
  const { db } = await admin();
  const heldRef = db.collection('assets').doc(HELD_ID);
  const base = (await db.collection('assets').doc('seed-vwce').get()).data()!;
  await heldRef.set({
    ...base, ticker: 'ORNI.MI', name: HELD_NAME, isin: 'IE00TEST0017', quantity: 10, averageCost: 100, currentPrice: 100, subCategory: 'Efficiente',
    leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40 }],
  });
  try {
    await plant('ready', 'headings');
    const advice = db.collection('allocationAdvice').doc(UID);
    const report = (await advice.get()).get('report');
    report.proposal.classes = [
      { assetClass: 'equity', targetPercentage: 70, rationale: 'Orizzonte lungo.', subTargets: [{ name: 'World', targetPercentage: 80 }, { name: 'Efficiente', targetPercentage: 20, instrument: `${HELD_NAME} (IE00TEST0017)` }] },
      { assetClass: 'bonds', targetPercentage: 30, rationale: 'La parte che frena.', subTargets: [{ name: 'Breve', targetPercentage: 100 }] },
    ];
    await advice.update({ 'report.proposal': report.proposal });

    const card = await openApply(page);
    await expect(card.locator('[data-leg-name]')).toHaveText(`In Patrimonio la parte in Obbligazioni di «${HELD_NAME}» prende la sottocategoria «ORNI», la stessa riga dei target.`);
    await expect(card.locator('#apply-targets')).toBeEnabled();
    await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
    await expect.poll(async () => (await advice.get()).get('status'), { timeout: 30_000 }).toBe('applied');

    // The leg alone took the name: the rest of the instrument is as it was.
    const written = (await heldRef.get()).data()!;
    expect(written.composition).toEqual([{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'ORNI' }]);
    expect(written).toMatchObject({ ticker: 'ORNI.MI', isin: 'IE00TEST0017', subCategory: 'Efficiente', leverageRatio: 1.5, quantity: 10, averageCost: 100 });
    // 14 of 100 in the fund: 12,6 of equities and 8,4 of bonds, on the row the leg now carries.
    const targets = (await db.collection('assetAllocationTargets').doc(UID).get()).get('targets');
    expect(targets.bonds.subCategoryConfig.categories).toEqual(['Breve', 'ORNI']);
    expect(targets.bonds.targetPercentage).toBe(38.4);
    expect(targets.bonds.subTargets.ORNI).toBeCloseTo(21.87, 1);
    expect(targets.bonds.subTargets.Breve + targets.bonds.subTargets.ORNI).toBeCloseTo(100, 9);
  } finally {
    await heldRef.delete();
  }
});

// The instruments the user chose in Impostazioni (2026-12-02): «Single Stock» holds Apple, owned, and «Alfa», with a
// ticker and not owned. Mutation that turns it red: the write without the current targets
// (`buildTargetsFromProposal(proposal)` in ConsulenteReport's `save`).
test('the specific assets the user chose stay in the targets; the one with a ticker is created as a stock and bought', async ({ page }) => {
  const single = {
    targetPercentage: 20, specificAssetsEnabled: true,
    specificAssets: [{ name: 'Apple Inc.', targetPercentage: 60 }, { name: PINNED_NAME, targetPercentage: 40, instrument: PINNED_TICKER }],
  };
  const { db } = await admin();
  await db.collection('assetAllocationTargets').doc(UID).update({
    targets: { ...SEED_TARGETS, equity: { targetPercentage: 60, subCategoryConfig: { enabled: true, categories: ['World', 'Single Stock'] }, subTargets: { World: { targetPercentage: 80 }, 'Single Stock': single } } },
  });
  await plantWithPlan('ready', PINNED_ROWS, PINNED_FACTS);
  // The proposal moves the class and the sub-category's weight, and keeps its name.
  const advice = db.collection('allocationAdvice').doc(UID);
  const report = (await advice.get()).get('report');
  report.proposal.classes[0].subTargets = [{ name: 'World', targetPercentage: 70 }, { name: 'Single Stock', targetPercentage: 30 }];
  await advice.update({ 'report.proposal': report.proposal });
  await page.route('**/api/prices/quote*', (route) => {
    const symbol = new URL(route.request().url()).searchParams.get('ticker') ?? '';
    return route.fulfill({ json: { symbol, price: 50, currency: 'EUR', quoteType: 'EQUITY', name: 'Alfa S.p.A.', quotedAt: new Date().toISOString() } });
  });

  try {
    const card = await openApply(page);
    await expect(card.getByText('Restano i 2 strumenti che hai scelto tu.')).toBeVisible();
    await expect(card.getByText(/1 strumento da creare/)).toBeVisible({ timeout: 30_000 });
    await card.getByRole('button', { name: 'Applica alle impostazioni' }).click();
    await expect(card.getByText('Piano creato.')).toBeVisible({ timeout: 30_000 });

    const equity = (await db.collection('assetAllocationTargets').doc(UID).get()).get('targets.equity');
    expect(equity.targetPercentage).toBe(70);
    expect(equity.subTargets['Single Stock']).toEqual({ ...single, targetPercentage: 30 });

    const created = await pinnedAssets();
    expect(created).toHaveLength(1);
    expect(created[0].data()).toMatchObject({ name: PINNED_NAME, type: 'stock', quantity: 0, createdEmpty: true, autoUpdatePrice: true, subCategory: 'Single Stock' });
    const plans = await ownerPlans();
    expect((plans[0].positions as Array<{ buyAssetId: string }>).map((p) => p.buyAssetId)).toContain(created[0].id);

    await page.goto('/dashboard/allocation?tab=accumulo');
    await expect(page.getByRole('region', { name: 'Portafoglio modello' })).toContainText(PINNED_TICKER, { timeout: 60_000 });
  } finally {
    for (const asset of await pinnedAssets()) await asset.ref.delete();
  }
});
