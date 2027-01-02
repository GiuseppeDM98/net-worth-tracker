import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRINT_COLORS } from '@/lib/constants/printTokens';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

// Hoisted Resend mock — must use a proper function constructor to allow `new Resend()`
const { resendSendMock } = vi.hoisted(() => ({
  resendSendMock: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));
vi.mock('resend', () => {
  class ResendMock {
    emails = { send: resendSendMock };
  }
  return { Resend: ResendMock };
});

// Per-collection query chains — filled per-test
const collectionMocks: Record<string, unknown> = {};
// Every `where(field, op, value)` the service sent, per collection — cleared per test that reads it.
const whereCalls: Record<string, unknown[][]> = {};
const recordWhere = (name: string, args: unknown[]) => {
  (whereCalls[name] ??= []).push(args);
};

/** The chainable shape the mocked adminDb query exposes; every node resolves to the same result. */
interface QueryChainMock {
  where: (...args: unknown[]) => QueryChainMock;
  limit: () => { get: () => Promise<unknown> };
  get: () => Promise<unknown>;
}

// Snapshot returned by adminDb.collection('budgets').doc(uid).get() — mock-prefixed
// so it can be referenced inside the hoisted vi.mock factory. Default: no budget doc.
let mockBudgetDoc: { exists: boolean; data?: () => Record<string, unknown> } = { exists: false };
// Every `doc().get()` by collection name, and a failure for `budgets` alone (the yearly review's invite).
const mockDocReads: string[] = [];
let mockBudgetReadFails = false;

// Build a reusable chainable query builder for the adminDb mock.
// The real service uses: .where().where().where().limit().get() (3 conditions)
// and:                   .where().where().get() (2 conditions for expenses/dividends).
function buildQueryMock(name: string) {
  const terminal = () => ({
    get: vi.fn().mockImplementation(() =>
      Promise.resolve(collectionMocks[name] ?? { empty: true, docs: [] })
    ),
  });
  function chainNode(): QueryChainMock {
    return {
      where: (...args: unknown[]) => {
        recordWhere(name, args);
        return chainNode();
      },
      limit: () => terminal(),
      get: vi.fn().mockImplementation(() =>
        Promise.resolve(collectionMocks[name] ?? { empty: true, docs: [] })
      ),
    };
  }
  return chainNode();
}

vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => ({
      doc: () => ({
        get: () => {
          mockDocReads.push(name);
          if (name === 'budgets' && mockBudgetReadFails) return Promise.reject(new Error('unavailable'));
          return Promise.resolve(mockBudgetDoc);
        },
      }),
      where: (...args: unknown[]) => {
        recordWhere(name, args);
        return buildQueryMock(name);
      },
    }),
  },
  adminAuth: { verifyIdToken: vi.fn() },
}));

// The AI comment reads the memory and builds the bundle before calling the model: both are
// the real functions unless a test answers them itself.
vi.mock('@/lib/server/assistant/store', async (importActual) => {
  const actual = await importActual<typeof import('@/lib/server/assistant/store')>();
  return { ...actual, getAssistantMemoryDocument: vi.fn(actual.getAssistantMemoryDocument) };
});
// The CASHFLOW 12 MESI block the AI comment reads (2026-11-07).
const { readCashflowBlockMock } = vi.hoisted(() => ({ readCashflowBlockMock: vi.fn() }));
vi.mock('@/lib/server/assistant/cashflowBlockPrompt', () => ({ readCashflowBlockForPrompt: readCashflowBlockMock }));
vi.mock('@/lib/services/assistantMonthContextService', async (importActual) => {
  const actual = await importActual<typeof import('@/lib/services/assistantMonthContextService')>();
  return { ...actual, buildAssistantPeriodRangeContext: vi.fn(actual.buildAssistantPeriodRangeContext) };
});

// The SDK is imported lazily inside the comment generator. The request is STREAMED and read whole
// (`beta.messages.stream(...).finalMessage()`): the SDK refuses a non-streamed request above 21.333
// `max_tokens`, and the yearly asks 24.000. `create` is a spy that answers nothing, so a request
// sent through it leaves no comment and the tests below see it.
const { anthropicStreamMock, anthropicCreateMock } = vi.hoisted(() => ({
  anthropicStreamMock: vi.fn(),
  anthropicCreateMock: vi.fn(),
}));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: anthropicCreateMock, stream: anthropicStreamMock };
    beta = { messages: { create: anthropicCreateMock, stream: anthropicStreamMock } };
  },
}));

/** The streamed request answers this message once read whole. */
function respond(message: unknown) {
  anthropicStreamMock.mockReturnValue({ finalMessage: () => Promise.resolve(message) });
}

vi.mock('@/lib/utils/dateHelpers', async () => {
  const actual = await vi.importActual<typeof import('@/lib/utils/dateHelpers')>(
    '@/lib/utils/dateHelpers'
  );
  return { ...actual };
});

import type { GrowthDrivers } from '@/lib/utils/growthDrivers';
import {
  buildEmailAiPrompt,
  resolveEmailPeriodRange,
  computeAssetClassPerformers,
  aggregateExpenses,
  buildMonthlyEmailData,
  buildPeriodEmailData,
  generateEmailHtml,
  sendMonthlyEmail,
  buildExpenseSplitTile,
  generateEmailAiComment,
  type MonthlyEmailData,
} from '@/lib/server/monthlyEmailService';
import { getAssistantMemoryDocument } from '@/lib/server/assistant/store';
import { EMAIL_ANALYSIS_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { buildAssistantPeriodRangeContext } from '@/lib/services/assistantMonthContextService';
import { MAX_CATEGORY_DELTAS, type PeriodComparison } from '@/lib/server/emailPeriodComparison';
import type { AssistantMemoryItem, AssistantMonthContextBundle, AssistantPreferences } from '@/types/assistant';
import type { MonthlySnapshot } from '@/types/assets';
import type { BudgetAlert } from '@/types/budget';
import { emptyAssistantPortfolioContext } from '@/lib/utils/assistantPortfolioContext';
import { getItalyMonthBoundsUtc } from '@/lib/utils/dateHelpers';

// ─── Shared fixtures ──────────────────────────────────────────────────────────

function makeMonthlyData(overrides: Partial<MonthlyEmailData> = {}): MonthlyEmailData {
  return {
    periodType: 'monthly',
    year: 2025,
    month: 3,
    currentNetWorth: 150000,
    previousNetWorth: 145000,
    netWorthDelta: 5000,
    netWorthDeltaPct: 3.45,
    liquidNetWorth: 30000,
    byAssetClass: { equity: 90000, bonds: 40000, cash: 20000 },
    previousByAssetClass: { equity: 85000, bonds: 42000, cash: 18000 },
    assetClassPerformers: { bestPct: null, worstPct: null, bestAbs: null, worstAbs: null },
    totalIncome: 3500,
    totalExpenses: 2000,
    topExpenseCategories: [
      { key: 'cat-alimentari', name: 'Alimentari', amount: 800 },
      { key: 'cat-trasporti', name: 'Trasporti', amount: 600 },
    ],
    allIncomeCategories: [],
    topIndividualExpenses: [],
    topIndividualIncome: [],
    expensesByType: [],
    dividendTotal: 450,
    dividendCount: 3,
    periodDrivers: makeDrivers(3500),
    ...overrides,
  };
}

/** The period's measured split, the market given; the other parts are not read by the html. */
function makeDrivers(market: number, overrides: Partial<GrowthDrivers> = {}): GrowthDrivers {
  return {
    netWorthGrowth: 5000, netSavings: 1500, market, taxes: 0, debtRepaid: 0, pensionContributions: 0,
    other: 0, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 0, isMarketMeasured: true,
    ...overrides,
  };
}

function makePreferences(overrides: Partial<AssistantPreferences> = {}): AssistantPreferences {
  return {
    responseStyle: 'balanced',
    includeMacroContext: false,
    memoryEnabled: false,
    includeDummySnapshots: false,
    ...overrides,
  };
}

/** A bundle shaped like the one the range builder produces for a completed period of three months. */
function makeBundle(overrides: Partial<AssistantMonthContextBundle> = {}): AssistantMonthContextBundle {
  return {
    selector: { year: 2026, month: 9 },
    currentSnapshot: {
      userId: 'user-1',
      year: 2026,
      month: 9,
      totalNetWorth: 200000,
      liquidNetWorth: 50000,
      byAssetClass: { equity: 120000, bonds: 60000, cash: 20000 },
      byAsset: [],
    } as unknown as MonthlySnapshot,
    previousSnapshot: null,
    cashflow: {
      totalIncome: 9000,
      totalExpenses: -7000,
      totalDividends: 0,
      netCashFlow: 2000,
      transactionCount: 12,
      expenseTransactionCount: 9,
    },
    netWorth: { start: 188000, end: 200000, delta: 12000, deltaPct: 6.38 },
    allocationChanges: [],
    expensesByCategory: [
      {
        categoryName: 'Casa',
        total: -4000,
        transactionCount: 3,
        subCategories: [{ subCategoryName: 'Affitto', total: -3000, transactionCount: 1 }],
      },
      { categoryName: 'Cibo', total: -3000, transactionCount: 6, subCategories: [] },
    ],
    incomeByCategory: [{ categoryName: 'Stipendio', total: 9000, transactionCount: 3 }],
    expensesByType: [{ type: 'fixed', label: 'Spese Necessarie', total: -7000 }],
    topIndividualExpenses: [
      { categoryName: 'Casa', subCategoryName: 'Affitto', amount: -1000, date: '2026-07-03' },
    ],
    bySubCategoryAllocation: {},
    targetAllocation: null,
    targetAllocationSource: 'manual',
    portfolio: emptyAssistantPortfolioContext(),
    goals: null,
    expenseCategories: [{ name: 'Casa', type: 'fixed', subCategories: ['Affitto'] }],
    dataQuality: {
      hasSnapshot: true,
      hasPreviousBaseline: true,
      hasCashflowData: true,
      isPartialMonth: false,
      notes: ['Finestra di analisi: Q3 2026 (Luglio-Settembre 2026), 3 mesi.'],
    },
    ...overrides,
  };
}

function makeComparison(overrides: Partial<PeriodComparison> = {}): PeriodComparison {
  return {
    previousEqualsYoy: false,
    vsPrevious: {
      baselineLabel: 'Q2 2026',
      netWorth: { absChange: 12000, pctChange: 6.4 },
      income: { absChange: 500, pctChange: 5.9 },
      expenses: { absChange: 300, pctChange: 4.5 },
      savings: { absChange: 200, pctChange: 11.1 },
    },
    vsYoy: {
      baselineLabel: 'Q3 2025',
      netWorth: { absChange: 30000, pctChange: 17.6 },
      income: null,
      expenses: { absChange: -400, pctChange: -5.4 },
      savings: null,
    },
    categoryDeltas: [
      {
        name: 'Casa',
        current: 4000,
        vsPrevious: { absChange: 200, pctChange: 5.3 },
        vsYoy: { absChange: 100, pctChange: 2.6 },
      },
    ],
    ...overrides,
  };
}

const BUDGET_ALERT: BudgetAlert = {
  key: 'cat-cibo',
  label: 'Cibo',
  level: 'exceeded',
  period: 'monthly',
  calendarPct: 100,
  aheadOfCalendar: true,
  threshold: 100,
  spent: 620,
  budgetAmount: 500,
  usedRatio: 1.24,
  forecastedOverrun: true,
  thresholdCrossed: true,
  crossedOn: null,
};

// ─── generateEmailAiComment ───────────────────────────────────────────────────

describe('generateEmailAiComment', () => {
  const previousKey = process.env.ANTHROPIC_API_KEY;

  /** The message read whole: a thinking block, then the text, then why it stopped. */
  function answer(text: string, stopReason: string) {
    return {
      model: 'claude-sonnet-5-6',
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text },
      ],
      stop_reason: stopReason,
    };
  }

  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    anthropicCreateMock.mockReset();
    anthropicStreamMock.mockReset();
    vi.mocked(getAssistantMemoryDocument).mockRejectedValueOnce(new Error('no memory'));
    vi.mocked(buildAssistantPeriodRangeContext).mockResolvedValueOnce(makeBundle());
    readCashflowBlockMock.mockReset().mockResolvedValue('--- CASHFLOW 12 MESI (x) ---\nX');
  });

  it('reads the cashflow block once for the user and puts it in the user turn, never in system (2026-11-07)', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));

    await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(readCashflowBlockMock).toHaveBeenCalledTimes(1);
    expect(readCashflowBlockMock.mock.calls[0][0]).toBe('user-1');
    const params = anthropicStreamMock.mock.calls[0][0] as { system: string; messages: { content: string }[] };
    expect(params.messages[0].content).toContain('--- CASHFLOW 12 MESI (x) ---\nX');
    expect(params.system).not.toContain('CASHFLOW 12 MESI');
  });

  it('searches the web directly when the macro context is on: its filtering code can hang for 90 s a run (seen red 2026-12-22)', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));
    vi.mocked(getAssistantMemoryDocument).mockReset().mockResolvedValueOnce({ preferences: makePreferences({ includeMacroContext: true }), items: [] } as never);

    await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(anthropicStreamMock.mock.calls[0][0]).toMatchObject({ tools: [{ name: 'web_search', allowed_callers: ['direct'] }] });
  });

  it('sends none of the Assistente\'s tools: the comment has the web search alone, as before (2026-11-26)', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));

    await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    const params = anthropicStreamMock.mock.calls[0][0] as { system: string; tools?: { name: string }[] };
    for (const name of ['cashflow_totali', 'cashflow_confronto', 'cashflow_righe', 'budget_stato', 'centri_di_costo']) {
      expect(JSON.stringify(params)).not.toContain(name);
    }
    expect((params.tools ?? []).every((tool) => tool.name === 'web_search')).toBe(true);
    expect(params.system).not.toContain('# Gli strumenti sui tuoi dati');
  });

  it('a failed read of the block sends no comment and spends no call', async () => {
    readCashflowBlockMock.mockRejectedValue(new Error('read failed'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison())).toBeNull();
    expect(anthropicStreamMock).not.toHaveBeenCalled();
    expect(anthropicCreateMock).not.toHaveBeenCalled();
  });

  afterEach(() => {
    if (previousKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previousKey;
  });

  it('keeps a comment that ends on end_turn', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));

    const comment = await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(comment).toBe('Il patrimonio è cresciuto di 5000 €.');
  });

  it('streams the request to Sonnet 5.6, never through create', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));

    const comment = await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(comment).toBe('Il patrimonio è cresciuto di 5000 €.');
    expect(anthropicCreateMock).not.toHaveBeenCalled();
    expect(anthropicStreamMock.mock.calls[0][0]).toMatchObject({ model: 'claude-sonnet-5-6', max_tokens: 16000, output_config: { effort: 'high' } });
  });

  it('gives the yearly comment 24000 tokens, above the non-streamed ceiling', async () => {
    respond(answer('Il 2025 è cresciuto di 5000 €.', 'end_turn'));

    const comment = await generateEmailAiComment('user-1', makeMonthlyData({ periodType: 'yearly', month: 12, year: 2025 }), makeComparison());

    expect(comment).toBe('Il 2025 è cresciuto di 5000 €.');
    expect(anthropicStreamMock.mock.calls[0][0]).toMatchObject({ model: 'claude-sonnet-5-6', max_tokens: 24000 });
  });

  it('asks for the default server-side fallback', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €.', 'end_turn'));

    await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(anthropicStreamMock.mock.calls[0][0]).toMatchObject({
      model: EMAIL_ANALYSIS_MODEL,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: 'default',
    });
  });

  it('drops a comment the model declined half-way (stop_reason refusal)', async () => {
    // The model declines with HTTP 200: the half paragraph written before the refusal must
    // not reach the inbox as if it were the comment — the email goes out without it.
    respond(answer('Il patrimonio è cresciuto di', 'refusal'));

    const comment = await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(comment).toBeNull();
  });

  it('drops a comment cut at max_tokens', async () => {
    respond(answer('Il patrimonio è cresciuto di 5000 €. Il merc', 'max_tokens'));

    const comment = await generateEmailAiComment('user-1', makeMonthlyData(), makeComparison());

    expect(comment).toBeNull();
  });
});

// ─── buildEmailAiPrompt ───────────────────────────────────────────────────────

describe('buildEmailAiPrompt', () => {
  it('carries the exhaustive bundle blocks the in-app assistant gets', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData(),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    // Every guardrail in ASSISTANT_SYSTEM_CORE that promises an exhaustive block is only
    // true if these sections are actually in the message.
    expect(userContent).toContain('--- SPESE PER CATEGORIA E SOTTOCATEGORIA');
    expect(userContent).toContain('--- ENTRATE PER CATEGORIA');
    expect(userContent).toContain('--- PATRIMONIO PER CLASSE A FINE PERIODO');
    // The portfolio block reaches the email too (owner's decision, 2026-10-20).
    expect(userContent).toContain('--- STRUMENTI IN PORTAFOGLIO OGGI');
    expect(userContent).toContain('--- REGISTRO OPERAZIONI');
    expect(userContent).toContain('--- CATEGORIE DI SPESA CONFIGURATE ---');
    expect(userContent).toContain('--- OBIETTIVI DI INVESTIMENTO');
    expect(userContent).toContain('--- NOTE QUALITÀ DATI ---');
    // Sub-category rows travel with their parent category.
    expect(userContent).toContain('Affitto');
    // Without a block the user turn carries none (2026-11-07: the comment's caller reads it).
    expect(userContent).not.toContain('CASHFLOW 12 MESI');
  });

  it('closes the user turn with the note and the cashflow block, and leaves system alone (2026-11-07)', () => {
    const data = makeMonthlyData();
    const comparison = makeComparison();
    const bundle = makeBundle();
    const preferences = makePreferences();
    const without = buildEmailAiPrompt(data, comparison, bundle, preferences, []);
    const withBlock = buildEmailAiPrompt(data, comparison, bundle, preferences, [], '--- CASHFLOW 12 MESI (x) ---\nX');
    expect(withBlock.userContent.startsWith(without.userContent)).toBe(true);
    expect(withBlock.userContent.slice(without.userContent.length)).toMatch(
      /^\n\nIl blocco CASHFLOW 12 MESI qui sotto è il cashflow di tutta la storia registrata fino a oggi[^\n]*\n--- CASHFLOW 12 MESI \(x\) ---\nX\n$/,
    );
    expect(withBlock.system).toBe(without.system);
  });

  it('labels the data block with the email period, not with the closing month', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ periodType: 'yearly', month: 12, year: 2026 }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain('=== DATI FINANZIARI: Anno 2026 ===');
    expect(userContent).not.toContain('=== DATI FINANZIARI: Dicembre 2026 ===');
  });

  it('hands the model the measured split the verdict reads, and no second market by difference', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ periodDrivers: makeDrivers(900, { other: 2600, otherProperties: 2600 }) }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    const printed = userContent.replace(/[\u00a0\u202f]/g, ' ');
    expect(printed).toContain('--- DA DOVE VIENE LA VARIAZIONE');
    expect(printed).toContain('Mercato: +900 € (misurato strumento per strumento)');
    expect(printed).toContain('valore degli immobili +2600 €');
    expect(userContent).not.toContain('--- EFFETTO MERCATO');
  });

  it('tells the model not to estimate a market that was not measured', () => {
    const { userContent } = buildEmailAiPrompt(makeMonthlyData({ periodDrivers: null }), makeComparison(), makeBundle(), makePreferences(), []);
    expect(userContent).toContain('--- EFFETTO MERCATO ---');
    expect(userContent).toContain('Non misurabile');
    expect(userContent).toContain('Non stimare il mercato per differenza');
    expect(userContent).not.toContain('--- DA DOVE VIENE LA VARIAZIONE');
  });

  it('says the market effect is not computable when the window has no starting snapshot', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData(),
      makeComparison(),
      makeBundle({ netWorth: { start: null, end: 200000, delta: null, deltaPct: null } }),
      makePreferences(),
      []
    );

    expect(userContent).toContain('--- EFFETTO MERCATO ---');
    expect(userContent).toMatch(/Non calcolabile/);
  });

  it('declares the category-delta cap in the text the model reads', () => {
    const categoryDeltas = Array.from({ length: MAX_CATEGORY_DELTAS }, (_, i) => ({
      name: `Categoria ${i}`,
      current: 100 - i,
      vsPrevious: null,
      vsYoy: null,
    }));
    const topExpenseCategories = Array.from({ length: MAX_CATEGORY_DELTAS + 3 }, (_, i) => ({
      key: `cat-${i}`,
      name: `Categoria ${i}`,
      amount: 100 - i,
    }));

    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ topExpenseCategories }),
      makeComparison({ categoryDeltas }),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain(`--- VARIAZIONE SPESE PER CATEGORIA (le prime ${MAX_CATEGORY_DELTAS}`);
    // The omission is stated, with its size: a silent cap is what this replaces.
    expect(userContent).toContain('3 categorie');
    expect(userContent).toContain('omesse');
  });

  it('does not claim an omission when every category fits under the cap', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ topExpenseCategories: [{ key: 'cat-casa', name: 'Casa', amount: 4000 }] }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).not.toContain('omesse');
  });

  it('includes the budget alerts for a monthly email', () => {
    // A warning row alongside the exceeded one: the projection note belongs to the former
    // only — on an already-exceeded budget "sforamento previsto" says nothing.
    const warning: BudgetAlert = {
      key: 'cat-casa',
      label: 'Casa',
      level: 'warning',
      period: 'monthly',
      calendarPct: 100,
      aheadOfCalendar: false,
      threshold: 90,
      spent: 460,
      budgetAmount: 500,
      usedRatio: 0.92,
      forecastedOverrun: true,
      thresholdCrossed: true,
      crossedOn: null,
    };
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ budgetAlerts: [BUDGET_ALERT, warning] }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain('--- AVVISI BUDGET DEL MESE ---');
    expect(userContent).toContain('Cibo');
    expect(userContent).toContain('124%');
    expect(userContent).toContain('budget superato');
    expect(userContent).toContain('sforamento previsto');
  });

  it('omits the budget alerts on a non-monthly period even if some are attached', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ periodType: 'yearly', month: 12, budgetAlerts: [BUDGET_ALERT] }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).not.toContain('AVVISI BUDGET');
  });

  it('omits the YoY block when it coincides with the previous period', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({ periodType: 'yearly', month: 12, year: 2025 }),
      makeComparison({ previousEqualsYoy: true }),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain('--- CONFRONTO COL PERIODO PRECEDENTE');
    expect(userContent).not.toContain("ANNO PRECEDENTE");
  });

  it('renders both comparison axes when they differ', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData(),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain('--- CONFRONTO COL PERIODO PRECEDENTE (Q2 2026) ---');
    expect(userContent).toContain('Q3 2025');
  });

  it('reports the Hall of Fame standing when the period has one', () => {
    const { userContent } = buildEmailAiPrompt(
      makeMonthlyData({
        hallOfFameRank: { rank: 2, total: 14, trend: 'growth', scope: 'month' },
      }),
      makeComparison(),
      makeBundle(),
      makePreferences(),
      []
    );

    expect(userContent).toContain('--- HALL OF FAME ---');
    expect(userContent).toContain('2°');
  });

  it('injects memory only when the preference allows it', () => {
    const items: AssistantMemoryItem[] = [
      {
        id: 'm1',
        userId: 'user-1',
        category: 'goal',
        text: 'Vuole comprare casa entro il 2032',
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'active',
      },
    ];

    const withMemory = buildEmailAiPrompt(
      makeMonthlyData(),
      makeComparison(),
      makeBundle(),
      makePreferences({ memoryEnabled: true }),
      items
    ).userContent;
    const withoutMemory = buildEmailAiPrompt(
      makeMonthlyData(),
      makeComparison(),
      makeBundle(),
      makePreferences({ memoryEnabled: false }),
      items
    ).userContent;

    expect(withMemory).toContain('comprare casa');
    expect(withoutMemory).not.toContain('comprare casa');
  });

  it('names the period in the length line and states the new patrimony section', () => {
    const cases: Array<[MonthlyEmailData['periodType'], string]> = [
      ['monthly', 'un mese'],
      ['yearly', 'un anno'],
    ];

    for (const [periodType, scope] of cases) {
      const { system } = buildEmailAiPrompt(
        makeMonthlyData({ periodType, month: periodType === 'monthly' ? 3 : 12 }),
        makeComparison(),
        makeBundle(),
        makePreferences(),
        []
      );
      expect(system).toContain(`le cause di ${scope}`);
      expect(system).not.toMatch(/massimo \d+ parole/);
      expect(system).toContain('Patrimonio e investimenti');
    }
  });

  it('keeps the system block free of per-request data', () => {
    const a = buildEmailAiPrompt(
      makeMonthlyData({ currentNetWorth: 1 }),
      makeComparison(),
      makeBundle(),
      makePreferences({ responseStyle: 'concise' }),
      []
    ).system;
    const b = buildEmailAiPrompt(
      makeMonthlyData({ currentNetWorth: 999999, year: 2019, month: 11 }),
      makeComparison({ previousEqualsYoy: true }),
      makeBundle({ netWorth: { start: null, end: null, delta: null, deltaPct: null } }),
      makePreferences({ responseStyle: 'deep', memoryEnabled: true }),
      []
    ).system;

    // Same period type → byte-identical system, so the prefix never varies per user.
    expect(a).toBe(b);
  });
});

// ─── resolveEmailPeriodRange ──────────────────────────────────────────────────

describe('resolveEmailPeriodRange', () => {
  it('maps each period type onto the months the email figures already cover', () => {
    expect(resolveEmailPeriodRange(makeMonthlyData({ year: 2026, month: 7 }))).toEqual({
      year: 2026,
      startMonth: 7,
      endMonth: 7,
      label: 'Luglio 2026',
    });
    expect(
      resolveEmailPeriodRange(makeMonthlyData({ periodType: 'yearly', year: 2025, month: 12 }))
    ).toEqual({ year: 2025, startMonth: 1, endMonth: 12, label: 'Anno 2025' });
  });
});

// ─── computeAssetClassPerformers ──────────────────────────────────────────────

describe('computeAssetClassPerformers', () => {
  it('identifies best and worst by Δ% and absolute', () => {
    const current = { equity: 110000, bonds: 38000, cash: 20000 };
    const previous = { equity: 100000, bonds: 40000, cash: 20000 };
    // equity: +10% (+€10000), bonds: -5% (-€2000), cash: 0%
    const result = computeAssetClassPerformers(current, previous);
    expect(result.bestPct?.name).toBe('Azioni');
    expect(result.bestPct?.deltaPct).toBeCloseTo(10);
    expect(result.bestPct?.deltaAbs).toBe(10000);
    expect(result.worstPct?.name).toBe('Obbligazioni');
    expect(result.worstPct?.deltaPct).toBeCloseTo(-5);
    expect(result.worstPct?.deltaAbs).toBe(-2000);
    // absolute: equity gained most (+10000), bonds lost most (-2000)
    expect(result.bestAbs?.name).toBe('Azioni');
    expect(result.worstAbs?.name).toBe('Obbligazioni');
  });

  it('returns nulls when previous is empty', () => {
    const result = computeAssetClassPerformers({ equity: 100 }, {});
    expect(result.bestPct).toBeNull();
    expect(result.worstPct).toBeNull();
    expect(result.bestAbs).toBeNull();
    expect(result.worstAbs).toBeNull();
  });

  it('returns only best (no worst) when a single class has a previous value', () => {
    const result = computeAssetClassPerformers({ equity: 110 }, { equity: 100 });
    expect(result.bestPct?.deltaPct).toBeCloseTo(10);
    expect(result.worstPct).toBeNull();
    expect(result.bestAbs?.deltaAbs).toBe(10);
    expect(result.worstAbs).toBeNull();
  });

  it('excludes classes with zero previous value', () => {
    const current = { equity: 110, bonds: 50 };
    const previous = { equity: 100, bonds: 0 }; // bonds has no base
    const result = computeAssetClassPerformers(current, previous);
    expect(result.bestPct?.name).toBe('Azioni');
    expect(result.worstPct).toBeNull();
  });
});

// ─── aggregateExpenses ────────────────────────────────────────────────────────

// Minimal QueryDocumentSnapshot stub — aggregateExpenses only reads doc.data().
function makeExpenseDoc(data: Record<string, unknown>) {
  return { data: () => data } as unknown as FirebaseFirestore.QueryDocumentSnapshot;
}

describe('aggregateExpenses', () => {
  it('classifies by type, not by amount sign, so a positive-amount refund still counts as expense', () => {
    // A refund booked inside an expense category: expense type but POSITIVE amount.
    // It must land in totalExpenses (matching the in-app Cashflow total), NOT in income.
    const docs = [
      makeExpenseDoc({ amount: -100, type: 'variable', categoryName: 'Alimentari' }),
      makeExpenseDoc({ amount: 76, type: 'variable', categoryName: 'Alimentari' }), // refund
      makeExpenseDoc({ amount: 2000, type: 'income', categoryName: 'Stipendio' }),
    ];

    const { totalIncome, totalExpenses } = aggregateExpenses(docs);

    expect(totalExpenses).toBe(176); // 100 + 76 (refund counted as spending via Math.abs)
    expect(totalIncome).toBe(2000); // refund must NOT inflate income
  });

  it('skips transfers on both signs', () => {
    const docs = [
      makeExpenseDoc({ amount: 500, type: 'transfer', categoryName: 'Giroconto' }),
      makeExpenseDoc({ amount: -500, type: 'transfer', categoryName: 'Giroconto' }),
      makeExpenseDoc({ amount: -50, type: 'fixed', categoryName: 'Affitto' }),
    ];

    const { totalIncome, totalExpenses } = aggregateExpenses(docs);

    expect(totalIncome).toBe(0);
    expect(totalExpenses).toBe(50);
  });
});

// ─── generateEmailHtml ────────────────────────────────────────────────────────

// Seen RED (2026-12-17) with the `periodType` test dropped from the tile builder: the monthly email drew the tile.
describe('generateEmailHtml — the yearly budget review tile', () => {
  const SENTENCE = "Dal 4 gennaio puoi rivedere i budget sul 2026 con l'Assistente: l'invito ti aspetta in Cashflow › Budget.";
  const count = (html: string, text: string) => html.split(text).length - 1;
  const decoded = (html: string) => html.replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&rsaquo;|&#8250;/g, '›');

  it('a yearly email with the year holds the tile and its sentence once', () => {
    const html = decoded(generateEmailHtml(makeMonthlyData({ periodType: 'yearly', month: 12, year: 2026, budgetReviewYear: 2026 })));
    expect(count(html, 'Revisione dei budget')).toBe(1);
    expect(count(html, SENTENCE)).toBe(1);
  });

  it('nothing without the field, nothing on a monthly email', () => {
    expect(generateEmailHtml(makeMonthlyData({ periodType: 'yearly', month: 12, year: 2026 }))).not.toContain('Revisione dei budget');
    expect(generateEmailHtml(makeMonthlyData({ budgetReviewYear: 2026 }))).not.toContain('Revisione dei budget');
  });
});

describe('generateEmailHtml', () => {
  it('opens on the verdict, not on a number', () => {
    // The fixture grew by 5.000 € while saving 1.500 €, so the residual is +3.500 €: the
    // market moved it, and the headline is allowed to say so.
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).toContain('Marzo è cresciuto: il mercato ha spinto');
    expect(html).toContain('Marzo 2025');
  });

  it('puts the link back to the app right under the verdict, only on an https app URL', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://example.com/');
    try {
      // With the AI comment present: the link sits above it, not under it.
      const html = generateEmailHtml(makeMonthlyData({ aiComment: 'Il mese ha retto.' }));
      const verdictEnd = html.indexOf('</h1>');
      const link = html.indexOf('href="https://example.com/dashboard"');
      expect(link).toBeGreaterThan(verdictEnd);
      // Nothing but the verdict's own sentence between the headline and the button: no tile (a tile opens on its rule).
      expect(html.slice(verdictEnd, link)).not.toContain('border-top:1px solid');
      expect(html.match(/<a /g)?.length).toBe(1);
      vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000');
      expect(generateEmailHtml(makeMonthlyData())).not.toContain('Apri Net Worth Tracker');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('puts the verdict in the inbox preview, so the reader knows before opening', () => {
    const html = generateEmailHtml(makeMonthlyData());
    const preheader = html.slice(html.indexOf('<div style="display:none'), html.indexOf('</div>'));
    expect(preheader).toContain('Marzo è cresciuto');
  });

  it('never blames the market when the market did not lose', () => {
    // Δ −3.000 € with +1.500 € saved and −4.500 € of market: the market did lose.
    expect(generateEmailHtml(makeMonthlyData({ netWorthDelta: -3000, netWorthDeltaPct: -2, periodDrivers: makeDrivers(-4500) }))).toContain(
      'Marzo è in calo: il mercato ha pesato',
    );
    // The same fall with 5.000 € overspent and +2.000 € of market: the flows pulled the total down.
    expect(
      generateEmailHtml(makeMonthlyData({ netWorthDelta: -3000, netWorthDeltaPct: -2, totalExpenses: 8500, periodDrivers: makeDrivers(2000) })),
    ).toContain('nonostante il mercato');
  });

  it('names the estimated tax on a sale beside the market', () => {
    // Δ −3.000 € with +1.500 € saved, 4.000 € withheld on a sale and −500 € of market.
    const html = generateEmailHtml(
      makeMonthlyData({
        netWorthDelta: -3000,
        netWorthDeltaPct: -2,
        periodDrivers: makeDrivers(-500, { taxes: 4000 }),
        periodSales: {
          proceeds: 20000,
          realizedGain: 15384.62,
          estimatedTax: 4000,
          instruments: [{ id: 'vwce', name: 'VWCE', proceeds: 20000, realizedGain: 15384.62, estimatedTax: 4000 }],
          brokenLedgers: 0,
        },
      }),
    );
    expect(html).toContain('Marzo è in calo: il mercato ha pesato, le tasse sulle vendite di più');
    expect(html).toContain('dalle tasse sulle vendite');
    expect(html).toContain('Hai venduto VWCE per');
    expect(html).toContain('tasse sulle vendite circa');
  });

  it('names the pension contributions and the debts repaid beside the market', () => {
    // Δ 5000 € = 1500 saved + 1500 of market + 1500 paid into the fund + 500 of principal repaid (owner, 2026-10-14).
    const html = generateEmailHtml(
      makeMonthlyData({ periodDrivers: makeDrivers(1500), periodFlows: { pensionPaidIn: 1500, debts: [{ name: 'Mutuo', repaid: 500 }] } }),
    );
    expect(html).toMatch(/\+1500[\s ]*€<\/span> viene dal mercato/);
    expect(html).toContain('dal debito rimborsato (Mutuo)');
    expect(html).toContain('da quanto hai versato nel fondo pensione');
    expect(html).toMatch(/Mercato <span[^>]*>\+1500[\s ]*€/);
  });

  it('carries no arrow glyphs: the sign is the colour and the sign of the figure', () => {
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).not.toContain('▲');
    expect(html).not.toContain('▼');
  });

  it('shows the expense categories with it-IT percentages', () => {
    // Alimentari 800/2000 = 40%, Trasporti 600/2000 = 30% — commas, never dots (The Comma Rule).
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).toContain('Alimentari');
    expect(html).toContain('Trasporti');
    expect(html).toContain('40,0%');
    expect(html).toContain('30,0%');
    expect(html).not.toContain('40.0%');
  });

  it('closes a long category list on a residual row, so the shares reach 100%', () => {
    const html = generateEmailHtml(
      makeMonthlyData({
        totalExpenses: 2000,
        topExpenseCategories: Array.from({ length: 9 }, (_, index) => ({
          key: `cat-${index}`,
          name: `Categoria ${index}`,
          amount: 400 - index * 40,
        })),
      }),
    );
    expect(html).toContain('Altre 3 categorie');
  });

  it('shows the composition with the app’s own class labels', () => {
    // equity = 90000 / 150000 = 60%. The label comes from ASSET_CLASS_LABELS, so the email
    // cannot call a class something no screen calls it.
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).toContain('Azioni');
    expect(html).toContain('60,0%');
  });

  it('names the class that moved, in percent and in euro, when they differ', () => {
    const html = generateEmailHtml(
      makeMonthlyData({
        assetClassPerformers: {
          bestPct: { name: 'Criptovalute', deltaPct: 10, deltaAbs: 900 },
          worstPct: { name: 'Obbligazioni', deltaPct: -5, deltaAbs: -2000 },
          bestAbs: { name: 'Azioni', deltaPct: 4, deltaAbs: 10000 },
          worstAbs: { name: 'Obbligazioni', deltaPct: -5, deltaAbs: -2000 },
        },
      }),
    );
    expect(html).toContain('Andamento per classe');
    expect(html).toContain('migliore in percentuale');
    expect(html).toContain('migliore in euro');
    expect(html).toContain('peggiore');
  });

  it('omits the class-move tile when nothing is attributable', () => {
    expect(generateEmailHtml(makeMonthlyData())).not.toContain('Andamento per classe');
  });

  it('states the savings rate and what net savings means', () => {
    // saved = 3500 − 2000 = 1500; rate = 1500/3500 ≈ 42,9%
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).toContain('42,9%');
    expect(html).toContain('Risparmio netto = entrate − uscite');
  });

  it('shows the income categories when there are any', () => {
    const html = generateEmailHtml(
      makeMonthlyData({
        allIncomeCategories: [
          { key: 'cat-stipendio', name: 'Stipendio', amount: 3000 },
          { key: 'cat-freelance', name: 'Freelance', amount: 500 },
        ],
      }),
    );
    expect(html).toContain('Entrate per categoria');
    expect(html).toContain('Stipendio');
    expect(html).toContain('85,7%');
  });

  it('shares the income over the categories above zero, and prints an income below zero as a loss (2026-12-27)', () => {
    const mixed = generateEmailHtml(
      makeMonthlyData({ totalIncome: 1490, allIncomeCategories: [{ key: 'a', name: 'Stipendio', amount: 2000 }, { key: 'b', name: 'Cedole', amount: -510 }] }),
    );
    expect(mixed).toContain('100,0%');
    expect(mixed).not.toContain('134,2%');
    expect(mixed).toContain('1 categoria');
    expect(generateEmailHtml(makeMonthlyData({ totalIncome: -510, allIncomeCategories: [] })).replaceAll('\u00a0', ' ')).toContain('−510 €');
  });

  it('omits the income tile when nothing came in by category', () => {
    expect(generateEmailHtml(makeMonthlyData({ allIncomeCategories: [] }))).not.toContain('Entrate per categoria');
  });

  it('omits the expense tile when there was no spending', () => {
    const html = generateEmailHtml(makeMonthlyData({ totalExpenses: 0, topExpenseCategories: [] }));
    expect(html).not.toContain('Spese per categoria');
  });

  it('shows the largest single expenses, with the note under the category', () => {
    const html = generateEmailHtml(
      makeMonthlyData({
        topIndividualExpenses: [
          { description: 'Affitto', categoryName: 'Casa', amount: 1200 },
          { description: 'Spesa settimanale', categoryName: 'Alimentari', amount: 250 },
        ],
      }),
    );
    expect(html).toContain('Spese maggiori');
    expect(html).toContain('Affitto');
    expect(html).toContain('Spesa settimanale');
  });

  it('shows the dividends tile only when something was received', () => {
    expect(generateEmailHtml(makeMonthlyData())).toContain('Dividendi e cedole');
    expect(generateEmailHtml(makeMonthlyData({ dividendCount: 0, dividendTotal: 0 }))).not.toContain(
      'Dividendi e cedole',
    );
  });

  it('speaks each period in its own words', () => {
    const yearly = generateEmailHtml(makeMonthlyData({ periodType: 'yearly', month: 12, year: 2025 }));
    expect(yearly).toContain('Anno 2025');
    expect(yearly).toContain('Riepilogo annuale');
  });

  it('renders the year-earlier tile when the two baselines are different windows', () => {
    const comparison: PeriodComparison = {
      previousEqualsYoy: false,
      vsPrevious: {
        baselineLabel: 'mese precedente',
        netWorth: { absChange: 5000, pctChange: 3.4 },
        income: { absChange: 500, pctChange: 16.7 },
        expenses: { absChange: 800, pctChange: 66.7 },
        savings: { absChange: -300, pctChange: -16.7 },
      },
      vsYoy: {
        baselineLabel: 'Marzo 2024',
        netWorth: { absChange: 20000, pctChange: 15.4 },
        income: null,
        expenses: { absChange: -200, pctChange: -9.1 },
        savings: null,
      },
      categoryDeltas: [],
    };
    const html = generateEmailHtml(makeMonthlyData(), comparison);
    expect(html).toContain('Rispetto a un anno fa');
    expect(html).toContain('Marzo 2024');
    // A metric without a baseline is unknowable, not zero.
    expect(html).toContain('N/D');
    expect(html).toContain('confronta due snapshot di fine periodo');
  });

  it('drops the year-earlier tile entirely when it would repeat the period tiles', () => {
    // On a yearly email the previous period IS the previous year (`previousEqualsYoy`), so
    // every figure in the tile is already printed by Patrimonio and Cashflow above it:
    // The One-Tile-One-Question Rule. The old «Confronti» table printed it anyway.
    const identical = {
      baselineLabel: '2024',
      netWorth: { absChange: 12000, pctChange: 9.1 },
      income: { absChange: 1000, pctChange: 2.5 },
      expenses: { absChange: 500, pctChange: 1.8 },
      savings: { absChange: 500, pctChange: 5.0 },
    };
    const html = generateEmailHtml(
      makeMonthlyData({ periodType: 'yearly', month: 12, year: 2025 }),
      { previousEqualsYoy: true, vsPrevious: identical, vsYoy: identical, categoryDeltas: [] } as PeriodComparison,
    );
    expect(html).not.toContain('Rispetto a un anno fa');
  });

  it('omits the year-earlier tile when no comparison was built', () => {
    expect(generateEmailHtml(makeMonthlyData())).not.toContain('Rispetto a un anno fa');
  });

  it('names the untyped residual so the type shares reach 100', () => {
    // 2.000 € of spending, of which only 1.500 € carries a type: the missing 500 € used to be
    // dropped from the table while still counting in the total.
    const html = generateEmailHtml(
      makeMonthlyData({
        totalExpenses: 2000,
        expensesByType: [
          { type: 'fixed', label: 'Spese Necessarie', amount: 1000 },
          { type: 'variable', label: 'Spese Non Necessarie', amount: 500 },
        ],
      }),
    );
    expect(html).toContain('Non classificate');
    expect(html).toContain('25,0%');
  });

  it('omits the untyped row when every expense carries a type', () => {
    const html = generateEmailHtml(
      makeMonthlyData({
        totalExpenses: 2000,
        expensesByType: [
          { type: 'fixed', label: 'Spese Necessarie', amount: 1200 },
          { type: 'variable', label: 'Spese Non Necessarie', amount: 800 },
        ],
      }),
    );
    expect(html).toContain('Spese Necessarie');
    expect(html).not.toContain('Non classificate');
  });

  it('places the AI comment second — under the verdict, never in its place', () => {
    const html = generateEmailHtml(makeMonthlyData({ aiComment: 'Il mese chiude con un fenicottero.' }));
    const verdictAt = html.indexOf('Marzo è cresciuto');
    const commentAt = html.indexOf('Commento AI');
    const patrimonioAt = html.indexOf('>Patrimonio<');
    expect(verdictAt).toBeLessThan(commentAt);
    expect(commentAt).toBeLessThan(patrimonioAt);
  });

  it('still opens on a verdict when the AI comment is missing', () => {
    // Generation is non-blocking, so the comment can simply be absent — which is exactly why
    // the opening sentence cannot be the comment.
    const html = generateEmailHtml(makeMonthlyData());
    expect(html).not.toContain('Commento AI');
    expect(html).toContain('Marzo è cresciuto');
  });

  it('carries no colour that is not a token', () => {
    // Every hex in the message must come from `printTokens`; the slate ramp the email used to
    // run on (#0f172a, #64748b, #94a3b8, #16a34a, #dc2626) is gone.
    const html = generateEmailHtml(makeMonthlyData());
    for (const stale of ['#0f172a', '#64748b', '#94a3b8', '#16a34a', '#dc2626', '#f1f5f9', '#f8fafc']) {
      expect(html).not.toContain(stale);
    }
    expect(html).toContain(PRINT_COLORS.foreground);
    expect(html).toContain(PRINT_COLORS.positive);
  });
});

// ─── buildMonthlyEmailData ────────────────────────────────────────────────────

describe('buildMonthlyEmailData', () => {
  beforeEach(() => {
    Object.keys(collectionMocks).forEach((k) => delete collectionMocks[k]);
    mockBudgetDoc = { exists: false };
  });

  it('attaches budget alerts for an exceeded expense budget', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    // March 2025 has 31 days; the period-end forecast collapses to actuals.
    collectionMocks['expenses'] = {
      docs: [{ data: () => ({ amount: -600, categoryId: 'c1', categoryName: 'Spesa', date: new Date(2025, 2, 10) }) }],
    };
    collectionMocks['dividends'] = { docs: [] };
    mockBudgetDoc = {
      exists: true,
      data: () => ({
        items: [{ id: 'g', kind: 'expense', scope: 'category', categoryId: 'c1', categoryName: 'Spesa', monthlyAmount: 400, order: 0 }],
        alertsEnabled: true,
      }),
    };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result!.budgetAlerts).toBeDefined();
    expect(result!.budgetAlerts!.some((a) => a.label === 'Spesa' && a.level === 'exceeded')).toBe(true);
  });

  it('returns null when no current snapshot exists', async () => {
    collectionMocks['monthly-snapshots'] = { empty: true, docs: [] };
    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result).toBeNull();
  });

  it('returns aggregated data when snapshot exists', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [
        {
          data: () => ({
            totalNetWorth: 150000,
            liquidNetWorth: 30000,
            byAssetClass: { equity: 120000, cash: 30000 },
          }),
        },
      ],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = { docs: [] };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result).not.toBeNull();
    expect(result!.currentNetWorth).toBe(150000);
    expect(result!.liquidNetWorth).toBe(30000);
    expect(result!.periodType).toBe('monthly');
  });

  // The period's snapshot is read first, the one before after it: the mock hands each its own. The email itself is drawn, for
  // the words hang on the 0 € being a figure and on a missing snapshot being none.
  it.each([
    ['of 0 €', [{ data: () => ({ totalNetWorth: 0, liquidNetWorth: 0, byAssetClass: {} }) }], { previousNetWorth: 0, netWorthDelta: 5000, netWorthDeltaPct: null }, 'Marzo è cresciuto', 'primo periodo registrato'],
    ['that is missing', [], { previousNetWorth: null, netWorthDeltaPct: null }, 'Marzo è il primo periodo registrato', 'Rispetto a febbraio'],
  ])('tells a previous snapshot %s', async (_case, previousDocs, figures, said, unsaid) => {
    let reads = 0;
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      get docs() {
        return reads++ === 0 ? [{ data: () => ({ totalNetWorth: 5000, liquidNetWorth: 5000, byAssetClass: { cash: 5000 } }) }] : previousDocs;
      },
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = { docs: [] };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result).toMatchObject(figures);
    const html = generateEmailHtml(result!);
    expect(html).toContain(said);
    expect(html).not.toContain(unsaid);
    // The period before is a figure of the tile only when it was recorded, and so is the market's footer.
    expect(html.includes('Febbraio 2025')).toBe(previousDocs.length > 0);
    expect(html.includes('non è misurabile per questo periodo')).toBe(previousDocs.length > 0);
  });

  it('sums income and expense amounts correctly', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = {
      docs: [
        { data: () => ({ amount: 3000, type: 'income', categoryName: 'Stipendio', categoryId: 'cat1' }) },
        { data: () => ({ amount: -500, type: 'variable', categoryName: 'Alimentari', categoryId: 'cat2' }) },
        { data: () => ({ amount: -300, type: 'variable', categoryName: 'Trasporti', categoryId: 'cat3' }) },
      ],
    };
    collectionMocks['dividends'] = { docs: [] };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result!.totalIncome).toBe(3000);
    expect(result!.totalExpenses).toBe(800);
    expect(result!.topExpenseCategories).toHaveLength(2);
    expect(result!.topExpenseCategories[0].name).toBe('Alimentari');
    expect(result!.allIncomeCategories).toHaveLength(1);
    expect(result!.allIncomeCategories[0].name).toBe('Stipendio');
  });

  it('collects top individual expense transactions', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = {
      docs: [
        { data: () => ({ amount: -1200, categoryName: 'Casa', notes: 'Affitto' }) },
        { data: () => ({ amount: -250, categoryName: 'Alimentari', notes: '' }) },
        { data: () => ({ amount: -80, categoryName: 'Trasporti', notes: 'Benzina' }) },
      ],
    };
    collectionMocks['dividends'] = { docs: [] };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result!.topIndividualExpenses).toHaveLength(3);
    // Sorted by amount descending
    expect(result!.topIndividualExpenses[0].amount).toBe(1200);
    expect(result!.topIndividualExpenses[0].description).toBe('Affitto');
  });

  it('sums dividend grossAmountEur', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = {
      docs: [
        { data: () => ({ grossAmountEur: 200 }) },
        { data: () => ({ grossAmountEur: 150 }) },
      ],
    };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result!.dividendTotal).toBeCloseTo(350);
    expect(result!.dividendCount).toBe(2);
  });

  // Red when every record is counted: «Tre pagamenti» for two coupons and a rateo paid.
  it('keeps a bond’s rateo in the sum and out of the count', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = {
      docs: [
        { data: () => ({ grossAmount: 200, dividendType: 'coupon' }) },
        { data: () => ({ grossAmount: 150, dividendType: 'coupon' }) },
        { data: () => ({ grossAmount: -60, dividendType: 'accrued' }) },
      ],
    };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result).toMatchObject({ dividendTotal: 290, dividendCount: 2, accruedTotal: -60 });
  });

  it('uses grossAmount when grossAmountEur is absent', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = {
      docs: [{ data: () => ({ grossAmount: 100 }) }],
    };

    const result = await buildMonthlyEmailData('user-1', 2025, 3);
    expect(result!.dividendTotal).toBe(100);
  });
});

// ─── buildPeriodEmailData — the Italian window ───────────────────────────────

describe('buildPeriodEmailData reads the period between its Italian bounds', () => {
  beforeEach(() => {
    Object.keys(collectionMocks).forEach((k) => delete collectionMocks[k]);
    Object.keys(whereCalls).forEach((k) => delete whereCalls[k]);
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 100, liquidNetWorth: 50, byAssetClass: {} }) }],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = { docs: [] };
  });

  /** The instant of the `>=` and the `<=` the service sent on one collection. */
  const bounds = (name: string) => {
    const calls = whereCalls[name] ?? [];
    const at = (op: string) => {
      const value = calls.find((args) => args[1] === op)?.[2] as { toDate?: () => Date } | Date | undefined;
      return value instanceof Date ? value.getTime() : value?.toDate?.().getTime();
    };
    return { start: at('>='), end: at('<=') };
  };

  it('November 2026: the expenses and the dividends from 1 November 00:00 to 30 November 23:59:59.999 in Rome', async () => {
    await buildPeriodEmailData('user-1', 2026, 11, 'monthly');
    const italian = getItalyMonthBoundsUtc(2026, 11);
    for (const name of ['expenses', 'dividends']) {
      expect(bounds(name)).toEqual({ start: italian.start.getTime(), end: italian.end.getTime() });
    }
  });

  it('the year 2025: from 1 January to 31 December, Italian', async () => {
    await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(bounds('expenses')).toEqual({
      start: getItalyMonthBoundsUtc(2025, 1).start.getTime(),
      end: getItalyMonthBoundsUtc(2025, 12).end.getTime(),
    });
  });
});

// ─── buildPeriodEmailData — yearly ───────────────────────────────────────────

describe('buildPeriodEmailData splits the change with Storico\'s meter (2026-12-16)', () => {
  const ASSETS = [
    { id: 'etf', data: { name: 'ETF', type: 'etf' } },
    { id: 'cash', data: { name: 'Conto', type: 'cash', assetClass: 'cash' } },
    { id: 'home', data: { name: 'Casa', type: 'realestate', assetClass: 'realestate' } },
    { id: 'loan', data: { name: 'Mutuo', type: 'loan', financedAssetId: 'home' } },
  ];
  const doc = (id: string, data: Record<string, unknown>) => ({ id, data: () => data });
  const line = (assetId: string, quantity: number, price: number, totalValue = quantity * price) => ({ assetId, ticker: assetId, name: assetId, quantity, price, totalValue });
  const snapshot = (year: number, month: number, byAsset: ReturnType<typeof line>[]) => ({
    userId: 'user-1', year, month, totalNetWorth: byAsset.reduce((sum, r) => sum + r.totalValue, 0), liquidNetWorth: 0, byAssetClass: {}, byAsset,
  });
  const OCTOBER = snapshot(2026, 10, [line('etf', 10, 100), line('cash', 50000, 1), line('home', 0, 1)]);
  const DECEMBER = snapshot(2025, 12, [line('etf', 10, 90), line('cash', 50000, 1), line('home', 0, 1)]);
  // The ETF gains 50 €; the bank pays 80.000 € of house to the seller; a month's 300 € of spending.
  const NOVEMBER = snapshot(2026, 11, [line('etf', 10, 105), line('cash', 49700, 1), line('home', 80000, 1), line('loan', 80000, 1, -80000)]);

  /** The mock ignores the filters, so the period's two reads are answered in order: the closing snapshot, then the earlier one. */
  function plant(current: object, previous: object, history: object[] = []) {
    const answers = [current, previous];
    Object.defineProperty(collectionMocks, 'monthly-snapshots', {
      configurable: true,
      enumerable: true,
      get: () => {
        const next = answers.shift();
        const docs = next ? [doc('s', next as Record<string, unknown>)] : history.map((s) => doc('h', s as Record<string, unknown>));
        return { empty: docs.length === 0, docs };
      },
    });
  }

  beforeEach(() => {
    Object.keys(collectionMocks).forEach((k) => delete collectionMocks[k]);
    collectionMocks['assets'] = { docs: ASSETS.map((a) => doc(a.id, a.data)) };
    collectionMocks['dividends'] = { docs: [] };
    collectionMocks['expenses'] = { docs: [doc('e1', { userId: 'user-1', type: 'fixed', amount: -300, categoryName: 'Casa', date: { toDate: () => new Date(2026, 10, 5, 12) } })] };
  });

  it('measures the market on the instruments: a house the bank paid for is not «mercato»', async () => {
    plant(NOVEMBER, OCTOBER);
    const data = await buildPeriodEmailData('user-1', 2026, 11, 'monthly');
    expect(data!.periodDrivers).toMatchObject({ isMarketMeasured: true });
    expect(data!.periodDrivers!.market).toBeCloseTo(50, 6);
    expect(data!.periodFlows!.debts).toEqual([{ name: 'Mutuo', repaid: -80000 }]);
    expect(data!.periodFlows!.unexplained!.properties).toBeCloseTo(80000, 6);
    expect(data!.periodDrivers!.otherAccounts).toBeCloseTo(0, 6);
  });

  it('sums the year over its months, as the Driver\'s row does', async () => {
    // Ten units more by October: measured December to December, their last rise would be lost.
    const october = snapshot(2026, 10, [line('etf', 20, 100), line('cash', 50000, 1), line('home', 0, 1)]);
    const closing = { ...snapshot(2026, 12, [line('etf', 20, 105), line('cash', 49700, 1), line('home', 0, 1)]) };
    plant(closing, DECEMBER, [DECEMBER, october, closing]);
    const data = await buildPeriodEmailData('user-1', 2026, 12, 'yearly');
    // 10 × (100 − 90) to October, then 20 × (105 − 100).
    expect(data!.periodDrivers!.market).toBeCloseTo(200, 6);
  });

  it('attributes nothing to the market without the instruments on a snapshot', async () => {
    plant(NOVEMBER, { ...OCTOBER, byAsset: [] });
    const data = await buildPeriodEmailData('user-1', 2026, 11, 'monthly');
    expect(data!.periodDrivers).toBeNull();
    expect(generateEmailHtml(data!)).toContain('non è misurabile per questo periodo');
    expect(generateEmailHtml(data!)).not.toContain('viene dal mercato e');
  });
});

describe('buildPeriodEmailData (yearly)', () => {
  beforeEach(() => {
    Object.keys(collectionMocks).forEach((k) => delete collectionMocks[k]);
  });

  it('returns null when no December snapshot exists', async () => {
    collectionMocks['monthly-snapshots'] = { empty: true, docs: [] };
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result).toBeNull();
  });

  it('returns yearly data with correct periodType', async () => {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [
        {
          data: () => ({
            totalNetWorth: 300000,
            liquidNetWorth: 80000,
            byAssetClass: { equity: 220000, cash: 80000 },
          }),
        },
      ],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = { docs: [] };

    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result).not.toBeNull();
    expect(result!.periodType).toBe('yearly');
    expect(result!.month).toBe(12);
  });
});

// The yearly budget review's invite (2026-12-17): the closed year, read from `budgets/{uid}` by the yearly email
// alone. Seen RED with the read made for a monthly email too (the December email of 2025, sent on 2 January, carried 2025).
describe('buildPeriodEmailData — the yearly budget review invite', () => {
  const EXPENSE_ITEM = { id: 'g', kind: 'expense', scope: 'category', categoryId: 'c1', categoryName: 'Spesa', period: 'monthly', amount: 400 };

  function plantPeriod() {
    collectionMocks['monthly-snapshots'] = {
      empty: false,
      docs: [{ data: () => ({ totalNetWorth: 300000, liquidNetWorth: 80000, byAssetClass: { equity: 220000, cash: 80000 } }) }],
    };
    collectionMocks['expenses'] = { docs: [] };
    collectionMocks['dividends'] = { docs: [] };
  }

  beforeEach(() => {
    Object.keys(collectionMocks).forEach((k) => delete collectionMocks[k]);
    mockDocReads.length = 0;
    mockBudgetReadFails = false;
    mockBudgetDoc = { exists: true, data: () => ({ items: [EXPENSE_ITEM] }) };
    plantPeriod();
    vi.useFakeTimers({ toFake: ['Date'] });
    // The cron's day for the 2025 email, noon in Rome.
    vi.setSystemTime(new Date('2026-01-02T12:00:00+01:00'));
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', '');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('is the year when the budgets hold an expense budget not reviewed', async () => {
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result!.budgetReviewYear).toBe(2025);
  });

  it('reads a historical item without kind as an expense', async () => {
    mockBudgetDoc = { exists: true, data: () => ({ items: [{ id: 'g', scope: 'category', categoryId: 'c1', monthlyAmount: 300 }] }) };
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result!.budgetReviewYear).toBe(2025);
  });

  it('is undefined once the year is reviewed, with the flag off, without a key', async () => {
    mockBudgetDoc = { exists: true, data: () => ({ items: [EXPENSE_ITEM], reviewedYear: 2025 }) };
    expect((await buildPeriodEmailData('user-1', 2025, 12, 'yearly'))!.budgetReviewYear).toBeUndefined();

    mockBudgetDoc = { exists: true, data: () => ({ items: [EXPENSE_ITEM] }) };
    vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false');
    expect((await buildPeriodEmailData('user-1', 2025, 12, 'yearly'))!.budgetReviewYear).toBeUndefined();

    vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', '');
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect((await buildPeriodEmailData('user-1', 2025, 12, 'yearly'))!.budgetReviewYear).toBeUndefined();
  });

  it('sends the email without the line when the budgets cannot be read', async () => {
    mockBudgetReadFails = true;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result).not.toBeNull();
    expect(result!.budgetReviewYear).toBeUndefined();
    errorSpy.mockRestore();
  });

  it('is undefined on a yearly email sent by hand on 15 March', async () => {
    vi.setSystemTime(new Date('2026-03-15T12:00:00+01:00'));
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'yearly');
    expect(result!.budgetReviewYear).toBeUndefined();
  });

  it('never reads it for a monthly email: budgets is read once, for the alerts', async () => {
    const result = await buildPeriodEmailData('user-1', 2025, 12, 'monthly');
    expect(result!.budgetReviewYear).toBeUndefined();
    expect(mockDocReads.filter((name) => name === 'budgets')).toHaveLength(1);
  });
});

// ─── sendMonthlyEmail ─────────────────────────────────────────────────────────

describe('sendMonthlyEmail', () => {
  beforeEach(() => {
    resendSendMock.mockResolvedValue({ data: {}, error: null });
  });

  it('calls Resend with correct subject and recipients (monthly)', async () => {
    await sendMonthlyEmail(['a@b.com', 'c@d.com'], makeMonthlyData({ year: 2025, month: 4 }));
    expect(resendSendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['a@b.com', 'c@d.com'],
        subject: expect.stringContaining('Aprile 2025'),
      })
    );
  });

  it('names the year once in the yearly subject: «Riepilogo annuale 2025»', async () => {
    await sendMonthlyEmail(
      ['a@b.com'],
      makeMonthlyData({ periodType: 'yearly', month: 12, year: 2025 })
    );
    expect(resendSendMock).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'Riepilogo annuale 2025 — Net Worth Tracker' })
    );
  });

  it('throws when Resend returns an error', async () => {
    resendSendMock.mockResolvedValue({ data: null, error: { message: 'rate limited' } });
    await expect(sendMonthlyEmail(['a@b.com'], makeMonthlyData())).rejects.toThrow('Resend error');
  });
});

describe('buildExpenseSplitTile', () => {
  /**
   * The email and Cashflow › Divisione read the same two modules precisely so they can never
   * print two different splits. The trap is subtler than a different total: the row's AMOUNT and
   * the caption under it come from different calls, so an amount taken from the period's residual
   * beside a caption built on the booked one would contradict itself two lines apart.
   */
  const member = (
    name: string,
    remaining: number,
    remainingBooked: number
  ) => ({
    member: { id: `m-${name.toLowerCase()}`, name },
    income: 2000,
    share: 0.5,
    commonShare: 500,
    personalSpending: 100,
    remaining,
    remainingBooked,
  });

  /** Only `expenseSplit` and the period fields are read; the rest of the payload is not. */
  const dataWith = (members: ReturnType<typeof member>[], commonIncome = 0) =>
    ({
      periodType: 'monthly',
      year: 2026,
      month: 8,
      expenseSplit: {
        basis: {
          kind: 'computed',
          totalIncome: 4000,
          unattributedIncome: 0,
          members: members.map((entry) => ({ member: entry.member, income: entry.income, share: entry.share! })),
        },
        common: {
          total: 1000,
          rowCount: 4,
          income: commonIncome,
          incomeRowCount: commonIncome > 0 ? 1 : 0,
          toSplit: Math.max(0, 1000 - commonIncome),
          surplus: Math.max(0, commonIncome - 1000),
          scheduled: { expenses: 400, income: 0, count: 1, throughMonth: null },
        },
        members,
        unassigned: { total: 0, rowCount: 0, income: 0, incomeRowCount: 0 },
        commonExpenses: [],
      },
    }) as unknown as MonthlyEmailData;

  /**
   * Read the AMOUNT CELLS, not the whole tile. A `toContain('1400')` over the HTML is green
   * whatever the amount is, because the caption prints the same figure two lines below — the
   * first version of this test passed with the amount reverted to the period residual, which is
   * the defect it was written to catch.
   */
  const amountCells = (html: string) =>
    [...html.matchAll(/<td align="right"[^>]*>([^<]*)<\/td>/g)]
      .map((match) => match[1].replace(/\u00a0/g, ' '))
      // The first right-aligned cell is the tile's scope label, not a figure.
      .filter((text) => /[+−]/.test(text));

  it('leads with the booked residual and carries the calendar in the caption', () => {
    const html = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1200, 1400), member('Nibbio', -100, 100)]));

    // Both amounts are the BOOKED ones: Nibbio is +100 today, not the −100 the month ends on.
    expect(amountCells(html)).toEqual(['+1400 €', '+100 €']);
    // Where the month takes them is said, not printed as a second figure.
    expect(html).toContain('Con le spese ancora in calendario');
  });

  /**
   * Seen in a render on 2026-09-22: the amounts came out in the plain foreground whatever the sign,
   * because the row's `trailingSign` colours the optional THIRD column and this list has none. A
   * person who came up short printed the same ink as one who did not.
   */
  it('colours the amount by the sign of the booked residual', () => {
    const short = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', -400, -200)]));
    expect(short).toContain(PRINT_COLORS.negative);
    expect(short).toContain(PRINT_COLORS.positive);

    // And a row that is short only on the CALENDAR keeps the positive ink: the colour follows what
    // has happened, exactly as the tile on the page does.
    const calendarOnly = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', -100, 100)]));
    expect(calendarOnly).not.toContain(PRINT_COLORS.negative);
  });

  it('gives neither sign nor colour to a residual that prints as zero', () => {
    const html = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', -0.3, -0.3)]));
    expect(html).not.toMatch(/[+−]0/);
    expect(html).not.toContain(PRINT_COLORS.negative);
  });

  it('adds no calendar sentence when nothing is scheduled', () => {
    const html = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', 100, 100)]));
    expect(html).not.toContain('Con le spese ancora in calendario');
  });

  // The page shows the net under its hero; the email has no hero, so the reading carries it
  // (2026-09-27) — and says nothing when no income was left in comune.
  it('says how the common income reduced the pool, in the reading', () => {
    // The figures sit in their own mono `<span>`s: read the text, not the markup.
    const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/ /g, ' ');
    const netted = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', 100, 100)], 300));
    expect(plain(netted)).toContain('Spese in comune 1000 €, meno 300 € di entrate in comune: 700 € da dividere.');

    // Below zero it adds to the pool, and the reading says it (2026-12-27).
    const added = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', 100, 100)], -510));
    expect(plain(added)).toContain('Spese in comune 1000 €, più 510 € di entrate in comune sotto zero: 1510 € da dividere.');

    const gross = buildExpenseSplitTile(dataWith([member('Ghiandaia', 1400, 1400), member('Nibbio', 100, 100)]));
    expect(plain(gross)).not.toContain('da dividere');
  });
});

describe('buildEmailAiPrompt — the Registra protocol stays out (2026-11)', () => {
  it('carries no proposal contract: the email never proposes a row', () => {
    const { system } = buildEmailAiPrompt(makeMonthlyData(), makeComparison(), makeBundle(), makePreferences(), []);
    expect(system).not.toContain('expense-proposal');
  });
});
