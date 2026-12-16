/**
 * The Budget tab's form over the configuration (lib/hooks/useBudgetConfig.ts). Every save replaces
 * budgets/{ownerId} whole, so what is pinned here is WHEN the form may be seeded and WHEN it may write:
 * only from a read made after its mount, never over a pending edit, never after a failed first read,
 * and always carrying the reviewed year it read. Invented, round figures.
 *
 * Real timers for the read and the seed; fake timers only after the seed, for the 800 ms debounce
 * (`waitFor` under full fake timers can hang on React Query's notifications).
 *
 * Each case was seen red with its mutation (2026-12-16): `loading: false` returned before the seed (the
 * seed); the seed taken from `query.data` without `isFetchedAfterMount` (the copy left in the cache); a
 * re-seed whatever `editSeq` says (the pending edit); never a re-seed after the first (the fresher read);
 * `loadFailed` dropped from the autosave's guard (the failed first read); `reviewedYear` omitted from the
 * save call (the reviewed year).
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import type { ExpenseCategory } from '@/types/expenses';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
const getBudgetConfigMock = vi.fn<(ownerId: string) => Promise<BudgetConfig | null>>();
const saveBudgetConfigMock = vi.fn<(...args: unknown[]) => Promise<void>>();
vi.mock('@/lib/services/budgetService', () => ({
  getBudgetConfig: (ownerId: string) => getBudgetConfigMock(ownerId),
  saveBudgetConfig: (...args: unknown[]) => saveBudgetConfigMock(...args),
}));

import { useBudgetConfig, type UseBudgetConfigResult } from '@/lib/hooks/useBudgetConfig';
import { queryKeys } from '@/lib/query/queryKeys';

const OWNER = 'owner-1';
const NO_CATEGORIES: ExpenseCategory[] = [];
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

const item = (id: string, amount: number): BudgetItem => ({
  id, kind: 'expense', scope: 'category', period: 'monthly', categoryId: `cat-${id}`, categoryName: `Categoria ${id}`, amount, order: 0,
});
const config = (amount: number, extra: Partial<BudgetConfig> = {}): BudgetConfig => ({
  userId: OWNER, items: [item('b1', amount)], overallMonthlyAmount: 2500, alertsEnabled: true, alertThresholds: [50, 100],
  updatedAt: at('2026-12-01'), ...extra,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const renders: UseBudgetConfigResult[] = [];
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(
    () => {
      const result = useBudgetConfig({ userId: OWNER, categories: NO_CATEGORIES });
      renders.push(result);
      return result;
    },
    { wrapper },
  );
  return { ...hook, client, renders };
}

async function seeded(doc: BudgetConfig | null) {
  getBudgetConfigMock.mockResolvedValueOnce(doc);
  const view = setup();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}

// A refetch must land on a later `dataUpdatedAt` than the seed's, as any real second read does.
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  getBudgetConfigMock.mockReset();
  saveBudgetConfigMock.mockReset();
  saveBudgetConfigMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useBudgetConfig — the seed', () => {
  it('should report loading until the read resolves, then seed the document', async () => {
    const read = deferred<BudgetConfig | null>();
    getBudgetConfigMock.mockReturnValueOnce(read.promise);
    const { result } = setup();

    expect(result.current.loading).toBe(true);
    expect(result.current.loadFailed).toBe(false);

    await act(async () => read.resolve(config(400, { reviewedYear: 2026 })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([item('b1', 400)]);
    expect(result.current.overallMonthlyAmount).toBe(2500);
    expect(result.current.alertThresholds).toEqual([50, 100]);
    expect(result.current.reviewedYear).toBe(2026);
  });

  it('should seed an empty form from a null document', async () => {
    const { result } = await seeded(null);
    expect(result.current.items).toEqual([]);
    expect(result.current.overallMonthlyAmount).toBeUndefined();
    expect(result.current.alertsEnabled).toBe(true);
    expect(result.current.reviewedYear).toBeUndefined();
    expect(result.current.loadFailed).toBe(false);
  });

  it('should never expose a copy left in the cache, only the read made after the mount', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(queryKeys.budgetConfig.byOwner(OWNER), config(100));
    const read = deferred<BudgetConfig | null>();
    getBudgetConfigMock.mockReturnValueOnce(read.promise);
    const { result, renders } = setup(client);

    expect(result.current.loading).toBe(true);
    await act(async () => read.resolve(config(400)));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.items).toEqual([item('b1', 400)]);
    expect(renders.some((render) => render.items.some((it) => it.amount === 100))).toBe(false);
    expect(renders.filter((render) => !render.loading).every((render) => render.items[0]?.amount === 400)).toBe(true);
  });

  it('should keep a pending edit over a fresher read, save the edit and leave it in the cache', async () => {
    const { result, client } = await seeded(config(400));
    await tick();

    vi.useFakeTimers();
    act(() => result.current.upsertItem(item('b1', 500)));
    getBudgetConfigMock.mockResolvedValueOnce(config(300));
    await act(async () => {
      await client.invalidateQueries({ queryKey: queryKeys.budgetConfig.byOwner(OWNER) });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getBudgetConfigMock).toHaveBeenCalledTimes(2);
    expect(result.current.items).toEqual([item('b1', 500)]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(saveBudgetConfigMock).toHaveBeenCalledTimes(1);
    expect(saveBudgetConfigMock.mock.calls[0][1]).toEqual([item('b1', 500)]);
    expect(client.getQueryData<BudgetConfig>(queryKeys.budgetConfig.byOwner(OWNER))?.items).toEqual([item('b1', 500)]);
    expect(result.current.items).toEqual([item('b1', 500)]);
  });

  it('should re-seed from a fresher read while no edit is pending', async () => {
    const { result, client } = await seeded(config(400));
    await tick();

    getBudgetConfigMock.mockResolvedValueOnce(config(300));
    await act(async () => {
      await client.invalidateQueries({ queryKey: queryKeys.budgetConfig.byOwner(OWNER) });
    });
    await waitFor(() => expect(result.current.items).toEqual([item('b1', 300)]));
    expect(saveBudgetConfigMock).not.toHaveBeenCalled();
  });
});

describe('useBudgetConfig — the writes', () => {
  it('should report a failed first read and never save over it', async () => {
    getBudgetConfigMock.mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();
    await waitFor(() => expect(result.current.loadFailed).toBe(true));
    expect(result.current.loading).toBe(false);
    expect(result.current.saveStatus).toBe('idle');

    vi.useFakeTimers();
    act(() => result.current.upsertItem(item('b1', 500)));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(saveBudgetConfigMock).not.toHaveBeenCalled();
    expect(result.current.saveStatus).toBe('idle');
  });

  it('should carry the reviewed year it read through the autosave', async () => {
    const { result } = await seeded(config(400, { reviewedYear: 2026 }));

    vi.useFakeTimers();
    act(() => result.current.upsertItem(item('b1', 500)));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(saveBudgetConfigMock).toHaveBeenCalledTimes(1);
    const [ownerId, , settings] = saveBudgetConfigMock.mock.calls[0] as [string, BudgetItem[], Record<string, unknown>];
    expect(ownerId).toBe(OWNER);
    expect(settings.reviewedYear).toBe(2026);
  });
});
