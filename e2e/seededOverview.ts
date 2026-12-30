/**
 * What the `overview.seeded*` specs share (doc/guide/panoramica.md § The figures in the HTML): the browser of
 * somebody signed in, and the moment before Firebase Auth has answered, held still. A helper: no project collects it.
 */
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { afterIdle, atRest } from './atRest';
import { ACTIVE_ACCOUNT_COOKIE } from './persistedCache';

/** `SESSION_COOKIE_NAME` in lib/utils/serverSession.ts. */
export const SESSION_COOKIE = '__Host-nwt-session';

export type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>;

export const verdictOf = (page: Page) => page.getByRole('region', { name: 'Verdetto del mese' });
export const headlineOf = (page: Page) => verdictOf(page).getByRole('heading', { level: 2 });

/** Opens the page once, so the browser holds what a signed-in one holds: the session and the active account. */
export async function signedInCookies(page: Page): Promise<Cookies> {
  await page.goto('/dashboard');
  await expect(verdictOf(page)).toBeVisible({ timeout: 45_000 });
  await expect
    .poll(
      async () => {
        const names = (await page.context().cookies()).map(({ name }) => name);
        return names.includes(SESSION_COOKIE) && names.includes(ACTIVE_ACCOUNT_COOKIE);
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return page.context().cookies();
}

/** Firebase Auth asks who the user is at every load: the answer waits for the returned function. */
export async function holdAuth(page: Page): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/accounts:lookup*', async (route) => { await held; await route.continue(); });
  return release;
}

interface VerdictWatch {
  /** The lowest opacity the headline was painted with, its ancestors' included. */
  opacity: number;
  /** Every height the headline and the strip stood at, in whole pixels. */
  headline: number[];
  strip: number[];
}

/**
 * Reads the verdict at every frame of the documents opened from here on, from their first: a fade before the hydration,
 * a verdict that enters again when the page lands, a figure that moves and comes back are over by the time a test looks.
 */
export async function watchVerdict(page: Page): Promise<() => Promise<VerdictWatch>> {
  await page.addInitScript(() => {
    const watch = { opacity: 1, headline: [] as number[], strip: [] as number[] };
    (window as unknown as { __verdict: typeof watch }).__verdict = watch;
    const note = (places: number[], element: Element | null) => {
      const box = element?.getBoundingClientRect();
      if (box && box.height > 0 && !places.includes(Math.round(box.y))) places.push(Math.round(box.y));
    };
    const sample = () => {
      const verdict = document.querySelector('main section[aria-label="Verdetto del mese"]');
      const headline = verdict?.querySelector('h2') ?? null;
      let opacity = 1;
      for (let node: Element | null = headline; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      watch.opacity = Math.min(watch.opacity, opacity);
      note(watch.headline, headline);
      note(watch.strip, verdict?.querySelector('ul') ?? null);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  return () => page.evaluate(() => (window as unknown as { __verdict: VerdictWatch }).__verdict);
}

/** Below `desktop:`: the title, the figures and «Il perché» are the server's, and stay in place when the page lands. */
export async function expectVerdictLandsInPlace(page: Page): Promise<void> {
  await signedInCookies(page);
  const readWatch = await watchVerdict(page);
  const release = await holdAuth(page);
  await page.reload({ waitUntil: 'commit' });
  const strip = page.getByRole('list', { name: 'Le cifre del verdetto' });
  const why = verdictOf(page).getByText(/^Il perché/);
  await expect(strip).toBeVisible({ timeout: 30_000 });
  await afterIdle(page);

  // Words, not a control: nothing could open it yet, nor the cells of the strip.
  await expect(why).toBeVisible();
  await expect(page.locator('main').getByRole('button')).toHaveCount(0);
  // No placeholder covers the figures: under the verdict, or beside it where the grid is a stage of two columns.
  const firstTile = (await page.locator('main [data-tile]').first().boundingBox())!;
  const verdictBox = (await verdictOf(page).boundingBox())!;
  expect(firstTile.y >= verdictBox.y + verdictBox.height || firstTile.x >= verdictBox.x + verdictBox.width).toBe(true);
  const before = (await why.boundingBox())!.y;

  release();
  await expect(verdictOf(page).getByRole('button', { name: /^Il perché/ })).toBeVisible({ timeout: 45_000 });
  await atRest(page);
  expect((await why.boundingBox())!.y).toBeCloseTo(before, 0);
  expect(await readWatch()).toEqual({ opacity: 1, headline: [expect.any(Number)], strip: [expect.any(Number)] });
}
