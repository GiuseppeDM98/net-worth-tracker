/**
 * No axis label of a chart runs past the left or the right edge of its own plot, at 390 and at 1440: the figure
 * of a tick on the left, the last date on the right (doc/guide/grafici.md § Recharts). Recharts moves the last
 * date inside by the width it MEASURES, in the page's font; the label is in Geist Mono, wider, and the svg clips
 * the difference. The room is `margin.right`, and nothing else says it is missing: until 2026-12-24 «dic 26» lost
 * its last figure under the savings rate, two charts of Andamento storico, FIRE's Dettaglio, the rolling charts, Storico's monthly drivers, a category's Scheda in Analisi and Patrimonio › Andamento.
 *
 * Only a browser can prove it. The base account has two snapshots and no series worth an axis, so this file plants
 * an account of its own, 25 months up to today; the documents go in `afterAll`, the login (shared by the workers) stays.
 * Seen red on 2026-12-24 on each of those charts, one margin at a time.
 */
import { test, expect, type Page } from '@playwright/test';
import { atRest } from './atRest';
import { AUTH_EMULATOR_HOST, BASE_PROJECT_ID, pointAdminAtEmulator } from './emulator';
import { setClaims } from './registeredAccount';

pointAdminAtEmulator();

const UID = 'e2e-chart-labels';
const EMAIL = 'e2e-chart-labels@example.com';
const PASSWORD = 'test1234';
/** 25, not a round two years: Patrimonio's monthly axis prints one month in four from the first, so the last one is printed. */
const MONTHS = 25;
const OWNED = ['assets', 'monthly-snapshots', 'expenses', 'expenseCategories'];
const KEYED = ['assetAllocationTargets', 'dashboardOverviewSummaries', 'storicoSummaries', 'analisiSummaries', 'performance-cache', 'userPreferences', 'users'];

test.describe.configure({ timeout: 120_000 });
test.use({ storageState: { cookies: [], origins: [] }, contextOptions: { reducedMotion: 'reduce' } });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

async function clear(db: FirebaseFirestore.Firestore) {
  for (const name of OWNED) {
    const { docs } = await db.collection(name).where('userId', '==', UID).get();
    await Promise.all(docs.map((doc) => doc.ref.delete()));
  }
  await Promise.all(KEYED.map((name) => db.collection(name).doc(UID).delete()));
}

/** Auth is shared by every worker: the account exists once, and a second worker finds it there. */
async function ensureLogin() {
  const res = await fetch(`http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/projects/${BASE_PROJECT_ID}/accounts`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: UID, email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) expect(await res.text()).toMatch(/DUPLICATE_LOCAL_ID|EMAIL_EXISTS/);
  await setClaims(UID, { registered: true });
}

test.beforeAll(async () => {
  await ensureLogin();
  const db = await admin();
  await clear(db);
  const now = new Date();
  const stamp = { createdAt: now, updatedAt: now };
  const category = { income: `${UID}-stipendio`, fixed: `${UID}-casa` };
  const priceOf = (k: number) => 100 + k + [0, 4, 1, -3, -5, 2][k % 6];
  const batch = db.batch();
  batch.set(db.collection('assets').doc(`${UID}-fondo`), {
    userId: UID, name: 'Fondo Narvalo', ticker: 'NARV', type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 1000, averageCost: 100,
    currentPrice: priceOf(MONTHS - 1), lastPriceUpdate: now, ...stamp,
  });
  batch.set(db.collection('assetAllocationTargets').doc(UID), { userId: UID, withdrawalRate: 4, userAge: 40, targets: { equity: { targetPercentage: 100 } } });
  batch.set(db.collection('expenseCategories').doc(category.income), { userId: UID, name: 'Stipendio Fenicottero', type: 'income', subCategories: [], ...stamp });
  batch.set(db.collection('expenseCategories').doc(category.fixed), { userId: UID, name: 'Casa Ornitorinco', type: 'fixed', subCategories: [], ...stamp });
  for (let k = 0; k < MONTHS; k++) {
    // Noon of the first: never beside midnight, in the same month under every clock.
    const day = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - k), 1, 12);
    const [year, month, value] = [day.getFullYear(), day.getMonth() + 1, priceOf(k) * 1000];
    batch.set(db.collection('monthly-snapshots').doc(`${UID}-${year}-${month}`), {
      userId: UID, year, month, totalNetWorth: value, liquidNetWorth: value, illiquidNetWorth: 0, byAssetClass: { equity: value }, assetAllocation: { equity: 100 },
      byAsset: [{ assetId: `${UID}-fondo`, ticker: 'NARV', name: 'Fondo Narvalo', quantity: 1000, price: priceOf(k), totalValue: value }], createdAt: day,
    });
    const row = { userId: UID, currency: 'EUR', date: day, ...stamp };
    batch.set(db.collection('expenses').doc(`${UID}-in-${k}`), { ...row, type: 'income', categoryId: category.income, categoryName: 'Stipendio Fenicottero', amount: 2500 });
    batch.set(db.collection('expenses').doc(`${UID}-out-${k}`), { ...row, type: 'fixed', categoryId: category.fixed, categoryName: 'Casa Ornitorinco', amount: -(2000 + (k % 3) * 100) });
  }
  await batch.commit();
});

test.afterAll(async () => {
  await clear(await admin());
});

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(EMAIL);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Accedi', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

/** Every label a chart of the page prints outside its own svg, as «chart: label, px», and how many charts have an axis. */
async function readAxes(page: Page) {
  return page.locator('main').evaluate((main) => {
    const charts = [...main.querySelectorAll('svg.recharts-surface')].filter((svg) => svg.querySelector('.recharts-cartesian-axis-tick-value'));
    const cut = charts.flatMap((svg) => {
      const box = svg.getBoundingClientRect();
      const name = (svg.getAttribute('aria-label') ?? svg.closest('[aria-label]')?.getAttribute('aria-label') ?? '?').slice(0, 40);
      return [...svg.querySelectorAll('.recharts-cartesian-axis-tick-value')].flatMap((label) => {
        const { left, right } = label.getBoundingClientRect();
        const over = Math.max(right - box.right, box.left - left);
        // On the right half a pixel is rounding: a whole one let «2076» pass at 0,6 and «2031» be cut. On the left a
        // whole one, because Recharts rounds the width of an `auto` axis, up to half a pixel under its label.
        return right - box.right > 0.5 || box.left - left > 1 ? [`${name}: «${label.textContent}», ${over.toFixed(1)}px`] : [];
      });
    });
    return { charts: charts.length, cut };
  });
}

/** Below 1440 the tiles after the first are closed rows, and a closed row holds no chart. */
const openRows = async (page: Page) => {
  const all = page.getByRole('button', { name: 'Apri tutte', exact: true });
  if (page.viewportSize()!.width < 1440) await all.click({ timeout: 45_000 });
};

const openSection = async (page: Page, name: RegExp) => {
  const trigger = page.locator('main').getByRole('button', { name });
  await expect(trigger).toBeVisible({ timeout: 45_000 });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
};
const openDettaglio = (page: Page) => openSection(page, /^Dettaglio/);

const choose = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).or(page.getByRole('tab', { name, exact: true })).or(page.getByRole('button', { name, exact: true })).first().click({ timeout: 45_000 });

/** What each page shows once opened: at least `charts` plots with an axis, or the reading is of nothing. */
const PAGES: Array<{ name: string; path: string; charts: number; open: (page: Page) => Promise<void> }> = [
  {
    name: 'Analisi, month by month',
    path: '/dashboard/analisi',
    charts: 5,
    open: async (page) => {
      await choose(page, 'Storico');
      await openSection(page, /^Confronto annuale/);
      await openDettaglio(page);
      await page.getByLabel('Granularità temporale').getByText('Mese', { exact: true }).click();
      // «Per tipo» draws the lines of «Per categoria» until its other view is chosen: a plot of its own.
      await page.getByLabel('Vista valore o composizione').getByText('%', { exact: true }).click();
    },
  },
  {
    name: 'Analisi, a category’s Scheda',
    path: '/dashboard/analisi',
    charts: 1,
    open: (page) => page.getByRole('region', { name: 'Dove vanno i soldi', exact: true }).getByRole('button', { name: /^Casa Ornitorinco/ }).first().click({ timeout: 45_000 }),
  },
  { name: 'FIRE, Scenari and Dettaglio', path: '/dashboard/fire-simulations', charts: 3, open: openDettaglio },
  { name: 'FIRE, Ventaglio', path: '/dashboard/fire-simulations', charts: 1, open: (page) => choose(page, 'Ventaglio') },
  { name: 'Coast FIRE', path: '/dashboard/fire-simulations', charts: 1, open: (page) => choose(page, 'Coast FIRE').then(() => openRows(page)) },
  {
    name: 'Monte Carlo',
    path: '/dashboard/fire-simulations',
    charts: 2,
    open: async (page) => {
      await choose(page, 'Monte Carlo');
      await openRows(page);
      await openDettaglio(page);
    },
  },
  {
    name: 'Storico',
    path: '/dashboard/history',
    charts: 5,
    open: async (page) => {
      await openRows(page);
      await page.getByRole('checkbox', { name: 'Seleziona Fondo Narvalo' }).first().click();
      await openDettaglio(page);
    },
  },
  {
    name: 'Patrimonio, Andamento',
    path: '/dashboard/assets?tab=andamento&anno=storico',
    charts: 1,
    open: async (page) => {
      // A phone draws the line inside the row it belongs to; at 1440 the first row's is already there.
      if (page.viewportSize()!.width < 1440) await page.getByRole('list', { name: 'Strumenti, mese per mese' }).getByRole('button', { name: /Fondo Narvalo/ }).first().click({ timeout: 45_000 });
    },
  },
  {
    // The whole history: «YTD» in January is one point, which Recharts prints in the middle, never on the edge.
    name: 'Rendimenti',
    path: '/dashboard/performance',
    charts: 3,
    open: async (page) => {
      await choose(page, 'Storico');
      await openDettaglio(page);
    },
  },
];

for (const { name, path, charts, open } of PAGES) {
  test(`${name}: no axis label is cut, at 390 and at 1440`, async ({ page }) => {
    await signIn(page);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await open(page);
      // The charts load on demand and an axis takes its width after the first frame: all of them there, then still, the fonts in.
      await expect.poll(async () => (await readAxes(page)).charts, { message: `charts with an axis at ${width}`, timeout: 30_000 }).toBeGreaterThanOrEqual(charts);
      // `skeletons: false`: Rendimenti's Benchmark may still be waiting for the network, and it draws no chart of Recharts.
      await atRest(page.locator('main'), { skeletons: false });
      expect((await readAxes(page)).cut, `labels cut at ${width}`).toEqual([]);
    }
  });
}
