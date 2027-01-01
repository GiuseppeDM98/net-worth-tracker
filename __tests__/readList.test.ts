/**
 * lib/services/readList.ts — a list the server never answered is a failed read when this browser's copy is empty or
 * may hold a part of it, and every service that hands a list to a page reads through it; a page that already holds
 * the list keeps it (lib/query/keepHeldList.ts). Seen red with the guard taken out, with `readInParts` ignored, with
 * `getDocs(` back in a reader, with a rewrite's read left without `readInParts`, and with the held list never looked for.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getDoc, getDocs } = vi.hoisted(() => ({ getDoc: vi.fn(), getDocs: vi.fn() }));
vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  getDoc,
  getDocs,
  doc: vi.fn(),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  documentId: vi.fn(),
}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { getAllExpenses, getExpenseDateBounds, getExpensesByDateRange } from '@/lib/services/expenseService';
import { getAllCategories } from '@/lib/services/expenseCategoryService';
import { getAssetTransactions } from '@/lib/services/assetTransactionService';
import { getExpensesForCostCenter } from '@/lib/services/costCenterService';
import { getSettings } from '@/lib/services/assetAllocationService';
import { getGoalData } from '@/lib/services/goalService';
import { getHallOfFameData } from '@/lib/services/hallOfFameService';
import { getFirstDailySnapshotMonth } from '@/lib/services/dailySnapshotService';
import { getPensionContributions } from '@/lib/services/pensionContributionReads';
import { isUnansweredRead, readList } from '@/lib/services/readList';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { unansweredSince } from '@/lib/query/unansweredRereads';
import { QueryClient } from '@tanstack/react-query';

const answer = (docs: unknown[], fromCache: boolean) => ({ docs, empty: docs.length === 0, metadata: { fromCache } });
const read = () => readList({} as Parameters<typeof readList>[0]);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('readList', () => {
  it('fails on an empty copy nobody answered for', async () => {
    getDocs.mockResolvedValue(answer([], true));
    await expect(read()).rejects.toThrow('did not answer');
  });

  it.each([
    ['nothing recorded, said by the server', [], false],
    ['rows from the browser’s copy', [{ id: 'a' }], true],
  ])('returns %s', async (_case, docs, fromCache) => {
    getDocs.mockResolvedValue(answer(docs, fromCache));
    expect((await read()).docs).toEqual(docs);
  });

  it.each([
    ['the whole cashflow', () => getAllExpenses('u1')],
    ['a window of it', () => getExpensesByDateRange('u1', new Date('2026-01-01T12:00:00Z'), new Date('2026-12-31T12:00:00Z'))],
    ['its bounds', () => getExpenseDateBounds('u1')],
    ['the rows of a cost centre', () => getExpensesForCostCenter('u1', 'c1')],
    ['the trades', () => getAssetTransactions('u1')],
    ['the pension contributions', () => getPensionContributions('u1')],
    ['the first month of the daily archive', () => getFirstDailySnapshotMonth('u1')],
  ])('refuses the browser’s copy of %s, empty or holding a part of it', async (_case, run) => {
    for (const docs of [[], [{ id: 'a', data: () => ({}) }]]) {
      getDocs.mockResolvedValue(answer(docs, true));
      expect(isUnansweredRead(await run().catch((error: unknown) => error))).toBe(true);
    }
  });
});

describe('keepHeldList', () => {
  const client = new QueryClient();
  const queryKey = ['expenses', 'u1'];
  const unanswered = () => getAllExpenses('u1');
  beforeEach(() => {
    client.clear();
    getDocs.mockResolvedValue(answer([], true));
  });

  it('keeps the list the page holds when nobody answers the reread', async () => {
    client.setQueryData(queryKey, [{ id: 'kept' }]);
    expect(await keepHeldList({ client, queryKey }, unanswered)).toEqual([{ id: 'kept' }]);
  });

  // As a success of now it would pass for fresh, and nobody would ask again for five minutes.
  it('keeps the date it was read on, and stays due', async () => {
    const readAt = Date.now() - 60_000;
    client.setQueryData(queryKey, [{ id: 'kept' }], { updatedAt: readAt });
    await client.fetchQuery({ queryKey, queryFn: (context) => keepHeldList(context, unanswered) });
    await vi.waitFor(() => expect(client.getQueryState(queryKey)).toMatchObject({ dataUpdatedAt: readAt, isInvalidated: true }));
  });

  // An answer with nothing changed keeps the SAME list (structural sharing): the mark has to come off it. Seen red without.
  it('marks the list for the header until the server answers', async () => {
    const readAt = Date.now() - 60_000;
    client.setQueryData(queryKey, [{ id: 'kept' }], { updatedAt: readAt });
    const ask = (queryFn: () => Promise<unknown>) => client.fetchQuery({ queryKey, queryFn: (context) => keepHeldList(context, queryFn), staleTime: 0 });
    await ask(unanswered);
    expect(unansweredSince(client.getQueryData(queryKey))).toBe(readAt);
    await vi.waitFor(() => expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true));
    await ask(async () => [{ id: 'kept' }]);
    expect(unansweredSince(client.getQueryData(queryKey))).toBeUndefined();
  });

  // The SDK's own copy of a list always read whole is served to a page that has nothing; to one that holds the list it would pass for
  // the list of this instant, and the header's sentence would go. Seen red with the option not passed on.
  it('asks the server alone when the page already holds the list', async () => {
    getDocs.mockResolvedValue(answer([{ id: 'copy', data: () => ({ userId: 'u1' }) }], true));
    const ask = () => keepHeldList({ client, queryKey }, (options) => getAllCategories('u1', options));
    expect(await ask()).toHaveLength(1);
    const held = [{ id: 'kept' }];
    client.setQueryData(queryKey, held);
    expect(await ask()).toEqual(held);
    expect(unansweredSince(client.getQueryData(queryKey))).toBeDefined();
  });

  it('fails with nothing held, and on a read that was refused', async () => {
    await expect(keepHeldList({ client, queryKey }, unanswered)).rejects.toThrow('Failed to fetch expenses');
    client.setQueryData(queryKey, [{ id: 'kept' }]);
    getDocs.mockRejectedValue(new Error('permission-denied'));
    await expect(keepHeldList({ client, queryKey }, unanswered)).rejects.toThrow('Failed to fetch expenses');
  });
});

// A page of one document: its records, its settings, its goals (2026-12-30). Mutations: the option not passed on; offline read as a refusal.
describe.each([
  ['the records of Hall of Fame', getHallOfFameData],
  ['the settings', getSettings],
  ['the goals', getGoalData],
])('one document, %s', (_case, read) => {
  it('should be no answer from the browser’s own copy, or offline, when the page already holds it', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({}), metadata: { fromCache: true } });
    await expect(read('u1', { answeredOnly: true })).rejects.toSatisfy(isUnansweredRead);
    getDoc.mockRejectedValue(Object.assign(new Error('client is offline'), { code: 'unavailable' }));
    await expect(read('u1', { answeredOnly: true })).rejects.toSatisfy(isUnansweredRead);
    getDoc.mockRejectedValue(Object.assign(new Error('refused'), { code: 'permission-denied' }));
    await expect(read('u1', { answeredOnly: true })).rejects.not.toSatisfy(isUnansweredRead);
  });

  it('should be served from the copy to a page that has nothing', async () => {
    getDoc.mockResolvedValue({ exists: () => false, metadata: { fromCache: true } });
    expect(await read('u1')).toBeNull();
  });
});

const services = readdirSync('lib/services').filter((name) => name.endsWith('.ts'));
const sourceOf = (name: string) => readFileSync(`lib/services/${name}`, 'utf8');
/** Files that read rows to rewrite, count or delete them. */
const REWRITERS = ['dummyDataService.ts', 'expenseImportService.ts', 'expenseRetypeService.ts', 'expenseService.ts', 'isinContinuity.ts', 'loanMigration.ts'];

it('should be the only door to a list', () => {
  // `getDocsFromServer` is another door, and a safe one: it answers or it fails.
  const direct = services.filter((name) => sourceOf(name).includes('getDocs('));
  expect(direct).toEqual(['readList.ts']);
});

// A row written on a part of the list is worse than a figure: a category deleted «with no expenses», half a series.
it.each(REWRITERS)('should never let %s work on a part of the rows', (name) => {
  const calls = sourceOf(name).split('readList(').slice(1);
  expect(calls.length).toBeGreaterThan(0);
  // Up to the end of the statement: every read of these files names the option.
  for (const call of calls) expect(call.slice(0, call.search(/;\r?\n/))).toContain('readInParts: true');
});
