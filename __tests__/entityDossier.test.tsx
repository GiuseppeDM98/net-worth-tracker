/**
 * `EntityDossier` (components/cashflow/EntityDossier.tsx): the window of the running year, in words. In January it is one
 * month: seen red on 2026-12-23 with «sui primi 1 mesi» and «vs 2026 stessi mesi». Figures invented and round.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Expense } from '@/types/expenses';

// The percentage formatter (chartService) pulls the Firebase chain; the plot is not what is under test.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/components/ui/lazy-component', () => ({ lazyComponent: () => () => null }));

import { EntityDossier } from '@/components/cashflow/EntityDossier';

const row = (id: string, date: Date, amount: number) =>
  ({ id, userId: 'u', type: 'variable', categoryId: 'cat', categoryName: 'Regali', amount: -amount, currency: 'EUR', date, createdAt: date, updatedAt: date }) as Expense;

const ROWS = [row('a', new Date(2026, 0, 10, 12), 400), row('b', new Date(2026, 2, 10, 12), 400), row('c', new Date(2027, 0, 10, 12), 600)];

function textOn(now: Date, historyStartYear = 2026): string {
  vi.setSystemTime(now);
  const { container } = render(
    <EntityDossier
      allExpenses={ROWS}
      scope={{ category: { expenseType: 'variable', key: 'cat', label: 'Regali' }, subCategory: null } as never}
      color="#000"
      period={{ year: 2027, month: null }}
      periodLabel="2027"
      historyStartYear={historyStartYear}
      isIncome={false}
    />,
  );
  return container.textContent ?? '';
}

describe('EntityDossier', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should count January as one month', () => {
    const text = textOn(new Date(2027, 0, 20, 12));
    expect(text).toContain('sul primo mese');
    expect(text).toContain('vs 2026 stesso mese');
  });

  it('should count in the singular the only month of a history that begins this year', () => {
    expect(textOn(new Date(2027, 0, 20, 12), 2027)).toContain('ultimo mese');
  });

  it('should count the months lived from February on', () => {
    const text = textOn(new Date(2027, 2, 20, 12));
    expect(text).toContain('sui primi 3 mesi');
    expect(text).toContain('vs 2026 stessi mesi');
  });
});
