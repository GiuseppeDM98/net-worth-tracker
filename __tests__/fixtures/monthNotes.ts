/** A stored month note built on the invented stories of `monthShockStories.ts` (December 2026), for the view, the hook and the dialog. */
import type { MonthNote, MonthNoteMarketFact } from '@/types/monthNote';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { story, type StoryName } from './monthShockStories';

export const FACT: MonthNoteMarketFact = { text: 'le borse sono scese con i dazi', sourceUrl: 'https://www.ansa.it/economia/fenicottero.html', sourceDomain: 'ansa.it' };
export const FACT_SENTENCE = 'È il mese in cui le borse sono scese con i dazi.';
export const WRITTEN = 'Il calo viene dai due ETF.';

export function monthNoteOf(name: StoryName = 'market-fall', overrides: Partial<MonthNote> = {}): MonthNote {
  const { year, month, netWorth, shocks, purchases, parts } = detectMonthShocks(story(name));
  return {
    userId: 'u1', year, month, origin: 'ai', facts: { year, month, netWorth, shocks, purchases, parts },
    text: WRITTEN, marketFact: FACT, model: 'claude-sonnet-5-6', writtenAt: new Date('2027-01-01T21:00:00Z'), ...overrides,
  };
}

/** The app's own note: the model's text failed its checks. */
export const appNoteOf = (overrides: Partial<MonthNote> = {}): MonthNote => monthNoteOf('deed', { origin: 'app', text: null, marketFact: null, model: null, ...overrides });

/** The same note filed under another month, for a page whose rows hold that month. */
export function monthNoteAt(year: number, month: number, overrides: Partial<MonthNote> = {}): MonthNote {
  const note = monthNoteOf('market-fall', overrides);
  return { ...note, year, month, facts: { ...note.facts, year, month } };
}
