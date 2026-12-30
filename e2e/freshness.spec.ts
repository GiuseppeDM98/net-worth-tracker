/**
 * The last known figures first, the fresh ones as they land — on Cashflow, the page the
 * owner feels most (2,1 s to a number from an empty cache); on the pages that draw the overview, the month it is of.
 *
 * WHY A BROWSER: the persister lives in IndexedDB and restores in an effect before the first fetch;
 * whether a reload paints figures or a skeleton, and what the header's live region says in the
 * milliseconds while the fresh read is in flight, exist only in a real page. On the emulators that
 * window is a few ms, so a `getByText` would arrive late: a MutationObserver installed by
 * `addInitScript` records every text the `[data-freshness]` node has had (`e2e/freshnessProbe.ts`,
 * shared with Rendimenti's spec), and the assertions read the recording.
 *
 * NO CLOCK TRICK: a restored figure is reread on every load whatever its age (the restore
 * invalidates what it restored — stale-while-revalidate, so a reload is still a fresh read), and
 * the label keys on «read before this page load», not on an age. So a plain reload seconds after
 * the first visit is the whole case of the reread. The cases of a return days or a month later age the record on disk
 * (`agePersistedRecord`): there the age is the subject, seven days being what is kept.
 *
 * The parked session carries NO persisted cache (`e2e/persistedCache.ts` strips it), so the first
 * visit of every context is a genuine first visit — the positive anchor the absence needs.
 *
 * SEEN RED (2026-09-29), one behaviour at a time: (a) the reload without a skeleton, with
 * `maxAge: 0` on the provider (the record is discarded at the restore and the skeleton returns) —
 * not with `NEXT_PUBLIC_PERSIST_QUERIES=false`, which needs a server of its own and was exercised
 * by the benchmark's «prima» build instead (doc/guide/velocita.md § Revisit); (b) the sentence, with
 * `describeFreshness`'s words changed; (c) the emptied node, with the sentence latched once shown.
 */

import { test, expect, type Page } from '@playwright/test';
import { agePersistedRecord, readPersistedQuery, refuseServerFigures, rewritePersistedRecord } from './persistedCache';
import { holdReads } from './storicoSummary';
import { persistedQueryKeys, readPersistedRecord, readRecording, recordLoad } from './freshnessProbe';

/** `test-user-1`'s uid — the owner segment of every persisted key of the base account. */
const BASE_UID = 'test-user-1';

/** The Cashflow page with its month on screen: the verdict region and a euro figure in `main`. */
async function waitForCashflow(page: Page): Promise<void> {
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' }).first()).toBeVisible();
  await expect(page.locator('main')).toContainText(/\d,\d{2}\s?€/);
}

/** The persisted queries of a record as `prefix/owner` — whose data it holds, and which. */
function persistedKeys(record: string | null): string[] {
  return persistedQueryKeys(record).map((queryKey) =>
    queryKey[1] === 'overview' ? `overview/${String(queryKey[2])}` : `${String(queryKey[0])}/${String(queryKey[1])}`,
  );
}

/** Whether the record holds a WINDOW of the base account's expenses (`['expenses', uid, 'range', …]`). */
function holdsExpensesWindow(record: string | null): boolean {
  return persistedQueryKeys(record).some((queryKey) => queryKey[0] === 'expenses' && queryKey[1] === BASE_UID && queryKey[2] === 'range');
}

/**
 * Wait until the EXPENSES of the base account are on disk. The persister writes on a one-second
 * throttle, first call immediately: the first record can hold the settings alone, written the
 * moment they settled, while the month's rows are still a moment away — a reload taken then
 * restores no expenses and shows the skeleton for a reason that is not the page's. The key
 * waited for is the WINDOW Tracciamento paints from (2026-09-30): the collection's bounds sit
 * under the same `expenses/<uid>` prefix and land first, and they restore no figure.
 */
async function waitForPersistedExpenses(page: Page): Promise<void> {
  await expect.poll(async () => holdsExpensesWindow(await readPersistedRecord(page)), { timeout: 5_000 }).toBe(true);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Close the app for `days` and open Cashflow again: the record is aged from a document that runs no app code. */
async function returnAfter(page: Page, days: number): Promise<void> {
  await page.goto('/sw.js', { waitUntil: 'load' });
  await agePersistedRecord(page, days * DAY_MS);
  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  await waitForCashflow(page);
}

/** The oldest reading in a record, ms since epoch. */
function oldestReading(record: string | null): number {
  const { clientState } = JSON.parse(record ?? '{"clientState":{"queries":[]}}') as { clientState: { queries: Array<{ state: { dataUpdatedAt: number } }> } };
  return Math.min(...clientState.queries.map((query) => query.state.dataUpdatedAt));
}

test.describe('the last known figures first', () => {
  // Seen red (2026-12-30) with the retention back to one day: the skeleton returns.
  test('a return two days later paints the figures of that day, and the header names it', async ({ page }) => {
    await recordLoad(page);
    await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
    await waitForCashflow(page);
    await waitForPersistedExpenses(page);

    await returnAfter(page, 2);
    const back = await readRecording(page);
    expect(back.pageSkeletonSeen, 'two days are within the seven').toBe(false);
    expect(back.freshnessTexts.some((text) => text.startsWith('Aggiornato il ')), `texts seen: ${JSON.stringify(back.freshnessTexts)}`).toBe(true);
    await expect(page.locator('[data-freshness]')).toHaveText(['', '']);
  });

  // Seen red (2026-12-30) with the retention at twenty-four days: no skeleton.
  test('a return eight days later reads everything again and keeps nothing of before', async ({ page }) => {
    await recordLoad(page);
    await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
    await waitForCashflow(page);
    await waitForPersistedExpenses(page);

    const returnedAt = Date.now();
    await returnAfter(page, 8);
    expect((await readRecording(page)).pageSkeletonSeen, 'past seven days the page waits for its reads').toBe(true);
    await waitForPersistedExpenses(page);
    expect(oldestReading(await readPersistedRecord(page))).toBeGreaterThan(returnedAt - DAY_MS);
  });

  test('a reload paints the month from the persisted cache — no skeleton, the header says it is rereading, then falls silent', async ({ page }) => {
    await recordLoad(page);

    // ── The positive anchor: a first visit, with nothing persisted, DOES show the page skeleton.
    await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
    await waitForCashflow(page);
    const firstVisit = await readRecording(page);
    expect(firstVisit.pageSkeletonSeen, 'the first visit is the anchor: its skeleton must have been seen').toBe(true);
    expect(firstVisit.freshnessTexts.every((text) => text === ''), 'a first read is a wait, never an old figure').toBe(true);

    await waitForPersistedExpenses(page);

    // ── The reload: the same context, the record just written.
    await page.reload({ waitUntil: 'load' });
    await waitForCashflow(page);

    // (a) No page skeleton: the figures came from the persisted cache.
    const reload = await readRecording(page);
    expect(reload.pageSkeletonSeen, 'the reload must paint the restored figures, not a skeleton').toBe(false);

    // (b) The header's live region HAD the reading while the fresh read was in flight.
    expect(reload.freshnessTexts.some((text) => text.includes('Aggiornato alle')), `texts seen: ${JSON.stringify(reload.freshnessTexts)}`).toBe(true);

    // (c) And it is empty once the fresh read has landed — the same nodes, emptied, never removed.
    // Both copies (the header renders one per width; the phone's is `display: none` here) and not
    // a `visible` filter: an emptied `<p>` has no width, and Playwright calls that not visible.
    const freshness = page.locator('[data-freshness]');
    await expect(freshness).toHaveCount(2);
    await expect(freshness).toHaveText(['', '']);
  });

  // The payload says «this month» without naming it. Seen red (2026-12-30) with the clock's month on each of the three pages.
  test('in a new month the Panoramica, Patrimonio and the Assistente call last month’s figures by their month, until the reread', async ({ page }) => {
    // Of a browser the server does not recognise: with its figures in the HTML the restored copy is never on screen.
    await refuseServerFigures(page);
    await page.goto('/dashboard', { waitUntil: 'load' });
    const cashflowOf = (month: string) => page.locator('main').getByText(`Cashflow · ${month}`).filter({ visible: true }).first();
    const monthName = (date: Date) => new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'Europe/Rome' }).format(date);
    const now = new Date();
    // The month before this one, a year ago: another month AND another year, whatever the day the suite runs.
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 0, 12));
    await expect(cashflowOf(monthName(now))).toBeVisible({ timeout: 30_000 });
    type Overview = { freshness: { updatedAt: string }; expenseStats: { previousMonth: object; topIncomeCategories: object[] } } | null;
    const storedOverview = () => readPersistedQuery(page, ['dashboard', 'overview']) as Promise<Overview>;
    await expect.poll(async () => (await storedOverview())?.freshness.updatedAt ?? null, { timeout: 10_000 }).not.toBeNull();
    const stored = (await storedOverview())!;

    await page.goto('/sw.js', { waitUntil: 'load' });
    // That month HAD its snapshot, no income category, and a month before it worth the badge: the line, the empty copy and
    // the badge have something to say.
    await rewritePersistedRecord(page, {
      replace: [
        [stored.freshness.updatedAt, lastMonth.toISOString()],
        [`"topIncomeCategories":${JSON.stringify(stored.expenseStats.topIncomeCategories)}`, '"topIncomeCategories":[]'],
        ['"currentMonthSnapshotExists":false', '"currentMonthSnapshotExists":true'],
        [`"previousMonth":${JSON.stringify(stored.expenseStats.previousMonth)}`, '"previousMonth":{"income":2500,"expenses":1120,"net":1380}'],
      ],
    });
    // The badge of the month's savings is given once a month: forget the one of the visit above.
    const badgeRecords = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('savings_rate_')));
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('savings_rate_')).forEach((key) => localStorage.removeItem(key)));
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/dashboard/overview*', async (route) => {
      await gate;
      await route.continue().catch(() => {});
    });
    await page.goto('/dashboard', { waitUntil: 'load' });
    await expect(cashflowOf(monthName(lastMonth))).toBeVisible({ timeout: 30_000 });
    // The chips' captions and the verdict too, on the three pages; and no line about THIS month's snapshot. Seen red with
    // «questo mese», «da inizio anno» or the snapshot line left (2026-12-30).
    const inLastMonth = page.locator('main').getByText(new RegExp(`^ad? ${monthName(lastMonth)}$`)).filter({ visible: true }).first();
    const inLastYear = page.locator('main').getByText(`nel ${lastMonth.getUTCFullYear()}`, { exact: true }).filter({ visible: true }).first();
    const ofThisMonth = page.locator('main').getByText(/mese presente|questo mese(?!\?)|da inizio anno(?!\?)/i).filter({ visible: true });
    await expect(inLastMonth).toBeVisible();
    await expect(inLastYear).toBeVisible();
    await expect(ofThisMonth).toHaveCount(0);
    // Last month's payload would give the badge to the wrong month. Seen red with it mounted (from the 5th: before, none is given).
    expect(await badgeRecords()).toEqual([]);
    // Whether the month has its snapshot is not known yet: the button waits. Seen red with the wait taken off.
    const createSnapshot = page.getByRole('button', { name: 'Crea snapshot' }).filter({ visible: true }).first();
    await expect(createSnapshot).toBeDisabled();
    // The other two pages that word the same payload: a variation «su» the month before the payload's.
    const monthBefore = monthName(new Date(Date.UTC(lastMonth.getUTCFullYear(), lastMonth.getUTCMonth(), 0, 12)));
    for (const path of ['/dashboard/assets', '/dashboard/assistant']) {
      await page.goto('/sw.js', { waitUntil: 'load' });
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('section[style*="page-verdict"]').first(), path).toContainText(`su ${monthBefore}`, { timeout: 30_000 });
      await expect(page.locator('[data-freshness]').first(), path).toContainText('Aggiornato il ');
      await expect(inLastMonth, path).toBeVisible();
      await expect(inLastYear, path).toBeVisible();
      await expect(ofThisMonth, path).toHaveCount(0);
    }
    await page.goto('/dashboard', { waitUntil: 'load' });
    release();
    await expect(cashflowOf(monthName(now))).toBeVisible({ timeout: 30_000 });
    await expect(createSnapshot).toBeEnabled();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  // The reread waits about ten seconds before giving up. Seen red with the mark of the unanswered list not set: the sentence
  // went and nothing took its place. That an answer takes it off within one load: readList.test.ts.
  test('a reload the server does not answer keeps the figures and says so, until it does', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
    await waitForCashflow(page);
    await waitForPersistedExpenses(page);

    const release = await holdReads(page);
    await page.reload({ waitUntil: 'load' });
    await waitForCashflow(page);
    const sentence = page.locator('[data-freshness]').first();
    await expect(sentence).toHaveText(/Aggiornato alle \d\d:\d\d, sto rileggendo…/);
    await expect(sentence).toHaveText(/^Aggiornato alle \d\d:\d\d, il server non ha risposto\.$/, { timeout: 60_000 });
    await expect(page.locator('main')).toContainText(/\d,\d{2}\s?€/);

    await release();
    await page.reload({ waitUntil: 'load' });
    await waitForCashflow(page);
    await expect(page.locator('[data-freshness]')).toHaveText(['', ''], { timeout: 30_000 });
  });

  test('signing out empties the persisted cache — the next account restores nothing of this one', async ({ page }) => {
    await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
    await waitForCashflow(page);

    // Positive anchor: this account's data IS persisted before the sign-out.
    await waitForPersistedExpenses(page);

    // The sidebar footer's profile menu → «Esci» → the confirm's «Esci».
    await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
    await page.getByRole('menuitem', { name: 'Esci' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Esci' }).click();
    await page.waitForURL(/\/login/);

    // Nothing of the account left on disk: no record, or a record with no query of this owner. The
    // removal is an IndexedDB write of its own, a beat after the redirect: poll, never one read.
    await expect
      .poll(async () => persistedKeys(await readPersistedRecord(page)).filter((key) => key.endsWith(`/${BASE_UID}`)), { timeout: 5_000 })
      .toEqual([]);
  });
});
