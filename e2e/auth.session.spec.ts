/**
 * The session cookie as a real browser keeps it: minted after the sign-in, invisible to the page, removed at the
 * sign-out — and by a document that opens signed out, when an earlier removal could not leave.
 *
 * What a mock cannot say: whether Chromium accepts a `__Host-` cookie on localhost, and whether the line that removes
 * it is one the browser obeys. Seen red with `DELETE` answering without the cookie line (the planted cookie stays) and,
 * apart, with the removal at the sign-out dropped from the context.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const COOKIE = '__Host-nwt-session';
/** The base fixture account, as `e2e/auth.setup.ts` signs it in. */
const EMAIL = 'test@example.com';
const PASSWORD = 'test1234';
const UID = 'test-user-1';

test.use({ storageState: { cookies: [], origins: [] } });

const sessionCookie = async (context: BrowserContext) => (await context.cookies()).find(({ name }) => name === COOKIE);

/** The status, asked by the page itself: the browser decides whether the cookie goes. */
const askStatus = (page: Page) => page.evaluate(async () => (await fetch('/api/auth/session')).json());

test('a document that opens signed out removes a cookie left behind', async ({ page, context }) => {
  // By domain and path: from an `http` url Playwright derives `secure: false`, and Chromium refuses the name.
  await context.addCookies([{ name: COOKIE, value: 'fenicottero', domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  expect((await sessionCookie(context))?.value).toBe('fenicottero');

  await page.goto('/login');
  await expect.poll(() => sessionCookie(context), { timeout: 20_000 }).toBeUndefined();
});

test('the cookie is born with the sign-in, hidden from the page, and dies with the sign-out', async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.goto('/login');
  await page.locator('#email').fill(EMAIL);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Accedi', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

  await expect.poll(() => sessionCookie(context), { timeout: 30_000 }).toMatchObject({
    httpOnly: true, secure: true, sameSite: 'Lax', path: '/', domain: 'localhost',
  });
  expect(await page.evaluate(() => document.cookie)).not.toContain('nwt-session');
  expect(await askStatus(page)).toMatchObject({ session: { uid: UID } });

  const foreign = await page.request.post('/api/auth/session', { headers: { Origin: 'https://example.org' }, data: { idToken: 'fenicottero' } });
  expect(foreign.status()).toBe(403);

  // The cookie alone opens no route: the page's own request, without the Bearer token.
  const withoutToken = await page.evaluate(async (uid) => (await fetch(`/api/dashboard/overview?userId=${uid}`)).status, UID);
  expect(withoutToken).toBe(401);

  await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
  await page.getByRole('menuitem', { name: 'Esci' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Esci' }).click();
  await page.waitForURL(/\/login/);
  await expect.poll(() => sessionCookie(context), { timeout: 20_000 }).toBeUndefined();

  await page.goto('/dashboard');
  await expect(page.locator('#email')).toBeVisible({ timeout: 30_000 });
});
