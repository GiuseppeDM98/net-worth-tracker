/**
 * The plan's calendar (2026-12-04): a closed row carries a chevron, the only sign that it opens on the
 * month's purchases — the place where the months a bond is bought in are read one by one.
 *
 * The chart, the plan's hook and the services are mocked; the dialog and the plan arithmetic are real.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => false }));
vi.mock('@/lib/hooks/useAccumulationPlan', () => ({ useSetInstallmentLine: () => ({ mutateAsync: vi.fn(), isPending: false }) }));
vi.mock('@/lib/services/assetAllocationService', () => ({ compareAllocations: vi.fn() }));
vi.mock('@/lib/utils/accumulationPlanUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils/accumulationPlanUtils')>()),
  projectClassTrajectory: () => [],
}));
vi.mock('@/components/allocation/ClassDriftChart', () => ({ ClassDriftChart: () => null }));

import { AccumulationCalendarDialog } from '@/components/allocation/AccumulationCalendarDialog';
import type { AccumulationPlan } from '@/types/accumulationPlan';
import type { Asset } from '@/types/assets';

const asset = (id: string, name: string): Asset =>
  ({ id, userId: 'owner-1', ticker: id.toUpperCase(), name, type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 0, currentPrice: 100,
    lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) }) as Asset;

const line = (id: string) => ({ positionId: `p-${id}`, assetId: id, plannedQuantity: 1, priceEurAtPlan: 100, plannedAmountEur: 100, status: 'planned' as const });
const position = (id: string, label: string) => ({ id: `p-${id}`, label, targetPercentage: 50, memberAssetIds: [id], buyAssetId: id });

const PLAN = {
  id: 'plan-1', userId: 'owner-1', name: 'Piano', status: 'active', startMonth: '2099-01', months: 2,
  liquidity: { sourceCashAssetIds: [], reserveEur: 0, monthlyInflowEur: 100 },
  positions: [position('etf-uno', 'ETF Uno'), position('bond-uno', 'Bond Uno')],
  disposals: [],
  installments: [
    { index: 1, month: '2099-01', lines: [line('etf-uno')], carryInEur: {} },
    { index: 2, month: '2099-02', lines: [line('etf-uno'), line('bond-uno')], carryInEur: {} },
  ],
  createdAt: new Date('2026-12-01T12:00:00'),
  updatedAt: new Date('2026-12-01T12:00:00'),
} as unknown as AccumulationPlan;

describe('AccumulationCalendarDialog — a row says that it opens', () => {
  // Mutations that turn it red: the chevron removed from the row; `isOpen && 'rotate-180'` dropped.
  it('carries a chevron, turned only on the open row, whose purchases appear under it', () => {
    render(
      <AccumulationCalendarDialog
        open
        onClose={() => {}}
        plan={PLAN}
        ownerId="owner-1"
        allAssets={[asset('etf-uno', 'ETF Uno'), asset('bond-uno', 'Bond Uno')]}
        targets={{} as never}
        band={{ mode: 'relative', value: 20 } as never}
      />,
    );
    const january = screen.getByRole('button', { name: /gennaio 2099/i });
    const february = screen.getByRole('button', { name: /febbraio 2099/i });
    const turned = (row: HTMLElement) => row.querySelector('svg')?.classList.contains('rotate-180');
    expect([turned(january), turned(february)]).toEqual([false, false]);
    expect(screen.queryByText('Bond Uno')).toBeNull();

    fireEvent.click(february);
    expect(february.getAttribute('aria-expanded')).toBe('true');
    expect([turned(january), turned(february)]).toEqual([false, true]);
    expect(within(february.closest('li') as HTMLElement).getByText('Bond Uno')).toBeTruthy();
  });
});
