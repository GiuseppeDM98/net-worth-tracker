/**
 * lib/utils/storicoFirstScreen.ts — Storico's first screen, composed by the module the page and the
 * server both call. Invented, round figures (`fixtures/storicoFirstScreen.ts`).
 *
 * Seen red with the clock read in place of `inputs.now`.
 */
import { describe, expect, it, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));

import { composeStoricoFirstScreen, computeStoricoFirstScreenParts } from '@/lib/utils/storicoFirstScreen';
import { composeClosedVerdict, closedVerdictViolations } from '@/lib/utils/closedVerdict';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import { buildStoricoVerdict } from '@/lib/utils/storicoNarrative';
import { formatStripFigure } from '@/lib/utils/verdictStrip';
import { storicoInputs } from './fixtures/storicoFirstScreen';

const screenOf = (overrides?: Parameters<typeof storicoInputs>[0]) => composeStoricoFirstScreen(computeStoricoFirstScreenParts(storicoInputs(overrides)));

describe('composeStoricoFirstScreen', () => {
  it('returns the header, the verdict, the strip and Evoluzione of the rows', () => {
    const parts = computeStoricoFirstScreenParts(storicoInputs());
    const screen = composeStoricoFirstScreen(parts);

    expect(screen.headerDescription).toBe('dal mag 2025 · 14 rilevazioni');
    expect(screen.verdict).toEqual(buildStoricoVerdict({ growth: parts.growth, moves: parts.moves, pace: parts.pace, lastDoubling: parts.lastDoublingEnd }));
    expect(screen.strip.map((figure) => figure.label)).toEqual(['Ultimi 12 mesi', 'Risparmio 2026 · gen–giu']);
    // Twelve months of +1000 €, and six months at 2000 − 1500.
    expect(screen.strip.map((figure) => formatStripFigure(figure)?.text.replace(/\s/g, ' '))).toEqual(['+12.000 €', '+3000 €']);
    expect(screen.evoluzione?.points).toHaveLength(14);
    expect(screen.evoluzione?.points[0].delta).toBeNull();
    expect(screen.evoluzione?.points[1].delta).toBe(1000);
    expect(screen.evoluzione?.noteCount).toBe(2);
    expect(closedVerdictViolations(composeClosedVerdict(screen.verdict, screen.strip), screen.strip)).toEqual([]);
  });

  // The stored document: `undefined` would be refused by Firestore, a Date would come back a string.
  it('is plain JSON once the undefined are out: the store gives back what went in', () => {
    const screen = screenOf();
    expect(JSON.parse(JSON.stringify(screen))).toEqual(removeUndefinedDeep(screen));
    const holdsDate = (value: unknown): boolean => value instanceof Date || (typeof value === 'object' && value !== null && Object.values(value).some(holdsDate));
    expect(holdsDate(screen)).toBe(false);
  });

  it('does not depend on the order the rows were read in', () => {
    const inputs = storicoInputs();
    const reversed: Parameters<typeof storicoInputs>[0] = {
      snapshots: [...inputs.snapshots].reverse(),
      expenses: [...inputs.expenses].reverse(),
      transactions: [...inputs.transactions].reverse(),
      assets: [...inputs.assets].reverse(),
      pensionContributions: [...inputs.pensionContributions].reverse(),
    };
    expect(screenOf(reversed)).toEqual(screenOf());
    // The screen prints the Driver's savings alone: trades, assets and contributions show in the whole row.
    const driverOf = (overrides?: typeof reversed) => computeStoricoFirstScreenParts(storicoInputs(overrides)).featuredDriverYear;
    expect(driverOf(reversed)).toEqual(driverOf());
    for (const without of [{ transactions: [] }, { assets: [] }, { pensionContributions: [] }]) expect(driverOf(without)).not.toEqual(driverOf());
  });

  it('is the verdict alone without a snapshot', () => {
    const screen = screenOf({ snapshots: [] });
    expect(screen).toMatchObject({ headerDescription: undefined, strip: [], evoluzione: null });
    expect(screen.verdict.headline).toBe('Lo storico comincia con il primo snapshot.');
  });

  it('has no strip with a single snapshot', () => {
    const screen = screenOf({ snapshots: storicoInputs().snapshots.slice(0, 1) });
    expect(screen.strip).toEqual([]);
    expect(screen.evoluzione?.points).toHaveLength(1);
  });

  it('reads the running year on the Italian clock of the instant it is given', () => {
    const labelAt = (wall: string) => screenOf({ now: fromZonedTime(wall, 'Europe/Rome') }).strip[1].label;
    expect(labelAt('2026-12-31T23:30:00')).toBe('Risparmio 2026 · gen–giu');
    // Half past midnight in Rome is still 2026 in UTC: 2026 is over, and its cell loses the window.
    expect(labelAt('2027-01-01T00:30:00')).toBe('Risparmio 2026');
  });

  // June 2026 is the last snapshot: 23:30 in Italy on the 30th is still June, half an hour later it is a closed month.
  it('says the latest month is running on the Italian clock, and no longer once it is over', () => {
    const at = (clock: string) => screenOf({ now: fromZonedTime(clock, 'Europe/Rome') }).evoluzione?.isLatestRunning;
    expect(at('2026-06-30T23:30:00')).toBe(true);
    expect(at('2026-07-01T00:30:00')).toBe(false);
    expect(at('2027-06-15T12:00:00')).toBe(false);
  });

  it('counts only the rows already happened at that instant', () => {
    const savingsAt = (wall: string) => screenOf({ now: fromZonedTime(wall, 'Europe/Rome') }).strip[1].value;
    expect(savingsAt('2026-06-20T12:00:00')).toBe(3000);
    // The 12th's spending is still in calendar on the 11th.
    expect(savingsAt('2026-06-11T23:30:00')).toBe(4500);
    expect(savingsAt('2026-06-12T00:30:00')).toBe(3000);
  });

  it('starts from 2025 without a setting, and from the year the settings name', () => {
    expect(screenOf({ settings: null }).strip).toHaveLength(2);
    expect(screenOf({ settings: { cashflowHistoryStartYear: 2027 } }).strip).toHaveLength(1);
  });
});
