import { fromZonedTime } from 'date-fns-tz';
import type { Expense } from '@/types/expenses';
import type { AnalisiFiguresInput } from '@/lib/utils/analisiFigures';
import { getItalyDate, getItalyMonthYear } from '@/lib/utils/dateHelpers';

/**
 * Invented and round. Every month of 2025: Tana 500 €, Cibo Okapi 200 €, Svago 100 €, income 2000 €. In 2026 the
 * Tana is written to December (its calendar), the rest stops in June: Cibo Okapi 250 €, Svago 100 € and 160 € in June.
 */
export const at = (wall: string) => fromZonedTime(wall, 'Europe/Rome');
const noon = (year: number, month: number, day: number) => at(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00`);

export const row = (year: number, month: number, day: number, type: Expense['type'], categoryName: string, amount: number, subCategoryName?: string): Expense => ({
  id: `${categoryName}-${year}-${month}-${day}`,
  userId: 'u1',
  type,
  categoryId: `cat-${categoryName}`,
  categoryName,
  ...(subCategoryName ? { subCategoryId: `sub-${subCategoryName}`, subCategoryName } : {}),
  amount,
  currency: 'EUR',
  date: noon(year, month, day),
  createdAt: noon(year, month, day),
  updatedAt: noon(year, month, day),
});

const monthRows = (year: number, month: number): Expense[] => {
  const lived = year < 2026 || month <= 6;
  return [
    row(year, month, 5, 'fixed', 'Tana', -500, 'Affitto'),
    ...(lived
      ? [
          row(year, month, 2, 'income', 'Stipendio', 2000),
          row(year, month, 10, 'variable', 'Cibo Okapi', year === 2025 ? -200 : -250),
          row(year, month, 12, 'variable', 'Svago', year === 2026 && month === 6 ? -160 : -100),
        ]
      : []),
  ];
};

export const analisiRows = (): Expense[] => [2025, 2026].flatMap((year) => Array.from({ length: 12 }, (_, i) => monthRows(year, i + 1))).flat();

/** Five years nobody reads by default, each with a spending that would be seen in any figure it reached. */
export const olderRows = (): Expense[] => [2020, 2021, 2022, 2023, 2024].flatMap((year) => Array.from({ length: 12 }, (_, i) => row(year, i + 1, 9, 'variable', 'Svago', -900)));

/** The default period, on 15 June 2026 at noon in Italy. */
export function analisiInput(overrides: Partial<AnalisiFiguresInput> = {}): AnalisiFiguresInput {
  const now = overrides.now ?? noon(2026, 6, 15);
  const today = overrides.today ?? getItalyMonthYear(now);
  return {
    expenses: analisiRows(),
    period: { mode: 'current', year: today.year, month: null },
    today,
    dayOfMonth: getItalyDate(now).getDate(),
    now,
    historyStartYear: 2025,
    ...overrides,
  };
}
