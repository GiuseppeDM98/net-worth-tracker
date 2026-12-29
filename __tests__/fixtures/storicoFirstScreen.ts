import { fromZonedTime } from 'date-fns-tz';
import type { MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { Expense } from '@/types/expenses';
import type { PensionContribution } from '@/types/pension';
import type { StoricoFirstScreenInputs } from '@/lib/utils/storicoFirstScreen';

/** Invented and round: fourteen months (May 2025 → June 2026), two of them with a note, two years of cashflow, three trades. */
const noon = (year: number, month: number, day: number) => fromZonedTime(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00`, 'Europe/Rome');

const snapshot = (index: number): MonthlySnapshot => {
  const year = 2025 + Math.floor((4 + index) / 12);
  const month = ((4 + index) % 12) + 1;
  const etf = 5000 + index * 500;
  return {
    userId: 'u1',
    year,
    month,
    totalNetWorth: 20000 + index * 1000,
    liquidNetWorth: 20000 + index * 1000,
    illiquidNetWorth: 0,
    byAssetClass: { equity: etf, cash: 15000 + index * 500 },
    byAsset: [
      { assetId: 'etf', ticker: 'ORNI', name: 'Ornitorinco', quantity: 50 + index, price: 100, totalValue: etf },
      { assetId: 'conto', ticker: 'CONTO', name: 'Conto', quantity: 15000 + index * 500, price: 1, totalValue: 15000 + index * 500 },
    ],
    assetAllocation: {},
    createdAt: noon(year, month, 28),
    ...(index === 3 || index === 9 ? { note: `Il fenicottero del ${month}.` } : {}),
  } as MonthlySnapshot;
};

const expense = (id: string, year: number, month: number, day: number, type: Expense['type'], amount: number): Expense =>
  ({ id, userId: 'u1', type, categoryId: type, categoryName: type, amount, currency: 'EUR', date: noon(year, month, day), createdAt: noon(year, month, day), updatedAt: noon(year, month, day) }) as Expense;

const trade = (id: string, year: number, month: number): AssetTransaction =>
  ({ id, userId: 'u1', assetId: 'etf', type: 'buy', date: noon(year, month, 10), quantity: 1, pricePerUnit: 100, priceEur: 100, fees: 0, createdAt: noon(year, month, 10), updatedAt: noon(year, month, 10) }) as AssetTransaction;

const contribution = (id: string, year: number, month: number, amount: number): PensionContribution =>
  ({ id, userId: 'u1', assetId: 'fondo', source: 'tfr', amount, taxYear: year, date: noon(year, month, 15), createdAt: noon(year, month, 15) }) as PensionContribution;

export function storicoInputs(overrides: Partial<StoricoFirstScreenInputs> = {}): StoricoFirstScreenInputs {
  const months = Array.from({ length: 14 }, (_, i) => ({ year: 2025 + Math.floor((4 + i) / 12), month: ((4 + i) % 12) + 1 }));
  return {
    snapshots: months.map((_, index) => snapshot(index)),
    expenses: months.flatMap(({ year, month }) => [
      expense(`in-${year}-${month}`, year, month, 5, 'income', 2000),
      expense(`out-${year}-${month}`, year, month, 12, 'variable', -1500),
    ]),
    transactions: [trade('t1', 2025, 9), trade('t2', 2026, 2), trade('t3', 2026, 5)],
    assets: [
      { id: 'etf', userId: 'u1', type: 'etf', assetClass: 'equity', ticker: 'ORNI', name: 'Ornitorinco', quantity: 63, currentPrice: 180, currency: 'EUR' },
      { id: 'conto', userId: 'u1', type: 'cash', assetClass: 'cash', ticker: 'CONTO', name: 'Conto', quantity: 21500, currentPrice: 1, currency: 'EUR' },
      { id: 'fondo', userId: 'u1', type: 'pensionFund', assetClass: 'equity', ticker: 'FONDO', name: 'Fondo', quantity: 0, currentPrice: 1, currency: 'EUR' },
    ] as unknown as StoricoFirstScreenInputs['assets'],
    pensionContributions: [contribution('c1', 2025, 10, 100), contribution('c2', 2026, 3, 100)],
    settings: { cashflowHistoryStartYear: 2025 },
    now: noon(2026, 6, 20),
    ...overrides,
  };
}
