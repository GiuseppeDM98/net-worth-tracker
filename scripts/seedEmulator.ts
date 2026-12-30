/**
 * Seed the LOCAL Firebase Emulator Suite with a synthetic test account.
 *
 * Run via `npm run emulators:seed` (which sets FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST
 * so the Admin SDK routes to the emulators — NEVER to production). Self-contained: it inits its own
 * Admin app with the demo project id and does not import the app's `lib/firebase/admin`.
 *
 * Idempotent: deterministic doc ids (`seed-*`) are overwritten on every run, and the test user is
 * created-or-updated. Safe to re-run whenever you want a clean, known dataset.
 *
 * What it creates (userId = `test-user-1`):
 *   - one Auth user (email/password below);
 *   - 4 ledger assets with quantity > 0 (etf/stock/bond/crypto) → the Fase B migration turns each
 *     into a baseline BUY — plus a cash account (for trade settlements) and a primary residence;
 *   - minimal allocation settings, a few expense categories + expenses, and two monthly snapshots
 *     so the dashboard/history render with realistic figures.
 */

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { INSTRUMENT_PROFILE_CACHE_COLLECTION, instrumentProfileFixtureDocuments } from './instrumentProfileFixtures';
import { BTP_YIELD_CACHE_COLLECTION, BTP_YIELD_CACHE_DOC, btpYieldFixtureDocument } from './btpYieldFixture';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error(
    'Refusing to seed: FIRESTORE_EMULATOR_HOST is not set. Run this via `npm run emulators:seed` ' +
      '(with the emulators started via `npm run emulators`).'
  );
  process.exit(1);
}

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-net-worth';
const TEST_UID = 'test-user-1';
const TEST_EMAIL = 'test@example.com';
const TEST_PASSWORD = 'test1234';

const app = initializeApp({ projectId: PROJECT_ID });
const db = getFirestore(app);
const auth = getAuth(app);

const now = new Date();
const thisMonth = { year: now.getFullYear(), month: now.getMonth() + 1 };
const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15);
const prevMonth = { year: prev.getFullYear(), month: prev.getMonth() + 1 };

/** Base fields shared by every seeded asset. */
function assetBase() {
  return { userId: TEST_UID, lastPriceUpdate: now, createdAt: now, updatedAt: now };
}

async function seedAuthUser(): Promise<void> {
  try {
    await auth.createUser({ uid: TEST_UID, email: TEST_EMAIL, password: TEST_PASSWORD });
    console.info(`  ✓ created Auth user ${TEST_EMAIL}`);
  } catch (error: unknown) {
    // Re-runnable: if the user already exists, just reset its email/password.
    const code = (error as { code?: string }).code;
    if (code === 'auth/uid-already-exists' || code === 'auth/email-already-exists') {
      await auth.updateUser(TEST_UID, { email: TEST_EMAIL, password: TEST_PASSWORD });
      console.info(`  ✓ updated existing Auth user ${TEST_EMAIL}`);
    } else {
      throw error;
    }
  }
  await auth.setCustomUserClaims(TEST_UID, { registered: true });
}

async function seedAssets(): Promise<void> {
  const assets: { id: string; data: Record<string, unknown> }[] = [
    {
      id: 'seed-vwce',
      data: {
        ...assetBase(),
        ticker: 'VWCE.DE',
        name: 'Vanguard FTSE All-World',
        type: 'etf',
        assetClass: 'equity',
        currency: 'EUR',
        quantity: 20,
        averageCost: 95,
        currentPrice: 110,
        isin: 'IE00BK5BQT80',
        // Classified so Allocazione has a class that OPENS: without a sub-category no class row is
        // expandable, and `e2e/allocation.spec.ts` cannot reach the two levels below it.
        subCategory: 'World',
      },
    },
    {
      id: 'seed-aapl',
      data: {
        ...assetBase(),
        ticker: 'AAPL',
        name: 'Apple Inc.',
        type: 'stock',
        assetClass: 'equity',
        currency: 'USD',
        quantity: 10,
        averageCost: 150,
        currentPrice: 190,
        currentPriceEur: 175,
        subCategory: 'Single Stock',
      },
    },
    {
      id: 'seed-btp',
      data: {
        ...assetBase(),
        ticker: 'BTP',
        name: 'BTP Valore 2030',
        type: 'bond',
        assetClass: 'bonds',
        currency: 'EUR',
        quantity: 5,
        averageCost: 98,
        currentPrice: 101,
        // The government-bond rate, so the dividend form's withholding proposal can be pinned
        // to the instrument's own rate (e2e/cashflow.dividendi.spec.ts).
        taxRate: 12.5,
        isin: 'IT0005547408',
      },
    },
    {
      id: 'seed-btc',
      data: {
        ...assetBase(),
        ticker: 'BTC',
        name: 'Bitcoin',
        type: 'crypto',
        assetClass: 'crypto',
        currency: 'EUR',
        quantity: 0.5,
        averageCost: 38000,
        currentPrice: 55000,
      },
    },
    {
      // A fondo pensione tracked "the old way", BEFORE the pensionFund AssetType existed: an `etf`
      // whose euro value sits in `quantity` at price 1. This is the exact shape real users have, and
      // the pensionFund conversion path starts from it — a type edit, never a
      // delete + recreate, because monthly snapshots are keyed by assetId.
      //
      // It is deliberately a LEDGER type, so the Fase B migration gives it a baseline BUY. That
      // orphan baseline is the whole point of the fixture: it survives the conversion. It is an
      // opening position, not a purchase — `computeInvestedCapital` skips every baseline since
      // 2026-09-20, whatever the asset type.
      id: 'seed-pension-legacy',
      data: {
        ...assetBase(),
        ticker: 'FONDOPENSIONE',
        name: 'Fondo Pensione Aperto (tracciato come ETF)',
        type: 'etf',
        assetClass: 'equity',
        currency: 'EUR',
        quantity: 12000,
        averageCost: 1,
        currentPrice: 1,
        autoUpdatePrice: false,
        stampDutyExempt: true,
        isLiquid: false,
      },
    },
    {
      id: 'seed-cash',
      data: {
        ...assetBase(),
        ticker: 'CASH',
        name: 'Conto Corrente',
        type: 'cash',
        assetClass: 'cash',
        currency: 'EUR',
        quantity: 8000,
        currentPrice: 1,
        subCategory: 'Conto Corrente',
      },
    },
    {
      id: 'seed-home',
      data: {
        ...assetBase(),
        ticker: 'CASA',
        name: 'Abitazione principale',
        type: 'realestate',
        assetClass: 'realestate',
        currency: 'EUR',
        quantity: 1,
        currentPrice: 250000,
        isPrimaryResidence: true,
        isLiquid: false,
      },
    },
  ];

  await Promise.all(assets.map((a) => db.collection('assets').doc(a.id).set(a.data)));
  console.info(`  ✓ ${assets.length} assets (5 ledger incl. legacy pension fund + cash + home)`);
}

async function seedSettings(): Promise<void> {
  await db.collection('assetAllocationTargets').doc(TEST_UID).set({
    userId: TEST_UID,
    laborIncomeCategoryIds: ['seed-cat-income'],
    targets: {
      // Sub-targets on equity ONLY: Allocazione's plans descend class → sub-category → instrument,
      // and a fixture with no sub-target can only ever prove the class level (the reason the page
      // had no browser spec at all until 2026-09-21). The two sleeves match `seed-vwce` and
      // `seed-aapl`; bonds and crypto stay flat on purpose, so both shapes are covered.
      equity: { targetPercentage: 60, subTargets: { World: { targetPercentage: 80 }, 'Single Stock': { targetPercentage: 20 } } },
      bonds: { targetPercentage: 30 },
      crypto: { targetPercentage: 10 },
    },
  });
  console.info('  ✓ allocation settings');
}

async function seedCategoriesAndExpenses(): Promise<void> {
  const categories = [
    { id: 'seed-cat-income', name: 'Stipendio', type: 'income', subCategories: [{ id: 'sub-salary', name: 'Salario' }] },
    { id: 'seed-cat-food', name: 'Alimentari', type: 'variable', subCategories: [] },
    { id: 'seed-cat-home', name: 'Casa', type: 'fixed', subCategories: [] },
  ];
  await Promise.all(
    categories.map((c) =>
      db.collection('expenseCategories').doc(c.id).set({
        userId: TEST_UID,
        name: c.name,
        type: c.type,
        subCategories: c.subCategories,
        createdAt: now,
        updatedAt: now,
      })
    )
  );

  const expenses = [
    { id: 'seed-exp-income', type: 'income', categoryId: 'seed-cat-income', categoryName: 'Stipendio', amount: 2500 },
    { id: 'seed-exp-food', type: 'variable', categoryId: 'seed-cat-food', categoryName: 'Alimentari', amount: -320 },
    { id: 'seed-exp-rent', type: 'fixed', categoryId: 'seed-cat-home', categoryName: 'Casa', amount: -800 },
  ];
  await Promise.all(
    expenses.map((e) =>
      db.collection('expenses').doc(e.id).set({
        userId: TEST_UID,
        type: e.type,
        categoryId: e.categoryId,
        categoryName: e.categoryName,
        amount: e.amount,
        currency: 'EUR',
        // The 5th, or today when the month is younger than that: a row dated after «today» is a
        // FUTURE row, and from the 1st to the 4th a fresh seed left FIRE, Coast and Storico's Driver
        // with no spending to date (five specs red on 2026-10-04, on develop too).
        date: new Date(now.getFullYear(), now.getMonth(), Math.min(5, now.getDate())),
        createdAt: now,
        updatedAt: now,
      })
    )
  );
  console.info(`  ✓ ${categories.length} categories + ${expenses.length} expenses`);
}

async function seedSnapshots(): Promise<void> {
  const byAsset = [
    { assetId: 'seed-vwce', ticker: 'VWCE.DE', name: 'Vanguard FTSE All-World', quantity: 20, price: 110, totalValue: 2200 },
    { assetId: 'seed-aapl', ticker: 'AAPL', name: 'Apple Inc.', quantity: 10, price: 175, totalValue: 1750 },
    { assetId: 'seed-btp', ticker: 'BTP', name: 'BTP Valore 2030', quantity: 5, price: 101, totalValue: 505 },
    { assetId: 'seed-btc', ticker: 'BTC', name: 'Bitcoin', quantity: 0.5, price: 55000, totalValue: 27500 },
    { assetId: 'seed-pension-legacy', ticker: 'FONDOPENSIONE', name: 'Fondo Pensione Aperto (tracciato come ETF)', quantity: 12000, price: 1, totalValue: 12000 },
    { assetId: 'seed-cash', ticker: 'CASH', name: 'Conto Corrente', quantity: 8000, price: 1, totalValue: 8000 },
    { assetId: 'seed-home', ticker: 'CASA', name: 'Abitazione principale', quantity: 1, price: 250000, totalValue: 250000 },
  ];
  const total = byAsset.reduce((s, a) => s + a.totalValue, 0);
  const illiquid = 250000;
  // The previous month's own copy, Bitcoin 2% lower (55.000 ÷ 1,02): Patrimonio › Andamento reads
  // «+2,0» in the current month's column, whatever the month — every other unit price stays flat.
  // The totals are not touched (doc/guide/e2e-emulatori.md).
  const prevByAsset = byAsset.map((row) => (row.assetId === 'seed-btc' ? { ...row, price: 53921.57, totalValue: 26960.78 } : row));

  const snapshots = [
    { ...prevMonth, factor: 0.98, byAsset: prevByAsset },
    { ...thisMonth, factor: 1, byAsset },
  ];
  await Promise.all(
    snapshots.map((s) =>
      db.collection('monthly-snapshots').doc(`${TEST_UID}-${s.year}-${s.month}`).set({
        userId: TEST_UID,
        year: s.year,
        month: s.month,
        totalNetWorth: Math.round(total * s.factor),
        liquidNetWorth: Math.round((total - illiquid) * s.factor),
        illiquidNetWorth: illiquid,
        byAssetClass: {
          equity: Math.round(15950 * s.factor),
          bonds: Math.round(505 * s.factor),
          crypto: Math.round(27500 * s.factor),
          cash: 8000,
          realestate: illiquid,
        },
        byAsset: s.byAsset,
        assetAllocation: { equity: 15950, bonds: 505, crypto: 27500, cash: 8000, realestate: illiquid },
        createdAt: new Date(s.year, s.month - 1, 28),
      })
    )
  );
  console.info(`  ✓ ${snapshots.length} monthly snapshots`);
}

/**
 * A fresh Yahoo profile for every quoted ticker of the assets above, so the Esposizione tile
 * never sends the route to the network (`scripts/instrumentProfileFixtures.ts`; the Playwright
 * global setup re-stamps them on every run, since an empty answer lives 24 hours).
 */
async function seedInstrumentProfiles(): Promise<void> {
  const documents = instrumentProfileFixtureDocuments(now);
  await Promise.all(documents.map((fixture) => db.collection(INSTRUMENT_PROFILE_CACHE_COLLECTION).doc(encodeURIComponent(fixture.ticker)).set(fixture.data)));
  console.info(`  ✓ ${documents.length} instrument profiles (${documents.map((fixture) => fixture.ticker).join(', ')})`);
}

/**
 * The ten-year BTP's yield, the default risk-free rate of Rendimenti: the document the snapshot
 * cron writes in production, with invented yields (`scripts/btpYieldFixture.ts`).
 */
async function seedBtpYield(): Promise<void> {
  const document = btpYieldFixtureDocument(now);
  await db.collection(BTP_YIELD_CACHE_COLLECTION).doc(BTP_YIELD_CACHE_DOC).set(document);
  console.info(`  ✓ BTP yield (${document.monthlyRates.length} months)`);
}

/** These writes go around the app: a page summary kept from earlier the same day would open its page on the old figures. */
async function dropPageSummaries(): Promise<void> {
  await Promise.all(['dashboardOverviewSummaries', 'storicoSummaries', 'analisiSummaries'].map((name) => db.collection(name).doc(TEST_UID).delete()));
}

async function main(): Promise<void> {
  console.info(`\nSeeding emulator (project ${PROJECT_ID}) …`);
  await seedAuthUser();
  await seedAssets();
  await seedSettings();
  await seedCategoriesAndExpenses();
  await seedSnapshots();
  await seedInstrumentProfiles();
  await seedBtpYield();
  await dropPageSummaries();
  console.info('\n✅ Seed complete.');
  console.info('   Login:  ' + TEST_EMAIL + '  /  ' + TEST_PASSWORD);
  console.info('   Open the app with `npm run dev:emulator`, then log in with the above.');
  console.info('   Opening /dashboard/assets fires the ledger migration (creates 5 baselines).');
  console.info('   `seed-pension-legacy` is a fondo pensione tracked the OLD way (an etf, value in');
  console.info('   quantity at price 1) — the starting point of the pensionFund conversion path.\n');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
