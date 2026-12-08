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

describe('AccumulationCalendarDialog — the open month says what waits (2026-12-08)', () => {
  // Mutations that turn it red: the sentence not rendered; rendered on the closed rows too.
  it('prints why the instalment is under the monthly amount in the open month only', () => {
    const plan = {
      ...PLAN,
      installments: [
        { index: 1, month: '2099-01', lines: [line('etf-uno')], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 0 } },
        { index: 2, month: '2099-02', lines: [line('etf-uno'), line('bond-uno')], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 300 } },
      ],
    } as unknown as AccumulationPlan;
    render(
      <AccumulationCalendarDialog
        open
        onClose={() => {}}
        plan={plan}
        ownerId="owner-1"
        allAssets={[asset('etf-uno', 'ETF Uno'), asset('bond-uno', 'Bond Uno')]}
        targets={{} as never}
        band={{ mode: 'relative', value: 20 } as never}
      />,
    );
    const sentence = /passano a febbraio: la quota di uno strumento non arriva a una quota intera\./;
    expect(screen.queryByText(sentence)).toBeNull();
    const january = screen.getByRole('button', { name: /gennaio 2099/i });
    fireEvent.click(january);
    expect(within(january.closest('li') as HTMLElement).getByText(sentence)).toBeTruthy();
  });

  // The carry is the schedule's: a skipped month bought nothing of it. Mutation that turns it red: the status not read.
  it('says nothing on an open month whose line was skipped', () => {
    const plan = {
      ...PLAN,
      installments: [
        { index: 1, month: '2099-01', lines: [{ ...line('etf-uno'), status: 'skipped' }], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 0 } },
        { index: 2, month: '2099-02', lines: [line('etf-uno'), line('bond-uno')], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 300 } },
      ],
    } as unknown as AccumulationPlan;
    render(
      <AccumulationCalendarDialog
        open
        onClose={() => {}}
        plan={plan}
        ownerId="owner-1"
        allAssets={[asset('etf-uno', 'ETF Uno'), asset('bond-uno', 'Bond Uno')]}
        targets={{} as never}
        band={{ mode: 'relative', value: 20 } as never}
      />,
    );
    const january = screen.getByRole('button', { name: /gennaio 2099/i });
    fireEvent.click(january);
    expect(january.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByText(/passano a febbraio/)).toBeNull();
  });

  // A revision dropped the bond's position: its carry keeps the old id, its line still names the bond.
  // Mutation that turns it red: the kinds read from today's positions only.
  it('reads a dropped bond from its line and says it waits for a lot', () => {
    const bond = { ...asset('bond-uno', 'Bond Uno'), type: 'bond', assetClass: 'bonds', bondDetails: { nominalValue: 1000 } } as unknown as Asset;
    const plan = {
      ...PLAN,
      positions: [position('etf-uno', 'ETF Uno')],
      installments: [
        { index: 1, month: '2099-01', lines: [line('etf-uno')], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 0 } },
        { index: 2, month: '2099-02', lines: [line('etf-uno'), line('bond-uno')], carryInEur: { 'p-etf-uno': 0, 'p-bond-uno': 300 } },
      ],
    } as unknown as AccumulationPlan;
    render(
      <AccumulationCalendarDialog
        open
        onClose={() => {}}
        plan={plan}
        ownerId="owner-1"
        allAssets={[asset('etf-uno', 'ETF Uno'), bond]}
        targets={{} as never}
        band={{ mode: 'relative', value: 20 } as never}
      />,
    );
    const january = screen.getByRole('button', { name: /gennaio 2099/i });
    fireEvent.click(january);
    expect(within(january.closest('li') as HTMLElement).getByText(/passano a febbraio: la quota di un titolo non arriva a un taglio\./)).toBeTruthy();
  });
});
