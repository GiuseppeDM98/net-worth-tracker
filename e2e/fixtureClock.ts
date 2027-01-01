/**
 * The clock of the fixtures that tell ONE dated story (2026: a pension fund from January to August, the Hall of
 * Fame's 47 months, the degraded account's May–August), and the dates of the rows a spec plants «a few days ago».
 *
 * A fixture that ends in a fixed month reads right only while «this year» is its year: on 2027-01-01 the axis
 * opened on 2027, «quest'anno» had nothing measured, and 28 of that day's 36 reds were these. Such a page opens with its
 * clock stopped inside the story; a fixture RELATIVE to the run needs none of this.
 */

import type { Page } from '@playwright/test';

/** Noon in Italy, in the Hall of Fame's running month: the one after the last the pension and the degraded account photograph. */
export const FIXTURE_NOW = new Date('2026-09-15T12:00:00+02:00');

/** Before the first `goto`. Only `Date` stops, the timers run; the parked Firebase token outlives the stopped clock. */
export async function stopClockAtFixture(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXTURE_NOW);
}

/** The same day on a clock that RUNS: the cache's persister throttles on `Date`, and under a stopped one it never writes. */
export async function runClockFromFixture(page: Page): Promise<void> {
  await page.clock.setSystemTime(FIXTURE_NOW);
}

/** A year's first weeks, after the story: the running year is open and holds nothing. */
export async function stopClockInNextJanuary(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date('2027-01-15T12:00:00+01:00'));
}

/**
 * «yyyy-mm-dd» of `days` ago on the Italian calendar, never before 1 January of the running year: a page opens on
 * «Anno», and a payment of «yesterday» on 1 January is last year's, so the spec could neither see it nor delete it.
 */
export function isoDaysAgoThisYear(days: number, now = new Date()): string {
  const italian = (date: Date) => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const firstOfYear = `${italian(now).slice(0, 4)}-01-01`;
  const day = italian(new Date(now.getTime() - days * 24 * 60 * 60 * 1000));
  return day < firstOfYear ? firstOfYear : day;
}
