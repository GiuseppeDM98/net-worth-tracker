/**
 * Patrimonio › Andamento, view «Classi» at 1440 (components/assets/AndamentoClassMatrix.tsx): a cell is a
 * weight's move in points, the end column «{±points} → {weight}%», the base column the weight at the base;
 * a missing month is an empty cell with its reason; nothing carries a fill or a metric colour (owner, 2026-11-23);
 * «Valore €» shows euro. Invented, round figures (60.000 / 30.000 / 10.000).
 *
 * Seen red on 2026-11-30 with the cells coloured by the sign of the move.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { MonthlySnapshot } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { AndamentoClassMatrix } from '@/components/assets/AndamentoClassMatrix';
import { buildClassMatrix } from '@/lib/utils/andamentoMatrix';

function snapshot(month: number, byAssetClass: Record<string, number>): MonthlySnapshot {
  return { userId: 'u1', year: 2026, month, totalNetWorth: 0, liquidNetWorth: 0, illiquidNetWorth: 0, byAssetClass, byAsset: [], assetAllocation: {}, createdAt: new Date(0) } as MonthlySnapshot;
}

const matrix = buildClassMatrix({
  period: 2026,
  snapshots: [snapshot(1, { equity: 60_000, bonds: 30_000, cash: 10_000 }), snapshot(2, { equity: 66_000, bonds: 30_000, cash: 10_000 })],
  today: { year: 2026, month: 3 },
});

function renderMatrix(measure: 'weight' | 'value') {
  return render(<AndamentoClassMatrix matrix={matrix} measure={measure} selectedCls="equity" onSelect={() => {}} />);
}
const rowOf = (name: string) => screen.getByRole('button', { name }).closest('tr') as HTMLElement;

describe('AndamentoClassMatrix — «Peso (punti)»', () => {
  it('prints the move in points, the end as «{±points} → {weight}%» and the base weight', () => {
    renderMatrix('weight');
    const equity = rowOf('Azioni');
    const figures = [...equity.querySelectorAll('[data-figure]')].map((el) => el.textContent);
    expect(figures).toContain('+2,3');
    expect(equity.querySelector('[data-class-end]')?.textContent).toBe('+2,3 → 62,3%');
    expect(equity.querySelector('[data-class-base]')?.textContent).toBe('60,0%');
    expect(rowOf('Obbligazioni').querySelector('[data-class-end]')?.textContent).toBe('−1,7 → 28,3%');
  });

  it('a null move is an empty cell with its reason, never a zero', () => {
    renderMatrix('weight');
    const empty = rowOf('Azioni').querySelectorAll('[data-absence="snapshot"]');
    // January has no month before it, March to December have no snapshot: eleven empty cells.
    expect(empty.length).toBe(11);
    expect(empty[0].getAttribute('title')).toBe('nessuno snapshot');
    expect(empty[0].textContent).toBe('');
  });

  it('carries no fill and no metric colour anywhere', () => {
    const { container } = renderMatrix('weight');
    for (const el of container.querySelectorAll<HTMLElement>('*')) {
      expect(el.style.backgroundColor, el.outerHTML.slice(0, 80)).toBe('');
      expect(el.className.toString()).not.toMatch(/text-positive|text-destructive|text-negative/);
    }
  });
});

describe('AndamentoClassMatrix — «Valore €»', () => {
  it('shows the value at the base and the change in euro', () => {
    renderMatrix('value');
    const equity = rowOf('Azioni');
    expect(equity.querySelector('[data-class-base]')?.textContent).toMatch(/60\.000/);
    expect(within(equity).getAllByText(/\+6.?000\s€/).length).toBeGreaterThan(0);
    expect(equity.querySelector('[data-class-end]')?.textContent).toMatch(/^\+6.?000\s€$/);
  });
});

describe('AndamentoClassMatrix — a month with trades says what they were', () => {
  it('marks the cell and reads the sold and bought euro for a screen reader, in both measures', () => {
    const traded = buildClassMatrix({
      period: 2026,
      snapshots: [snapshot(1, { equity: 60_000, bonds: 40_000 }), snapshot(2, { equity: 66_000, bonds: 40_000 })],
      today: { year: 2026, month: 3 },
      assets: [{ id: 'a', assetClass: 'equity' } as never],
      trades: [{ assetId: 'a', type: 'buy', quantity: 10, priceEur: 500, date: new Date(2026, 1, 10, 12), isBaseline: false }] as never,
    });
    for (const measure of ['weight', 'value'] as const) {
      const { unmount } = render(<AndamentoClassMatrix matrix={traded} measure={measure} selectedCls="equity" onSelect={() => {}} />);
      const cell = rowOf('Azioni').querySelector('[data-traded]') as HTMLElement;
      expect(cell.textContent).toMatch(/Comprati 5000\s€|Comprati 5\.000\s€/);
      expect(rowOf('Obbligazioni').querySelector('[data-traded]')).toBeNull();
      unmount();
    }
  });
});
