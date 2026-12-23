/**
 * The Assistente's tools (lib/server/assistant/tools/): the budget's state as the Budget page
 * measures it, the cost centres as their page reads them, the definitions generated from zod, and
 * every way a call fails — each an error result, never a throw. Pure over a hand-built context:
 * no Firestore, no model. Fixtures at Italian noon, figures invented and round.
 *
 * Each rule was seen red by the session that wrote it (2026-11-26): the Budget's gate dropped
 * (re-seen red on 2026-11-27) and `ceilingToDate` equal to `ceiling`; the centres grouped by name
 * through the cashflow query; the period not echoed and a `.describe()` dropped; a tool's throw
 * rethrown. The portfolio tools (2026-11-30): one of the four dropped from the registry; a read per
 * call and a rejected read kept in the memo; a throw on an empty archive; the dummy preference ignored.
 */

import { describe, expect, it, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';

vi.mock('server-only', () => ({}));
// The class labels (allocationUtils) pull the client SDK: mocked, as advicePlan.test.ts does.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
// The lazy reads of context.ts, counted: every collection and the archive behind a mock.
const reads = vi.hoisted(() => ({
  assets: vi.fn(),
  trades: vi.fn(),
  snapshots: vi.fn(),
  dividends: vi.fn(),
  daily: vi.fn(),
}));
vi.mock('@/lib/firebase/admin', () => ({ adminDb: {} }));
vi.mock('@/lib/server/assetAdminRepository', () => ({
  getUserAssetsAdmin: reads.assets,
  getAssetTransactionsAdmin: reads.trades,
  getUserSnapshotsAdmin: reads.snapshots,
}));
vi.mock('@/lib/services/dividendService', () => ({ getAllDividends: reads.dividends }));
vi.mock('@/lib/server/dailySnapshotStore', () => ({ readDailyPoints: reads.daily }));
vi.mock('@/lib/services/assistantMonthContextService', () => ({
  fetchBudgetConfig: vi.fn(),
  fetchCashflowBlockInputs: vi.fn(),
  fetchCostCenters: vi.fn(),
}));

import type { Expense, ExpenseCategory } from '@/types/expenses';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import type { CostCenter } from '@/types/costCenters';
import { queryClockOf } from '@/lib/utils/assistantExpenseQueries';
import { ASSISTANT_TOOL_DEFINITIONS, runAssistantTool, UNREADABLE, type AssistantToolContext } from '@/lib/server/assistant/tools/registry';
import { computeBudgetState } from '@/lib/server/assistant/tools/budgetState';
import { lazyPortfolioReads } from '@/lib/server/assistant/tools/context';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { Dividend } from '@/types/dividend';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';

const TODAY = '2026-11-15';

let seq = 0;
function row(day: string, type: Expense['type'], amount: number, extra: Partial<Expense> = {}): Expense {
  seq += 1;
  return {
    id: `r-${seq}`,
    userId: 'u1',
    type,
    categoryId: extra.categoryId ?? `cat-${type}`,
    categoryName: extra.categoryName ?? `cat-${type}`,
    amount,
    currency: 'EUR',
    date: fromZonedTime(`${day}T12:00:00`, 'Europe/Rome'),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...extra,
  } as Expense;
}

function category(id: string, name: string, type: Expense['type'], subs: string[] = []): ExpenseCategory {
  return { id, userId: 'u1', name, type, subCategories: subs.map((sub, index) => ({ id: `${id}-s${index}`, name: sub })), createdAt: new Date(0), updatedAt: new Date(0) };
}

function center(id: string, name: string, extra: Partial<CostCenter> = {}): CostCenter {
  return { id, userId: 'u1', name, createdAt: new Date(0), updatedAt: new Date(0), ...extra };
}

function item(extra: Partial<BudgetItem>): BudgetItem {
  return { id: `b-${extra.categoryId ?? extra.expenseType}`, kind: 'expense', scope: 'category', period: 'monthly', amount: 100, order: 0, ...extra };
}

function budget(items: BudgetItem[], overallMonthlyAmount?: number): BudgetConfig {
  return { userId: 'u1', items, overallMonthlyAmount, updatedAt: new Date(0) };
}

function context(extra: Partial<AssistantToolContext> = {}): AssistantToolContext {
  return {
    userId: 'u1',
    todayIso: TODAY,
    now: fromZonedTime(`${TODAY}T12:00:00`, 'Europe/Rome'),
    clock: queryClockOf(TODAY, undefined),
    expenses: [],
    categories: [],
    costCenters: [],
    budgetConfig: null,
    costCentersEnabled: true,
    portfolio: () => Promise.resolve({ assets: [], trades: [], dividends: [], snapshots: [] }),
    daily: () => Promise.resolve([]),
    includeDummySnapshots: false,
    ...extra,
  };
}

describe('budget_stato', () => {
  const expenses = [
    row('2026-01-10', 'variable', -100, { categoryId: 'viaggi', categoryName: 'Viaggi' }),
    row('2026-03-10', 'variable', -50, { categoryId: 'viaggi', categoryName: 'Viaggi' }),
    row('2026-04-10', 'variable', -70, { categoryId: 'viaggi', categoryName: 'Viaggi' }),
    row('2026-11-10', 'fixed', -40, { categoryId: 'spesa', categoryName: 'Spesa' }),
    row('2026-11-12', 'fixed', -1000, { categoryId: 'spesa', categoryName: 'Spesa', excludeFromBudget: true }),
    row('2026-11-16', 'fixed', -30, { categoryId: 'spesa', categoryName: 'Spesa' }),
  ];
  const monthly = item({ categoryId: 'spesa', categoryName: 'Spesa', amount: 100 });
  const annual = item({ categoryId: 'viaggi', categoryName: 'Viaggi', period: 'annual', amount: 1000 });
  const byType = item({ scope: 'type', expenseType: 'fixed', categoryId: undefined, amount: 500 });

  it('gives a monthly line asked for the year the ceiling × 12 and the ceiling to the current month', () => {
    const result = computeBudgetState({ year: 2026 }, context({ expenses, budgetConfig: budget([monthly]) }));
    expect(result.configured && result.lines[0]).toMatchObject({ measuredOver: 'year', ceiling: 1200, ceilingToDate: 1100 });
    const past = computeBudgetState({ year: 2025 }, context({ expenses, budgetConfig: budget([monthly]) }));
    expect(past.configured && past.lines[0].ceilingToDate).toBe(1200);
  });

  it('measures an annual line asked for March on January–March against the yearly ceiling', () => {
    const result = computeBudgetState({ year: 2026, month: 3 }, context({ expenses, budgetConfig: budget([annual]) }));
    expect(result.configured && result.lines[0]).toMatchObject({ measuredOver: 'yearToMonth', ceiling: 1000, spent: 150, remaining: 850 });
  });

  it('leaves out a row «Fuori dal budget» and counts a row dated tomorrow, declared as scheduled', () => {
    const result = computeBudgetState({ year: 2026, month: 11 }, context({ expenses, budgetConfig: budget([monthly]) }));
    expect(result.configured && result.lines[0]).toMatchObject({ measuredOver: 'month', ceiling: 100, spent: 70, scheduled: 30, remaining: 30 });
  });

  it('labels a type line by the type and puts the overall ceiling first as «Totale»', () => {
    const result = computeBudgetState({ year: 2026, month: 11 }, context({ expenses, budgetConfig: budget([byType], 800) }));
    expect(result.configured && result.lines.map((line) => [line.label, line.period])).toEqual([
      ['Totale', 'overall'],
      ['Spese Necessarie', 'monthly'],
    ]);
  });

  it('answers configured: false without a budget', () => {
    expect(computeBudgetState({ year: 2026 }, context({ budgetConfig: null }))).toEqual({ configured: false });
    expect(computeBudgetState({ year: 2026 }, context({ budgetConfig: budget([]) }))).toEqual({ configured: false });
  });
});

describe('centri_di_costo', () => {
  const centers = [center('c1', 'Auto'), center('c2', 'Auto', { archivedAt: new Date(0), budgetAmount: 500, budgetPeriod: 'annual' })];
  const expenses = [
    row('2026-05-10', 'variable', -100, { costCenterId: 'c1', costCenterName: 'Auto' }),
    row('2026-06-10', 'variable', -300, { costCenterId: 'c2', costCenterName: 'Auto' }),
    row('2026-06-12', 'variable', 40, { costCenterId: 'c2', costCenterName: 'Auto' }),
    row('2026-06-15', 'variable', -900, { costCenterId: 'c-deleted', costCenterName: 'Auto' }),
  ];

  it('keeps two centres of one name apart, a refund and a deleted centre out of every figure', async () => {
    const result = await runAssistantTool('centri_di_costo', { from: '2026-01-01', to: '2026-12-31' }, context({ expenses, costCenters: centers }));
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.content).centers).toEqual([
      { name: 'Auto', archived: false, spent: 100, rows: 1, ceiling: null, ceilingPeriod: null, lastExpense: '2026-05-10' },
      { name: 'Auto', archived: true, spent: 300, rows: 1, ceiling: 500, ceilingPeriod: 'annual', lastExpense: '2026-06-10' },
    ]);
  });

  it('answers enabled: false when the centres are off', async () => {
    const result = await runAssistantTool('centri_di_costo', { from: '2026-01-01', to: '2026-12-31' }, context({ costCentersEnabled: false }));
    expect(JSON.parse(result.content)).toEqual({ enabled: false });
  });
});

/** Every property of a JSON schema, nested objects and array items included, with its path. */
function propertiesOf(schema: Record<string, unknown>, path = ''): [string, Record<string, unknown>][] {
  const properties = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
  return Object.entries(properties).flatMap(([name, property]) => [[`${path}${name}`, property] as [string, Record<string, unknown>], ...propertiesOf(property, `${path}${name}.`)]);
}

describe('the definitions', () => {
  it('cashflow_totali answers the query with its period echoed', async () => {
    const expenses = [row('2026-02-10', 'fixed', -300, { categoryName: 'Asilo' })];
    const result = await runAssistantTool('cashflow_totali', { kind: 'spending', from: '2026-01-01', to: '2026-10-31', groupBy: 'category' }, context({ expenses }));
    expect(JSON.parse(result.content)).toMatchObject({ period: { from: '2026-01-01', to: '2026-10-31' }, today: TODAY, total: 300, rows: 1 });
  });

  it('sends nine object schemas, the portfolio four at the end, every property described, no dialect key', () => {
    expect(ASSISTANT_TOOL_DEFINITIONS.map((definition) => definition.name)).toEqual([
      'cashflow_totali', 'cashflow_confronto', 'cashflow_righe', 'budget_stato', 'centri_di_costo',
      'operazioni_registro', 'dividendi_cedole', 'patrimonio_storia', 'patrimonio_giorni',
    ]);
    for (const definition of ASSISTANT_TOOL_DEFINITIONS) {
      const schema = definition.input_schema as Record<string, unknown>;
      expect(schema.type).toBe('object');
      expect(schema.additionalProperties).toBe(false);
      expect(schema).not.toHaveProperty('$schema');
      for (const [path, property] of propertiesOf(schema)) {
        expect(typeof property.description, `${definition.name}.${path}`).toBe('string');
      }
    }
  });
});

describe('a call that fails is an error result', () => {
  const categories = [category('asilo', 'Asilo', 'fixed'), category('sanita', 'Sanità', 'fixed')];
  const totals = (extra: Record<string, unknown>) => ({ kind: 'spending', from: '2026-01-01', to: '2026-10-31', groupBy: 'category', ...extra });

  it('names the existing categories for an unknown one', async () => {
    const result = await runAssistantTool('cashflow_totali', totals({ categories: ['Palestra'] }), context({ categories }));
    expect(result).toEqual({ isError: true, content: 'Categoria sconosciuta: «Palestra». Esistono: Asilo, Sanità.' });
  });

  it('accepts a category deleted from the taxonomy and still written on a row', async () => {
    const expenses = [row('2026-02-10', 'fixed', -50, { categoryId: 'old', categoryName: 'Vecchia' })];
    const result = await runAssistantTool('cashflow_totali', totals({ categories: ['vecchia'] }), context({ categories, expenses }));
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.content).total).toBe(50);
  });

  it('refuses a period that ends before it starts', async () => {
    const result = await runAssistantTool('cashflow_totali', totals({ from: '2026-05-01', to: '2026-04-01' }), context());
    expect(result).toEqual({ isError: true, content: 'Il periodo finisce prima di iniziare.' });
  });

  it('refuses a day that is not in the calendar', async () => {
    const result = await runAssistantTool('cashflow_totali', totals({ to: '2026-02-30' }), context());
    expect(result.isError).toBe(true);
    expect(result.content).toMatch(/^Parametri non validi: to: /);
  });

  it('refuses an unknown tool', async () => {
    expect(await runAssistantTool('cashflow_magia', {}, context())).toEqual({ isError: true, content: 'Strumento sconosciuto: cashflow_magia.' });
  });

  it('turns a tool that throws into an error result, and logs it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = context({ categories: null as unknown as ExpenseCategory[] });
    const result = await runAssistantTool('cashflow_totali', totals({ categories: ['Asilo'] }), broken);
    expect(result).toEqual({ isError: true, content: 'Lo strumento non ha risposto: rispondi con i dati che hai e dillo.' });
    expect(log).toHaveBeenCalledWith('[assistant] tool cashflow_totali failed', expect.any(TypeError));
    log.mockRestore();
  });

  it('says the budget could not be read', async () => {
    const result = await runAssistantTool('budget_stato', { year: 2026 }, context({ budgetConfig: UNREADABLE }));
    expect(result).toEqual({ isError: true, content: 'Non riesco a leggere il budget adesso.' });
  });
});

// ---- The portfolio tools: the ledger, the dividends, the month-end and the daily history ----

const asset = (id: string, name: string, type: Asset['type'], ticker = ''): Asset => ({ id, name, type, ticker }) as Asset;
const ALFA = asset('a-alfa', 'ETF Alfa', 'etf', 'ALFA.MI');
const ALFA_DUE = asset('a-alfa2', 'ETF Alfa Due', 'etf', 'ALFD.MI');
const FONDO = asset('a-fondo', 'Fondo Gamma', 'pensionFund');
const noon = (day: string) => fromZonedTime(`${day}T12:00:00`, 'Europe/Rome');
const PORTFOLIO = {
  assets: [ALFA, ALFA_DUE, FONDO],
  trades: [
    { id: 't1', userId: 'u1', assetId: ALFA.id, type: 'buy', date: noon('2026-02-10'), quantity: 10, pricePerUnit: 100, priceEur: 100 },
    { id: 't2', userId: 'u1', assetId: ALFA.id, type: 'sell', date: noon('2026-03-10'), quantity: 4, pricePerUnit: 130, priceEur: 130 },
  ] as AssetTransaction[],
  dividends: [
    { id: 'd1', assetId: ALFA.id, assetName: 'ETF Alfa', paymentDate: noon('2026-11-10'), grossAmount: 50, taxAmount: 10, netAmount: 40, currency: 'EUR', dividendType: 'ordinary' },
    { id: 'd2', assetId: ALFA.id, assetName: 'ETF Alfa', paymentDate: noon('2026-12-10'), grossAmount: 50, taxAmount: 10, netAmount: 40, currency: 'EUR', dividendType: 'ordinary' },
  ] as Dividend[],
  snapshots: [
    { year: 2026, month: 9, totalNetWorth: 1000, liquidNetWorth: 500, byAssetClass: { equity: 1000 }, byAsset: [{ assetId: FONDO.id, quantity: 900, totalValue: 900 }] },
    { year: 2026, month: 10, isDummy: true, totalNetWorth: 2000, liquidNetWorth: 900, byAssetClass: { equity: 2000 }, byAsset: [] },
  ] as unknown as MonthlySnapshot[],
};
const dayPoint = (iso: string): DailyPoint => ({ iso, netWorth: 1000, liquid: 500, byClass: { equity: 1000 }, assets: { [FONDO.id]: { q: 900, v: 900 } }, at: `${iso}T20:00:00Z` });
const portfolioContext = (extra: Partial<AssistantToolContext> = {}) =>
  context({ portfolio: () => Promise.resolve(PORTFOLIO), daily: () => Promise.resolve([dayPoint('2026-11-14'), dayPoint('2026-11-15')]), ...extra });
async function ask(name: string, input: Record<string, unknown>, ctx = portfolioContext()) {
  const result = await runAssistantTool(name, input, ctx);
  return { ...result, json: result.isError ? null : JSON.parse(result.content) };
}

describe('the portfolio tools answer with their query', () => {
  it('operazioni_registro lists the trades with the period echoed and the realised result', async () => {
    const result = await ask('operazioni_registro', { from: '2026-01-01', to: '2026-12-31', instruments: ['etf alfa'] });
    expect(result.json).toMatchObject({ period: { from: '2026-01-01', to: '2026-12-31' }, today: TODAY, rows: 2, totals: { boughtEur: 1000, soldEur: 520, realizedEur: 120 } });
  });

  it('dividendi_cedole keeps received and announced apart', async () => {
    const result = await ask('dividendi_cedole', { from: '2026-01-01', to: '2026-12-31', groupBy: 'year' });
    expect(result.json).toMatchObject({ period: { from: '2026-01-01', to: '2026-12-31' }, total: { received: { net: 40, count: 1 }, announced: { net: 40, count: 1 } } });
    expect(result.json).not.toHaveProperty('notes');
  });

  it('dividendi_cedole counts its notes in the singular and in the plural', async () => {
    const notesFor = async (copies: number) => {
      const rows = Array.from({ length: copies }, (_, i) => ({ ...PORTFOLIO.dividends[0], id: `n-${i}`, isProvisional: true, currency: 'USD', netAmountEur: undefined, grossAmountEur: undefined, taxAmountEur: undefined }));
      const ctx = context({ portfolio: () => Promise.resolve({ ...PORTFOLIO, dividends: rows }) } as never);
      return (await runAssistantTool('dividendi_cedole', { from: '2026-01-01', to: '2026-12-31', groupBy: 'year' }, ctx)).content;
    };
    expect(await notesFor(1)).toContain('1 riga in valuta senza controvalore in euro: contata al suo importo');
    expect(await notesFor(1)).toContain('1 cedola provvisoria:');
    expect(await notesFor(2)).toContain('2 righe in valuta senza controvalore in euro: contate al loro importo');
    expect(await notesFor(2)).toContain('2 cedole provvisorie:');
  });

  it('patrimonio_storia returns the months, and a pension fund by month with no unit price', async () => {
    expect((await ask('patrimonio_storia', { fromMonth: '2026-01', toMonth: '2026-12' })).json).toEqual({
      points: [{ month: '2026-09', netWorth: 1000, liquid: 500, byClass: { Azioni: 1000 } }],
      omitted: 0,
    });
    expect((await ask('patrimonio_storia', { fromMonth: '2026-01', toMonth: '2026-12', instrument: 'Fondo Gamma' })).json).toEqual({
      instrument: 'Fondo Gamma',
      points: [{ month: '2026-09', quantity: 900, unitPrice: null, value: 900 }],
      omitted: 0,
    });
  });

  it('patrimonio_giorni reads the window up to today, and a pension fund by day with no unit price', async () => {
    const daily = vi.fn(() => Promise.resolve([dayPoint('2026-11-14'), dayPoint('2026-11-15')]));
    expect((await ask('patrimonio_giorni', { days: 30 }, portfolioContext({ daily }))).json).toMatchObject({ days: 2, points: [{ day: '2026-11-14' }, { day: '2026-11-15' }] });
    expect(daily).toHaveBeenCalledWith('2026-10-17', TODAY);
    expect((await ask('patrimonio_giorni', { days: 30, instrument: 'gamma' })).json).toEqual({
      instrument: 'Fondo Gamma',
      points: [
        { day: '2026-11-14', quantity: 900, unitPrice: null, value: 900 },
        { day: '2026-11-15', quantity: 900, unitPrice: null, value: 900 },
      ],
    });
  });
});

describe('a portfolio tool refuses what the model can correct', () => {
  it('names the existing securities for an unknown one, in the four tools', async () => {
    const inputs: [string, Record<string, unknown>][] = [
      ['operazioni_registro', { from: '2026-01-01', to: '2026-12-31', instruments: ['Zeta'] }],
      ['dividendi_cedole', { from: '2026-01-01', to: '2026-12-31', groupBy: 'instrument', instruments: ['Zeta'] }],
      ['patrimonio_storia', { fromMonth: '2026-01', toMonth: '2026-12', instrument: 'Zeta' }],
      ['patrimonio_giorni', { days: 10, instrument: 'Zeta' }],
    ];
    for (const [name, input] of inputs) {
      expect(await runAssistantTool(name, input, portfolioContext()), name).toEqual({
        isError: true,
        content: 'Nessun titolo si chiama «Zeta». Esistono: ETF Alfa, ETF Alfa Due, Fondo Gamma.',
      });
    }
  });

  it('asks to choose when a name finds two securities', async () => {
    const inputs: [string, Record<string, unknown>][] = [
      ['patrimonio_storia', { fromMonth: '2026-01', toMonth: '2026-12', instrument: 'etf al' }],
      ['patrimonio_giorni', { days: 10, instrument: 'etf al' }],
    ];
    for (const [name, input] of inputs) {
      expect(await runAssistantTool(name, input, portfolioContext()), name).toEqual({ isError: true, content: '«etf al» corrisponde a più titoli: ETF Alfa, ETF Alfa Due. Scegline uno.' });
    }
  });

  it('refuses a period that ends before it starts', async () => {
    expect((await ask('operazioni_registro', { from: '2026-05-01', to: '2026-04-01' })).content).toBe('Il periodo finisce prima di iniziare.');
    expect((await ask('dividendi_cedole', { from: '2026-05-01', to: '2026-04-01', groupBy: 'month' })).content).toBe('Il periodo finisce prima di iniziare.');
    expect((await ask('patrimonio_storia', { fromMonth: '2026-05', toMonth: '2026-04' })).content).toBe('Il periodo finisce prima di iniziare.');
  });

  it('answers an empty archive with a note, not an error', async () => {
    const result = await ask('patrimonio_giorni', { days: 120 }, portfolioContext({ daily: () => Promise.resolve([]) }));
    expect(result).toMatchObject({ isError: false, json: { days: 0, note: "L'archivio giornaliero non ha ancora giorni in questo intervallo." } });
  });

  it('follows the dummy preference in patrimonio_storia', async () => {
    const months = async (includeDummySnapshots: boolean) =>
      (await ask('patrimonio_storia', { fromMonth: '2026-01', toMonth: '2026-12' }, portfolioContext({ includeDummySnapshots }))).json.points.map((point: { month: string }) => point.month);
    expect(await months(true)).toEqual(['2026-09', '2026-10']);
    expect(await months(false)).toEqual(['2026-09']);
  });
});

describe('the portfolio is read lazily, once per request', () => {
  const lazyContext = () => context(lazyPortfolioReads('u1'));
  const arm = () => {
    for (const read of Object.values(reads)) read.mockReset();
    reads.assets.mockResolvedValue(PORTFOLIO.assets);
    reads.trades.mockResolvedValue(PORTFOLIO.trades);
    reads.snapshots.mockResolvedValue(PORTFOLIO.snapshots);
    reads.dividends.mockResolvedValue(PORTFOLIO.dividends);
    reads.daily.mockResolvedValue([dayPoint('2026-11-15')]);
  };

  it('reads each collection once for two tools called together, and the archive once per window', async () => {
    arm();
    const ctx = lazyContext();
    await Promise.all([
      runAssistantTool('operazioni_registro', { from: '2026-01-01', to: '2026-12-31' }, ctx),
      runAssistantTool('dividendi_cedole', { from: '2026-01-01', to: '2026-12-31', groupBy: 'month' }, ctx),
    ]);
    await runAssistantTool('patrimonio_giorni', { days: 30 }, ctx);
    await runAssistantTool('patrimonio_giorni', { days: 30 }, ctx);
    for (const read of [reads.assets, reads.trades, reads.snapshots, reads.dividends]) expect(read).toHaveBeenCalledTimes(1);
    expect(reads.assets).toHaveBeenCalledWith('u1');
    expect(reads.daily).toHaveBeenCalledTimes(1);
    expect(reads.daily).toHaveBeenCalledWith({}, 'u1', '2026-10-17', TODAY);
  });

  it('reads nothing of the portfolio for a cashflow tool', async () => {
    arm();
    await runAssistantTool('cashflow_totali', { kind: 'spending', from: '2026-01-01', to: '2026-10-31', groupBy: 'category' }, lazyContext());
    for (const read of Object.values(reads)) expect(read).not.toHaveBeenCalled();
  });

  it('reads again after a rejected read', async () => {
    arm();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    reads.trades.mockRejectedValueOnce(new Error('unavailable'));
    reads.daily.mockRejectedValueOnce(new Error('unavailable'));
    const ctx = lazyContext();
    expect((await runAssistantTool('operazioni_registro', { from: '2026-01-01', to: '2026-12-31' }, ctx)).isError).toBe(true);
    expect((await runAssistantTool('operazioni_registro', { from: '2026-01-01', to: '2026-12-31' }, ctx)).isError).toBe(false);
    expect(reads.trades).toHaveBeenCalledTimes(2);
    expect((await runAssistantTool('patrimonio_giorni', { days: 5 }, ctx)).isError).toBe(true);
    expect((await runAssistantTool('patrimonio_giorni', { days: 5 }, ctx)).isError).toBe(false);
    expect(reads.daily).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
