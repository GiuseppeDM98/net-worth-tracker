/**
 * One closed month of one account, from its facts to the note (lib/server/monthNoteService.ts). The reader
 * answers a story of `fixtures/monthShockStories.ts`, the model and the store are mocked, the RULE is the
 * real one. Seen red (2026-12-20) with the model called before the jolt test, with the web searched for a month of
 * spending, with the code-only note written on the first day, and with the shared fact keyed by month alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { buildStory, story } from './fixtures/monthShockStories';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const mocks = vi.hoisted(() => ({ readMonthShockInput: vi.fn(), requestMonthNoteProse: vi.fn(), requestMarketFact: vi.fn(), writeMonthNote: vi.fn() }));
vi.mock('@/lib/server/monthNoteReader', () => ({ readMonthShockInput: mocks.readMonthShockInput }));
vi.mock('@/lib/server/monthNoteModel', () => ({ requestMonthNoteProse: mocks.requestMonthNoteProse, requestMarketFact: mocks.requestMarketFact }));
vi.mock('@/lib/server/monthNoteStore', () => ({ writeMonthNote: mocks.writeMonthNote }));

import { createMarketFactLookup, writeMonthNoteFor } from '@/lib/server/monthNoteService';

const NOW = new Date('2027-01-01T21:30:00Z');
const PROSE = { text: 'Il rogito ha pesato più di tutto.', model: 'claude-sonnet-5-5' };
const FACT = { text: 'le borse sono scese con i nuovi dazi', sourceUrl: 'https://www.cnbc.com/x', sourceDomain: 'cnbc.com' };
const marketFact = vi.fn();
const run = (options: { isLastAttempt?: boolean; dryRun?: boolean } = {}) =>
  writeMonthNoteFor('u1', { year: 2026, month: 12 }, NOW, { isLastAttempt: false, marketFact, ...options });

beforeEach(() => {
  mocks.readMonthShockInput.mockResolvedValue(story('deed'));
  mocks.requestMonthNoteProse.mockResolvedValue(PROSE);
  marketFact.mockResolvedValue(FACT);
});
afterEach(() => vi.resetAllMocks());

const nothingWritten = () => {
  expect(mocks.writeMonthNote).not.toHaveBeenCalled();
  expect(marketFact).not.toHaveBeenCalled();
};

describe('a month with nothing to write', () => {
  it.each(['ordinary', 'purchase'] as const)('%s: quiet, with no model and no write', async (name) => {
    mocks.readMonthShockInput.mockResolvedValue(story(name));
    expect(await run()).toMatchObject({ outcome: 'quiet', note: null });
    expect(mocks.requestMonthNoteProse).not.toHaveBeenCalled();
    nothingWritten();
  });

  it('without its snapshots: no model, no write', async () => {
    mocks.readMonthShockInput.mockResolvedValue(null);
    expect(await run()).toEqual({ outcome: 'no-snapshot', result: null, note: null });
    expect(mocks.requestMonthNoteProse).not.toHaveBeenCalled();
    nothingWritten();
  });

  it('on a dry run: the jolts alone', async () => {
    const { outcome, result, note } = await run({ dryRun: true });
    expect([outcome, note]).toEqual(['dry', null]);
    expect(result!.shocks).toHaveLength(1);
    expect(mocks.requestMonthNoteProse).not.toHaveBeenCalled();
    nothingWritten();
  });
});

describe('a month with a jolt', () => {
  it('of spending: the note of the AI on the facts of the code, and no search on the web', async () => {
    expect((await run()).outcome).toBe('written');
    const { year, month, netWorth, shocks, purchases, parts } = detectMonthShocks(story('deed'));
    const [note, periodKey] = mocks.writeMonthNote.mock.calls[0];
    expect(periodKey).toBe('2026-12');
    expect(note).toMatchObject({ userId: 'u1', year: 2026, month: 12, origin: 'ai', text: PROSE.text, marketFact: null, model: PROSE.model, writtenAt: NOW });
    expect(Object.keys(note.facts).sort()).toEqual(Object.keys({ year, month, netWorth, shocks, purchases, parts }).sort());
    expect(note.facts.shocks).toMatchObject([{ kind: 'spending', amount: 10000 }]);
    expect(mocks.writeMonthNote).toHaveBeenCalledTimes(1);
    expect(marketFact).not.toHaveBeenCalled();
  });

  it('of markets: the fact asked once, in the direction of the month', async () => {
    mocks.readMonthShockInput.mockResolvedValue(story('market-fall'));
    expect((await run()).note).toMatchObject({ origin: 'ai', marketFact: FACT });
    expect(marketFact.mock.calls).toEqual([[2026, 12, 'down']]);
    mocks.readMonthShockInput.mockResolvedValue(buildStory({ prices: { 'etf-mondo': 1.1, 'etf-europa': 1.1 } }));
    await run();
    expect(marketFact).toHaveBeenLastCalledWith(2026, 12, 'up');
  });

  it('of markets the shares did not make: no search', async () => {
    const input = story('market-fall');
    mocks.readMonthShockInput.mockResolvedValue({ ...input, assets: input.assets.map((asset) => (asset.assetClass === 'equity' ? { ...asset, assetClass: 'crypto' } : asset)) });
    expect((await run()).note).toMatchObject({ origin: 'ai', marketFact: null });
    expect(marketFact).not.toHaveBeenCalled();
  });

  it('whose search failed: free for tomorrow, and on the last day written without the market sentence', async () => {
    mocks.readMonthShockInput.mockResolvedValue(story('market-fall'));
    marketFact.mockResolvedValue('failed');
    expect(await run()).toMatchObject({ outcome: 'retry', note: null });
    expect(mocks.writeMonthNote).not.toHaveBeenCalled();
    expect(await run({ isLastAttempt: true })).toMatchObject({ outcome: 'written', note: { origin: 'ai', text: PROSE.text, marketFact: null } });
  });

  it('where the market is not the largest jolt: no search', async () => {
    mocks.readMonthShockInput.mockResolvedValue(story('two-jolts'));
    expect((await run()).note).toMatchObject({ origin: 'ai', marketFact: null });
    expect(marketFact).not.toHaveBeenCalled();
  });

  it('whose text failed: free for tomorrow, and on the last day the lines of the code alone', async () => {
    mocks.requestMonthNoteProse.mockResolvedValue(null);
    mocks.readMonthShockInput.mockResolvedValue(story('market-fall'));
    expect(await run()).toMatchObject({ outcome: 'retry', note: null });
    nothingWritten();
    expect(await run({ isLastAttempt: true })).toMatchObject({ outcome: 'written-app', note: { origin: 'app', text: null, model: null, marketFact: null } });
    expect(mocks.writeMonthNote).toHaveBeenCalledTimes(1);
    expect(marketFact).not.toHaveBeenCalled();
  });
});

describe('the fact shared by a run', () => {
  it('is searched once per month and direction', async () => {
    mocks.requestMarketFact.mockResolvedValue(FACT);
    const lookup = createMarketFactLookup();
    expect(await Promise.all([lookup(2026, 12, 'down'), lookup(2026, 12, 'down')])).toEqual([FACT, FACT]);
    expect(mocks.requestMarketFact).toHaveBeenCalledTimes(1);
    await lookup(2026, 12, 'up');
    await lookup(2026, 11, 'down');
    expect(mocks.requestMarketFact).toHaveBeenCalledTimes(3);
  });
});
