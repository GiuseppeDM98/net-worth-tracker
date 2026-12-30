/**
 * The Panoramica's first screen, composed once for the page and for the stage the server renders
 * (lib/utils/overviewFirstScreen.ts).
 *
 * Mutations that turn it red: `new Date()` read in place of `now`; `nothingRecorded` dropped from the verdict's
 * input; the verdict composed on an empty account too.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { closedVerdictViolations } from '@/lib/utils/closedVerdict';
import { composeOverviewFirstScreen, composeOverviewHeader } from '@/lib/utils/overviewFirstScreen';
import { narrativeToText, NOTHING_RECORDED_HEADLINE, NOTHING_RECORDED_SENTENCE } from '@/lib/utils/overviewNarrative';
import { overviewPayload, OVERVIEW_UPDATED_AT, STEPS_EMPTY_ACCOUNT, STEPS_NONE, STEPS_ONE_DONE } from './overviewFixtures';

const NOON = new Date(OVERVIEW_UPDATED_AT);
const compose = (options: Parameters<typeof overviewPayload>[0] = {}, now = NOON) => composeOverviewFirstScreen(overviewPayload(options), now, 'Paolo Rossi');

describe('composeOverviewHeader', () => {
  it.each([
    ['06:59 in Rome', '2026-10-11T04:59:00.000Z', 'Buongiorno Paolo'],
    ['13:00 in Rome', '2026-10-11T11:00:00.000Z', 'Buon pomeriggio Paolo'],
    ['00:30 in Rome, the day before in UTC', '2026-10-10T22:30:00.000Z', 'Buonasera Paolo'],
  ])('should greet by the Italian clock at %s', (_label, instant, title) => {
    expect(composeOverviewHeader(new Date(instant), 'Paolo Rossi')).toEqual({ title, date: 'domenica 11 ottobre 2026' });
  });

  it('should leave out a first name longer than twenty characters, and one that is not there', () => {
    expect(composeOverviewHeader(NOON, 'Massimilianofrancesco Rossi').title).toBe('Buon pomeriggio');
    expect(composeOverviewHeader(NOON, null).title).toBe('Buon pomeriggio');
  });
});

describe('composeOverviewFirstScreen', () => {
  it('should say the month, the strip and the verdict of the payload', () => {
    const first = compose();

    expect(first.closedVerdict.headline).toContain('Ottobre');
    expect(first.strip.map(({ label, value }) => [label, value])).toEqual([
      ['Questo mese', 3000],
      ['Da inizio anno', 15],
      ['Messo da parte finora', 59],
    ]);
    expect(closedVerdictViolations(first.closedVerdict, first.strip)).toEqual([]);
  });

  it('should read a payload with ITS day, never the clock’s', () => {
    const justAfterMidnight = '2026-10-31T23:30:00.000Z';
    expect(compose({ updatedAt: justAfterMidnight }, new Date(justAfterMidnight)).today).toEqual({ month: 11, year: 2026, dayOfMonth: 1, daysInMonth: 30 });

    const lastMonths = compose({}, new Date('2026-11-03T11:00:00.000Z'));
    expect(lastMonths.today).toMatchObject({ month: 10, dayOfMonth: 11 });
    expect(lastMonths.monthWords).toMatchObject({ isThisMonth: false, inMonth: 'ad ottobre' });
    expect(lastMonths.verdictInput.month).toBe(10);
    expect(lastMonths.header.date).toBe('martedì 3 novembre 2026');
  });

  it('should give an account with nothing recorded its instruction, whole, never a net worth of zero', () => {
    // No row in the calendar: the strip prints the sentence's one figure, and composing would send the instruction away.
    const first = compose({ steps: STEPS_EMPTY_ACCOUNT, totalValue: 0, expensesScheduled: 0 });

    expect(first.closedVerdict.headline).toBe(NOTHING_RECORDED_HEADLINE);
    expect(narrativeToText(first.closedVerdict.sentence)).toContain(NOTHING_RECORDED_SENTENCE);
    expect(first.closedVerdict.leadLength).toBeUndefined();
  });

  it('should tell the first run by the steps, and an older payload without them apart', () => {
    expect(compose({ steps: STEPS_NONE }).noStepDone).toBe(true);
    expect(compose({ steps: STEPS_ONE_DONE }).noStepDone).toBe(false);
    expect(compose().noStepDone).toBe(false);
  });
});
