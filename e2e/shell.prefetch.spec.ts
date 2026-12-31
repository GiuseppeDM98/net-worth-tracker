/**
 * The shell's links prefetch the other routes only once the page has its figures (2026-12-31,
 * doc/guide/velocita.md). Cashflow is opened with every Firestore request held at a gate: while the
 * page has no figure no request for another route leaves; once released, one leaves for each link in
 * view.
 *
 * Only the SHELL's links wait. A link inside the page keeps Next's default, and on Cashflow the header
 * draws two of them before any figure (Impostazioni, the Assistente), so the routes the page itself
 * links are left out of the held window.
 *
 * WHY A BROWSER, on the production build: `next dev` never prefetches, and only Next's own link says
 * what it asks for and when. The wait with the gate closed stays well under ten seconds: after ten
 * without an answer Firestore goes offline, the reads fail, the page falls quiet and the links prefetch
 * with no figure on screen (the gate's twenty-second ceiling is further still).
 */

import { test, expect, type Page, type Request } from '@playwright/test';
import { E2E_ON_BUILD } from './emulator';

/** Every read of the client SDK, whatever the emulator's host and the worker's project. */
const FIRESTORE_CHANNEL = /google\.firestore\.v1\.Firestore/;
const HELD_WINDOW_MS = 6_000;

/** The route a prefetch asks for, or `null` for any other request. */
function prefetchedRoute(request: Request): string | null {
  const url = new URL(request.url());
  if (!request.headers()['next-router-prefetch'] && !url.searchParams.has('_rsc')) return null;
  return url.pathname;
}

/** The routes the page's own content links: not the shell's, so prefetched as Next decides. */
function routesLinkedByThePage(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('main a[href^="/dashboard"]')].map((link) => new URL(link.href).pathname),
  );
}

/** The routes of the links the reader can see, which is what Next prefetches. */
function routesInView(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const links = [...document.querySelectorAll<HTMLAnchorElement>('nav a[href^="/dashboard"], [data-slot="sidebar"] a[href^="/dashboard"]')];
        const observer = new IntersectionObserver((entries) => {
          observer.disconnect();
          const seen = entries.filter((entry) => entry.isIntersecting).map((entry) => new URL((entry.target as HTMLAnchorElement).href).pathname);
          resolve([...new Set(seen)].filter((path) => path !== window.location.pathname));
        });
        links.forEach((link) => observer.observe(link));
      }),
  );
}

test('i link della shell aspettano le cifre della pagina prima di scaricare le altre route', async ({ page }) => {
  test.skip(!E2E_ON_BUILD, 'next dev never prefetches');

  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  await page.route(FIRESTORE_CHANNEL, async (route) => {
    held += 1;
    await gate;
    await route.continue().catch(() => {});
  });
  const asked = new Set<string>();
  page.on('request', (request) => {
    const path = prefetchedRoute(request);
    if (path && path !== '/dashboard/cashflow') asked.add(path);
  });

  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  // The positive anchor: the page is up, its reads are at the gate.
  await expect.poll(() => held, { timeout: 30_000 }).toBeGreaterThan(0);
  const inView = await routesInView(page);
  expect(inView.length).toBeGreaterThan(3);
  await page.waitForTimeout(HELD_WINDOW_MS);
  const pageRoutes = await routesLinkedByThePage(page);
  expect([...asked].filter((path) => !pageRoutes.includes(path))).toEqual([]);

  release();
  // The reads landed, not failed: a figure is on screen.
  await expect(page.locator('#page-main')).toContainText(/\d\s?€/, { timeout: 30_000 });
  await expect.poll(() => inView.filter((path) => !asked.has(path)), { timeout: 5_000 }).toEqual([]);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
