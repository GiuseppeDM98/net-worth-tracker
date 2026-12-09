/**
 * The ten-year BTP's monthly yield for the emulators: the document the snapshot cron writes in
 * production (`ecb-rate-cache/italy-10y`, lib/server/btpYieldService.ts), with INVENTED yields — the
 * route `/api/benchmarks/btp-yield` only reads that document, so a seed is all a local run needs,
 * and nothing here ever calls the ECB.
 *
 * Written by the base seed (`scripts/seedEmulator.ts`, for a tour on `dev:emulator`), by
 * `scripts/seedPensionE2E.mts`, which the Playwright global setup runs on EVERY invocation and on
 * every worker's project — the base seed is laid once a month per project, and a project stamped
 * before this fixture existed would otherwise read an empty series —, and by the first-screen
 * census's seed (`scripts/seedCensusE2E.mts`), whose Impostazioni prints the last month.
 *
 * The yield depends on the calendar month alone — 2 + month × 0,2: January 2,2%, June 3,2%,
 * December 4,4% — so a spec derives the average of any window by hand, whatever the year. Every
 * month from January three years back to December of the current year: no lag, the months not
 * published yet are Vitest's (`__tests__/riskFreeRate.test.ts`).
 */

export const BTP_YIELD_CACHE_COLLECTION = 'ecb-rate-cache';
export const BTP_YIELD_CACHE_DOC = 'italy-10y';

/** The invented yield of a calendar month (1-12). */
export function btpYieldFixtureRate(month: number): number {
  return Math.round((2 + month * 0.2) * 100) / 100;
}

/** The document to write, stamped `now`. */
export function btpYieldFixtureDocument(now: Date): { monthlyRates: Array<{ year: number; month: number; rate: number }>; cachedAt: Date } {
  const monthlyRates: Array<{ year: number; month: number; rate: number }> = [];
  for (let year = now.getFullYear() - 3; year <= now.getFullYear(); year += 1) {
    for (let month = 1; month <= 12; month += 1) monthlyRates.push({ year, month, rate: btpYieldFixtureRate(month) });
  }
  return { monthlyRates, cachedAt: now };
}
