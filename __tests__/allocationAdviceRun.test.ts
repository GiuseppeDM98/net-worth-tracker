/**
 * The Consulente's run (lib/server/allocationAdvice/run.ts): the model calls in order — the diagnosis and the
 * proposal on one cached context, the search in two requests, the review, the supervisor with the correction
 * and the second reading it may ask, the operating plan (2026-12-08) — with their models, efforts, tools and
 * answer formats, the document persisted after every stage, a proposal the schema refuses that fails the
 * strategy, a `max_tokens` cut said in the product's words, the review's proposal falling back to the
 * strategy's, a paused turn resumed; the tail's stages, which write their own status and never the document's.
 * The SDK is answered by hand-written final messages (`beta.messages.stream(...).finalMessage()`);
 * a call no test answered THROWS, so no stage ever reaches the real API.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import type { AllocationAdviceAnswers } from '@/lib/utils/allocationAdviceProposal';

let firstWrite: unknown = null;
const { setMock, patchMock, getMock, ytdMock, cashflowMock, profilesMock, archiveMock, historyMock, planMock, assetsMock, settingsMock, dailyMock, saveContextMock, readContextMock, contextStore } = vi.hoisted(() => ({
  // The path's saved context (2026-12-08): what the diagnosis saved is what the calls after it read back.
  contextStore: { text: null as string | null, path: null as Date | null },
  saveContextMock: vi.fn(),
  readContextMock: vi.fn(),
  // The daily archive's read (2026-11-30): thirty invented days unless a test says otherwise.
  dailyMock: vi.fn(async () =>
    Array.from({ length: 30 }, (_, index) => {
      const iso = `2026-${index < 11 ? '09' : '10'}-${String(index < 11 ? 20 + index : index - 10).padStart(2, '0')}`;
      return { iso, netWorth: 100000 + index * 100, liquid: 50000, byClass: { equity: 60000 + index * 100, cash: 40000 }, assets: {}, at: `${iso}T20:00:00Z` };
    })),
  // The operating plan's reads (2026-11-19): no asset and no settings unless a test says otherwise.
  assetsMock: vi.fn(async () => [] as unknown[]),
  settingsMock: vi.fn(async () => null as unknown),
  // The plan of accumulation's read (owner, 2026-11-12): «no active plan» unless a test says otherwise.
  // Without this mock the real reader would meet `adminDb: {}` and every run would take its failed path.
  planMock: vi.fn(),
  setMock: vi.fn(),
  patchMock: vi.fn(),
  getMock: vi.fn(),
  ytdMock: vi.fn(),
  cashflowMock: vi.fn(),
  profilesMock: vi.fn(),
  archiveMock: vi.fn(),
  historyMock: vi.fn(),
}));
const EMPTY_CASHFLOW_INPUTS = { expenses: [], todayIso: '2026-10-20', categories: [], assets: [], settings: null, assetValueOf: () => 0 };

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => ({ adminDb: {} }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/server/allocationAdvice/store', () => ({
  setAllocationAdviceAdmin: setMock,
  patchAllocationAdviceAdmin: patchMock,
  getAllocationAdviceAdmin: getMock,
  archiveAllocationAdviceAdmin: archiveMock,
  listAllocationAdviceHistoryAdmin: historyMock,
  saveAdviceContextAdmin: saveContextMock,
  readAdviceContextAdmin: readContextMock,
}));
vi.mock('@/lib/server/allocationAdvice/accumulationPlan', () => ({ readAccumulationPlanForAdvice: planMock }));
vi.mock('@/lib/services/assistantMonthContextService', () => ({ buildAssistantYtdContext: ytdMock, fetchCashflowBlockInputs: cashflowMock, fetchSettings: settingsMock }));
vi.mock('@/lib/server/assetAdminRepository', () => ({ getUserAssetsAdmin: assetsMock }));
vi.mock('@/lib/server/dailySnapshotStore', () => ({ readDailyPoints: dailyMock }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/server/exposure/instrumentProfileService', () => ({ resolveInstrumentProfiles: profilesMock }));
// Partial: the strategy prints the cashflow block through the real `formatCashflowBlockSection`.
vi.mock('@/lib/server/assistant/prompts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/assistant/prompts')>()),
  formatBundleForPrompt: () => 'DATI',
  formatPortfolioForPrompt: () => ['STRUMENTI'],
}));

import {
  runAllocationAdvice,
  runAllocationAdviceStage,
  runInterviewRound,
  AllocationAdviceStageError,
  ALLOCATION_ADVICE_DIAGNOSIS_MAX_TOKENS,
  ALLOCATION_ADVICE_INTERVIEW_MAX_TOKENS,
  ALLOCATION_ADVICE_MAX_CONTINUATIONS,
  ALLOCATION_ADVICE_MAX_TOKENS,
  ALLOCATION_ADVICE_PLAN_MAX_TOKENS,
  ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS,
  ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES,
} from '@/lib/server/allocationAdvice/run';
import type { AllocationAdviceDocument, AllocationAdviceInterview, AllocationAdviceInterviewRound, AllocationAdviceSupervisor, SupervisorFinding } from '@/types/allocationAdvice';
import {
  ALLOCATION_ADVICE_INSTRUMENTS_EFFORT,
  ALLOCATION_ADVICE_INSTRUMENTS_MODEL,
  ALLOCATION_ADVICE_STRATEGY_EFFORT,
  ALLOCATION_ADVICE_STRATEGY_MODEL,
  ALLOCATION_ADVICE_SUPERVISOR_EFFORT,
  ALLOCATION_ADVICE_SUPERVISOR_MODEL,
} from '@/lib/constants/aiModels';
import { correctionDue, nextTailStage, remediesDue } from '@/lib/utils/adviceSupervisor';

// File-level, so it runs before every describe's own: the saved context starts empty and the two store
// functions behave like the store (a test that needs a failure overrides them for itself).
beforeEach(() => {
  contextStore.text = null;
  // The path every fixture of this file belongs to (`createdAt: NOW`): a test of another path's context moves it.
  contextStore.path = NOW;
  saveContextMock.mockReset();
  readContextMock.mockReset();
  saveContextMock.mockImplementation(async (_userId: string, text: string, pathCreatedAt: Date) => { contextStore.text = text; contextStore.path = pathCreatedAt; });
  readContextMock.mockImplementation(async () => (contextStore.text === null ? null : { text: contextStore.text, pathCreatedAt: contextStore.path }));
});

const ANSWERS: AllocationAdviceAnswers = {
  age: 35,
  horizonYears: 20,
  lossTolerance: 'media',
  exchange: 'Borsa Italiana (Milano, XMIL)',
  broker: '',
  distributionPolicy: 'accumulazione',
  goals: [],
  goalsReflectReality: true,
  newGoalsNote: '',
  homeRole: 'excluded',
  pensionRole: 'frozen',
  privateEquityRole: 'frozen',
  keepAssets: [],
  avoid: '',
  esg: false,
  notes: '',
};

const PROPOSAL = {
  summary: 'Strategia.',
  classes: [
    { assetClass: 'equity', targetPercentage: 60, rationale: '', subTargets: [] },
    { assetClass: 'bonds', targetPercentage: 40, rationale: '', subTargets: [] },
  ],
  assetRoles: [],
  goals: [],
  reviewByIso: '2028-10-20',
  reviewReason: '',
  risks: [],
};

/** A model's final message, as the SDK's stream accumulator hands it back. */
function message(text: string, stopReason = 'end_turn', model = 'answered-model', webSearch = false, extra: unknown[] = []) {
  return {
    model,
    stop_reason: stopReason,
    content: [
      ...(webSearch ? [{ type: 'server_tool_use', id: 't', name: 'web_search', input: {} }] : []),
      ...extra,
      ...(text ? [{ type: 'text', text, citations: null }] : []),
    ],
  };
}

// The strategy's numbers answer with the proposal alone; its text is the next request's, in prose (2026-12-08).
const strategyText = (proposal: unknown) => JSON.stringify({ proposal });
const explanationText = '# La situazione\nTesto strategia.';
const instrumentsText = '- All World: trovato.\n\n```instrument-candidates\n{"sleeves": [{"assetClass": "equity", "subTarget": "All World", "candidates": [{"name": "ETF Mondo", "exchange": "Borsa Italiana", "note": "ok"}]}]}\n```';
const reviewText = (proposal: unknown) => JSON.stringify({ markdown: '# In una frase\nReport.', proposal });
const diagnosisText = '# La situazione\nTesto diagnosi.';
// The second half of the search: PROPOSAL has two sleeves, so a whole run searches twice.
const instruments2Text = '- Obbligazioni: trovato.\n\n```instrument-candidates\n{"sleeves": [{"assetClass": "bonds", "subTarget": "Obbligazioni", "candidates": [{"name": "ETF Bond", "exchange": "Borsa Italiana", "note": "ok"}]}]}\n```';
const point = (severity: SupervisorFinding['severity'], what: string) => ({ what, why: 'Perché pesa.', verify: 'Cosa verificare.', severity });
const supervisorText = (findings: unknown[] = [], summary = 'Il report regge.') => JSON.stringify({ summary, findings });
const planText = JSON.stringify({
  summary: 'Un anno di versamenti.',
  monthlyInflowEur: 500,
  months: 12,
  rows: [{ ref: 'S1', action: 'buy', targetPercentage: 100, reason: 'Il nucleo.' }],
  reviewReason: '',
  departures: [],
});

/** Answers each `beta.messages.stream` call, in order, with one final message; a call past them throws (never the real API). */
function answerWith(...messages: unknown[]) {
  const spy = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
  spy.mockImplementation(() => { throw new Error('no answer planned for this call'); });
  for (const m of messages) spy.mockReturnValueOnce({ finalMessage: async () => m } as never);
  return spy;
}

type RunRow = 'diagnosis' | 'strategy' | 'explanation' | 'instruments' | 'instruments2' | 'review' | 'supervisor' | 'supervisor2' | 'plan';
/** A whole run's answers in the order of its calls (nine with no correction); `over` replaces one by its row's name. */
function runAnswers(over: Partial<Record<RunRow, unknown>> = {}): unknown[] {
  return [
    over.diagnosis ?? message(diagnosisText, 'end_turn', 'opus'),
    over.strategy ?? message(strategyText(PROPOSAL), 'end_turn', 'opus'),
    over.explanation ?? message(explanationText, 'end_turn', 'opus'),
    over.instruments ?? message(instrumentsText, 'end_turn', 'sonnet', true),
    over.instruments2 ?? message(instruments2Text, 'end_turn', 'sonnet', true),
    over.review ?? message(reviewText(PROPOSAL), 'end_turn', 'opus'),
    over.supervisor ?? message(supervisorText([], 'I conti tornano.'), 'end_turn', 'fable'),
    over.supervisor2 ?? message(supervisorText(), 'end_turn', 'fable'),
    over.plan ?? message(planText, 'end_turn', 'opus'),
  ];
}
/** Where each row's call sits in a run with no correction. */
const AT = { diagnosis: 0, strategy: 1, explanation: 2, instruments: 3, instruments2: 4, review: 5, supervisor: 6, supervisor2: 7, plan: 8 } as const;

type Params = Record<string, unknown> & { output_config: { effort: string; format?: { type: string; schema: Record<string, unknown> } } };

const NOW = new Date('2026-10-20T10:00:00.000Z');
/** A portfolio with nothing in it: the OBBLIGAZIONI block says so and no profile is asked. */
const EMPTY_PORTFOLIO = { holdings: [], dividends: { coupons: [] } };
const afterStrategy = (): AllocationAdviceDocument => ({
  userId: 'u1',
  status: 'running',
  answers: ANSWERS,
  stage: 'strategy',
  createdAt: NOW,
  updatedAt: NOW,
  startedAt: NOW,
  diagnosis: { markdown: diagnosisText, model: 'opus', finishedAt: NOW },
  strategy: { markdown: '# La situazione\nTesto strategia.', proposal: PROPOSAL as never, model: 'opus', finishedAt: NOW },
  instruments: null,
  report: null,
  error: null,
  applied: null,
  interview: null,
});
type TextBlock = { type: string; text: string; cache_control?: { type: string } };
const contentOf = (call: unknown[]) => (call[0] as { messages: { content: string | TextBlock[] }[] }).messages[0].content;
/** The user turn as the model reads it: one string, or the shared block then the stage's own. */
const userTurn = (call: unknown[]) => {
  const content = contentOf(call);
  return typeof content === 'string' ? content : content.map((block) => block.text).join('\n');
};

describe('runAllocationAdvice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    // The run mutates ONE document object as it goes: the mock keeps a copy of what it was handed.
    setMock.mockImplementation(async (document: unknown) => { firstWrite = structuredClone(document); });
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
    assetsMock.mockResolvedValue([]);
  });

  it('runs the stages in order (the supervisor and the operating plan the last), on their models, efforts and formats, with web search only for the two searches, and persists each', async () => {
    const reviewed = { ...PROPOSAL, summary: 'Rivista.' };
    const calls = answerWith(...runAnswers({ review: message(reviewText(reviewed), 'end_turn', 'opus') }));
    assetsMock.mockResolvedValue([ORNITORINCO]);
    const stages: string[] = [];

    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: (stage) => stages.push(stage), now: new Date('2026-10-20T10:00:00.000Z') });

    // No point from the supervisor: neither the correction nor the second reading is asked.
    expect(stages).toEqual(['context', 'diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review', 'supervisor', 'supervisor2', 'plan']);
    expect(calls).toHaveBeenCalledTimes(9);
    const [diagnosisCall, strategyCall, explanationCall, instrumentsCall, instruments2Call, reviewCall, supervisorCall, supervisor2Call, planCall] = calls.mock.calls.map((call) => call[0] as unknown as Params);
    // The diagnosis is prose: the strategy's model and effort, its own budget, no format.
    expect(diagnosisCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(diagnosisCall.max_tokens).toBe(ALLOCATION_ADVICE_DIAGNOSIS_MAX_TOKENS);
    expect(diagnosisCall.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(diagnosisCall.output_config.format).toBeUndefined();
    expect(diagnosisCall.tools).toBeUndefined();
    // The supervisor: another model, its own effort and budget, a structured answer, no tool.
    expect(supervisorCall.model).toBe(ALLOCATION_ADVICE_SUPERVISOR_MODEL);
    expect(supervisorCall.max_tokens).toBe(ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS);
    expect(supervisorCall.output_config.effort).toBe(ALLOCATION_ADVICE_SUPERVISOR_EFFORT);
    expect(Object.keys(supervisorCall.output_config.format?.schema.properties as object)).toEqual(['summary', 'findings']);
    expect(supervisorCall.tools).toBeUndefined();
    expect(supervisorCall.thinking).toEqual({ type: 'adaptive' });
    // Its second half: the same request, on its own half (2026-12-22).
    for (const key of ['model', 'max_tokens', 'output_config', 'thinking', 'tools']) expect(supervisor2Call[key], key).toEqual(supervisorCall[key]);
    expect(supervisorCall.system).toContain('# La tua metà: i conti e i fatti');
    expect(supervisor2Call.system).toContain('# La tua metà: gli obiettivi e le scelte');
    for (const search of [instrumentsCall, instruments2Call]) {
      expect(search.model).toBe(ALLOCATION_ADVICE_INSTRUMENTS_MODEL);
      expect(search.tools).toEqual([{ type: 'web_search_20260209', name: 'web_search', max_uses: ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES }]);
      expect(search.output_config.format).toBeUndefined();
    }
    expect(ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES).toBe(30);
    expect(planCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(planCall.max_tokens).toBe(ALLOCATION_ADVICE_PLAN_MAX_TOKENS);
    expect(planCall.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(planCall.tools).toBeUndefined();
    expect(Object.keys(planCall.output_config.format?.schema.properties as object)).toEqual(['summary', 'monthlyInflowEur', 'months', 'rows', 'reviewMonth', 'reviewReason', 'departures']);
    expect(strategyCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(strategyCall.max_tokens).toBe(ALLOCATION_ADVICE_MAX_TOKENS);
    expect(strategyCall.tools).toBeUndefined();
    expect(strategyCall.fallbacks).toBe('default');
    expect(strategyCall.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    // The strategy's numbers and the review answer as a structured output; the search cannot (citations).
    expect(strategyCall.output_config.format?.type).toBe('json_schema');
    expect(Object.keys(strategyCall.output_config.format?.schema.properties as object)).toEqual(['proposal']);
    // The strategy's text: the same model and effort, in prose.
    expect(explanationCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(explanationCall.max_tokens).toBe(ALLOCATION_ADVICE_MAX_TOKENS);
    expect(explanationCall.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(explanationCall.output_config.format).toBeUndefined();
    expect(explanationCall.tools).toBeUndefined();
    expect(Object.keys(reviewCall.output_config.format?.schema.properties as object)).toEqual(['markdown', 'proposal']);
    expect(instrumentsCall.model).toBe(ALLOCATION_ADVICE_INSTRUMENTS_MODEL);
    expect((instrumentsCall.tools as { type: string }[])[0].type).toBe('web_search_20260209');
    expect(instrumentsCall.output_config.effort).toBe(ALLOCATION_ADVICE_INSTRUMENTS_EFFORT);
    expect(instrumentsCall.output_config.format).toBeUndefined();
    expect(reviewCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(reviewCall.tools).toBeUndefined();
    expect(reviewCall.output_config.format?.type).toBe('json_schema');

    expect(document.status).toBe('ready');
    expect(document.diagnosis).toMatchObject({ markdown: diagnosisText, model: 'opus' });
    expect(document.strategy?.proposal?.summary).toBe('Strategia.');
    expect(document.strategy?.markdown).toBe('# La situazione\nTesto strategia.');
    expect(document.strategy?.model).toBe('opus');
    expect(document.strategy?.textPending).toBeUndefined();
    expect(document.instruments?.webSearchUsed).toBe(true);
    // The two halves are one result: both texts, both sleeves, the mark of the first half gone.
    expect(document.instruments?.markdown).toBe('- All World: trovato.\n\n- Obbligazioni: trovato.');
    expect(document.instruments?.candidates?.sleeves.map((sleeve) => sleeve.candidates[0].name)).toEqual(['ETF Mondo', 'ETF Bond']);
    expect(document.instruments?.halvesDone).toBeUndefined();
    expect(document.report?.proposal?.summary).toBe('Rivista.');
    expect(document.report?.markdown).toBe('# In una frase\nReport.');
    expect(document.supervisor).toMatchObject({ status: 'ready', summary: 'Il report regge.', findings: [], model: 'fable', canCorrect: true, correction: null, recheck: null, reportFinishedAt: document.report?.finishedAt });

    // The two halves of the strategy: the same system, the same context as ONE cached block, each contract after it.
    const [diagnosisBlocks, strategyBlocks] = [contentOf(calls.mock.calls[AT.diagnosis]), contentOf(calls.mock.calls[AT.strategy])] as TextBlock[][];
    expect(diagnosisBlocks).toHaveLength(2);
    // No cache breakpoint: the proposal's structured format changes the prefix, so the second half could never
    // read what the first wrote (owner, 2026-12-08: no cache, the context read twice at full price).
    expect(diagnosisBlocks[0]).toEqual({ type: 'text', text: contextStore.text });
    expect(strategyBlocks[0]).toEqual(diagnosisBlocks[0]);
    expect(strategyCall.system).toBe(diagnosisCall.system);
    expect(strategyCall.thinking).toEqual(diagnosisCall.thinking);
    expect(strategyBlocks[1].text).toContain(`--- LA DIAGNOSI (scritta da te nel primo passo, su questi stessi dati) ---\n${diagnosisText}`);
    expect(strategyBlocks[1].cache_control).toBeUndefined();
    // The text reads the same context, then the diagnosis and the numbers as their block.
    const explanationBlocks = contentOf(calls.mock.calls[AT.explanation]) as TextBlock[];
    expect(explanationBlocks[0]).toEqual(diagnosisBlocks[0]);
    expect(explanationCall.system).toBe(diagnosisCall.system);
    expect(explanationBlocks[1].text).toContain(`--- LA DIAGNOSI (scritta da te nel primo passo, su questi stessi dati) ---\n${diagnosisText}`);
    expect(explanationBlocks[1].text).toContain(`--- LA PROPOSTA IN NUMERI (decisa da te nel secondo passo: non si cambia) ---\n\`\`\`allocation-proposal\n${JSON.stringify(document.strategy?.proposal)}\n\`\`\``);
    // Saved once, by the diagnosis; read back by the numbers, the text and the supervisor, never built again.
    expect(saveContextMock).toHaveBeenCalledTimes(1);
    expect(saveContextMock).toHaveBeenCalledWith('u1', expect.stringContaining('--- RISPOSTE DEL PERCORSO ---'), document.createdAt);
    expect(readContextMock).toHaveBeenCalledTimes(4);
    // Every other call's user turn is one string.
    for (const row of ['instruments', 'instruments2', 'review', 'supervisor', 'supervisor2', 'plan'] as const) expect(typeof contentOf(calls.mock.calls[AT[row]]), row).toBe('string');

    // Persisted whole at the start, then stage by stage.
    expect(setMock).toHaveBeenCalledTimes(1);
    expect(firstWrite).toMatchObject({ userId: 'u1', status: 'running', stage: 'context' });
    const patches = patchMock.mock.calls.map((call) => call[1] as Record<string, unknown>);
    // The tail's patches are its own status alone, sent without moving `updatedAt` (2026-11-19, 2026-12-08).
    expect(patches.map((patch) => Object.keys(patch).join('+'))).toEqual([
      'stage+status+error', 'diagnosis',
      'stage+status+error', 'strategy',
      'stage+status+error', 'strategy',
      'stage+status+error', 'instruments',
      'stage+status+error', 'instruments',
      'stage+status+error', 'report+status',
      'supervisor', 'supervisor',
      'supervisor', 'supervisor',
      'operatingPlan', 'operatingPlan',
    ]);
    expect(patches.filter((patch) => 'stage' in patch).map((patch) => patch.stage)).toEqual(['diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review']);
    // The numbers are saved marked «text to come», with no text; the text's request writes it and the mark goes.
    expect(patches[3].strategy).toMatchObject({ markdown: '', textPending: true });
    expect(patches[5].strategy).toMatchObject({ markdown: explanationText });
    expect(patches[5].strategy).not.toHaveProperty('textPending');
    expect(patches[7].instruments).toMatchObject({ halvesDone: 1 });
    expect(patches[9].instruments).not.toHaveProperty('halvesDone');
    expect(patches[11]).toMatchObject({ status: 'ready' });
    expect(patches[12].supervisor).toMatchObject({ status: 'running', findings: [], error: null });
    expect(patches[14].supervisor).toMatchObject({ status: 'ready', summary: 'I conti tornano.', second: { status: 'running' } });
    expect(patches[15].supervisor).toMatchObject({ status: 'ready', summary: 'Il report regge.', second: { status: 'ready', model: 'fable' } });
    expect(patches[16].operatingPlan).toMatchObject({ status: 'running', plan: null, error: null, reportFinishedAt: document.report?.finishedAt });
    expect(patches[17].operatingPlan).toMatchObject({ status: 'ready', model: 'opus', plan: { months: 12, monthlyInflowEur: 500, usable: true, rows: [expect.objectContaining({ ref: 'S1', targetPercentage: 100 })] } });
    // Every write names the path it belongs to (2026-12-08); the head's stamp `updatedAt`, the tail's keep it.
    for (const call of patchMock.mock.calls.slice(0, 12)) expect(call[2]).toEqual({ pathCreatedAt: NOW });
    for (const call of patchMock.mock.calls.slice(12)) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    expect(document.status).toBe('ready');
    expect(document.operatingPlan?.status).toBe('ready');
  });

  // Mutation: the plan's failure let through runAllocationAdvice.
  it('a plan that fails leaves the run finished on its report', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerWith(...runAnswers({ plan: message('Non è un piano.') }));
    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() });
    expect(document.status).toBe('ready');
    expect(document.report?.markdown).toBe('# In una frase\nReport.');
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ operatingPlan: { status: 'failed' } });
  });

  // The supervisor never fails the run (owner, 2026-12-08). Mutation: its failure let through runAllocationAdvice,
  // or written on the document's status.
  it('a supervisor that fails leaves the run finished on its report, and the plan is still written', async () => {
    // A first half that failed asks no second one.
    const calls = answerWith(...runAnswers({ supervisor: message('Non è una lettura.') }).filter((_, index) => index !== AT.supervisor2));
    const stages: string[] = [];
    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: (stage) => stages.push(stage) });
    expect(calls).toHaveBeenCalledTimes(8);
    expect(stages.slice(-2)).toEqual(['supervisor', 'plan']);
    expect(document.status).toBe('ready');
    expect(document.error).toBeNull();
    expect(document.stage).toBe('review');
    expect(document.supervisor).toMatchObject({ status: 'failed', error: expect.stringContaining('Il supervisore non ha scritto una lettura leggibile'), findings: [] });
    expect(document.operatingPlan?.status).toBe('ready');
    for (const call of patchMock.mock.calls) expect(call[1]).not.toMatchObject({ status: 'failed' });
  });

  // Owner, 2026-12-08: a point that is not «lieve» sends the report back ONCE, then a second reading says what
  // was fixed; the plan is written on the corrected report. Mutation: the tail stopping at the supervisor.
  it('a point that is not «lieve» asks the correction — its two halves — and the second reading, once each, before the plan', async () => {
    const corrected = { ...PROPOSAL, summary: 'Corretta.' };
    const findings = [point('lieve', 'Una formula ambigua.'), point('grave', 'Le due rate convivono.')];
    const recheck = { outcomes: [{ id: 'P2', outcome: 'fixed', note: 'Ora le somma fino alla vendita.' }], newFindings: [point('medio', 'La correzione ha tolto la riserva.')] };
    // Each half finds one: the points are numbered through, the second's summary is the reading's.
    const answers = runAnswers({ supervisor: message(supervisorText(findings.slice(0, 1), 'I conti tornano.'), 'end_turn', 'fable'), supervisor2: message(supervisorText(findings.slice(1), 'Un conto non torna.'), 'end_turn', 'fable') });
    const calls = answerWith(...answers.slice(0, 8), message('P2: regge. Le due rate si sommano fino alla vendita.', 'end_turn', 'opus'), message(reviewText(corrected), 'end_turn', 'opus'), message(JSON.stringify(recheck), 'end_turn', 'fable'), answers[8]);
    const stages: string[] = [];
    // The correction reads the document again before it writes: the one this run set, as it stands.
    getMock.mockImplementation(async () => setMock.mock.calls.at(-1)?.[0] ?? null);

    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: (stage) => stages.push(stage), now: NOW });

    expect(stages).toEqual(['context', 'diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review', 'supervisor', 'supervisor2', 'remedies', 'correction', 'recheck', 'plan']);
    expect(calls).toHaveBeenCalledTimes(12);
    // The second half reads the first's points, not to say them again.
    expect(userTurn(calls.mock.calls[7])).toContain('--- PUNTI GIÀ SEGNALATI (dalla prima richiesta) ---\nP1 (lieve) — Una formula ambigua.');
    const [remediesCall, correctionCall, recheckCall] = [calls.mock.calls[8][0], calls.mock.calls[9][0], calls.mock.calls[10][0]] as unknown as Params[];
    // The first half answers in prose, the second with the report's object.
    expect(remediesCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(remediesCall.output_config.format).toBeUndefined();
    expect(correctionCall.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(Object.keys(correctionCall.output_config.format?.schema.properties as object)).toEqual(['markdown', 'proposal']);
    expect(recheckCall.model).toBe(ALLOCATION_ADVICE_SUPERVISOR_MODEL);
    expect(Object.keys(recheckCall.output_config.format?.schema.properties as object)).toEqual(['outcomes', 'newFindings']);
    // Only the point that is not «lieve» goes to the correction, with the context the report was born on.
    for (const turn of [userTurn(calls.mock.calls[8]), userTurn(calls.mock.calls[9])]) {
      expect(turn).toContain('--- I PUNTI DEL SUPERVISORE ---\nP2 (grave) — Le due rate convivono.');
      expect(turn).not.toContain('Una formula ambigua.');
      expect(turn.startsWith(`--- I DATI SU CUI È NATO IL REPORT ---\n${contextStore.text}`)).toBe(true);
    }
    // The rewrite reads what the first half decided.
    expect(userTurn(calls.mock.calls[9])).toContain('--- LE CORREZIONI DECISE (scritte da te nel passo precedente, su questi stessi dati) ---\nP2: regge. Le due rate si sommano fino alla vendita.');
    expect(userTurn(calls.mock.calls[10])).toContain('--- PUNTI MANDATI IN CORREZIONE (dalla tua prima lettura) ---\nP2 (grave) — Le due rate convivono.');

    expect(document.status).toBe('ready');
    expect(document.report?.proposal?.summary).toBe('Corretta.');
    expect(document.revisions).toEqual([{ request: 'Correzione chiesta dal supervisore: Le due rate convivono.', at: expect.any(Date), by: 'supervisor' }]);
    expect(document.supervisor).toMatchObject({ status: 'ready', summary: 'Un conto non torna.', remedies: { status: 'ready', model: 'opus' }, correction: { status: 'ready', model: 'opus' }, recheck: { status: 'ready', model: 'fable' }, reportFinishedAt: document.report?.finishedAt });
    expect(document.supervisor?.findings).toEqual([
      { id: 'P1', ...point('lieve', 'Una formula ambigua.') },
      { id: 'P2', ...point('grave', 'Le due rate convivono.'), outcome: 'fixed', outcomeNote: 'Ora le somma fino alla vendita.' },
      { id: 'P3', ...point('medio', 'La correzione ha tolto la riserva.'), pass: 2 },
    ]);
    // The new point of the second reading is flagged, never corrected: nothing more is due.
    expect(correctionDue(document)).toBe(false);
    expect(nextTailStage(document, [], { supervise: false, now: Date.now() })).toBeNull();
    // The plan is the corrected report's.
    expect(document.operatingPlan).toMatchObject({ status: 'ready', reportFinishedAt: document.report?.finishedAt });
    for (const call of patchMock.mock.calls) expect(call[1]).not.toMatchObject({ status: 'failed' });
  });

  it("keeps the strategy's proposal when the review's breaks a sum, and its markdown", async () => {
    const broken = { ...PROPOSAL, summary: 'Rotta.', classes: [{ ...PROPOSAL.classes[0], targetPercentage: 50 }, PROPOSAL.classes[1]] };
    answerWith(...runAnswers({ review: message(reviewText(broken)) }));
    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() });
    expect(document.report?.proposal?.summary).toBe('Strategia.');
    expect(document.report?.markdown).toBe('# In una frase\nReport.');
  });

  it('fails the run when the strategy answers no readable proposal, and persists the failure', async () => {
    answerWith(message(diagnosisText), message('Solo testo.'));
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'strategy', retryable: true });
    const last = patchMock.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(last).toMatchObject({ status: 'failed', stage: 'strategy' });
    expect(String(last.error)).toMatch(/proposta leggibile/);
  });

  it('fails the strategy on a proposal whose classes do not sum to 100 (a bound the API does not enforce)', async () => {
    answerWith(message(diagnosisText), message(strategyText({ ...PROPOSAL, classes: [PROPOSAL.classes[0]] })));
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'strategy', retryable: true, message: expect.stringMatching(/proposta leggibile/) });
  });

  it('fails the diagnosis that wrote nothing, retryable, on its own stage', async () => {
    answerWith(message(''));
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'diagnosis', retryable: true, message: expect.stringMatching(/non ha scritto la diagnosi/) });
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed', stage: 'diagnosis' });
  });

  it("says a max_tokens cut and a refusal in the product's words", async () => {
    answerWith(message(strategyText(PROPOSAL), 'max_tokens'));
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toSatisfy(
      (error: unknown) => error instanceof AllocationAdviceStageError && /limite di lunghezza/.test(error.message) && error.retryable
    );
    vi.restoreAllMocks();
    answerWith(message('', 'refusal'));
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toSatisfy(
      (error: unknown) => error instanceof AllocationAdviceStageError && /rifiutato/.test(error.message) && !error.retryable
    );
  });

  it("maps an overload to a retryable failure in the product's words", async () => {
    const envelope = { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } };
    const overloaded = Anthropic.APIError.generate(529, envelope, 'Overloaded', new Headers());
    vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream').mockReturnValueOnce({ finalMessage: () => Promise.reject(overloaded) } as never);
    await expect(runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'diagnosis', retryable: true, message: expect.stringMatching(/sovraccarichi/) });
  });

  it('names the model the final message names, after a mid-stream fallback (2026-10-23)', async () => {
    const fallback = { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-5-5' } };
    answerWith(message(diagnosisText, 'end_turn', 'claude-opus-5-5', false, [fallback]));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn() });
    expect(document.diagnosis?.model).toBe('claude-opus-5-5');
  });

  // The measures of a path are read from here (2026-12-08): counts only, summed over a resumed turn.
  it("keeps each stage's usage on its object and logs the counts, never a figure of the user's", async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const usage = { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 800, cache_creation_input_tokens: 50, server_tool_use: { web_search_requests: 3 } };
    answerWith({ ...message('- All World: ', 'pause_turn', 'sonnet', true), usage }, { ...message('trovato.', 'end_turn', 'sonnet'), usage });
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn() });
    // `textChars`: the text of both turns, against the tokens — how much of a request went in reasoning.
    expect(document.instruments?.usage).toEqual({ inputTokens: 2000, outputTokens: 400, cacheReadTokens: 1600, cacheWriteTokens: 100, webSearches: 6, seconds: expect.any(Number), textChars: '- All World: trovato.'.length });
    expect(info).toHaveBeenCalledWith('[consulente] usage', { stage: 'instruments', model: 'sonnet', stop: 'end_turn', ...document.instruments?.usage });
  });
});

// ── One request per stage (Vercel Hobby's 300 s ceiling, 2026-10-20) ─────────────────────
describe('runAllocationAdviceStage', () => {
  beforeEach(() => {
    assetsMock.mockResolvedValue([]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockResolvedValue(undefined);
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
  });

  it('the diagnosis creates the document and stops there; the strategy and the instruments continue the persisted one from the store', async () => {
    const calls = answerWith(message(diagnosisText, 'end_turn', 'opus'), message(strategyText(PROPOSAL), 'end_turn', 'opus'), message(instrumentsText, 'end_turn', 'sonnet', true));
    const stages: string[] = [];

    const first = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['context', 'diagnosis']);
    expect(first.status).toBe('running');
    expect(first.diagnosis?.markdown).toBe(diagnosisText);
    expect(first.strategy).toBeNull();
    expect(first.instruments).toBeNull();
    expect(calls).toHaveBeenCalledTimes(1);

    getMock.mockResolvedValue(first);
    const proposed = await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['context', 'diagnosis', 'strategy']);
    expect(proposed.strategy?.proposal?.summary).toBe('Strategia.');
    expect(proposed.diagnosis?.markdown).toBe(diagnosisText);
    // The proposal reads the saved context: the portfolio and the cashflow are read once per path.
    expect(cashflowMock).toHaveBeenCalledTimes(1);

    getMock.mockResolvedValue(afterStrategy());
    const second = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', onStage: (stage) => stages.push(stage) });
    expect(stages).toEqual(['context', 'diagnosis', 'strategy', 'instruments']);
    expect(getMock).toHaveBeenCalledWith('u1');
    expect(setMock).toHaveBeenCalledTimes(1);
    expect(second.instruments?.candidates?.sleeves[0].candidates[0].name).toBe('ETF Mondo');
    // The stage is written before the model is called, with the run back to running.
    const entered = patchMock.mock.calls.map((call) => call[1] as Record<string, unknown>).find((patch) => patch.stage === 'instruments');
    expect(entered).toMatchObject({ stage: 'instruments', status: 'running', error: null });
  });

  it('the instruments resume a paused turn: the paused answer goes back as the assistant message, the texts are joined (2026-10-23)', async () => {
    const paused = message('- All World: ', 'pause_turn', 'sonnet', true);
    const calls = answerWith(paused, message('trovato.\n\n' + instrumentsText.split('\n\n')[1], 'end_turn', 'sonnet'));

    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn() });

    expect(calls).toHaveBeenCalledTimes(2);
    const [first, second] = calls.mock.calls.map((call) => (call[0] as unknown as { messages: { role: string; content: unknown }[] }).messages);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(2);
    expect(second[1]).toEqual({ role: 'assistant', content: paused.content });
    expect(document.instruments?.markdown).toBe('- All World: trovato.');
    expect(document.instruments?.webSearchUsed).toBe(true);
    expect(document.instruments?.candidates?.sleeves[0].candidates[0].name).toBe('ETF Mondo');
  });

  it(`fails a stage still paused after ${ALLOCATION_ADVICE_MAX_CONTINUATIONS} resumptions, retryable`, async () => {
    const calls = answerWith(...Array.from({ length: ALLOCATION_ADVICE_MAX_CONTINUATIONS + 1 }, () => message('ancora…', 'pause_turn', 'sonnet', true)));
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn() })).rejects.toMatchObject({
      stage: 'instruments',
      retryable: true,
      message: expect.stringMatching(/interrotta/),
    });
    expect(calls).toHaveBeenCalledTimes(ALLOCATION_ADVICE_MAX_CONTINUATIONS + 1);
  });

  it('the review reads the strategy and the instruments with their blocks put back, and closes the run', async () => {
    const calls = answerWith(message(reviewText({ ...PROPOSAL, summary: 'Rivista.' })));
    const document = afterStrategy();
    document.instruments = { markdown: '- All World: trovato.', candidates: { sleeves: [{ assetClass: 'equity', subTarget: 'All World', candidates: [{ name: 'ETF Mondo', exchange: 'Borsa Italiana', note: 'ok' }] }] } as never, model: 'sonnet', webSearchUsed: true, finishedAt: NOW };

    const closed = await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document, onStage: vi.fn() });

    expect(closed.status).toBe('ready');
    expect(closed.report?.proposal?.summary).toBe('Rivista.');
    const userContent = String((calls.mock.calls[0][0] as unknown as { messages: { content: string }[] }).messages[0].content);
    expect(userContent).toContain('```allocation-proposal');
    expect(userContent).toContain('"summary":"Strategia."');
    expect(userContent).toContain('```instrument-candidates');
    // The first agent's text is both halves: the diagnosis, then the proposal's prose with its block.
    expect(userContent).toContain(`--- STRATEGIA PROPOSTA (primo agente) ---\n${diagnosisText}\n\n# La situazione\nTesto strategia.`);
    expect(getMock).not.toHaveBeenCalled();
  });

  it('the diagnosis reads the plan in force from the last document before replacing it (2026-10-20)', async () => {
    const calls = answerWith(message(diagnosisText, 'end_turn', 'opus'));
    const last = afterStrategy();
    last.status = 'applied';
    last.report = { markdown: '# Report\nIl piano di prima.', proposal: PROPOSAL as never, model: 'opus', finishedAt: NOW };
    last.applied = { at: NOW, targetsWritten: true, rolesChanged: 0, goalsWritten: 0 };
    last.revisions = [{ request: 'meno cripto', at: NOW }];
    getMock.mockResolvedValue(last);

    const next = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });

    expect(getMock).toHaveBeenCalledWith('u1');
    const userContent = userTurn(calls.mock.calls[0]);
    expect(userContent).toContain('--- IL PIANO IN VIGORE E IL PERCHÉ (il report del percorso precedente, del 2026-10-20; applicato alle impostazioni il 2026-10-20; da rivedere entro il 2028-10-20) ---\n# Report\nIl piano di prima.');
    expect(userContent).toContain('1. meno cripto');
    // The new document starts clean: the old report is the prompt's, not the document's.
    expect(next.report).toBeNull();
    expect(next.revisions).toBeUndefined();
  });

  it('revise: the review again on a finished report, the request kept on the document (2026-10-20)', async () => {
    const calls = answerWith(message(reviewText({ ...PROPOSAL, summary: 'Rivista su richiesta.' })));
    const document = afterStrategy();
    document.instruments = { markdown: '- trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW };
    document.report = { markdown: '# Report\nPrima versione.', proposal: PROPOSAL as never, model: 'opus', finishedAt: NOW };
    document.status = 'applied';
    document.revisions = [{ request: 'meno cripto', at: NOW }];

    const revised = await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document, request: 'solo bond singoli', onStage: vi.fn() });

    expect(revised.status).toBe('ready');
    expect(revised.report?.proposal?.summary).toBe('Rivista su richiesta.');
    expect(revised.report?.markdown).toBe('# In una frase\nReport.');
    expect(revised.revisions?.map((row) => row.request)).toEqual(['meno cripto', 'solo bond singoli']);
    const params = calls.mock.calls[0][0] as unknown as Params & { messages: { content: string }[] };
    expect(params.output_config.format?.type).toBe('json_schema');
    const userContent = String(params.messages[0].content);
    expect(userContent).toContain('Prima versione.');
    expect(userContent).toContain('1. meno cripto\n2. solo bond singoli');
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'ready', revisions: [expect.objectContaining({ request: 'meno cripto' }), expect.objectContaining({ request: 'solo bond singoli' })] });
    // A new report: the plan of the old one goes (2026-11-19). Mutation: omit it.
    expect(patchMock.mock.calls.at(-1)?.[1]).toHaveProperty('operatingPlan', null);
    expect(revised.operatingPlan).toBeNull();
    // And the supervisor's reading, which judged the old report (2026-12-08). Mutation: omit it.
    expect(patchMock.mock.calls.at(-1)?.[1]).toHaveProperty('supervisor', null);
    expect(revised.supervisor).toBeNull();
    // The user's own request carries no author: `by` is the supervisor's mark alone.
    expect(revised.revisions?.at(-1)).not.toHaveProperty('by');
  });

  it('revise refuses a document with no report, and an empty request, without calling a model', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: afterStrategy(), request: 'x', onStage: vi.fn() })).rejects.toMatchObject({ stage: 'review', retryable: false, message: expect.stringMatching(/report finito/) });
    const withReport = { ...afterStrategy(), instruments: { markdown: '', candidates: null, model: 's', webSearchUsed: false, finishedAt: NOW }, report: { markdown: 'r', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW } };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: withReport, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'review', retryable: false });
    expect(calls).not.toHaveBeenCalled();
  });

  it("refuses to continue what is not there, in the product's words, without calling a model", async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    getMock.mockResolvedValue(null);
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', onStage: vi.fn() })).rejects.toMatchObject({ stage: 'instruments', retryable: false, message: expect.stringMatching(/Non trovo il percorso/) });

    const noStrategy = { ...afterStrategy(), strategy: null };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: noStrategy, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'instruments', retryable: false });
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed', stage: 'instruments' });

    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', onStage: vi.fn() })).rejects.toMatchObject({ stage: 'strategy', retryable: false });
    // The first stage without the answers; the proposal without the diagnosis it starts from.
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', onStage: vi.fn() })).rejects.toMatchObject({ stage: 'diagnosis', retryable: false, message: expect.stringMatching(/Mancano le risposte/) });
    const noDiagnosis = { ...afterStrategy(), diagnosis: undefined, strategy: null };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document: noDiagnosis, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'strategy', retryable: false, message: expect.stringMatching(/Manca la diagnosi/) });
    expect(calls).not.toHaveBeenCalled();
  });

  // ── The strategy in three requests (2026-12-08): the diagnosis, the numbers, the text — one context, saved once ──

  // The proposal alone still ran past 300 s on a real path: the numbers are one request, their text the next.
  // Mutation: the text written over the numbers, or the mark left on the whole strategy.
  it('the numbers are saved without a text and marked; the text\'s request writes it on the same context, and asked again it calls no model', async () => {
    const calls = answerWith(message(diagnosisText), message(strategyText(PROPOSAL), 'end_turn', 'opus'), message(`${explanationText}\n\n\`\`\`allocation-proposal\n{}\n\`\`\``, 'end_turn', 'opus-b'));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW });
    expect(document.strategy).toMatchObject({ markdown: '', textPending: true, model: 'opus' });
    expect(document.strategy?.proposal?.summary).toBe('Strategia.');

    const stages: string[] = [];
    await runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document, onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['explanation']);
    // A block the text carried against its contract is not the text.
    expect(document.strategy?.markdown).toBe(explanationText);
    expect(document.strategy?.textPending).toBeUndefined();
    expect(document.strategy?.proposal?.summary).toBe('Strategia.');
    expect(document.strategy?.model).toBe('opus');
    expect(patchMock.mock.calls.at(-1)?.[1]).toEqual({ strategy: document.strategy });
    expect(calls).toHaveBeenCalledTimes(3);
    expect((contentOf(calls.mock.calls[2]) as TextBlock[])[0]).toEqual((contentOf(calls.mock.calls[0]) as TextBlock[])[0]);

    await runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document, onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['explanation', 'explanation']);
    expect(calls).toHaveBeenCalledTimes(3);
    expect(document.strategy?.markdown).toBe(explanationText);
  });

  // Mutation: an empty text accepted (the review would read numbers with no reasons), or its failure costing the numbers.
  it('a text that wrote nothing fails its own stage and keeps the numbers; the search and the review wait for it', async () => {
    const pending = (): AllocationAdviceDocument => ({ ...afterStrategy(), strategy: { markdown: '', proposal: PROPOSAL as never, model: 'opus', finishedAt: NOW, textPending: true } });
    const calls = answerWith(message(''), message(explanationText));
    const document = pending();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'explanation', retryable: true, message: expect.stringMatching(/non ha scritto il testo della proposta/) });
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed', stage: 'explanation' });
    expect(document.strategy).toMatchObject({ textPending: true, proposal: { summary: 'Strategia.' } });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document, onStage: vi.fn(), now: NOW });
    expect(document.strategy?.markdown).toBe(explanationText);
    expect(calls).toHaveBeenCalledTimes(2);

    for (const stage of ['instruments', 'review'] as const) {
      const waiting = { ...pending(), instruments: stage === 'review' ? { markdown: 'I', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW } : null };
      await expect(runAllocationAdviceStage({ userId: 'u1', stage, document: waiting, onStage: vi.fn(), now: NOW }), stage).rejects.toMatchObject({ stage, retryable: false, message: expect.stringMatching(/Manca il testo della proposta/) });
    }
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document: { ...afterStrategy(), strategy: null }, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'explanation', retryable: false, message: expect.stringMatching(/Manca la proposta/) });
    expect(calls).toHaveBeenCalledTimes(2);
  });

  // ── One context, saved once ──

  // Mutation: «Riprova» sent back to the diagnosis, or the context built again for the proposal.
  it('«Riprova» from the proposal: a failed proposal keeps the diagnosis, and the retry asks the proposal alone on the same context', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const calls = answerWith(message(diagnosisText), message('Solo testo.'), message(strategyText(PROPOSAL)));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'strategy', retryable: true });
    expect(document.status).toBe('failed');
    expect(document.stage).toBe('strategy');
    expect(document.diagnosis?.markdown).toBe(diagnosisText);

    const retried = await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW });
    expect(retried.status).toBe('running');
    expect(retried.error).toBeNull();
    expect(retried.strategy?.proposal?.summary).toBe('Strategia.');
    expect(calls).toHaveBeenCalledTimes(3);
    const [first, failed, again] = calls.mock.calls.map((call) => contentOf(call) as TextBlock[]);
    expect(failed[0]).toEqual(first[0]);
    expect(again).toEqual(failed);
    expect(cashflowMock).toHaveBeenCalledTimes(1);
    expect(saveContextMock).toHaveBeenCalledTimes(1);
  });

  // A path begun before 2026-12-08, or a save that failed: the stage goes on, on today's data. Mutation: the fallback removed.
  it('a context that is not there is built again with the interview and the archive, and a save or a read that fails never fails the stage', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    saveContextMock.mockRejectedValue(new Error('firestore down'));
    const calls = answerWith(message(diagnosisText), message(strategyText(PROPOSAL)), message(strategyText(PROPOSAL)));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, interview: ONE_ROUND, onStage: vi.fn(), now: NOW });
    expect(document.diagnosis?.markdown).toBe(diagnosisText);
    expect(errorSpy).toHaveBeenCalledWith('[consulente] context not saved', expect.any(Error));

    historyMock.mockClear();
    await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW });
    expect(cashflowMock).toHaveBeenCalledTimes(2);
    expect(historyMock).toHaveBeenCalledWith('u1', 6);
    const rebuilt = (contentOf(calls.mock.calls[1]) as TextBlock[])[0].text;
    expect(rebuilt).toContain('--- RISPOSTE DEL PERCORSO ---');
    expect(rebuilt).toContain('--- IL COLLOQUIO (1 tornata) ---');
    // Same data, same bytes: the rebuilt context is the one the diagnosis read.
    expect(rebuilt).toBe((contentOf(calls.mock.calls[0]) as TextBlock[])[0].text);

    readContextMock.mockRejectedValue(new Error('firestore down'));
    // The numbers asked again after a failure: a request on numbers that landed would call no model and read
    // no context, and one on a stage still `running` would be refused as busy.
    document.strategy = null;
    document.status = 'failed';
    const again = await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW });
    expect(again.strategy?.proposal?.summary).toBe('Strategia.');
    expect(errorSpy).toHaveBeenCalledWith('[consulente] context not read', expect.any(Error));
  });

  // One context document per account: a save that failed leaves the one of the path BEFORE in its place.
  // Mutation: the saved text returned whatever path it belongs to — a proposal on last year's goals.
  it('the context another path left is never read: this path builds its own again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    saveContextMock.mockRejectedValue(new Error('firestore down'));
    contextStore.text = 'IL CONTESTO DEL PERCORSO DI PRIMA';
    contextStore.path = new Date('2025-12-01T09:00:00.000Z');
    const calls = answerWith(message(diagnosisText), message(strategyText(PROPOSAL)));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document, onStage: vi.fn(), now: NOW });
    const read = (contentOf(calls.mock.calls[1]) as TextBlock[])[0].text;
    expect(read).not.toContain('IL CONTESTO DEL PERCORSO DI PRIMA');
    expect(read).toBe((contentOf(calls.mock.calls[0]) as TextBlock[])[0].text);
  });

  // ── The search in two requests (owner, 2026-12-08: thirty searches each) ──

  // Mutation: the second half overwriting the first, or the mark left on the merged result.
  it('the first half is saved with its mark, the second merges into it; a review on a search stopped half-way is refused', async () => {
    const calls = answerWith(message(instrumentsText, 'end_turn', 'sonnet', true), message(instruments2Text, 'end_turn', 'sonnet-b'));
    const stages: string[] = [];
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: (stage) => stages.push(stage) });
    expect(document.instruments).toMatchObject({ markdown: '- All World: trovato.', halvesDone: 1, webSearchUsed: true });
    expect(userTurn(calls.mock.calls[0])).toContain('--- SOTTO-TARGET DA COPRIRE (parte 1 di 2:');
    expect(userTurn(calls.mock.calls[0])).toContain('equity (Azioni): nessun sotto-target');
    expect(userTurn(calls.mock.calls[0])).not.toContain('bonds (Obbligazioni): nessun sotto-target');

    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: structuredClone(document), onStage: vi.fn() })).rejects.toMatchObject({ stage: 'review', retryable: false, message: expect.stringMatching(/Mancano strategia o strumenti/) });
    expect(calls).toHaveBeenCalledTimes(1);

    patchMock.mockClear();
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: (stage) => stages.push(stage) });
    expect(stages).toEqual(['instruments', 'instruments2']);
    expect(userTurn(calls.mock.calls[1])).toContain('--- SOTTO-TARGET DA COPRIRE (parte 2 di 2:');
    expect(userTurn(calls.mock.calls[1])).toContain('bonds (Obbligazioni): nessun sotto-target');
    expect(document.instruments?.markdown).toBe('- All World: trovato.\n\n- Obbligazioni: trovato.');
    expect(document.instruments?.candidates?.sleeves.map((sleeve) => sleeve.subTarget)).toEqual(['All World', 'Obbligazioni']);
    expect(document.instruments?.halvesDone).toBeUndefined();
    // Either half searched the web: the result did.
    expect(document.instruments?.webSearchUsed).toBe(true);
    expect(patchMock.mock.calls.map((call) => Object.keys(call[1] as object).join('+'))).toEqual(['stage+status+error', 'instruments']);
    expect(patchMock.mock.calls[0][1]).toMatchObject({ stage: 'instruments2', status: 'running' });
  });

  // Mutation: a second half that fails dropping the first — «Riprova» would search everything again.
  it('a second half that fails keeps the first: «Riprova» asks the second alone', async () => {
    const calls = answerWith(message(instrumentsText, 'end_turn', 'sonnet', true), message('ancora…', 'max_tokens'), message(instruments2Text));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn() });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: vi.fn() })).rejects.toMatchObject({ stage: 'instruments2', retryable: true });
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed', stage: 'instruments2' });
    expect(document.instruments).toMatchObject({ markdown: '- All World: trovato.', halvesDone: 1 });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: vi.fn() });
    expect(calls).toHaveBeenCalledTimes(3);
    expect(document.instruments?.halvesDone).toBeUndefined();
    expect(document.instruments?.candidates?.sleeves).toHaveLength(2);
  });

  it('a proposal with one sleeve is searched once: the second request calls no model and writes nothing', async () => {
    const oneSleeve = { ...afterStrategy(), strategy: { ...afterStrategy().strategy!, proposal: { ...PROPOSAL, classes: [{ ...PROPOSAL.classes[0], targetPercentage: 100 }] } as never } };
    const calls = answerWith(message(instrumentsText, 'end_turn', 'sonnet', true));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: oneSleeve, onStage: vi.fn() });
    expect(document.instruments?.halvesDone).toBeUndefined();
    patchMock.mockClear();
    const stages: string[] = [];
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: (stage) => stages.push(stage) });
    expect(calls).toHaveBeenCalledTimes(1);
    // The reader sees the row go by; the document, whole since the first request, is not touched.
    expect(stages).toEqual(['instruments2']);
    expect(patchMock).not.toHaveBeenCalled();
    // And the review accepts it.
    answerWith(message(reviewText(PROPOSAL)));
    expect((await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document, onStage: vi.fn() })).status).toBe('ready');
  });

  it('the second half with no first half is refused without a model call', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document: afterStrategy(), onStage: vi.fn() })).rejects.toMatchObject({ stage: 'instruments2', retryable: false, message: expect.stringMatching(/prima metà/) });
    expect(calls).not.toHaveBeenCalled();
  });
  // ── The CASHFLOW 12 MESI block (2026-11): read once per strategy, never by the later stages ──

  it('a whole run reads the cashflow block for the diagnosis and the plan only, with the owner and the run clock', async () => {
    const calls = answerWith(...runAnswers());
    await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    // Twice: the path's context, built by the diagnosis and read back by the proposal and the supervisor, and the operating plan.
    expect(cashflowMock).toHaveBeenCalledTimes(2);
    for (const call of cashflowMock.mock.calls) expect(call).toEqual(['u1', NOW]);
    const turns = calls.mock.calls.map(userTurn);
    for (const row of ['diagnosis', 'strategy', 'supervisor'] as const) {
      expect(turns[AT[row]], row).toContain('--- CASHFLOW 12 MESI (');
      expect(turns[AT[row]], row).toContain('OBBLIGAZIONI, PIANO DI ACCUMULO e CASHFLOW 12 MESI sono esaustivi');
    }
    for (const row of ['instruments', 'instruments2', 'review'] as const) expect(turns[AT[row]], row).not.toContain('CASHFLOW 12 MESI');
  });

  it('the instruments, the review and a revision never read the cashflow block', async () => {
    answerWith(message(instrumentsText, 'end_turn', 'sonnet', true));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn() });
    const withInstruments = { ...afterStrategy(), instruments: { markdown: '- trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW } };
    answerWith(message(reviewText(PROPOSAL)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: structuredClone(withInstruments), onStage: vi.fn() });
    answerWith(message(reviewText(PROPOSAL)));
    const withReport = { ...structuredClone(withInstruments), report: { markdown: 'r', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW } };
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: withReport, request: 'meno cripto', onStage: vi.fn() });
    expect(cashflowMock).not.toHaveBeenCalled();
  });

  it('a failed cashflow read fails the strategy at the context, retryable, and calls no model (never a silent empty block)', async () => {
    cashflowMock.mockRejectedValue(new Error('read failed'));
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'context',
      retryable: true,
      message: 'Il percorso si è interrotto per un errore imprevisto. Riprova fra qualche istante.',
    });
    expect(calls).not.toHaveBeenCalled();
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed', stage: 'context' });
  });
  // ── The PIANO DI ACCUMULO block (owner, 2026-11-12): read by the strategy and the review, never by the instruments ──
  // Mutation that turns it red: the block skipped in `runReview`.
  it('a whole run prints the plan block to the strategy, the review and the supervisor, never to the instruments, read with the owner and the run clock', async () => {
    const calls = answerWith(...runAnswers());
    await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    const turns = calls.mock.calls.map(userTurn);
    expect(turns[AT.diagnosis]).toContain('--- PIANO DI ACCUMULO ---\nNessun piano di accumulo attivo.');
    expect(turns[AT.strategy]).toContain('--- PIANO DI ACCUMULO ---\nNessun piano di accumulo attivo.');
    expect(turns[AT.review]).toContain('--- PIANO DI ACCUMULO ---\nNessun piano di accumulo attivo.\n\nScrivi il report finale come descritto.');
    expect(turns[AT.instruments]).not.toContain('PIANO DI ACCUMULO');
    expect(turns[AT.instruments2]).not.toContain('PIANO DI ACCUMULO');
    // Five: the context, the review, the supervisor's two halves (the plan as it stands when they read), the operating plan.
    expect(planMock).toHaveBeenCalledTimes(5);
    for (const call of planMock.mock.calls) expect(call).toEqual(['u1', NOW]);
  });

  it('a plan that was not read still completes the run, and the block says so', async () => {
    planMock.mockResolvedValue({ read: false });
    const calls = answerWith(...runAnswers());
    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(document.status).toBe('ready');
    expect(userTurn(calls.mock.calls[AT.review])).toContain("Il piano di accumulo non è stato letto in questa corsa: non so se ce n'è uno.");
  });

  it('a revision and an interview round carry the block too', async () => {
    const withReport = { ...afterStrategy(), instruments: { markdown: '- trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW }, report: { markdown: 'r', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW } };
    const revise = answerWith(message(reviewText(PROPOSAL)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: withReport, request: 'meno cripto', onStage: vi.fn(), now: NOW });
    expect(userTurn(revise.mock.calls[0])).toContain("--- PIANO DI ACCUMULO ---\nNessun piano di accumulo attivo.\n\nRiscrivi il report intero");
    expect(planMock).toHaveBeenCalledWith('u1', NOW);
    vi.restoreAllMocks();
    getMock.mockResolvedValue(null);
    const round = answerWith(message(JSON.stringify({ note: 'n', satisfied: true, questions: [] })));
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW });
    expect(userTurn(round.mock.calls[0])).toContain('--- PIANO DI ACCUMULO ---');
  });

  // ── The last 30 days (2026-11-30): in the data block, between the bonds and the plan; the system untouched ──
  // Seen red with the block put in the system.
  it('the strategy and an interview round carry the 30-day block between the bonds and the plan, read up to today', async () => {
    const calls = answerWith(...runAnswers());
    await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    const strategy = userTurn(calls.mock.calls[0]);
    const daily = strategy.indexOf('--- ULTIMI 30 GIORNI');
    expect(daily).toBeGreaterThan(strategy.indexOf('--- OBBLIGAZIONI'));
    expect(daily).toBeLessThan(strategy.indexOf('--- PIANO DI ACCUMULO'));
    expect(strategy).toContain('Dal 2026-09-20 al 2026-10-19 (30 giorni registrati)');
    expect(dailyMock).toHaveBeenCalledWith({}, 'u1', '2026-09-21', '2026-10-20');
    vi.restoreAllMocks();
    getMock.mockResolvedValue(null);
    const round = answerWith(message(JSON.stringify({ note: 'n', satisfied: true, questions: [] })));
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW });
    const interview = userTurn(round.mock.calls[0]);
    expect(interview.indexOf('--- ULTIMI 30 GIORNI')).toBeGreaterThan(interview.indexOf('--- OBBLIGAZIONI'));
    expect(interview.indexOf('--- ULTIMI 30 GIORNI')).toBeLessThan(interview.indexOf('--- PIANO DI ACCUMULO'));
  });

  it('a daily read that fails says it was not read, the run goes on, and the system is the same string', async () => {
    const read = answerWith(...runAnswers());
    await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    const systemWithDays = (read.mock.calls[0][0] as { system: unknown }).system;
    vi.restoreAllMocks();
    dailyMock.mockRejectedValueOnce(new Error('unavailable'));
    const failed = answerWith(...runAnswers());
    const document = await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(document.status).toBe('ready');
    expect(userTurn(failed.mock.calls[0])).toContain("L'archivio giornaliero non è stato letto: usa la storia mensile.");
    expect((failed.mock.calls[0][0] as { system: unknown }).system).toEqual(systemWithDays);
    expect(JSON.stringify(systemWithDays)).not.toContain('ULTIMI 30 GIORNI');
  });
});

// ── The interview round (2026-11-08: no write, the format, the revision mode) ──────────────
const QUESTION = (id: string, kind: 'single' | 'multiple' = 'single') => ({ id, kind, text: `Domanda ${id}?`, why: "copre l'86% delle entrate", options: [{ value: 'si', label: 'Sì' }, { value: 'no', label: 'No' }], allowOther: false });
const roundText = (questions: unknown[], note = 'Vedo un reddito concentrato.', satisfied = false) => JSON.stringify({ note, satisfied, questions });
const ROUND: AllocationAdviceInterviewRound = { note: 'Vedo un reddito concentrato.', satisfied: false, questions: [{ ...QUESTION('reddito'), allowOther: true }], answers: [{ questionId: 'reddito', value: 'si' }], model: 'opus-finto', askedAt: NOW };
const ONE_ROUND: AllocationAdviceInterview = { rounds: [ROUND], skipped: false };

describe('runInterviewRound', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockResolvedValue(undefined);
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    getMock.mockResolvedValue(null);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
  });

  it('calls the strategy model ONCE with its effort, the interview budget and the round\'s schema, writes nothing, and hands the round on', async () => {
    const calls = answerWith(message(roundText([{ ...QUESTION('reddito'), allowOther: false }]), 'end_turn', 'opus-finto'));
    const onRound = vi.fn();
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound, now: NOW });
    expect(calls).toHaveBeenCalledTimes(1);
    const params = calls.mock.calls[0][0] as unknown as Params & { max_tokens: number; model: string; messages: { content: string }[] };
    expect(params.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(params.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(params.max_tokens).toBe(ALLOCATION_ADVICE_INTERVIEW_MAX_TOKENS);
    expect(params.output_config.format?.type).toBe('json_schema');
    expect(Object.keys((params.output_config.format?.schema as { properties: Record<string, unknown> }).properties)).toEqual(['note', 'satisfied', 'questions']);
    expect(params).not.toHaveProperty('tools');
    const userContent = String(params.messages[0].content);
    expect(userContent).toContain('--- RISPOSTE DEL PERCORSO ---');
    expect(userContent).toContain('DATI');
    expect(userContent).toContain('--- CASHFLOW 12 MESI (');
    expect(userContent).toContain('Questa è la tornata 1 di 3.');
    expect(cashflowMock).toHaveBeenCalledWith('u1', NOW);
    // The store read once; the round, with the model that answered and a clock; allowOther forced on.
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(onRound).toHaveBeenCalledTimes(1);
    const round = onRound.mock.calls[0][0];
    expect(round).toMatchObject({ note: 'Vedo un reddito concentrato.', satisfied: false, model: 'opus-finto' });
    expect(round.questions[0].allowOther).toBe(true);
    expect(round.askedAt).toBeInstanceOf(Date);
    // Never a write: the rounds live in the browser until the strategy's body carries them.
    expect(setMock).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('prints the previous rounds and the plan in force, and numbers the round after them', async () => {
    getMock.mockResolvedValue({ ...afterStrategy(), status: 'ready', report: { markdown: '# Report\nIl piano di prima.', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW } });
    const calls = answerWith(message(roundText([], 'Basta così.', true)));
    const onRound = vi.fn();
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [ROUND], onRound, now: NOW });
    const userContent = String((calls.mock.calls[0][0] as unknown as { messages: { content: string }[] }).messages[0].content);
    expect(userContent).toContain('--- IL PIANO IN VIGORE E IL PERCHÉ');
    expect(userContent).toContain('--- LE TORNATE PRECEDENTI ---\nTornata 1 — nota del Consulente: «Vedo un reddito concentrato.»');
    expect(userContent).toContain('- Domanda reddito? (perché: copre l\'86% delle entrate) → Sì');
    expect(userContent).toContain('Questa è la tornata 2 di 3.');
    expect(onRound.mock.calls[0][0]).toMatchObject({ note: 'Basta così.', satisfied: true, questions: [] });
    expect(setMock).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('keeps four of five questions and logs the fifth; a text that is not a round fails the interview, retryable, with no write', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answerWith(message(roundText([QUESTION('a'), QUESTION('b'), QUESTION('c'), QUESTION('d'), QUESTION('e')])));
    const onRound = vi.fn();
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound });
    expect(onRound.mock.calls[0][0].questions.map((q: { id: string }) => q.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(warn).toHaveBeenCalledWith('[consulente] interview question refused', expect.stringContaining('domanda 4 (e)'));

    answerWith(message('Non ho domande.'));
    await expect(runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn() })).rejects.toMatchObject({ stage: 'interview', retryable: true, message: 'Il modello non ha prodotto domande leggibili. Riprova.' });
    expect(setMock).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('a max_tokens cut and a refusal are said in the product\'s words, on the interview stage', async () => {
    answerWith(message(roundText([]), 'max_tokens'));
    const cut = await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn() }).catch((error: unknown) => error);
    expect(cut).toBeInstanceOf(AllocationAdviceStageError);
    expect(cut).toMatchObject({ stage: 'interview', retryable: true, message: expect.stringMatching(/limite di lunghezza/) });
    // A failed round still writes nothing: the document is the strategy's alone.
    expect(setMock).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
    answerWith(message('', 'refusal'));
    await expect(runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn() })).rejects.toMatchObject({ stage: 'interview', retryable: false });
  });

  it('a failed context read fails the round at the interview stage without a model call', async () => {
    cashflowMock.mockRejectedValue(new Error('read failed'));
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    await expect(runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn() })).rejects.toThrow('read failed');
    expect(calls).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('in revision mode needs a finished report, prints it with every request numbered and no plan in force (the round before a revision, 2026-11-01)', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    await expect(runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], revision: { requests: 'niente ornitorinchi' }, onRound: vi.fn() })).rejects.toMatchObject({ stage: 'interview', retryable: false, message: "Non c'è un report finito da rivedere. Avvia la ricerca." });
    getMock.mockResolvedValue(afterStrategy());
    await expect(runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], revision: { requests: 'niente ornitorinchi' }, onRound: vi.fn() })).rejects.toMatchObject({ stage: 'interview' });
    expect(calls).not.toHaveBeenCalled();

    getMock.mockResolvedValue({ ...afterStrategy(), status: 'ready', report: { markdown: '# Report\nIl piano di prima.', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW }, revisions: [{ request: 'meno cripto', at: NOW }] });
    answerWith(message(roundText([QUESTION('cedere')])));
    const onRound = vi.fn();
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], revision: { requests: 'niente ornitorinchi' }, onRound });
    const userContent = String((calls.mock.calls[0][0] as unknown as { messages: { content: string }[] }).messages[0].content);
    expect(userContent).toContain('--- IL REPORT DA RIVEDERE ---\n# Report\nIl piano di prima.');
    expect(userContent).toContain('```allocation-proposal');
    expect(userContent).toContain('1. meno cripto\n2. niente ornitorinchi');
    expect(userContent).toContain("Questa tornata riguarda SOLO l'ultima richiesta di modifica");
    expect(userContent).not.toContain('IL PIANO IN VIGORE');
    expect(userContent).not.toContain('Questa è la tornata');
    expect(onRound).toHaveBeenCalledTimes(1);
    expect(setMock).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });
});

describe('the interview on the run (the IL COLLOQUIO block and the document, 2026-11-08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockImplementation(async (document: unknown) => { firstWrite = structuredClone(document); });
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    getMock.mockResolvedValue(null);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
  });

  it('the diagnosis writes the interview on the new document and prints it; the review prints it too, the instruments never', async () => {
    const calls = answerWith(message(diagnosisText));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, interview: ONE_ROUND, onStage: vi.fn(), now: NOW });
    expect(firstWrite).toMatchObject({ interview: { rounds: [expect.objectContaining({ note: 'Vedo un reddito concentrato.' })], skipped: false }, revisionInterview: null });
    const strategy = userTurn(calls.mock.calls[0]);
    expect(strategy).toContain('--- IL COLLOQUIO (1 tornata) ---');
    expect(strategy).toContain('→ Sì');
    expect(strategy).toContain('Tieni conto di queste risposte nella diagnosi e nella proposta.');

    const document = { ...afterStrategy(), interview: ONE_ROUND };
    answerWith(message(instrumentsText, 'end_turn', 'sonnet', true));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: structuredClone(document), onStage: vi.fn() });
    expect(userTurn(calls.mock.calls[1])).not.toContain('IL COLLOQUIO');

    const withInstruments = { ...document, instruments: { markdown: '- trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW } };
    answerWith(message(reviewText(PROPOSAL)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: structuredClone(withInstruments), onStage: vi.fn() });
    const review = userTurn(calls.mock.calls[2]);
    expect(review).toContain('--- IL COLLOQUIO (1 tornata) ---');
    expect(review).not.toContain('Tieni conto di queste risposte');
  });

  it('without an interview the diagnosis writes interview null and a skipped one prints the one sentence', async () => {
    const calls = answerWith(message(diagnosisText));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(firstWrite).toMatchObject({ interview: null, revisionInterview: null });
    expect(userTurn(calls.mock.calls[0])).not.toContain('colloquio');
    answerWith(message(diagnosisText));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, interview: { rounds: [], skipped: true }, onStage: vi.fn(), now: NOW });
    expect(userTurn(calls.mock.calls[1])).toContain("L'utente ha saltato il colloquio.");
    expect(firstWrite).toMatchObject({ interview: { rounds: [], skipped: true } });
  });

  it('the revision prints ITS round and patches revisionInterview; a skipped one is patched as such (the round before a revision, 2026-11-01)', async () => {
    const withReport = { ...afterStrategy(), instruments: { markdown: '', candidates: null, model: 's', webSearchUsed: false, finishedAt: NOW }, report: { markdown: 'Prima versione.', proposal: PROPOSAL as never, model: 'o', finishedAt: NOW } };
    const calls = answerWith(message(reviewText(PROPOSAL)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: structuredClone(withReport), request: 'niente ornitorinchi', interview: ONE_ROUND, onStage: vi.fn() });
    const revision = userTurn(calls.mock.calls[0]);
    expect(revision).toContain("Prima di questa revisione il Consulente ha fatto una tornata di domande sull'ultima richiesta:");
    expect(revision).toContain('--- IL COLLOQUIO (1 tornata) ---');
    expect(revision).toContain("Applica l'ultima richiesta alla luce di queste risposte.");
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'ready', revisionInterview: { rounds: [expect.objectContaining({ note: 'Vedo un reddito concentrato.' })], skipped: false } });

    answerWith(message(reviewText(PROPOSAL)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: structuredClone(withReport), request: 'meno cripto', interview: { rounds: [], skipped: true }, onStage: vi.fn() });
    expect(userTurn(calls.mock.calls[1])).not.toContain('Prima di questa revisione');
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ revisionInterview: { rounds: [], skipped: true } });
  });
});

// ── The OBBLIGAZIONI block (owner, 2026-11-08, after the interview's phase F on the mirror) ─────────────────────
describe('the bond block in the Consulente context', () => {
  const eur = (value: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
  /** Only what the block reads: the formatters of the rest are mocked above. */
  const BOND_PORTFOLIO = {
    holdings: [
      { assetId: 'b1', name: 'ETF Bond Euro', ticker: 'BEUR', profileTicker: 'BEUR.MI', type: 'etf', assetClass: 'bonds', valueEur: 10000, role: 'tradable' },
      { assetId: 'b2', name: 'BTP Esempio 2030', type: 'bond', assetClass: 'bonds', valueEur: 5000, role: 'tradable', maturityIso: '2030-03-01' },
      { assetId: 'e1', name: 'ETF Mondo', ticker: 'MONDO.MI', profileTicker: 'MONDO.MI', type: 'etf', assetClass: 'equity', valueEur: 12000, role: 'tradable' },
    ],
    dividends: { coupons: [] },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockResolvedValue(undefined);
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    getMock.mockResolvedValue(null);
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
  });

  it('with no bond in the portfolio the block says so, under the data, and no profile is asked', async () => {
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    const calls = answerWith(message(roundText([], 'Nota.', true)));
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW });
    expect(profilesMock).not.toHaveBeenCalled();
    expect(userTurn(calls.mock.calls[0])).toContain('DATI\n\n--- OBBLIGAZIONI: SCADENZE ---\nNessun titolo né ETF obbligazionario in portafoglio.');
  });

  // Yahoo's duration proved wrong on real ETFs (owner, 2026-11-20): no profile is read, no duration is printed, the
  // search verifies it. Mutation that turns it red: the profile read put back.
  it('prints the bond ETFs with no duration to the strategy and the instruments alike, and asks Yahoo nothing', async () => {
    ytdMock.mockResolvedValue({ portfolio: BOND_PORTFOLIO });
    const calls = answerWith(message(diagnosisText), message(instrumentsText, 'end_turn', 'sonnet', true));
    const first = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: { ...first, strategy: afterStrategy().strategy }, onStage: vi.fn(), now: NOW });

    expect(profilesMock).not.toHaveBeenCalled();
    expect(calls).toHaveBeenCalledTimes(2);
    for (const call of calls.mock.calls) {
      const turn = userTurn(call);
      expect(turn).toContain('--- OBBLIGAZIONI: SCADENZE (1 titolo, 1 ETF o fondo; le scadenze degli obiettivi sono nelle risposte del percorso) ---');
      expect(turn).toContain(`- BTP Esempio 2030: scade il 2030-03-01 (3,4 anni), valore ${eur(5000)}, negoziabile`);
      expect(turn).toContain(`- ETF Bond Euro (BEUR): valore ${eur(10000)}, negoziabile`);
      expect(turn).not.toContain('ETF Mondo');
    }
    // The instruments read the holdings and, under them, the block.
    expect(userTurn(calls.mock.calls[1])).toContain('STRUMENTI\n\n--- OBBLIGAZIONI');
  });
});

// ── The previous paths (owner, 2026-11-08, after the interview's phase F on the mirror) ──────────────────────────
describe('the previous paths: the archive and the block', () => {
  const finished = (createdIso: string, summary: string): AllocationAdviceDocument => ({
    ...afterStrategy(),
    status: 'ready',
    stage: 'review',
    createdAt: new Date(createdIso),
    report: { markdown: '# Report', proposal: { ...PROPOSAL, summary } as never, model: 'o', finishedAt: new Date(createdIso) },
    revisions: [],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockResolvedValue(undefined);
    patchMock.mockResolvedValue(undefined);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
  });

  it('the diagnosis archives the replaced document when it has a report, BEFORE writing the new one, and lists it with the archive, the most recent first', async () => {
    const live = finished('2026-06-01T10:00:00.000Z', 'Piano di giugno.');
    const older = finished('2025-06-01T10:00:00.000Z', "Piano dell'anno prima.");
    getMock.mockResolvedValue(live);
    historyMock.mockResolvedValue([older]);
    const calls = answerWith(message(diagnosisText));

    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });

    expect(historyMock).toHaveBeenCalledWith('u1', 6);
    expect(archiveMock).toHaveBeenCalledTimes(1);
    expect(archiveMock.mock.calls[0][0]).toBe(live);
    expect(archiveMock.mock.invocationCallOrder[0]).toBeLessThan(setMock.mock.invocationCallOrder[0]);
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn).toContain('--- I PERCORSI PRECEDENTI (2 percorsi, dal più recente; il report del primo è il piano in vigore) ---');
    expect(turn.indexOf('--- IL PIANO IN VIGORE')).toBeLessThan(turn.indexOf('--- I PERCORSI PRECEDENTI'));
    expect(turn.indexOf('## Percorso del 2026-06-01')).toBeLessThan(turn.indexOf('## Percorso del 2025-06-01'));
    expect(turn).toContain('Proposta di allora: Piano di giugno. — ');
    expect(turn).toContain("Proposta di allora: Piano dell'anno prima. — ");
  });

  it('a replaced document without a report is neither archived nor listed; with no path at all the block is absent', async () => {
    // Another path's (other answers): the same answers would be this path's first request sent again.
    getMock.mockResolvedValue({ ...afterStrategy(), status: 'failed', answers: { ...ANSWERS, age: 50 } });
    const calls = answerWith(message(diagnosisText));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(historyMock).toHaveBeenCalledWith('u1', 6);
    expect(archiveMock).not.toHaveBeenCalled();
    expect(userTurn(calls.mock.calls[0])).not.toContain('I PERCORSI PRECEDENTI');
  });

  it("the interview of a new path reads the live report and the archive and writes nothing; the revision's round reads neither", async () => {
    getMock.mockResolvedValue(finished('2026-06-01T10:00:00.000Z', 'Piano di giugno.'));
    const calls = answerWith(message(roundText([], 'Nota.', true)));
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW });
    expect(historyMock).toHaveBeenCalledWith('u1', 6);
    expect(archiveMock).not.toHaveBeenCalled();
    expect(setMock).not.toHaveBeenCalled();
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn).toContain('--- I PERCORSI PRECEDENTI (1 percorso, dal più recente; il report del primo è il piano in vigore) ---');
    expect(turn.indexOf('--- I PERCORSI PRECEDENTI')).toBeLessThan(turn.indexOf('Questa è la tornata 1 di 3.'));
    expect(patchMock).not.toHaveBeenCalled();

    historyMock.mockClear();
    const revisionCalls = answerWith(message(roundText([], 'Nota.', true)));
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], revision: { requests: 'meno cripto' }, onRound: vi.fn(), now: NOW });
    expect(historyMock).not.toHaveBeenCalled();
    // The same spy keeps every call: the revision's round is the last one.
    expect(userTurn(revisionCalls.mock.calls.at(-1)!)).not.toContain('I PERCORSI PRECEDENTI');
    expect(userTurn(revisionCalls.mock.calls.at(-1)!)).toContain('--- IL REPORT DA RIVEDERE ---');
  });

  it('a failed archive read or copy never fails the path: the block says the archive was not read, the errors go to the log', async () => {
    getMock.mockResolvedValue(finished('2026-06-01T10:00:00.000Z', 'Piano di giugno.'));
    historyMock.mockRejectedValue(new Error('firestore down'));
    archiveMock.mockRejectedValue(new Error('firestore down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = answerWith(message(diagnosisText));

    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });

    expect(document.status).toBe('running');
    expect(document.diagnosis?.markdown).toBe(diagnosisText);
    expect(userTurn(calls.mock.calls[0])).toContain("(1 percorso, dal più recente; il report del primo è il piano in vigore) ---\nL'archivio dei percorsi non è stato letto in questa corsa: qui c'è solo l'ultimo.");
    expect(errorSpy).toHaveBeenCalledWith('[consulente] history not read', expect.any(Error));
    expect(errorSpy).toHaveBeenCalledWith('[consulente] previous path not archived', expect.any(Error));
  });
});

// ── The operating plan, the fourth request (2026-11-19, doc/guide/consulente-piano.md) ───────────────
const ORNITORINCO = { id: 'a-orn', userId: 'u1', ticker: 'ORN', name: 'ETF ornitorinco', type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 10, currentPrice: 100, lastPriceUpdate: NOW, createdAt: NOW, updatedAt: NOW };
const CONTO = { id: 'a-conto', userId: 'u1', ticker: '', name: 'Conto castoro', type: 'cash', assetClass: 'cash', currency: 'EUR', quantity: 1, currentPrice: 5000, lastPriceUpdate: NOW, createdAt: NOW, updatedAt: NOW };
const REPORT_AT = new Date('2026-10-20T11:00:00.000Z');
const finishedReport = (status: AllocationAdviceDocument['status'] = 'ready'): AllocationAdviceDocument => ({
  ...afterStrategy(),
  status,
  stage: 'review',
  instruments: { markdown: '- trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW },
  report: { markdown: '# In una frase\nReport.', proposal: PROPOSAL as never, model: 'opus', finishedAt: REPORT_AT },
});

describe('the operating plan stage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    patchMock.mockResolvedValue(undefined);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
    assetsMock.mockResolvedValue([ORNITORINCO, CONTO]);
    settingsMock.mockResolvedValue({ investmentCashAssetId: 'a-conto', idealAllocation: { instrumentLimits: [] } });
  });

  it('prints the facts block and the cashflow to the plan, and writes operatingPlan alone, twice, keeping updatedAt', async () => {
    const calls = answerWith(message(planText, 'end_turn', 'opus'));
    const stages: string[] = [];
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: finishedReport('applied'), onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['plan']);
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn).toContain('--- DATI PER IL PIANO OPERATIVO ---\nMese 1 del piano: novembre 2026.');
    expect(turn).toContain('Conto per gli investimenti: Conto castoro, saldo €5.000.');
    expect(turn).toContain('S1 · ETF ornitorinco · Azioni · 10 quote · €100,00 · €1.000');
    expect(turn).toContain('--- CASHFLOW 12 MESI (');
    expect(turn).toContain('```allocation-proposal');
    expect(settingsMock).toHaveBeenCalledWith('u1');
    expect(assetsMock).toHaveBeenCalledWith('u1');
    expect(patchMock).toHaveBeenCalledTimes(2);
    for (const call of patchMock.mock.calls) {
      expect(Object.keys(call[1] as object)).toEqual(['operatingPlan']);
      expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    }
    expect(document.status).toBe('applied');
    expect(document.operatingPlan).toMatchObject({ status: 'ready', reportFinishedAt: REPORT_AT, error: null });
    expect(document.operatingPlan?.finishedAt).toBeInstanceOf(Date);
  });

  // 2026-11-19. Mutation that turned it red: the generic catch lets the plan's failure patch the document's status.
  it('an unreadable answer fails the plan alone: operatingPlan failed, the status untouched, the error retryable', async () => {
    answerWith(message('Non è un piano.'));
    const document = finishedReport();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'plan',
      retryable: true,
      message: 'Il Consulente non ha scritto un piano leggibile. Premi «Scrivi il piano operativo»: di norma la seconda volta rientra.',
    });
    expect(document.status).toBe('ready');
    expect(document.error).toBeNull();
    const patches = patchMock.mock.calls.map((call) => call[1] as Record<string, unknown>);
    expect(patches.map((patch) => Object.keys(patch))).toEqual([['operatingPlan'], ['operatingPlan']]);
    expect(patches[1].operatingPlan).toMatchObject({ status: 'failed', plan: null, error: expect.stringContaining('piano leggibile') });
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
  });

  it("an unexpected error after the running patch is said in the plan's words, and never touches the document", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerWith(message(planText));
    patchMock.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('the ready patch failed'));
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: finishedReport(), onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'plan',
      retryable: true,
      message: 'Il piano operativo si è interrotto per un errore imprevisto. Premi «Scrivi il piano operativo».',
    });
    for (const call of patchMock.mock.calls) expect(Object.keys(call[1] as object)).toEqual(['operatingPlan']);
    expect((patchMock.mock.calls.at(-1)?.[1] as { operatingPlan: { status: string } }).operatingPlan.status).toBe('failed');
  });

  // The facts, the account and the reserve are computed BEFORE the `running` patch, like the reads
  // (2026-11-19, found at the retirement: they ran after it, so a failure there wrote a failed plan).
  // Mutation that turned it red: the running patch moved back above `buildOperatingPlanFacts`.
  it('a failure computing the facts patches nothing and calls no model', async () => {
    const calls = answerWith(message(planText));
    assetsMock.mockResolvedValueOnce(null as never);
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: finishedReport(), onStage: vi.fn(), now: NOW })).rejects.toBeDefined();
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  it('refuses a document running, failed or without a report, with nothing patched and no model called', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    for (const document of [finishedReport('running'), finishedReport('failed'), { ...finishedReport(), report: null }]) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
        stage: 'plan',
        retryable: false,
        message: "Non c'è un report finito su cui scrivere il piano. Avvia la ricerca.",
      });
    }
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });
});

// ── The supervisor, its one correction and its second reading (2026-12-08, doc/guide/consulente-supervisore.md) ──
describe('the supervisor stages', () => {
  const finding = (id: string, severity: SupervisorFinding['severity'], what: string): SupervisorFinding => ({ id, ...point(severity, what) });
  const FINDINGS = [finding('P1', 'grave', 'Le due rate convivono.'), finding('P2', 'lieve', 'Una formula ambigua.'), finding('P3', 'medio', "L'acquisto non ha un importo.")];
  const read = (over: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceSupervisor => ({
    status: 'ready', error: null, summary: 'Due conti non tornano.', findings: FINDINGS, model: 'fable', startedAt: NOW, finishedAt: NOW,
    reportFinishedAt: REPORT_AT, canCorrect: true, remedies: null, correction: null, recheck: null, ...over,
  });
  const supervised = (over: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceDocument => ({ ...finishedReport(), supervisor: read(over) });
  /** The correction's first half, landed: what the rewrite reads. */
  const DECIDED = { status: 'ready' as const, error: null, model: 'opus', startedAt: NOW, finishedAt: NOW, markdown: 'P1: regge. Le due rate si sommano fino alla vendita.\nP3: regge. Servono 40.000 €.' };
  const decided = (over: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceDocument => supervised({ remedies: DECIDED, ...over });
  const keysOf = () => patchMock.mock.calls.map((call) => Object.keys(call[1] as object).join('+'));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    patchMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
    assetsMock.mockResolvedValue([]);
    settingsMock.mockResolvedValue(null);
    contextStore.text = 'CONTESTO SALVATO';
    // What the correction reads again before it writes: the document as it was, unless a test moves it.
    getMock.mockResolvedValue(decided());
  });

  // Mutation: the strategy's text or the diagnosis handed to the supervisor — it would read the argument for the mistake.
  it('reads the saved context, the search and the report — never the strategy nor the diagnosis — and writes its own status alone', async () => {
    const calls = answerWith(message(supervisorText([point('medio', 'Un conto.'), point('lieve', 'Una nota.')], 'Regge quasi tutto.'), 'end_turn', 'fable'));
    const stages: string[] = [];
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: finishedReport(), onStage: (stage) => stages.push(stage), now: NOW });

    expect(stages).toEqual(['supervisor']);
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn.startsWith('CONTESTO SALVATO\n\n--- STRUMENTI TROVATI (un altro agente, con ricerca web) ---\n- trovato.')).toBe(true);
    expect(turn).toContain('--- IL REPORT DA RILEGGERE ---\n# In una frase\nReport.');
    expect(turn).toContain('```allocation-proposal');
    expect(turn).toContain('--- PIANO DI ACCUMULO ---');
    expect(turn).not.toContain('Testo strategia.');
    expect(turn).not.toContain('Testo diagnosi.');
    expect((calls.mock.calls[0][0] as unknown as { system: string }).system).toContain('Sei il supervisore del Consulente');

    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    expect((patchMock.mock.calls[0][1] as { supervisor: AllocationAdviceSupervisor }).supervisor).toMatchObject({ status: 'running', startedAt: NOW, reportFinishedAt: REPORT_AT, findings: [] });
    expect(document.status).toBe('ready');
    expect(document.stage).toBe('review');
    expect(document.supervisor).toMatchObject({
      status: 'ready', error: null, summary: 'Regge quasi tutto.', model: 'fable', canCorrect: true, correction: null, recheck: null, reportFinishedAt: REPORT_AT,
      findings: [{ id: 'P1', ...point('medio', 'Un conto.') }, { id: 'P2', ...point('lieve', 'Una nota.') }],
    });
    expect(document.supervisor?.remedies).toBeNull();
    // Half a reading asks no correction: its second half first.
    expect(document.supervisor?.second).toBeNull();
    expect(remediesDue(document)).toBe(false);
    expect(nextTailStage(document, ['supervisor'], { supervise: true, now: NOW.getTime() })).toBe('supervisor2');
  });

  // Owner, 2026-12-08: after the user's own revision, and on a report already applied, a reading only flags.
  it('a reading after a revision, or on an applied report, may not correct; relaunched on a clean path it may', async () => {
    const findings = [point('grave', 'Un conto.')];
    answerWith(message(supervisorText(findings)), message(supervisorText(findings)), message(supervisorText(findings)), message(supervisorText(findings)));
    const revised = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: { ...finishedReport(), revisions: [{ request: 'meno cripto', at: NOW }] }, onStage: vi.fn(), now: NOW });
    expect(revised.supervisor?.canCorrect).toBe(false);
    expect(remediesDue(revised)).toBe(false);
    expect(nextTailStage(revised, ['supervisor', 'supervisor2'], { supervise: true, now: NOW.getTime() })).toBe('plan');
    const applied = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: finishedReport('applied'), onStage: vi.fn(), now: NOW });
    expect(applied.supervisor?.canCorrect).toBe(false);
    // A reading that had failed, relaunched: the old one is replaced whole.
    const relaunched = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: supervised({ status: 'failed', error: 'x', findings: [] }), onStage: vi.fn(), now: NOW });
    expect(relaunched.supervisor).toMatchObject({ status: 'ready', error: null, canCorrect: true });
    expect(nextTailStage(relaunched, ['supervisor'], { supervise: true, now: NOW.getTime() })).toBe('supervisor2');
    expect(remediesDue({ ...relaunched, supervisor: { ...relaunched.supervisor!, second: DECIDED } })).toBe(true);
    // A reading relaunched after a correction that failed starts clean: the remedies of before go with it.
    const again = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: decided({ correction: { status: 'failed', error: 'no', model: null, startedAt: NOW, finishedAt: NOW } }), onStage: vi.fn(), now: NOW });
    expect(again.supervisor).toMatchObject({ status: 'ready', canCorrect: true, remedies: null, correction: null });
  });

  // Owner, 2026-12-22: one request read the whole report in 253 of the function's 300 s. Mutation: the first half's
  // points dropped, or the second's numbered from P1 again — the second reading answers by id.
  it('the second half reads the first one’s points, adds its own after them and closes the reading', async () => {
    const calls = answerWith(message(supervisorText([point('grave', 'Un obiettivo senza copertura.')], 'Regge, con un obiettivo scoperto.'), 'end_turn', 'fable'));
    const stages: string[] = [];
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor2', document: supervised({ second: null }), onStage: (stage) => stages.push(stage), now: NOW });
    expect(stages).toEqual(['supervisor2']);
    expect(userTurn(calls.mock.calls[0])).toContain('--- PUNTI GIÀ SEGNALATI (dalla prima richiesta) ---\nP1 (grave) — Le due rate convivono.');
    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    expect(document.supervisor).toMatchObject({ status: 'ready', summary: 'Regge, con un obiettivo scoperto.', second: { status: 'ready', model: 'fable', error: null } });
    expect(document.supervisor?.findings).toEqual([...FINDINGS, { id: 'P4', ...point('grave', 'Un obiettivo senza copertura.') }]);
    expect(remediesDue(document)).toBe(true);
  });

  // Mutation: the failure written on the reading's own status — the first half's points gone with it.
  it('a second half that fails leaves the first standing, asks no correction and can be asked again', async () => {
    answerWith(message('Non è una lettura.'));
    const document = supervised({ second: null });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor2', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'supervisor2', retryable: true });
    expect(document.status).toBe('ready');
    expect(document.supervisor).toMatchObject({ status: 'ready', findings: FINDINGS, second: { status: 'failed', error: 'Il supervisore non ha scritto una lettura leggibile.' } });
    expect(remediesDue(document)).toBe(false);
    expect(nextTailStage(document, ['supervisor', 'supervisor2'], { supervise: true, now: NOW.getTime() })).toBe('plan');
    expect(nextTailStage(document, [], { supervise: false, now: NOW.getTime() })).toBe('supervisor2');
  });

  // Mutation: `secondHalfDue` not asked by the request — a whole reading would be paid again and its points doubled.
  it('a second half nobody is owed is refused before its call', async () => {
    const calls = answerWith();
    for (const document of [finishedReport(), supervised(), supervised({ second: DECIDED }), decided({ second: null })]) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor2', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'supervisor2', retryable: false });
    }
    expect(calls).not.toHaveBeenCalled();
    expect(patchMock).not.toHaveBeenCalled();
  });

  // Mutation: the generic catch letting the supervisor's failure patch the document's status.
  it('an unreadable reading fails the supervisor alone: its status failed, the document untouched, the error retryable', async () => {
    answerWith(message('Non è una lettura.'));
    const document = finishedReport();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'supervisor',
      retryable: true,
      message: 'Il supervisore non ha scritto una lettura leggibile. Premi «Fai rileggere il report»: di norma la seconda volta rientra.',
    });
    expect(document.status).toBe('ready');
    expect(document.error).toBeNull();
    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    expect(document.supervisor).toMatchObject({ status: 'failed', findings: [], error: expect.stringContaining('lettura leggibile') });
    // A cut and a refusal keep their own words.
    answerWith(message(supervisorText(), 'max_tokens'));
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: finishedReport(), onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'supervisor', message: expect.stringMatching(/limite di lunghezza/) });
    answerWith(message('', 'refusal'));
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: finishedReport(), onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'supervisor', message: expect.stringMatching(/rifiutato/) });
  });

  it('refuses a document running, failed or without a report, and a read that fails patches nothing', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    for (const document of [finishedReport('running'), finishedReport('failed'), { ...finishedReport(), report: null }]) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'supervisor', retryable: false, message: "Non c'è un report finito da far rileggere. Avvia la ricerca." });
    }
    planMock.mockRejectedValueOnce(new Error('read failed'));
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: finishedReport(), onStage: vi.fn(), now: NOW })).rejects.toThrow('read failed');
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  // Mutation: the corrected report and the supervisor's state sent in two patches — a reader between them sees a
  // new report with the points still standing on the old one (`supervisorOf` would call the reading lapsed).
  // The correction in two requests (2026-12-08): one that verified the points AND rewrote the report took 237 of
  // the function's 300 s on the mirror. Mutation: the first half writing the report, or anything but its own state.
  it('the remedies check the points that are not «lieve» on the data, in prose, and are kept on the reading alone', async () => {
    const calls = answerWith(message('P1: regge. Le due rate si sommano.\n', 'end_turn', 'opus'));
    const stages: string[] = [];
    const plan = { status: 'ready' as const, plan: null, error: null, model: 'opus', startedAt: NOW, finishedAt: NOW, reportFinishedAt: REPORT_AT };
    const document = { ...supervised(), operatingPlan: plan };
    await runAllocationAdviceStage({ userId: 'u1', stage: 'remedies', document, onStage: (stage) => stages.push(stage), now: NOW });

    expect(stages).toEqual(['remedies']);
    const params = calls.mock.calls[0][0] as unknown as Params & { system: string };
    expect(params.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(params.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(params.output_config.format).toBeUndefined();
    expect(params.system).toContain('# La verifica dei punti del supervisore');
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn.startsWith('--- I DATI SU CUI È NATO IL REPORT ---\nCONTESTO SALVATO\n\n--- STRATEGIA PROPOSTA (primo agente) ---')).toBe(true);
    expect(turn).toContain('--- IL REPORT DA CORREGGERE ---\n# In una frase\nReport.');
    expect(turn).toContain("--- I PUNTI DEL SUPERVISORE ---\nP1 (grave) — Le due rate convivono. Perché pesa: Perché pesa. Da verificare: Cosa verificare.\nP3 (medio) — L'acquisto non ha un importo.");
    expect(turn).not.toContain('Una formula ambigua.');

    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    expect((patchMock.mock.calls[0][1] as { supervisor: AllocationAdviceSupervisor }).supervisor.remedies).toMatchObject({ status: 'running', startedAt: NOW, markdown: null });
    expect(document.supervisor).toMatchObject({ status: 'ready', findings: FINDINGS, correction: null, remedies: { status: 'ready', model: 'opus', error: null, markdown: 'P1: regge. Le due rate si sommano.' } });
    // Nothing of the report moved: the rewrite is the next request's.
    expect(document.report?.finishedAt).toBe(REPORT_AT);
    expect(document.revisions).toBeUndefined();
    expect(document.operatingPlan).toBe(plan);
    expect(remediesDue(document)).toBe(false);
    expect(correctionDue(document)).toBe(true);
    expect(nextTailStage(document, ['supervisor', 'remedies'], { supervise: true, now: NOW.getTime() })).toBe('correction');
  });

  it('remedies that wrote nothing fail their half alone: the report is never rewritten on nothing, and the plan is still due', async () => {
    answerWith(message('  '));
    const document = supervised();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'remedies', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'remedies',
      retryable: true,
      message: 'La verifica dei punti non ha prodotto un testo: resta il report di prima, con i punti segnalati.',
    });
    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    expect(document.supervisor).toMatchObject({ status: 'ready', correction: null, remedies: { status: 'failed', markdown: null, error: expect.stringContaining('resta il report di prima') } });
    expect(document.status).toBe('ready');
    expect(correctionDue(document)).toBe(false);
    expect(nextTailStage(document, ['supervisor', 'remedies'], { supervise: true, now: NOW.getTime() })).toBe('plan');
  });

  it('the remedies are refused when no correction is due, or once asked: nothing patched, no model called', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const going = { status: 'running' as const, error: null, model: null, startedAt: NOW, finishedAt: null, markdown: null };
    const cases: AllocationAdviceDocument[] = [
      finishedReport(),
      supervised({ findings: [FINDINGS[1]] }),
      supervised({ canCorrect: false }),
      supervised({ remedies: DECIDED }),
      supervised({ remedies: going }),
      { ...supervised(), status: 'applied' },
      { ...supervised(), revisions: [{ request: 'meno cripto', at: NOW }] },
      supervised({ reportFinishedAt: NOW }),
    ];
    for (const document of cases) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'remedies', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'remedies', retryable: false, message: "Su questo report non c'è una correzione da fare." });
    }
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  it('the correction rewrites the report on the remedies, in ONE patch with its own state', async () => {
    const corrected = { ...PROPOSAL, summary: 'Corretta.' };
    const calls = answerWith(message(reviewText(corrected), 'end_turn', 'opus'));
    const stages: string[] = [];
    const document = { ...decided(), operatingPlan: { status: 'ready' as const, plan: null, error: null, model: 'opus', startedAt: NOW, finishedAt: NOW, reportFinishedAt: REPORT_AT } };
    await runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document, onStage: (stage) => stages.push(stage), now: NOW });

    expect(stages).toEqual(['correction']);
    const params = calls.mock.calls[0][0] as unknown as Params & { system: string };
    expect(params.model).toBe(ALLOCATION_ADVICE_STRATEGY_MODEL);
    expect(params.output_config.effort).toBe(ALLOCATION_ADVICE_STRATEGY_EFFORT);
    expect(params.system).toContain('# La correzione chiesta dal supervisore');
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn.startsWith('--- I DATI SU CUI È NATO IL REPORT ---\nCONTESTO SALVATO\n\n--- STRATEGIA PROPOSTA (primo agente) ---')).toBe(true);
    expect(turn).toContain('--- IL REPORT DA CORREGGERE ---\n# In una frase\nReport.');
    expect(turn).toContain("--- I PUNTI DEL SUPERVISORE ---\nP1 (grave) — Le due rate convivono. Perché pesa: Perché pesa. Da verificare: Cosa verificare.\nP3 (medio) — L'acquisto non ha un importo.");
    expect(turn).not.toContain('Una formula ambigua.');
    expect(turn).toContain(`--- LE CORREZIONI DECISE (scritte da te nel passo precedente, su questi stessi dati) ---\n${DECIDED.markdown}`);

    expect(keysOf()).toEqual(['supervisor', 'report+revisions+operatingPlan+supervisor']);
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    expect((patchMock.mock.calls[0][1] as { supervisor: AllocationAdviceSupervisor }).supervisor.correction).toMatchObject({ status: 'running', startedAt: NOW });
    expect(document.status).toBe('ready');
    expect(document.report?.proposal?.summary).toBe('Corretta.');
    expect(document.report?.finishedAt.getTime()).not.toBe(REPORT_AT.getTime());
    expect(document.revisions).toEqual([{ request: "Correzione chiesta dal supervisore: Le due rate convivono. L'acquisto non ha un importo.", at: expect.any(Date), by: 'supervisor' }]);
    expect(document.operatingPlan).toBeNull();
    // The points now stand on the corrected report; the path has had its one correction.
    expect(document.supervisor).toMatchObject({ status: 'ready', findings: FINDINGS, reportFinishedAt: document.report?.finishedAt, remedies: DECIDED, correction: { status: 'ready', model: 'opus', error: null } });
    expect(correctionDue(document)).toBe(false);
    expect(nextTailStage(document, ['supervisor', 'remedies', 'correction'], { supervise: true, now: NOW.getTime() })).toBe('recheck');
  });

  it('the correction is refused when it is not due: no remedies, no point above «lieve», not allowed, already done, a report applied', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const done = { status: 'ready' as const, error: null, model: 'opus', startedAt: NOW, finishedAt: NOW };
    const cases: AllocationAdviceDocument[] = [
      finishedReport(),
      // The remedies not written, failed, or still going: nothing to rewrite the report on.
      supervised(),
      supervised({ remedies: { ...DECIDED, status: 'failed', error: 'no', markdown: null } }),
      supervised({ remedies: { ...DECIDED, status: 'running', finishedAt: null, markdown: null } }),
      decided({ findings: [FINDINGS[1]] }),
      decided({ canCorrect: false }),
      decided({ correction: done }),
      { ...decided(), status: 'applied' },
      { ...decided(), revisions: [{ request: 'meno cripto', at: NOW }] },
      // A reading of a report since replaced.
      decided({ reportFinishedAt: NOW }),
    ];
    for (const document of cases) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'correction', retryable: false, message: "Su questo report non c'è una correzione da fare." });
    }
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  // A reload leaves the page free while the step still runs on the server: two requests writing the same report
  // would erase each other. Mutation: any of the three guards dropped.
  it('while a step of the supervisor is going, a revision, another reading and a second second-reading are refused, and the document is not touched', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const going = { status: 'running' as const, error: null, model: null, startedAt: NOW, finishedAt: null };
    const done = { status: 'ready' as const, error: null, model: 'opus', startedAt: NOW, finishedAt: NOW };
    const busy = 'Il supervisore sta ancora lavorando su questo report: attendi che finisca, poi riprova.';
    const soon = new Date(NOW.getTime() + 60_000);
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'revise', request: 'meno cripto', document: decided({ correction: going }), onStage: vi.fn(), now: soon })).rejects.toMatchObject({ stage: 'review', retryable: true, message: busy });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'revise', request: 'meno cripto', document: supervised({ remedies: { ...going, markdown: null } }), onStage: vi.fn(), now: soon })).rejects.toMatchObject({ stage: 'review', retryable: true, message: busy });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: supervised({ status: 'running', finishedAt: null }), onStage: vi.fn(), now: soon })).rejects.toMatchObject({ stage: 'supervisor', retryable: true, message: busy });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'recheck', document: supervised({ correction: done, recheck: going }), onStage: vi.fn(), now: soon })).rejects.toMatchObject({ stage: 'recheck', retryable: true, message: busy });
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  it('a step still `running` past the ceiling of a request was cut: a new reading is not held by it', async () => {
    answerWith(message(supervisorText([], 'Regge.'), 'end_turn', 'fable'));
    const late = new Date(NOW.getTime() + 331_000);
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'supervisor', document: supervised({ status: 'running', finishedAt: null }), onStage: vi.fn(), now: late });
    expect(document.supervisor).toMatchObject({ status: 'ready', summary: 'Regge.' });
  });

  // An applied report is never rewritten, and a report the user had rewritten meanwhile is not replaced:
  // the correction reads the document again before it writes. Mutation: the patch without the second read.
  it('the correction drops its report when the document moved while it was writing: applied, replaced, or gone', async () => {
    const moved = 'Il report è cambiato mentre la correzione era in corso: resta quello sulla pagina, con i punti segnalati.';
    {
      // Applied meanwhile, the report still the one read: the points stand on it, and the correction says it failed.
      getMock.mockResolvedValue({ ...decided(), status: 'applied' });
      answerWith(message(reviewText({ ...PROPOSAL, summary: 'Corretta.' }), 'end_turn', 'opus'));
      const document = decided();
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'correction', message: moved });
      expect(keysOf()).toEqual(['supervisor', 'supervisor']);
      expect((patchMock.mock.calls[1][1] as { supervisor: AllocationAdviceSupervisor }).supervisor.correction).toMatchObject({ status: 'failed', error: moved });
      expect(document.report?.proposal?.summary).toBe('Strategia.');
    }
    // The report itself was replaced (a user's revision, another correction that landed first), another path took
    // the document's place, or it is gone: nothing of this request is written — its copy of the reading is of the
    // report before, and written back it would hide the one that landed. Mutation: the failure patched on a report that moved.
    const replacedReport = { ...decided(), report: { ...finishedReport().report!, finishedAt: NOW } };
    for (const live of [replacedReport, null, { ...decided(), createdAt: new Date(NOW.getTime() + 1000), status: 'running' as const }]) {
      patchMock.mockClear();
      getMock.mockResolvedValue(live);
      answerWith(message(reviewText(PROPOSAL), 'end_turn', 'opus'));
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document: decided(), onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'correction', message: moved });
      expect(keysOf()).toEqual(['supervisor']);
    }
  });

  // Unlike the review, where any text becomes the report. Mutation: `reportFromReview` on a text that is not the answer object.
  it('a correction that is not the answer object leaves the report of before, its points flagged, and the plan untouched', async () => {
    answerWith(message('Non riesco a riscriverlo.'));
    const document = decided();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'correction',
      retryable: true,
      message: 'La correzione non ha prodotto un report leggibile: resta quello di prima, con i punti segnalati.',
    });
    expect(document.report?.markdown).toBe('# In una frase\nReport.');
    expect(document.report?.finishedAt).toBe(REPORT_AT);
    expect(document.revisions).toBeUndefined();
    expect(document.status).toBe('ready');
    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    expect(document.supervisor).toMatchObject({ status: 'ready', findings: FINDINGS, correction: { status: 'failed', error: expect.stringContaining('resta quello di prima') } });
    // Asked once per chain: the tail goes on to the plan, with the points still flagged.
    expect(nextTailStage(document, ['supervisor', 'remedies', 'correction'], { supervise: true, now: NOW.getTime() })).toBe('plan');
  });

  // The step exists to change the numbers. Mutation: the guard on the text alone — the corrected words over the old numbers, and «Applica» writes the old ones.
  it('a correction whose numbers are refused leaves the report of before whole: never the corrected words over the old numbers', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = { ...PROPOSAL, classes: [{ ...PROPOSAL.classes[0], targetPercentage: 70 }, PROPOSAL.classes[1]] };
    answerWith(message(reviewText(broken), 'end_turn', 'opus'));
    const document = { ...decided(), operatingPlan: { status: 'ready' as const, error: null, startedAt: NOW, finishedAt: NOW, reportFinishedAt: REPORT_AT, model: 'opus', plan: null } };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'correction', document: document as never, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'correction',
      retryable: true,
      message: 'La correzione non ha prodotto un report leggibile: resta quello di prima, con i punti segnalati.',
    });
    expect(document.report?.markdown).toBe('# In una frase\nReport.');
    expect(document.report?.proposal?.classes[0].targetPercentage).toBe(60);
    expect(document.revisions).toBeUndefined();
    expect(document.operatingPlan).not.toBeNull();
    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    expect(document.supervisor?.correction).toMatchObject({ status: 'failed' });
  });

  // Two tabs, a chain and a button: both pass the check made on what each read. Mutation: the claim written without looking at the live document.
  it('a step claims itself on the live document: the request that loses the claim pays nothing and writes nothing more', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    patchMock.mockResolvedValue(false);
    const cases: [stage: 'supervisor' | 'remedies' | 'correction', document: AllocationAdviceDocument][] = [['supervisor', finishedReport()], ['remedies', supervised()], ['correction', decided()]];
    for (const [stage, document] of cases) {
      patchMock.mockClear();
      await expect(runAllocationAdviceStage({ userId: 'u1', stage, document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage, retryable: false });
      expect(patchMock).toHaveBeenCalledTimes(1);
      const onlyIf = (patchMock.mock.calls[0][2] as { onlyIf: (live: AllocationAdviceDocument) => boolean }).onlyIf;
      // The same document, as the store holds it before the claim: due. Once another request claimed the step: not due.
      expect(onlyIf(stage === 'supervisor' ? finishedReport() : stage === 'remedies' ? supervised() : decided())).toBe(true);
      const claimed = stage === 'supervisor' ? supervised({ status: 'running', findings: [] }) : stage === 'remedies' ? supervised({ remedies: { ...DECIDED, status: 'running', markdown: null } }) : decided({ correction: { status: 'running', error: null, model: null, startedAt: NOW, finishedAt: null } });
      expect(onlyIf(claimed)).toBe(false);
    }
    expect(calls).not.toHaveBeenCalled();
  });

  // A stream that dropped leaves the correction going on the server: a plan written meanwhile is on the report about to be replaced.
  it('the plan is refused while a step of the supervisor runs on the report, without touching the document', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const correcting = decided({ correction: { status: 'running', error: null, model: null, startedAt: NOW, finishedAt: null } });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: correcting, onStage: vi.fn(), now: new Date(NOW.getTime() + 60_000) })).rejects.toMatchObject({
      stage: 'plan',
      retryable: true,
      message: 'Il supervisore sta ancora lavorando su questo report: attendi che finisca, poi riprova.',
    });
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  const CORRECTED_AT = new Date('2026-10-20T11:30:00.000Z');
  const corrected = (over: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceDocument => ({
    ...finishedReport(),
    report: { markdown: '# In una frase\nReport corretto.', proposal: PROPOSAL as never, model: 'opus', finishedAt: CORRECTED_AT },
    revisions: [{ request: 'Correzione chiesta dal supervisore: …', at: NOW, by: 'supervisor' }],
    supervisor: read({ reportFinishedAt: CORRECTED_AT, correction: { status: 'ready', error: null, model: 'opus', startedAt: NOW, finishedAt: NOW }, ...over }),
  });

  // Owner, 2026-12-08: fixed or not beside each point; it cannot ask another correction.
  it('the second reading says fixed or open for each point sent to the correction, adds what the correction broke, and asks nothing more', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const answer = {
      outcomes: [{ id: 'P1', outcome: 'fixed', note: 'Ora le somma fino alla vendita.' }, { id: 'P2', outcome: 'fixed', note: 'Non era in correzione.' }],
      newFindings: [point('grave', 'La correzione ha azzerato la riserva.')],
    };
    const calls = answerWith(message(JSON.stringify(answer), 'end_turn', 'fable'));
    const stages: string[] = [];
    const document = corrected();
    await runAllocationAdviceStage({ userId: 'u1', stage: 'recheck', document, onStage: (stage) => stages.push(stage), now: NOW });

    expect(stages).toEqual(['recheck']);
    const params = calls.mock.calls[0][0] as unknown as Params & { system: string };
    expect(params.model).toBe(ALLOCATION_ADVICE_SUPERVISOR_MODEL);
    expect(params.output_config.effort).toBe(ALLOCATION_ADVICE_SUPERVISOR_EFFORT);
    expect(params.max_tokens).toBe(ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS);
    expect(params.system).toContain('# La seconda lettura');
    const turn = userTurn(calls.mock.calls[0]);
    expect(turn).toContain('--- IL REPORT DA RILEGGERE ---\n# In una frase\nReport corretto.');
    expect(turn).toContain('--- PUNTI MANDATI IN CORREZIONE (dalla tua prima lettura) ---\nP1 (grave) —');
    expect(turn).toContain('P3 (medio) —');
    expect(turn).not.toContain('P2 (lieve)');

    expect(keysOf()).toEqual(['supervisor', 'supervisor']);
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ keepUpdatedAt: true, pathCreatedAt: NOW });
    expect(document.supervisor?.findings).toEqual([
      { ...FINDINGS[0], outcome: 'fixed', outcomeNote: 'Ora le somma fino alla vendita.' },
      // «lieve»: never sent, so it takes no outcome even when the model writes one.
      FINDINGS[1],
      // No answer for a point that was sent: open, never fixed by silence.
      { ...FINDINGS[2], outcome: 'open', outcomeNote: '' },
      { id: 'P4', ...point('grave', 'La correzione ha azzerato la riserva.'), pass: 2 },
    ]);
    expect(warn).toHaveBeenCalledWith('[consulente] supervisor outcome refused', 'outcome of an unknown point: P2');
    expect(warn).toHaveBeenCalledWith('[consulente] supervisor outcome refused', 'no outcome for P3');
    expect(document.supervisor?.recheck).toMatchObject({ status: 'ready', model: 'fable' });
    expect(document.report?.finishedAt).toBe(CORRECTED_AT);
    // A new «grave» point of the second reading is flagged, not corrected.
    expect(correctionDue(document)).toBe(false);
    expect(nextTailStage(document, ['supervisor', 'correction', 'recheck'], { supervise: true, now: NOW.getTime() })).toBe('plan');
  });

  it('the second reading is refused without a correction that landed, and twice; unreadable, it leaves the points without outcome', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const done = { status: 'ready' as const, error: null, model: 'fable', startedAt: NOW, finishedAt: NOW };
    for (const document of [supervised(), corrected({ correction: { status: 'failed', error: 'x', model: null, startedAt: NOW, finishedAt: NOW } }), corrected({ recheck: done }), finishedReport()]) {
      await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'recheck', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'recheck', retryable: false, message: "Non c'è un report corretto da rileggere." });
    }
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();

    answerWith(message('Non è una lettura.'));
    const document = corrected();
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'recheck', document, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({ stage: 'recheck', retryable: true, message: 'La seconda lettura non è leggibile: i punti restano segnalati senza esito.' });
    expect(document.supervisor).toMatchObject({ status: 'ready', findings: FINDINGS, recheck: { status: 'failed' } });
    expect(document.status).toBe('ready');
    // A second reading that failed can be asked again (the page's button): it is not `ready`.
    answerWith(message(JSON.stringify({ outcomes: [], newFindings: [] })));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'recheck', document, onStage: vi.fn(), now: NOW });
    expect(document.supervisor?.recheck?.status).toBe('ready');
  });
});

// ── The user's instruments (2026-11-23): the block in the prompts, the guard on what a review rewrites ─────
describe("the user's instruments on the run", () => {
  const sub = (name: string, targetPercentage: number) => ({ name, targetPercentage });
  const withEquity = (summary: string, ...subTargets: ReturnType<typeof sub>[]) => ({ ...PROPOSAL, summary, classes: [{ ...PROPOSAL.classes[0], subTargets }, PROPOSAL.classes[1]] });
  const STRATEGY = withEquity('Strategia.', sub('Tematici', 70), sub('Mondo', 30));
  const PREVIOUS = withEquity('Report di prima.', sub('Tematici', 40), sub('Mondo', 60));
  const PINNED = { equity: { targetPercentage: 60, subCategoryConfig: { enabled: true, categories: ['Tematici'] }, subTargets: { Tematici: { targetPercentage: 100, specificAssetsEnabled: true, specificAssets: [{ name: 'Alfa', targetPercentage: 100, instrument: 'ALFA.MI' }] } } } };
  const BLOCK = 'Azioni › Tematici — asset specifici: Alfa [ALFA.MI] 100% (non posseduto)';
  const NOTE = "\n\nNota: «Tematici» resta nei target com'era: porta strumenti che hai scelto tu. Per toglierlo, togli prima quegli strumenti in Impostazioni › Allocazione.";
  const subTargetsOf = (document: AllocationAdviceDocument) => document.report?.proposal?.classes[0].subTargets.map((row) => [row.name, row.targetPercentage]);
  const searched = (): AllocationAdviceDocument => ({
    ...afterStrategy(),
    strategy: { markdown: 'S', proposal: STRATEGY as never, model: 'opus', finishedAt: NOW },
    instruments: { markdown: 'I', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW },
  });
  const reported = (): AllocationAdviceDocument => ({ ...searched(), status: 'ready', report: { markdown: 'R', proposal: PREVIOUS as never, model: 'opus', finishedAt: NOW } });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    patchMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    getMock.mockResolvedValue(null);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
    assetsMock.mockResolvedValue([]);
    settingsMock.mockResolvedValue({ targets: PINNED });
  });

  // Mutation that turned it red: the model's proposal stored as it came.
  it('a review that renames a pinned sub-target stores the strategy’s and says so at the end of the report', async () => {
    answerWith(message(reviewText(withEquity('Rivista.', sub('Temi', 50), sub('Mondo', 50)))));
    const closed = await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn() });
    expect(subTargetsOf(closed)).toEqual([['Tematici', 70], ['Mondo', 30]]);
    expect(closed.report?.proposal?.summary).toBe('Rivista.');
    expect(closed.report?.markdown).toBe(`# In una frase\nReport.${NOTE}`);
    expect(patchMock.mock.calls.at(-1)?.[1]).toMatchObject({ report: closed.report });
  });

  it('a revision is held to the PREVIOUS report, not to the strategy', async () => {
    answerWith(message(reviewText(withEquity('Su richiesta.', sub('Mondo', 100)))));
    const revised = await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: reported(), request: 'togli i tematici', onStage: vi.fn() });
    expect(subTargetsOf(revised)).toEqual([['Tematici', 40], ['Mondo', 60]]);
    expect(revised.report?.markdown).toBe(`# In una frase\nReport.${NOTE}`);
  });

  it('a pinned class gone refuses the reviewed proposal: the strategy stands', async () => {
    const gone = { ...PROPOSAL, summary: 'Senza azioni.', classes: [{ ...PROPOSAL.classes[1], targetPercentage: 100 }] };
    answerWith(message(reviewText(gone)));
    const closed = await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn() });
    expect(closed.report?.proposal?.summary).toBe('Strategia.');
    expect(closed.report?.markdown).toBe('# In una frase\nReport.');
  });

  it('with nothing pinned both store what the model wrote', async () => {
    settingsMock.mockResolvedValue({ targets: { equity: { targetPercentage: 60, subTargets: { Tematici: 100 } } } });
    answerWith(message(reviewText(withEquity('Rivista.', sub('Temi', 100)))), message(reviewText(withEquity('Su richiesta.', sub('Altri temi', 100)))));
    const closed = await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn() });
    expect(subTargetsOf(closed)).toEqual([['Temi', 100]]);
    expect(closed.report?.markdown).toBe('# In una frase\nReport.');
    const revised = await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: reported(), request: 'x', onStage: vi.fn() });
    expect(subTargetsOf(revised)).toEqual([['Altri temi', 100]]);
  });

  // Mutation that turned it red: the block left out of the context, or of a stage's own read.
  it('the strategy, the interview, the search, the review and the revision read the block, in the user turn, once', async () => {
    const round = JSON.stringify({ note: 'Nota.', satisfied: true, questions: [] });
    const calls = answerWith(message(diagnosisText), message(instrumentsText), message(reviewText(STRATEGY)), message(reviewText(PREVIOUS)), message(round));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: { ...searched(), instruments: null }, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: reported(), request: 'x', onStage: vi.fn(), now: NOW });
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW });
    expect(calls).toHaveBeenCalledTimes(5);
    for (const call of calls.mock.calls) {
      expect(userTurn(call).split(BLOCK)).toHaveLength(2);
      expect((call[0] as unknown as { system: string }).system).not.toContain('ALFA.MI');
    }
    // In the context it closes the data, after PIANO DI ACCUMULO.
    expect(userTurn(calls.mock.calls[0])).toMatch(/Nessun piano di accumulo attivo\.[^\n]*\n\n--- SCELTE DELL'UTENTE SUI TARGET/);
  });

  // 2026-12-03. Red with the block left out of either stage, and with the strategy's proposal in the revision's.
  it('a leveraged candidate: the review reads the exposure of the strategy, the revision the one of the report', async () => {
    const candidates = { sleeves: [{ assetClass: 'equity' as const, subTarget: 'Mondo', candidates: [{ name: 'ETF ornitorinco', exchange: 'XMIL', note: '', exposure: { equity: 90, bonds: 60 } }] }] };
    const withFund = (document: AllocationAdviceDocument) => ({ ...document, instruments: { ...document.instruments!, candidates } });
    const calls = answerWith(message(reviewText(STRATEGY)), message(reviewText(PREVIOUS)), message(reviewText(STRATEGY)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: withFund(searched()), onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'revise', document: withFund(reported()), request: 'x', onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn(), now: NOW });
    const line = (index: number) => userTurn(calls.mock.calls[index]).match(/Totale: esposizione [^\n]*/)?.[0];
    // 60% in equities: 30% of it in the fund, then 60% of it.
    expect(line(0)).toBe('Totale: esposizione 109% dei soldi investiti.');
    expect(line(1)).toBe('Totale: esposizione 118% dei soldi investiti.');
    expect(line(2)).toBeUndefined();
  });

  it('with nothing pinned no prompt names the block', async () => {
    settingsMock.mockResolvedValue(null);
    const calls = answerWith(message(diagnosisText), message(reviewText(STRATEGY)));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: searched(), onStage: vi.fn(), now: NOW });
    // The diagnosis's contract names the block as a rule, after the context: the DATA are the shared block.
    expect((contentOf(calls.mock.calls[0]) as TextBlock[])[0].text).not.toContain('SCELTE DELL');
    expect(userTurn(calls.mock.calls[1])).not.toContain('SCELTE DELL');
  });
});

// The review of 2026-12-08 on the run as single requests: a stream that drops leaves the server working, and
// «Riprova» sends the same request again; «Ricomincia» replaces the document under a stage still going.
describe('a request sent again, and a path replaced under a stage (2026-12-08)', () => {
  const after = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
  const halfSearched = (): AllocationAdviceDocument => ({
    ...afterStrategy(),
    stage: 'instruments',
    instruments: { markdown: '- All World: trovato.', candidates: null, model: 'sonnet', webSearchUsed: true, finishedAt: NOW, halvesDone: 1 },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    setMock.mockImplementation(async (document: unknown) => { firstWrite = structuredClone(document); });
    patchMock.mockResolvedValue(undefined);
    getMock.mockResolvedValue(null);
    archiveMock.mockResolvedValue(undefined);
    historyMock.mockResolvedValue([]);
    ytdMock.mockResolvedValue({ portfolio: EMPTY_PORTFOLIO });
    cashflowMock.mockResolvedValue(EMPTY_CASHFLOW_INPUTS);
    planMock.mockResolvedValue({ read: true, plan: null });
    assetsMock.mockResolvedValue([]);
    settingsMock.mockResolvedValue(null);
  });

  // Mutation: any of the three early returns removed — the stage is paid again and its late twin overwrites it.
  it('a head request sent again on a stage whose result is in calls no model: the numbers, the first half of the search, the review', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const numbers = await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document: afterStrategy(), onStage: vi.fn(), now: NOW });
    expect(numbers.strategy?.markdown).toBe('# La situazione\nTesto strategia.');
    const searched = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: halfSearched(), onStage: vi.fn(), now: NOW });
    expect(searched.instruments).toMatchObject({ markdown: '- All World: trovato.', halvesDone: 1 });
    patchMock.mockClear();
    const reviewed = await runAllocationAdviceStage({ userId: 'u1', stage: 'review', document: finishedReport(), onStage: vi.fn(), now: NOW });
    expect(reviewed.status).toBe('ready');
    expect(reviewed.report?.finishedAt).toBe(REPORT_AT);
    // The report is there: not even the stage is moved.
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  // A stale tab resumes a stage of a path another tab finished. Mutation: the guard removed — the finished report
  // goes back to `running` on a head stage, behind «in corso» until the page reads it as cut.
  it('a head request on a path that already has its report moves nothing and calls no model, whichever stage it names', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    for (const stage of ['strategy', 'explanation', 'instruments', 'instruments2', 'review'] as const) {
      const document = await runAllocationAdviceStage({ userId: 'u1', stage, document: finishedReport(), onStage: vi.fn(), now: NOW });
      expect(document).toMatchObject({ status: 'ready', stage: 'review' });
    }
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  // A second chain on the same path (another tab, or the path restarted with the same answers) walks the stages
  // that already landed while the search is still going. Mutation: a landed stage that «enters» itself — the
  // document goes back to that stage, the busy check no longer sees the search, and the search is paid twice.
  it('a landed stage asked again never moves the document back: the stage still going stays the one the busy check sees', async () => {
    const calls = vi.spyOn(Anthropic.Beta.Messages.prototype, 'stream');
    const searching: AllocationAdviceDocument = { ...afterStrategy(), status: 'running', stage: 'instruments', updatedAt: NOW };
    getMock.mockResolvedValue(searching);
    const onStage = vi.fn();
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: searching.answers, interview: searching.interview ?? null, onStage, now: after(30) });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document: searching, onStage, now: after(31) });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'explanation', document: searching, onStage, now: after(32) });
    expect(searching).toMatchObject({ status: 'running', stage: 'instruments' });
    expect(patchMock).not.toHaveBeenCalled();
    expect(setMock).not.toHaveBeenCalled();
    // The reader still sees each stage go by.
    expect(onStage.mock.calls.map((call) => call[0])).toEqual(['context', 'diagnosis', 'strategy', 'explanation']);
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: searching, onStage, now: after(33) })).rejects.toMatchObject({
      message: expect.stringMatching(/ancora in corso/),
      retryable: true,
    });
    expect(calls).not.toHaveBeenCalled();
  });

  // The test gap the review named. Mutation: the `halvesDone` check dropped — thirty more searches, the second half's notes twice.
  it('the second half asked again on a search already whole calls no model and leaves the notes as they are', async () => {
    const calls = answerWith(message(instrumentsText, 'end_turn', 'sonnet', true), message(instruments2Text, 'end_turn', 'sonnet', true));
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: afterStrategy(), onStage: vi.fn(), now: NOW });
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: vi.fn(), now: NOW });
    const merged = document.instruments?.markdown;
    patchMock.mockClear();
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments2', document, onStage: vi.fn(), now: NOW });
    expect(calls).toHaveBeenCalledTimes(2);
    expect(document.instruments?.markdown).toBe(merged);
    // A search already whole: nothing to write, not even the stage.
    expect(patchMock).not.toHaveBeenCalled();
  });

  // Mutation: the busy check removed — two requests on one stage, both paid, the later write over the newer data.
  it('a head request for the stage another request is still on is refused before anything is written or paid; past what a request can last it is asked again', async () => {
    const calls = answerWith(message(instrumentsText, 'end_turn', 'sonnet', true));
    const on = { ...afterStrategy(), stage: 'instruments' as const };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: on, onStage: vi.fn(), now: after(60) })).rejects.toMatchObject({
      stage: 'instruments',
      retryable: true,
      message: expect.stringMatching(/ancora in corso/),
    });
    expect(patchMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
    expect(on.status).toBe('running');
    await runAllocationAdviceStage({ userId: 'u1', stage: 'instruments', document: on, onStage: vi.fn(), now: after(301) });
    expect(calls).toHaveBeenCalledTimes(1);
    expect(on.instruments?.halvesDone).toBe(1);
  });

  // Mutation: every first request a new document — a diagnosis that landed thrown away and paid again.
  it('the first request sent again on the same answers continues the path: a diagnosis that landed is kept, one still going is not doubled, a failed one starts over', async () => {
    const calls = answerWith(message(diagnosisText, 'end_turn', 'opus'), message(diagnosisText, 'end_turn', 'opus'));
    const live = (): AllocationAdviceDocument => ({ ...afterStrategy(), stage: 'diagnosis', strategy: null });
    getMock.mockResolvedValue(live());
    const stages: string[] = [];
    const kept = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: (stage) => stages.push(stage), now: after(60) });
    expect(kept.createdAt).toBe(NOW);
    expect(kept.diagnosis?.markdown).toBe(diagnosisText);
    expect(stages).toEqual(['context', 'diagnosis']);
    expect(setMock).not.toHaveBeenCalled();
    expect(archiveMock).not.toHaveBeenCalled();
    expect(saveContextMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();

    // Still going in the request whose stream dropped.
    getMock.mockResolvedValue({ ...live(), diagnosis: null });
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: after(60) })).rejects.toMatchObject({
      stage: 'diagnosis',
      retryable: true,
      message: expect.stringMatching(/ancora in corso/),
    });
    expect(setMock).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();

    // Failed: the path starts over, on a new document.
    getMock.mockResolvedValue({ ...live(), diagnosis: null, status: 'failed' });
    const fresh = await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: after(60) });
    expect(setMock).toHaveBeenCalledTimes(1);
    expect(fresh.createdAt).toEqual(after(60));

    // Other answers: a new path, even over a diagnosis that landed.
    getMock.mockResolvedValue(live());
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: { ...ANSWERS, age: 36 }, onStage: vi.fn(), now: after(60) });
    expect(setMock).toHaveBeenCalledTimes(2);
    expect(calls).toHaveBeenCalledTimes(2);
  });

  // The live document of a retry is the failed new path: the plan in force is the archive's first.
  // Mutation: `priorPlanOf(previous)` — the whole path, context saved once, never reads the plan in force.
  it('a diagnosis asked again after it failed, and a round asked after a path that failed, still read the plan in force from the archive', async () => {
    const applied: AllocationAdviceDocument = {
      ...afterStrategy(),
      status: 'applied',
      createdAt: new Date('2026-09-01T10:00:00.000Z'),
      report: { markdown: '# Report\nIl piano di prima.', proposal: PROPOSAL as never, model: 'opus', finishedAt: NOW },
      applied: { at: NOW, targetsWritten: true, rolesChanged: 0, goalsWritten: 0 },
    };
    historyMock.mockResolvedValue([applied]);
    getMock.mockResolvedValue({ ...afterStrategy(), status: 'failed', stage: 'diagnosis', diagnosis: null, strategy: null, answers: { ...ANSWERS, age: 50 } });
    const calls = answerWith(message(diagnosisText, 'end_turn', 'opus'), message(JSON.stringify({ note: 'Basta così.', satisfied: true, questions: [] })));
    await runAllocationAdviceStage({ userId: 'u1', stage: 'diagnosis', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(userTurn(calls.mock.calls[0])).toContain('--- IL PIANO IN VIGORE E IL PERCHÉ (il report del percorso precedente, del 2026-10-20; applicato alle impostazioni il 2026-10-20');
    await runInterviewRound({ userId: 'u1', answers: ANSWERS, previousRounds: [], onRound: vi.fn(), now: NOW }).catch(() => undefined);
    expect(String((calls.mock.calls[1][0] as unknown as { messages: { content: string }[] }).messages[0].content)).toContain('--- IL PIANO IN VIGORE E IL PERCHÉ');
  });

  // Mutation: a write keyed by the account alone — a stage of the path before lands on the one that replaced it.
  it('every write of a path names it, and a path replaced meanwhile stops its stage before the model is paid', async () => {
    const calls = answerWith(...runAnswers());
    await runAllocationAdvice({ userId: 'u1', answers: ANSWERS, onStage: vi.fn(), now: NOW });
    expect(patchMock.mock.calls.length).toBeGreaterThan(10);
    for (const call of patchMock.mock.calls) expect(call[2]).toMatchObject({ pathCreatedAt: NOW });

    // The store answers false: the document is another path's now (or gone).
    patchMock.mockResolvedValue(false);
    calls.mockClear();
    const replaced = { ...afterStrategy(), stage: 'diagnosis' as const, strategy: null };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'strategy', document: replaced, onStage: vi.fn(), now: NOW })).rejects.toMatchObject({
      stage: 'strategy',
      retryable: false,
      message: expect.stringMatching(/un altro percorso/),
    });
    expect(calls).not.toHaveBeenCalled();
  });

  // Mutation: the document left `running` — the plan, the supervisor and a new revision refused for a day.
  it('a revision the platform cut is put back on the report it found before the next request reads the document', async () => {
    answerWith(message(planText, 'end_turn', 'opus'));
    const cut: AllocationAdviceDocument = { ...finishedReport(), status: 'running', stage: 'review', updatedAt: NOW };
    const document = await runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: cut, onStage: vi.fn(), now: after(331) });
    expect(patchMock.mock.calls[0][1]).toEqual({ status: 'ready' });
    expect(patchMock.mock.calls[0][2]).toMatchObject({ keepUpdatedAt: true });
    expect(document.status).toBe('ready');
    expect(document.operatingPlan?.status).toBe('ready');
    // Still within what a request can last: the revision may be going, nothing is healed and the plan is refused.
    patchMock.mockClear();
    const going: AllocationAdviceDocument = { ...finishedReport(), status: 'running', stage: 'review', updatedAt: NOW };
    await expect(runAllocationAdviceStage({ userId: 'u1', stage: 'plan', document: going, onStage: vi.fn(), now: after(60) })).rejects.toMatchObject({ stage: 'plan' });
    expect(patchMock).not.toHaveBeenCalled();
  });
});
