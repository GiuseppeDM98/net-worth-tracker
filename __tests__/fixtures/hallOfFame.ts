/** Invented Hall of Fame rankings for the component tests: novembre 2024 sits in two monthly rankings, marzo 2024 in one. */
import type { HallOfFameData, MonthlyRecord, YearlyRecord } from '@/types/hall-of-fame';

const month = (m: number, netWorthDiff: number): MonthlyRecord => ({
  year: 2024, month: m, monthYear: `${String(m).padStart(2, '0')}/2024`, netWorthDiff, previousNetWorth: 100_000, totalIncome: 4000, totalExpenses: 2000,
});

const YEAR = { year: 2024, netWorthDiff: 30_000, startOfYearNetWorth: 100_000, totalIncome: 40_000, totalExpenses: 20_000 } as unknown as YearlyRecord;

export function hallOfFameData(overrides: Partial<HallOfFameData> = {}): HallOfFameData {
  return {
    userId: 'u1',
    notes: [],
    bestMonthsByNetWorthGrowth: [month(3, 18_400), month(11, 14_200)],
    bestMonthsByIncome: [month(11, 14_200)],
    worstMonthsByNetWorthDecline: [],
    worstMonthsByExpenses: [],
    bestMonthsBySavings: [],
    bestYearsByNetWorthGrowth: [YEAR],
    bestYearsByIncome: [],
    worstYearsByNetWorthDecline: [],
    worstYearsByExpenses: [],
    bestYearsBySavings: [],
    ...overrides,
  } as unknown as HallOfFameData;
}
