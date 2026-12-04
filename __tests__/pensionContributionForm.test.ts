import { describe, expect, it } from 'vitest';
import { describeAlreadyInValue, describeContributionEdit } from '@/lib/utils/pensionContributionForm';
import { valueEffectMonth } from '@/lib/utils/pensionReturn';
import type { PensionContribution } from '@/types/pension';

const before: PensionContribution = {
  id: 'c1', userId: 'u', assetId: 'fund', source: 'voluntary', amount: 100, date: new Date(2026, 5, 15, 12), taxYear: 2026,
  deductible: true, sourceCashAssetId: 'cash', linkedExpenseId: 't1', createdAt: new Date(2026, 6, 2, 12),
};
const assets = (typedOn?: Date) => [
  { id: 'fund', name: 'Fondo Prova', type: 'pensionFund', lastPriceUpdate: typedOn ?? new Date(2026, 0, 1, 12) },
  { id: 'cash', name: 'Conto Prova', type: 'cash' },
];

describe('valueEffectMonth', () => {
  it('counts a contribution the value already held in the month of its date', () => {
    expect(valueEffectMonth(before)).toBe('2026-07');
    expect(valueEffectMonth({ ...before, alreadyInValue: true })).toBe('2026-06');
  });
});

describe('describeAlreadyInValue', () => {
  it('explains both positions of the box', () => {
    expect(describeAlreadyInValue(false, false)).toContain('si aggiunge adesso al valore del fondo');
    expect(describeAlreadyInValue(true, false)).toContain('nessun conto viene scalato');
    expect(describeAlreadyInValue(true, true)).not.toContain('nessun conto');
  });
});

describe('describeContributionEdit', () => {
  const say = (after: Partial<PensionContribution>, typedOn?: Date) =>
    describeContributionEdit({ before, after: { ...before, ...after }, assets: assets(typedOn) })?.replace(/\s/g, ' ');

  it('names each balance the save moves', () => {
    expect(say({ amount: 150 })).toBe('Salvando, il saldo di Conto Prova scende di 50,00 € e il valore di Fondo Prova sale di 50,00 €.');
  });
  it('says the typed value stays, and why', () => {
    expect(say({ amount: 150 }, new Date(2026, 10, 12, 12))).toBe(
      'Salvando, il saldo di Conto Prova scende di 50,00 €. Il valore di Fondo Prova resta quello che hai aggiornato il 12/11/2026, dopo questo versamento.'
    );
  });
  it('says nothing moves when only the words change', () => {
    expect(say({ notes: 'x' }, new Date(2026, 10, 12, 12))).toBe('Salvando non si muove nessun saldo.');
  });
  it('is silent while the amount is missing', () => {
    expect(say({ amount: NaN })).toBeUndefined();
  });
});
