/** Which series a row belongs to: the rule both delete surfaces read before asking «solo questa o tutte?». */
import { describe, expect, it } from 'vitest';
import { resolveSeriesDeleteMode } from '@/lib/utils/seriesDelete';
import type { Expense } from '@/types/expenses';

const row = (fields: Partial<Expense>): Expense => ({ id: 'e1', ...fields }) as Expense;

describe('resolveSeriesDeleteMode', () => {
  it('reads an instalment row with its parent as an instalment plan', () => {
    expect(resolveSeriesDeleteMode(row({ isInstallment: true, installmentParentId: 'p' }))).toBe('installment');
  });
  it('reads a recurring row with its parent as a recurring series', () => {
    expect(resolveSeriesDeleteMode(row({ isRecurring: true, recurringParentId: 'p' }))).toBe('recurring');
  });
  it('treats a row flagged but with no parent id as a plain row', () => {
    expect(resolveSeriesDeleteMode(row({ isRecurring: true }))).toBeNull();
    expect(resolveSeriesDeleteMode(row({ isInstallment: true }))).toBeNull();
  });
  it('treats a plain row as no series', () => {
    expect(resolveSeriesDeleteMode(row({}))).toBeNull();
  });
  it('puts the instalment plan first for a row that is both', () => {
    expect(
      resolveSeriesDeleteMode(row({ isInstallment: true, installmentParentId: 'p', isRecurring: true, recurringParentId: 'q' })),
    ).toBe('installment');
  });
});
