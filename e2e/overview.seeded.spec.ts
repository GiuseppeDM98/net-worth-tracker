/**
 * The Panoramica with its figures in the HTML: for whom the server renders them, how the page takes the stage's
 * place, and that a click inside the app never waits for the server, nor leaves the app without a network (doc/guide/panoramica.md § The figures in the
 * HTML). Run on the base account; nothing is written. The clicks are tests of the production build alone.
 *
 * Seen red with: the session's uid no longer compared with the viewer the browser names (the foreign cookie reads
 * a figure); `loading.tsx` removed (the click waits for the held request); `experimental.useOffline` off (the click offline lands on the browser's error page); a kept
 * copy written on the way back (no request leaves); `AnswerBoundary` removed (the app gives way to «This page couldn't load»).
 */
import { expect, request, test, type APIResponse, type Page, type Request } from '@playwright/test';
import { afterIdle } from './atRest';
import { BASE_URL, E2E_ON_BUILD } from './emulator';
import { ACTIVE_ACCOUNT_COOKIE as ACTIVE } from './persistedCache';
import { HYDRATION_MESSAGE } from './shellBoot';
import { headlineOf, holdAuth, SESSION_COOKIE as SESSION, signedInCookies, watchVerdict, type Cookies } from './seededOverview';

const AUTH_WAIT = /aria-label="Verifica dell(?:&#x27;|&#39;|')accesso"/;

const waitOf = (page: Page) => page.getByRole('status', { name: "Verifica dell'accesso" });

/** The document as a browser holding only these cookies receives it. */
async function documentWith(cookies: Cookies): Promise<string> {
  const context = await request.newContext({ baseURL: BASE_URL, storageState: { cookies, origins: [] } });
  try {
    const response = await context.get('/dashboard');
    expect(response.ok()).toBe(true);
    return await response.text();
  } finally {
    await context.dispose();
  }
}

function expectPrivate(response: APIResponse): void {
  const header = response.headers()['cache-control'] ?? '';
  expect(header).toContain('no-store');
  // `next dev` writes `no-store` alone.
  if (E2E_ON_BUILD) expect(header).toContain('private');
}

function expectNoFigure(html: string): void {
  expect(html).toMatch(AUTH_WAIT);
  expect(html).not.toContain('€');
  expect(html).not.toContain('Verdetto del mese');
}

test('the server renders the figures for the browser they belong to, and for no other', async ({ page }) => {
  test.setTimeout(120_000);
  const cookies = await signedInCookies(page);
  const headline = (await headlineOf(page).innerText()).replace(/\.$/, '');

  // The page's own cookie jar: what this browser would receive.
  const own = await page.request.get('/dashboard');
  expectPrivate(own);
  const html = await own.text();
  expect(html).toContain(headline);
  expect(html).toContain('€');
  expectPrivate(await page.request.get('/dashboard', { headers: { RSC: '1' } }));

  const session = cookies.filter(({ name }) => name === SESSION);
  const active = cookies.find(({ name }) => name === ACTIVE)!;
  expectNoFigure(await documentWith([]));
  expectNoFigure(await documentWith(session));
  expectNoFigure(await documentWith([active]));
  // Somebody else's word beside this session: the account asked for is even the session's own.
  const [, owner] = decodeURIComponent(active.value).split(':');
  expectNoFigure(await documentWith([...session, { ...active, value: encodeURIComponent(`fenicottero:${owner}`) }]));
  // This viewer's word, on an account that granted nothing.
  expectNoFigure(await documentWith([...session, { ...active, value: encodeURIComponent(`${owner}:fenicottero`) }]));
});

test('the page takes the place of the server’s figures with no request, and the sign-out leaves none', async ({ page }) => {
  test.setTimeout(120_000);
  await signedInCookies(page);

  const messages: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') messages.push(message.text()); });
  page.on('pageerror', (error) => { messages.push(String(error)); });
  const overviewRequests: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/api/dashboard/overview')) overviewRequests.push(request.url()); });

  const readWatch = await watchVerdict(page);
  const release = await holdAuth(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(headlineOf(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('main [role="status"][aria-label="Caricamento"]')).toBeVisible();
  await expect(waitOf(page)).toHaveCount(0);
  // Hydrated, and still the stage: React has attached and nothing has moved on.
  await afterIdle(page);
  const before = { text: await headlineOf(page).innerText(), box: await headlineOf(page).boundingBox() };
  expect(await page.locator('main section.rounded-2xl').count()).toBe(0);

  release();
  await expect(page.getByRole('region', { name: 'Patrimonio' })).toBeVisible({ timeout: 45_000 });
  await afterIdle(page);
  expect(messages.filter((text) => HYDRATION_MESSAGE.test(text))).toEqual([]);
  expect(await headlineOf(page).innerText()).toBe(before.text);
  expect((await headlineOf(page).boundingBox())?.y).toBeCloseTo(before.box!.y, 0);
  expect(await readWatch()).toEqual({ opacity: 1, headline: [expect.any(Number)], strip: [] });
  expect(overviewRequests).toEqual([]);

  await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
  await page.getByRole('menuitem', { name: 'Esci' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Esci' }).click();
  await page.waitForURL(/\/login/);
  await expect.poll(async () => (await page.context().cookies()).some(({ name }) => name === ACTIVE)).toBe(false);
  expectNoFigure(await (await page.request.get('/dashboard')).text());
});

/**
 * The shell asks for a route only once the page has been quiet for a second (`ShellPrefetchGate`): a test whose premise
 * is «Panoramica is already prefetched» waits for that answer. Call it before the first navigation away.
 */
function watchPanoramicaPrefetch(page: Page): () => Promise<void> {
  let isDone = false;
  // Chromium reports some of these as failed though the router holds the answer, so both ends count. The first request
  // of a route may be its tree alone (`/_tree`): the one that carries the boundary is the one waited for.
  const settle = (request: Request) => {
    const headers = request.headers();
    if (/\/dashboard\?_rsc=/.test(request.url()) && headers['next-router-prefetch'] && headers['next-router-segment-prefetch'] !== '/_tree') isDone = true;
  };
  page.on('requestfinished', settle);
  page.on('requestfailed', settle);
  return () => expect.poll(() => isDone, { message: 'Panoramica was prefetched', timeout: 30_000 }).toBe(true);
}

test('a click on «Panoramica» shows the page while the server is still answering, and its answer moves nothing', async ({ page }) => {
  test.skip(!E2E_ON_BUILD, '`next dev` prefetches nothing: there the click has no boundary to land on.');
  test.setTimeout(120_000);
  await signedInCookies(page);
  const prefetched = watchPanoramicaPrefetch(page);
  const link = page.getByRole('navigation', { name: 'Navigazione principale' }).first().getByRole('link', { name: 'Patrimonio', exact: true });
  await link.click();
  await page.waitForURL(/\/dashboard\/assets/);
  await expect(page.locator('main h1').filter({ visible: true })).toBeVisible();
  await prefetched();
  await afterIdle(page);
  // From the middle of a page: the Panoramica opens at its top.
  await expect
    .poll(() => page.locator('#page-main').evaluate((main) => { main.scrollTo(0, 400); return main.scrollTop; }), { message: 'the tiles are in: there is something to scroll' })
    .toBeGreaterThan(100);

  // The navigation's own request, not the prefetch: that one asks for the boundary alone.
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let isAsked = false;
  await page.route(/\/dashboard\?_rsc=/, async (route) => {
    if (route.request().headers()['next-router-prefetch']) return route.continue();
    isAsked = true;
    await held;
    // Whole, not streamed: once it is answered, all of it is in the page's hands.
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.body() });
  });
  await page.evaluate(() => {
    const seen = { wait: false, busy: false };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    new MutationObserver(() => {
      if (location.pathname !== '/dashboard') return;
      const status = document.querySelector('main [role="status"][aria-label]');
      if (status?.getAttribute('aria-label') === "Verifica dell'accesso") seen.wait = true;
      if (status?.getAttribute('aria-label') === 'Caricamento') seen.busy = true;
    }).observe(document.querySelector('main')!, { subtree: true, childList: true });
  });

  await page.getByRole('navigation', { name: 'Navigazione principale' }).first().getByRole('link', { name: 'Panoramica', exact: true }).click();
  await expect(headlineOf(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Patrimonio' })).toBeVisible();
  await expect.poll(() => isAsked).toBe(true);
  // The padding of `main`: where the router's own scroll stops.
  await expect.poll(() => page.locator('#page-main').evaluate((main) => main.scrollTop)).toBeLessThanOrEqual(20);
  await afterIdle(page);

  // The answer brings figures, not another page: what the reader has opened is still there, and nothing plays again (the
  // hero's count, the curve). Every text of the page is read at every frame.
  const createSnapshot = page.getByRole('button', { name: 'Crea snapshot' }).filter({ visible: true });
  await expect(createSnapshot).toBeEnabled();
  await page.getByRole('radio', { name: '6M' }).click();
  // Still: the count of the arrival itself has ended, or its last digits would pass for something the answer moved.
  await expect
    .poll(async () => {
      const text = await page.locator('main').innerText();
      await page.waitForTimeout(500);
      return text === (await page.locator('main').innerText());
    })
    .toBe(true);
  // From half way down: an answer that scrolled to the top again would move the headline.
  await page.locator('#page-main').evaluate((main) => main.scrollTo(0, 300));
  expect(await page.locator('#page-main').evaluate((main) => main.scrollTop)).toBeGreaterThan(100);
  const before = { text: await headlineOf(page).innerText(), box: await headlineOf(page).boundingBox() };
  await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>('main')!;
    const still = { texts: [main.innerText], curves: [main.querySelectorAll('svg path').length] };
    (window as unknown as { __still: typeof still }).__still = still;
    const sample = () => {
      if (!still.texts.includes(main.innerText)) still.texts.push(main.innerText);
      const curves = main.querySelectorAll('svg path').length;
      if (!still.curves.includes(curves)) still.curves.push(curves);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  const answered = page.waitForResponse((response) => /\/dashboard\?_rsc=/.test(response.url()) && !response.request().headers()['next-router-prefetch']);
  release();
  expect(await (await answered).text(), 'the answer carries the figures').toContain('renderedAt');
  await afterIdle(page);
  await afterIdle(page);
  const still = await page.evaluate(() => (window as unknown as { __still: { texts: string[]; curves: number[] } }).__still);
  expect(still.texts).toHaveLength(1);
  expect(still.curves).toHaveLength(1);
  await expect(page.getByRole('radio', { name: '6M' })).toBeChecked();
  expect(await headlineOf(page).innerText()).toBe(before.text);
  expect((await headlineOf(page).boundingBox())?.y).toBeCloseTo(before.box!.y, 0);
  expect(await page.evaluate(() => (window as unknown as { __seen: unknown }).__seen)).toEqual({ wait: false, busy: false });
});

test('a render that lands after the reader has left does not come back as fresh', async ({ page }) => {
  test.skip(!E2E_ON_BUILD, '`next dev` prefetches nothing: there the click has no boundary to land on.');
  test.setTimeout(120_000);
  await page.clock.install();
  await signedInCookies(page);
  const prefetched = watchPanoramicaPrefetch(page);
  const sidebar = page.getByRole('navigation', { name: 'Navigazione principale' }).first();
  await sidebar.getByRole('link', { name: 'Patrimonio', exact: true }).click();
  await page.waitForURL(/\/dashboard\/assets/);
  await prefetched();
  await afterIdle(page);

  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/dashboard\?_rsc=/, async (route) => {
    if (route.request().headers()['next-router-prefetch']) return route.continue();
    await held;
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.body() });
  });
  const answered = page.waitForResponse((response) => /\/dashboard\?_rsc=/.test(response.url()) && !response.request().headers()['next-router-prefetch']);
  await sidebar.getByRole('link', { name: 'Panoramica', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Patrimonio', exact: true })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Cashflow', exact: true }).click();
  await page.waitForURL(/\/dashboard\/cashflow/);
  release();
  expect(await (await answered).text()).toContain('renderedAt');
  await afterIdle(page);

  // The copy in the browser is no longer fresh: the page has to ask, whatever the router kept.
  await page.clock.fastForward('02:00');
  const asked = page.waitForRequest(/\/api\/dashboard\/overview/);
  await page.goBack();
  await expect(page.getByRole('region', { name: 'Patrimonio', exact: true })).toBeVisible();
  await asked;
});

/** The answer up to the piece that holds the figures, as a connection that drops leaves it. */
const brokenOff = (body: string, piece: string) => {
  expect(body, 'the server rendered the figures').toContain('renderedAt');
  return body.slice(0, body.lastIndexOf(piece, body.indexOf('renderedAt')));
};

for (const arrival of ['document', 'click']) {
  test(`an answer to a ${arrival} that breaks off half way leaves the app and the page standing`, async ({ page }) => {
    test.skip(!E2E_ON_BUILD, 'the cut is measured on what a build sends, and `next dev` prefetches nothing for the click.');
    test.setTimeout(120_000);
    await signedInCookies(page);
    const isAnswer = (request: Request) => /\/dashboard(\?_rsc=.*)?$/.test(request.url()) && !request.headers()['next-router-prefetch'];
    if (arrival === 'click') {
      const prefetched = watchPanoramicaPrefetch(page);
      await page.getByRole('navigation', { name: 'Navigazione principale' }).first().getByRole('link', { name: 'Patrimonio', exact: true }).click();
      await page.waitForURL(/\/dashboard\/assets/);
      await prefetched();
      await afterIdle(page);
    }
    await page.route(/\/dashboard(\?_rsc=.*)?$/, async (route) => {
      if (!isAnswer(route.request())) return route.continue();
      const response = await route.fetch();
      await route.fulfill({ response, body: brokenOff(await response.text(), arrival === 'click' ? '\n' : '<script') });
    });

    const answered = page.waitForResponse((response) => isAnswer(response.request()));
    if (arrival === 'click') await page.getByRole('navigation', { name: 'Navigazione principale' }).first().getByRole('link', { name: 'Panoramica', exact: true }).click();
    else await page.reload();
    const body = await (await answered).text();
    expect(body.length).toBeGreaterThan(0);
    expect(body).not.toContain('renderedAt');
    await expect(page.getByRole('region', { name: 'Patrimonio', exact: true })).toBeVisible({ timeout: 45_000 });
    await afterIdle(page);
    await afterIdle(page);
    await expect(page.getByRole('region', { name: 'Patrimonio', exact: true })).toBeVisible();
    await expect(headlineOf(page)).toBeVisible();
  });
}

test('without a network a click stays in the app: «Panoramica» on the figures of before, a page not prefetched once the network is back', async ({ page }) => {
  test.skip(!E2E_ON_BUILD, '`next dev` prefetches nothing: there the click has no boundary to land on.');
  test.setTimeout(120_000);
  await signedInCookies(page);
  const headline = await headlineOf(page).innerText();
  const prefetched = watchPanoramicaPrefetch(page);
  const sidebar = page.getByRole('navigation', { name: 'Navigazione principale' }).first();
  await sidebar.getByRole('link', { name: 'Patrimonio', exact: true }).click();
  await page.waitForURL(/\/dashboard\/assets/);
  await expect(page.locator('main h1').filter({ visible: true })).toBeVisible();
  await prefetched();
  await afterIdle(page);
  // Alive as long as the document is: a navigation of the browser would take it away.
  await page.evaluate(() => { (window as unknown as { __alive: boolean }).__alive = true; });
  const isAlive = () => page.evaluate(() => (window as unknown as { __alive?: boolean }).__alive === true);

  await page.context().setOffline(true);
  await sidebar.getByRole('link', { name: 'Panoramica', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('region', { name: 'Patrimonio', exact: true })).toBeVisible();
  expect(await headlineOf(page).innerText()).toBe(headline);
  await page.getByRole('radio', { name: '6M' }).click();

  // The request waited for the network: once it is back, the answer lands on this same page.
  const answered = page.waitForResponse(
    (response) => /\/dashboard\?_rsc=/.test(response.url()) && response.request().method() === 'GET' && !response.request().headers()['next-router-prefetch'] && response.ok(),
  );
  await page.context().setOffline(false);
  await answered;
  await afterIdle(page);
  expect(await isAlive()).toBe(true);
  await expect(page.getByRole('radio', { name: '6M' })).toBeChecked();
  expect(await headlineOf(page).innerText()).toBe(headline);

  // A page with nothing prefetched: the click waits, and lands when the network is back.
  await sidebar.getByRole('link', { name: 'Allocazione', exact: true }).click();
  await page.waitForURL(/\/dashboard\/allocation/);
  const consulente = page.locator('main a[href*="/consulente"]').filter({ visible: true }).first();
  await expect(consulente).toBeVisible();
  await afterIdle(page);
  await page.context().setOffline(true);
  const failed = page.waitForEvent('requestfailed', (request) => /\/consulente\?.*_rsc=/.test(request.url()));
  await consulente.click();
  await failed;
  await afterIdle(page);
  expect(new URL(page.url()).pathname).toBe('/dashboard/allocation');
  expect(await isAlive()).toBe(true);
  await page.context().setOffline(false);
  await page.waitForURL(/\/consulente/);
  expect(await isAlive()).toBe(true);
});
