/**
 * What the month note reads for one month (lib/server/monthNoteReader.ts): the window of the cashflow, the
 * pair of snapshots, the stored pension start, the whole trade ledger. The five fetchers answer the
 * invented household of `fixtures/monthShockStories.ts` and record what they were asked: no Firestore.
 * Seen red (2026-12-20) with the month's expenses read alone, and with the stored pension start left out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PensionContribution } from '@/types/pension';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { buildStory, fund, household, story, tradeOf } from './fixtures/monthShockStories';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

const fetchers = vi.hoisted(() => ({
  fetchSnapshots: vi.fn(), fetchExpenses: vi.fn(), fetchSettings: vi.fn(), fetchAssets: vi.fn(), fetchPortfolioDocuments: vi.fn(),
}));
vi.mock('@/lib/services/assistantMonthContextService', () => fetchers);

import { readMonthShockInput } from '@/lib/server/monthNoteReader';

const NOW = new Date('2027-01-01T21:30:00Z');
const read = () => readMonthShockInput('u1', 2026, 12, NOW);

function answer(input: ReturnType<typeof story>, contributions: PensionContribution[] = []) {
  fetchers.fetchSnapshots.mockResolvedValue([input.previous, input.current]);
  fetchers.fetchExpenses.mockResolvedValue(input.expenses);
  fetchers.fetchSettings.mockResolvedValue(null);
  fetchers.fetchAssets.mockResolvedValue(input.assets);
  fetchers.fetchPortfolioDocuments.mockResolvedValue({ transactions: input.transactions, dividends: [], pensionContributions: contributions });
}

beforeEach(() => answer(story('deed')));
afterEach(() => vi.resetAllMocks());

describe('the reader of one closed month', () => {
  it("gives the rule what Storico's meter gives it", async () => {
    const input = await read();
    const { shocks, parts } = detectMonthShocks(input!);
    expect({ shocks, parts }).toMatchObject({ shocks: [{ kind: 'spending', amount: 10000 }], parts: { savings: -9500, unexplained: 0 } });
  });

  // Null is a type the rule accepts: a reader that lost the instruments would call every fall an ordinary month.
  it('hands over the market of every instrument: without it no fall and no house bought', async () => {
    answer(story('market-fall'));
    expect(detectMonthShocks((await read())!).shocks).toMatchObject([{ kind: 'market', amount: -9600 }]);
    answer(story('purchase-with-costs'));
    expect(detectMonthShocks((await read())!).purchases).toMatchObject([{ name: 'Casa nuova' }]);
  });

  it('reads the cashflow from the first day of the month twelve before to the end of the month, in Italian days', async () => {
    await read();
    const [userId, start, end] = fetchers.fetchExpenses.mock.calls[0] as [string, Date, Date];
    expect(userId).toBe('u1');
    expect(start.toISOString()).toBe('2025-11-30T23:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T22:59:59.999Z');
  });

  it('is null without either snapshot, and finds the one of the month before across the year', async () => {
    const { previous, current } = story('deed');
    fetchers.fetchSnapshots.mockResolvedValue([current]);
    expect(await read()).toBeNull();
    fetchers.fetchSnapshots.mockResolvedValue([previous]);
    expect(await read()).toBeNull();
    fetchers.fetchSnapshots.mockResolvedValue([{ ...previous, year: 2025, month: 12 }, { ...current, year: 2026, month: 1 }]);
    expect(await readMonthShockInput('u1', 2026, 1, NOW)).toMatchObject({ previous: { year: 2025, month: 12 }, current: { year: 2026, month: 1 } });
  });

  it('starts the pension funds at the stored month, and at the first contribution without one', async () => {
    const input = buildStory({ holdings: [...household(), fund('fondo', 'Fondo', 50000)], typed: { fondo: 2000 } });
    const paidAt = new Date('2026-12-10T11:00:00Z');
    answer(input, [{ id: 'c1', userId: 'u1', assetId: 'fondo', source: 'tfr', amount: 1500, date: paidAt, taxYear: 2026, deductible: false, createdAt: paidAt } as PensionContribution]);
    expect((await read())!.drivers.pensionContributions).toBe(0);
    fetchers.fetchSettings.mockResolvedValue({ pensionReturnStartMonth: '2026-01', cashflowHistoryStartYear: 2025 });
    const stored = await read();
    expect(stored!.drivers.pensionContributions).toBe(1500);
    expect(stored!.cashflowHistoryStartYear).toBe(2025);
  });

  it('hands over the whole ledger of trades, those of the months before too', async () => {
    const past = tradeOf('buy', '2026-01-15', 'etf-mondo', 720, 60);
    fetchers.fetchPortfolioDocuments.mockResolvedValue({ transactions: [past], dividends: [], pensionContributions: [] });
    expect((await read())!.transactions).toEqual([past]);
  });
});
