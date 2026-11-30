/**
 * The hero's line (lib/hooks/useHeroSparkline.ts): on «3M» the days of the daily archive once there
 * are 20 of them, the server's months otherwise; on every other period the archive is never read;
 * a failed read leaves the months. The archive's service is mocked per month, as in
 * __tests__/useDailySnapshots.test.tsx; invented figures. The read runs in its own chunk, so the
 * hook is rendered by a harness that mounts the returned `reader` as the pages do; each test reads
 * for its own owner, since the answers are kept per owner and window for the life of the module.
 *
 * Seen red with: the daily points taken under the minimum (5 days drawn as a line); the archive read
 * on every period; the hook failing on the read's error.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { DailySnapshotDay, DailySnapshotMonth } from '@/lib/utils/dailySnapshot';
import type { DashboardOverviewSparklinePoint } from '@/types/dashboardOverview';
import type { SparklinePeriod } from '@/components/dashboard/PeriodSelector';
import type { SparklinePoint } from '@/lib/utils/sparklinePeriod';

function day(netWorth: number): DailySnapshotDay {
  return { netWorth, liquid: 0, byClass: {}, assets: {}, at: '2026-03-02T12:00:00.000Z' };
}

/** `count` days of February 2026, from the 1st. */
function february(count: number): DailySnapshotMonth {
  const days: Record<string, DailySnapshotDay> = {};
  for (let index = 1; index <= count; index++) days[String(index).padStart(2, '0')] = day(1000 + index * 10);
  return { userId: 'owner', month: '2026-02', days };
}

let archive: Record<string, DailySnapshotMonth> = {};
let failing = false;
const getDailySnapshotMonth = vi.fn(async (_userId: string, monthKey: string) => {
  if (failing) throw new Error('permission-denied');
  return archive[monthKey] ?? null;
});
vi.mock('@/lib/services/dailySnapshotService', () => ({
  getDailySnapshotMonth: (userId: string, monthKey: string) => getDailySnapshotMonth(userId, monthKey),
}));

import { useHeroSparkline } from '@/lib/hooks/useHeroSparkline';

// Six months, 2025-10 … 2026-03: «3M» keeps the last four, «1A» all six.
const MONTHLY: DashboardOverviewSparklinePoint[] = [
  { year: 2025, month: 10, totalNetWorth: 900 },
  { year: 2025, month: 11, totalNetWorth: 950 },
  { year: 2025, month: 12, totalNetWorth: 1000 },
  { year: 2026, month: 1, totalNetWorth: 1050 },
  { year: 2026, month: 2, totalNetWorth: 1100 },
  { year: 2026, month: 3, totalNetWorth: 1150 },
];
const MONTHLY_3M = ['2025-12', '2026-01', '2026-02', '2026-03'];

const labels = (points: { label: string }[]) => points.map((point) => point.label);

/** The hook as a page uses it: the points read, the reader mounted beside them. */
function mountHero(ownerId: string, period: SparklinePeriod) {
  const seen: { current: SparklinePoint[] } = { current: [] };
  function Hero({ chosen }: { chosen: SparklinePeriod }): ReactNode {
    const line = useHeroSparkline(ownerId, chosen, MONTHLY);
    seen.current = line.points;
    return line.reader;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (chosen: SparklinePeriod) => (
    <QueryClientProvider client={client}>
      <Hero chosen={chosen} />
    </QueryClientProvider>
  );
  const view = render(tree(period));
  return { seen, rerender: (next: SparklinePeriod) => view.rerender(tree(next)) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('useHeroSparkline', () => {
  beforeEach(() => {
    archive = {};
    failing = false;
    getDailySnapshotMonth.mockClear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-02T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('D3: «3M» with 25 archived days draws the days; with 5 it draws the months', async () => {
    archive = { '2026-02': february(25) };
    const full = mountHero('owner-d3-full', '3M');
    // The first mount of the file also loads the reader's chunk.
    await waitFor(() => expect(full.seen.current).toHaveLength(25), { timeout: 10_000 });
    expect(full.seen.current[0]).toEqual({ totalNetWorth: 1010, label: '2026-02-01' });
    expect(full.seen.current[24].label).toBe('2026-02-25');

    archive = { '2026-02': february(5) };
    getDailySnapshotMonth.mockClear();
    const thin = mountHero('owner-d3-thin', '3M');
    await waitFor(() => expect(getDailySnapshotMonth.mock.calls.length).toBeGreaterThanOrEqual(4));
    await settle();
    expect(labels(thin.seen.current)).toEqual(MONTHLY_3M);
  });

  it('D4: on «1A» the archive is never read; switching to «3M» reads it', async () => {
    archive = { '2026-02': february(25) };
    const { seen, rerender } = mountHero('owner-d4', '1A');
    expect(labels(seen.current)).toEqual(['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
    await settle();
    expect(getDailySnapshotMonth).not.toHaveBeenCalled();

    rerender('3M');
    await waitFor(() => expect(getDailySnapshotMonth).toHaveBeenCalled());
    await waitFor(() => expect(seen.current).toHaveLength(25));
  });

  it('D5: a failed read leaves the months and throws nothing', async () => {
    failing = true;
    const { seen } = mountHero('owner-d5', '3M');
    await waitFor(() => expect(getDailySnapshotMonth).toHaveBeenCalled());
    await settle();
    expect(labels(seen.current)).toEqual(MONTHLY_3M);
  });
});
