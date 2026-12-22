import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import {
  ALLOCATION_ADVICE_INSTRUMENTS_EFFORT,
  ALLOCATION_ADVICE_INSTRUMENTS_MODEL,
  ALLOCATION_ADVICE_STRATEGY_EFFORT,
  ALLOCATION_ADVICE_STRATEGY_MODEL,
  ALLOCATION_ADVICE_SUPERVISOR_EFFORT,
  ALLOCATION_ADVICE_SUPERVISOR_MODEL,
  SERVER_SIDE_FALLBACK_BETA,
} from '@/lib/constants/aiModels';
import { buildAssistantYtdContext, fetchSettings } from '@/lib/services/assistantMonthContextService';
import { getUserAssetsAdmin } from '@/lib/server/assetAdminRepository';
import { calculateAssetValue } from '@/lib/services/assetService';
import { compareAllocations } from '@/lib/services/assetAllocationService';
import { unitPriceEur } from '@/lib/utils/costBasisEur';
import { isPlanSourceAccount, resolveInvestmentAccountId, resolvePlanReserve } from '@/lib/utils/accumulationPlanUtils';
import { addMonths, monthLabelLong, toMonthKey } from '@/lib/utils/planMonths';
import { buildTargetsFromProposal, currentAllocationOnBase, describeRestoredPins, restorePinnedSubTargets } from '@/lib/utils/allocationAdviceApply';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { formatUserPinsForPrompt } from '@/lib/utils/targetInstruments';
import { buildOperatingPlanFacts } from '@/lib/utils/operatingPlanFacts';
import { reconcileOperatingPlan } from '@/lib/utils/operatingPlan';
import { operatingPlanAnswerSchema, parseOperatingPlanAnswer } from '@/lib/utils/operatingPlanSchema';
import { readCashflowBlockForPrompt } from '@/lib/server/assistant/cashflowBlockPrompt';
import { formatBundleForPrompt, formatPortfolioForPrompt } from '@/lib/server/assistant/prompts';
import {
  buildCorrectionPrompt,
  buildRemediesPrompt,
  buildDiagnosisPrompt,
  buildInstrumentsPrompt,
  buildInterviewPrompt,
  buildPlanPrompt,
  buildExplanationPrompt,
  buildProposalPrompt,
  buildReviewPrompt,
  buildRevisionPrompt,
  buildStrategyContext,
  buildSupervisorPrompt,
  buildSupervisorRecheckPrompt,
  formatAccumulationPlanForPrompt,
  formatOperatingPlanFacts,
  formatProposalExposure,
  formatSavedListings,
  instrumentSleeveHalves,
  type ConsulentePromptParts,
  type SupervisorBlocks,
} from './prompts';
import { correctionDue, correctionPoints, describeCorrectionRevision, nextTailStage, pathCanCorrect, remediesDue, secondHalfDue, supervisorOf, supervisorStepRunning } from '@/lib/utils/adviceSupervisor';
import { parseSupervisorAnswer, parseSupervisorRecheck, supervisorAnswerSchema, supervisorRecheckSchema } from '@/lib/utils/adviceSupervisorSchema';
import { describeInnerWeightChange, innerWeightChanges } from '@/lib/utils/adviceInnerWeights';
import { computeProposalExposure, planAppliedTargets } from '@/lib/utils/proposalExposure';
import { readAccumulationPlanForAdvice } from './accumulationPlan';
import {
  archiveAllocationAdviceAdmin,
  getAllocationAdviceAdmin,
  listAllocationAdviceHistoryAdmin,
  patchAllocationAdviceAdmin,
  readAdviceContextAdmin,
  saveAdviceContextAdmin,
  setAllocationAdviceAdmin,
} from './store';
import {
  ALLOCATION_PROPOSAL_BLOCK,
  INSTRUMENT_CANDIDATES_BLOCK,
  allocationAdviceAnswerSchema,
  allocationAdviceNumbersSchema,
  interviewRoundSchema,
  parseAllocationAnswer,
  parseAllocationNumbers,
  parseInstrumentCandidatesLenient,
  parseInterviewRound,
  stripFencedBlocks,
  type AllocationAdviceAnswers,
  type AllocationAdviceProposal,
  type InstrumentCandidates,
} from '@/lib/utils/allocationAdviceProposal';
import {
  ALLOCATION_ADVICE_HISTORY_LIMIT,
  ALLOCATION_ADVICE_HEAD_STAGES,
  ALLOCATION_ADVICE_TAIL_STAGES,
  type AllocationAdviceDocument,
  type AllocationAdviceInstruments,
  type AllocationAdviceInterview,
  type AllocationAdviceInterviewRound,
  type AllocationAdviceOperatingPlan,
  type AllocationAdvicePreviousPaths,
  type AllocationAdvicePriorPlan,
  type AllocationAdviceReport,
  type AllocationAdviceRunStage,
  type AllocationAdviceStage,
  type AllocationAdviceSupervisor,
  type AllocationAdviceTailStage,
  type AllocationAdviceUsage,
  type SupervisorFinding,
  type SupervisorRemedies,
  type SupervisorStep,
} from '@/types/allocationAdvice';
import { headStageBusy, isSamePathRequest, mergeInstrumentHalves, priorPlanOf, resumeStageOf, settleCutRevision } from '@/lib/utils/allocationAdviceDocument';
import { formatBondTermsBlock } from '@/lib/utils/allocationAdviceBonds';
import type { Asset, AssetAllocationTarget } from '@/types/assets';
import type { AssistantPortfolioContext } from '@/lib/utils/assistantPortfolioContext';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { adminDb } from '@/lib/firebase/admin';
import { readDailyPoints } from '@/lib/server/dailySnapshotStore';
import { isoDaysBefore } from '@/lib/utils/dailySnapshot';
import { DAILY_BLOCK_DAYS, formatDailyBlockForPrompt } from '@/lib/utils/dailyBlock';

/**
 * The Consulente's run (2026-10-20): the context, then the model calls in series — the
 * strategy on Opus 5.6, the instruments on Sonnet 5.6 with web search, the review on Opus 5.6
 * and, since 2026-11-19, the operating plan on Opus 5.6 — each persisted as soon as it lands, so a reload mid-run shows where the run is and a run
 * the platform cut leaves what it had reached. Each call is its OWN request from the client
 * (`runAllocationAdviceStage`): see the note above it.
 *
 * Since 2026-12-08 (doc/guide/consulente.md § The run, consulente-supervisore.md): the strategy is two calls
 * on one saved context — the diagnosis in prose, then the proposal in numbers, the second reading the first's
 * prefix from the cache —; the search is two requests, a half of the sub-targets each; and on the finished
 * report a supervisor on Fable 5.2 raises points, asks ONE correction per path when a point is not «lieve»,
 * and rereads the corrected report once. Like the plan, the supervisor has its own status and never fails the run.
 *
 * Every call streams and is read to its end: the SDK's HTTP timeout never counts against a
 * 32 000-token answer, and the final message carries the `stop_reason` the surface must read
 * (a `max_tokens` cut or a `refusal` is a failed stage, said in the product's words — never a
 * half proposal parsed as whole). The strategy and the review answer as a structured output
 * (markdown + proposal, `allocationAdviceAnswerSchema`); the instrument search keeps its fenced
 * block, because web search answers with citations and structured outputs refuse them. Both
 * models opt into the server-side fallback (aiModels.ts).
 *
 * The interview (2026-11-08; doc/guide/consulente.md § The run) is a request of its own,
 * `runInterviewRound`: one call on Opus 5.6 that reads the strategy's context and answers a round
 * of questions as a structured output. It never enters `runAllocationAdviceStage` and writes
 * nothing — the rounds live in the browser's draft until the strategy's body carries them.
 */

/**
 * Output budget per call: thinking AND text; a proposal with its block is a few thousand tokens, the rest is
 * reasoning. Each half of the strategy has the whole budget (2026-12-08: one call for both was cut at it).
 */
export const ALLOCATION_ADVICE_MAX_TOKENS = 32000;
/** The diagnosis is prose with no structure to close: the same budget, most of it reasoning. */
export const ALLOCATION_ADVICE_DIAGNOSIS_MAX_TOKENS = 32000;
/** The supervisor's readings, each half of the first included: a list of points, and the reasoning of a model whose thinking is always on. */
export const ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS = 32000;
/** An interview round is a note and at most four questions: half the strategy's budget, most of it reasoning. */
export const ALLOCATION_ADVICE_INTERVIEW_MAX_TOKENS = 16000;
/** The operating plan (2026-11-19) is one object of a few dozen rows: the interview's budget. */
export const ALLOCATION_ADVICE_PLAN_MAX_TOKENS = 16000;
/**
 * How many searches ONE request of the instrument agent may run. Twelve ran out on a lived portfolio
 * (2026-10-20: two left unverified «perché il limite di ricerche è finito prima»), twenty on another
 * (2026-12-07): since 2026-12-08 the search is two requests on a half of the sub-targets each, thirty
 * searches apiece (owner: one run a year, the quality first).
 */
export const ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES = 30;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

export interface RunAllocationAdviceArgs {
  userId: string;
  answers: AllocationAdviceAnswers;
  onStage: (stage: AllocationAdviceStage) => void;
  now?: Date;
}

interface CollectedAnswer {
  text: string;
  stopReason: string | null;
  model: string;
  webSearchUsed: boolean;
  /** Summed over the call's turns (a paused search is several). */
  usage: AllocationAdviceUsage;
}

/** The stage a model call belongs to: one of the run's, or the interview, which no document holds. */
type CallStage = AllocationAdviceStage | 'interview';

/** An agent that did not finish: the stage it was in and the product's sentence for it. */
export class AllocationAdviceStageError extends Error {
  stage: CallStage;
  retryable: boolean;

  constructor(stage: CallStage, message: string, retryable = false) {
    super(message);
    this.name = 'AllocationAdviceStageError';
    this.stage = stage;
    this.retryable = retryable;
  }
}

/**
 * How many times a stage resumes a turn the server paused. With web search the server runs its
 * own tool loop and stops it at a cap with `stop_reason: 'pause_turn'`; the turn is resumed by
 * sending the paused answer back as the assistant's message, with no new user text. Before
 * 2026-10-23 a pause failed the stage and «Riprova» redid every search.
 */
export const ALLOCATION_ADVICE_MAX_CONTINUATIONS = 3;

/**
 * The structured answer of the strategy and the review: the wire form of
 * `allocationAdviceAnswerSchema`. Only `type` and `schema` go out: the helper's `parse` would
 * make the SDK throw on a proposal that breaks a sum, where the run keeps the markdown instead.
 */
const ALLOCATION_ANSWER_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(allocationAdviceAnswerSchema).schema };
/** The strategy's numbers: the proposal alone (`allocationAdviceNumbersSchema`, 2026-12-08). */
const ALLOCATION_NUMBERS_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(allocationAdviceNumbersSchema).schema };
/** The interview round's wire form (`interviewRoundSchema`): `note` first, so the model reads before it asks. */
const INTERVIEW_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(interviewRoundSchema).schema };
/** The operating plan's wire form (`operatingPlanAnswerSchema`, 2026-11-19): optional keys only, no record. */
const OPERATING_PLAN_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(operatingPlanAnswerSchema).schema };
/** The supervisor's two wire forms (2026-12-08): the points, and the outcome of each after the correction. */
const SUPERVISOR_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(supervisorAnswerSchema).schema };
const SUPERVISOR_RECHECK_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(supervisorRecheckSchema).schema };

/** A stage's answer is usable only when the model finished on its own. */
function assertFinished(stage: CallStage, answer: CollectedAnswer): void {
  if (answer.stopReason === 'end_turn' || answer.stopReason === 'stop_sequence') return;
  if (answer.stopReason === 'refusal') {
    throw new AllocationAdviceStageError(stage, 'Il modello ha rifiutato di rispondere su questi dati. Riprova riformulando le note del percorso.');
  }
  if (answer.stopReason === 'max_tokens') {
    throw new AllocationAdviceStageError(stage, 'La risposta del modello ha superato il limite di lunghezza. Riprova: di norma la seconda corsa rientra.', true);
  }
  throw new AllocationAdviceStageError(stage, 'La risposta del modello si è interrotta prima della fine. Riprova fra qualche istante.', true);
}

interface ModelCall {
  model: string;
  /** `shared`, when present, goes first in the user turn as its own block. */
  prompt: ConsulentePromptParts;
  effort: 'low' | 'medium' | 'high';
  /** Web search: the instrument stage only — its citations rule out a structured answer. */
  webSearch?: boolean;
  /** The structured answer's wire schema: the strategy, the review and the revision (`ALLOCATION_ANSWER_FORMAT`), the interview (`INTERVIEW_FORMAT`), the plan (`OPERATING_PLAN_FORMAT`). */
  format?: { type: 'json_schema'; schema: Record<string, unknown> };
  /** The output budget; `ALLOCATION_ADVICE_MAX_TOKENS` when absent. */
  maxTokens?: number;
}

/**
 * One stage's model call, streamed and read to its end by the SDK's accumulator (`finalMessage`):
 * the text, the stop reason, and the model that answered — after a mid-stream fallback the
 * accumulator names the model that finished, not the one that declined. A paused turn is resumed
 * up to `ALLOCATION_ADVICE_MAX_CONTINUATIONS` times, its text kept.
 */
async function callModel(stage: CallStage, call: ModelCall): Promise<CollectedAnswer> {
  // The shared context first, what differs between the two halves of the strategy after it. NO cache breakpoint
  // (owner, 2026-12-08): the proposal answers with a structured format and the diagnosis in prose, and a changed
  // `output_config.format` invalidates the prompt cache — the second half could never read what the first wrote,
  // and a breakpoint would only add the cache write's premium. The layout stays: one schema for both halves
  // would make the prefix identical, and the breakpoint would be one line here.
  const content: Anthropic.Beta.BetaMessageParam['content'] = call.prompt.shared
    ? [
        { type: 'text', text: call.prompt.shared },
        { type: 'text', text: call.prompt.userContent },
      ]
    : call.prompt.userContent;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content }];
  const texts: string[] = [];
  let webSearchUsed = false;
  const startedAt = Date.now();
  const usage: AllocationAdviceUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0, seconds: 0 };
  for (let turn = 0; ; turn++) {
    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await anthropic.beta.messages
        .stream({
          model: call.model,
          betas: [SERVER_SIDE_FALLBACK_BETA],
          fallbacks: 'default',
          max_tokens: call.maxTokens ?? ALLOCATION_ADVICE_MAX_TOKENS,
          system: call.prompt.system,
          thinking: { type: 'adaptive' },
          output_config: { effort: call.effort, ...(call.format ? { format: call.format } : {}) },
          ...(call.webSearch
            ? {
                tools: [
                  {
                    type: 'web_search_20260209',
                    name: 'web_search',
                    max_uses: ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES,
                  } satisfies Anthropic.Beta.BetaWebSearchTool20260209,
                ],
              }
            : {}),
          messages: [...messages],
        })
        .finalMessage();
    } catch (error) {
      const type = error instanceof Anthropic.APIError ? error.type : undefined;
      if (type === 'overloaded_error' || (error instanceof Anthropic.APIError && error.status === 429)) {
        throw new AllocationAdviceStageError(stage, 'I server AI sono temporaneamente sovraccarichi. Riprova tra qualche minuto.', true);
      }
      console.error(`[consulente] ${stage} failed`, error);
      throw new AllocationAdviceStageError(stage, 'Il servizio AI non ha risposto. Riprova fra qualche istante.', true);
    }
    for (const block of message.content) {
      if (block.type === 'text') texts.push(block.text);
      if (block.type === 'server_tool_use') webSearchUsed = true;
      if (block.type === 'fallback') console.info(`[consulente] ${block.from.model} declined; ${block.to.model} continued`);
    }
    usage.inputTokens += message.usage?.input_tokens ?? 0;
    usage.outputTokens += message.usage?.output_tokens ?? 0;
    usage.cacheReadTokens += message.usage?.cache_read_input_tokens ?? 0;
    usage.cacheWriteTokens += message.usage?.cache_creation_input_tokens ?? 0;
    usage.webSearches += message.usage?.server_tool_use?.web_search_requests ?? 0;
    if (message.stop_reason === 'pause_turn' && turn < ALLOCATION_ADVICE_MAX_CONTINUATIONS) {
      // The paused answer goes back unchanged — thinking, tool and fallback blocks included.
      messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }
    usage.seconds = Math.round((Date.now() - startedAt) / 1000);
    usage.textChars = texts.reduce((sum, text) => sum + text.length, 0);
    // Counts only, never a figure of the user's: what the run's measures and a cache that stopped answering are read from.
    console.info('[consulente] usage', { stage, model: message.model, stop: message.stop_reason, ...usage });
    const answer: CollectedAnswer = { text: texts.join('').trim(), stopReason: message.stop_reason, model: message.model, webSearchUsed, usage };
    assertFinished(stage, answer);
    return answer;
  }
}

// ─── The run, one request per stage ─────────────────────────────────────────────
//
// Vercel's Hobby plan stops a function at 300 s (60 s without Fluid compute), and the owner's
// third run took 396 s in ONE request — the strategy alone 210 s (2026-10-20). So a run is
// one request per model call, each its own function invocation under the ceiling:
// `runAllocationAdviceStage` runs ONE stage on the persisted document and the client chains
// them (`useConsulenteRun`); a failed stage is retried from that stage, never from scratch.
// The HEAD (diagnosis · strategy · explanation · instruments · instruments2 · review) moves the document and a
// failure stops it; the TAIL (supervisor · remedies · correction · recheck · plan) works on the finished report,
// each on a status of its own. `runAllocationAdvice` is all of them in sequence for a caller with no ceiling (and the tests).

export interface RunAllocationAdviceStageArgs {
  userId: string;
  stage: AllocationAdviceRunStage;
  /** Required by the diagnosis (it creates the document); the others read the document's. */
  answers?: AllocationAdviceAnswers;
  /** The document the stage continues; read from the store when absent. */
  document?: AllocationAdviceDocument | null;
  /** «Chiedi una modifica»: what the user asked on the finished report; required by `revise`. */
  request?: string;
  /** The interview (2026-11-08): the path's rounds for the diagnosis, the revision's round for `revise`; null or absent when none. */
  interview?: AllocationAdviceInterview | null;
  onStage: (stage: AllocationAdviceStage) => void;
  now?: Date;
}

/** The document's stage a request belongs to: a revision is the review again; every other is its own row. */
function documentStageOf(stage: AllocationAdviceRunStage): AllocationAdviceStage {
  return stage === 'revise' ? 'review' : stage;
}

const isTailStage = (stage: AllocationAdviceRunStage): stage is AllocationAdviceTailStage => (ALLOCATION_ADVICE_TAIL_STAGES as readonly string[]).includes(stage);

/** An agent's text with its fenced block put back, so the next agent reads it as it was answered. */
function withBlock(markdown: string, language: string, block: unknown): string {
  if (block === null || block === undefined) return markdown;
  return `${markdown}\n\n\`\`\`${language}\n${JSON.stringify(block)}\n\`\`\``;
}

/** The path's document, written by the diagnosis; the interview's ONLY writer (2026-11-08): no round writes before it. */
function newDocument(userId: string, answers: AllocationAdviceAnswers, now: Date, interview: AllocationAdviceInterview | null = null): AllocationAdviceDocument {
  return {
    userId,
    status: 'running',
    answers,
    stage: 'context',
    createdAt: now,
    updatedAt: now,
    startedAt: now,
    diagnosis: null,
    strategy: null,
    instruments: null,
    report: null,
    error: null,
    applied: null,
    interview,
    revisionInterview: null,
  };
}

/**
 * The OBBLIGAZIONI block (2026-11-08, the owner's addition after the interview's phase F on the mirror): the single
 * bonds' maturities from the portfolio context and the bond ETFs by value and role. No duration and no
 * Yahoo read since 2026-11-20: Yahoo's proved wrong on real ETFs, the second agent verifies it (allocationAdviceBonds.ts).
 */
function readBondTermsBlock(portfolio: AssistantPortfolioContext, now: Date): string {
  return formatBondTermsBlock({ holdings: portfolio.holdings, coupons: portfolio.dividends.coupons, todayIso: getItalyDateIso(now) }).join('\n');
}

/**
 * The paths before this one (2026-11-08): the live document when it has a report — during the
 * interview nothing has replaced it yet, at the strategy it is read before the new one — then the
 * archive, the most recent first, cut at `ALLOCATION_ADVICE_HISTORY_LIMIT`. A failed archive read
 * never fails a path: the block says it and lists the live one alone.
 */
async function readPreviousPaths(userId: string, live: AllocationAdviceDocument | null): Promise<AllocationAdvicePreviousPaths> {
  let archived: AllocationAdviceDocument[] = [];
  let archiveRead = true;
  try {
    archived = await listAllocationAdviceHistoryAdmin(userId, ALLOCATION_ADVICE_HISTORY_LIMIT);
  } catch (error) {
    archiveRead = false;
    console.error('[consulente] history not read', error);
  }
  return { paths: [...(live?.report ? [live] : []), ...archived].slice(0, ALLOCATION_ADVICE_HISTORY_LIMIT), archiveRead };
}

/** The document a new path replaces goes to the archive when it has a report; a failed copy is logged, never the path's failure. */
async function archivePreviousPath(previous: AllocationAdviceDocument | null): Promise<void> {
  if (!previous?.report) return;
  try {
    await archiveAllocationAdviceAdmin(previous);
  } catch (error) {
    console.error('[consulente] previous path not archived', error);
  }
}

/**
 * What the user pinned on the targets — specific assets with their weight, a «Ticker o ISIN» — and its
 * block (2026-11-23), `''` with nothing pinned. Read from the targets document, never from the context's
 * rows: an account with nothing invested has no rows and still has pins.
 */
async function readUserPins(userId: string): Promise<{ targets: AssetAllocationTarget | null; assets: Asset[]; block: string }> {
  const [settings, assets] = await Promise.all([fetchSettings(userId), getUserAssetsAdmin(userId)]);
  const targets = settings?.targets ?? null;
  return { targets, assets, block: formatUserPinsForPrompt(targets, assets, (cls) => ASSET_CLASS_LABELS[cls] ?? cls).join('\n') };
}

/** What «Applica» would rewrite inside the classes on the proposal under review, in euro (2026-12-08); none without today's targets. */
function innerWeightSentences(proposal: AllocationAdviceProposal, candidates: InstrumentCandidates | null, pins: { targets: AssetAllocationTarget | null; assets: Asset[] }): string[] {
  const applied = planAppliedTargets(proposal, { candidates, assets: pins.assets, userTargets: pins.targets }).targets;
  const baseEur = currentAllocationOnBase(pins.assets, calculateAssetValue).baseTotal;
  return innerWeightChanges(pins.targets, applied, baseEur).map((change) => describeInnerWeightChange(change, (cls) => ASSET_CLASS_LABELS[cls] ?? cls));
}

/** What the proposal under review puts in each class once leverage counts; '' when every instrument is plain (2026-12-03). */
function exposureBlock(proposal: AllocationAdviceProposal, candidates: InstrumentCandidates | null, pins: { targets: AssetAllocationTarget | null; assets: Asset[] }): string {
  return formatProposalExposure(computeProposalExposure(proposal, { candidates, assets: pins.assets, userTargets: pins.targets }));
}

/**
 * The report a review or a revision stores. The proposal is the model's when valid, `reference` otherwise
 * (a review that breaks a sum loses its structure, never the proposal); a level that carries the user's
 * pins keeps its exact name whatever the model wrote, and the markdown says when it was put back
 * (owner, 2026-11-23).
 */
function reportFromReview(stage: 'review' | 'revision' | 'correction', answer: CollectedAnswer, reference: AllocationAdviceProposal | null, userTargets: AssetAllocationTarget | null): NonNullable<AllocationAdviceDocument['report']> {
  const reviewed = parseAllocationAnswer(answer.text);
  if (reviewed && !reviewed.proposal) console.warn(`[consulente] ${stage} proposal refused`, reviewed.refused);
  let proposal = reviewed?.proposal ?? reference;
  let markdown = reviewed?.markdown ?? answer.text;
  if (reviewed?.proposal && reference) {
    const guarded = restorePinnedSubTargets(reviewed.proposal, reference, userTargets);
    if (!guarded) console.warn(`[consulente] ${stage} proposal refused`, 'a class with pinned instruments is gone');
    proposal = guarded?.proposal ?? reference;
    if (guarded && guarded.restored.length > 0) {
      console.warn('[consulente] pinned sub-targets restored', guarded.restored);
      markdown = `${markdown}\n\n${describeRestoredPins(guarded.restored)}`;
    }
  }
  return { markdown, proposal, model: answer.model, finishedAt: new Date(), usage: answer.usage };
}

/** The first agent's text as the review reads it: the diagnosis, then the proposal's prose with its block put back. */
function strategyTextOf(document: AllocationAdviceDocument): string {
  const strategy = document.strategy;
  if (!strategy) return '';
  return withBlock([document.diagnosis?.markdown, strategy.markdown].filter(Boolean).join('\n\n'), ALLOCATION_PROPOSAL_BLOCK, strategy.proposal);
}

/**
 * The path's context for a call after the diagnosis: the text it saved FOR THIS PATH (the store keeps one per
 * account: a save that failed leaves the path before's), or — a path of before 2026-12-08, a
 * save that failed — built again from today's data with the archive's paths (the path before this one is the
 * archive's first: it was copied there before this document replaced it). The fallback never fails the stage.
 */
async function readPathContext(document: AllocationAdviceDocument, now: Date): Promise<string> {
  const saved = await readAdviceContextAdmin(document.userId).catch((error: unknown) => {
    console.error('[consulente] context not read', error);
    return null;
  });
  if (saved && saved.pathCreatedAt?.getTime() === document.createdAt.getTime()) return saved.text;
  const [{ dataBlock, cashflowBlock }, previousPaths] = await Promise.all([buildConsulenteContext(document.userId, now), readPreviousPaths(document.userId, null)]);
  return buildStrategyContext(document.answers, dataBlock, { priorPlan: priorPlanOf(previousPaths.paths[0] ?? null), cashflowBlock, interview: document.interview, previousPaths });
}

/**
 * The strategy's context, read once per call: the YTD bundle, the fullest picture of the year
 * the app has, with every portfolio block the assistant reads, and under it the OBBLIGAZIONI
 * block (2026-11-08); beside them the CASHFLOW 12 MESI block (2026-11), on its own read of the
 * whole history. Shared by the strategy and the interview (2026-11-08), so a round reads exactly
 * the strategy's data. A failed read rejects here and fails the caller, retryable: never a
 * strategy on a silent empty cashflow. The PIANO DI ACCUMULO block (2026-11-12) is the one read
 * that never fails the caller: a failed read prints its own sentence. The user's pins close the
 * block, only when there are any (2026-11-23).
 */
async function buildConsulenteContext(userId: string, now: Date): Promise<{ dataBlock: string; cashflowBlock: string }> {
  const todayIso = getItalyDateIso(now);
  const [bundle, cashflowBlock, planRead, daily, pins] = await Promise.all([
    buildAssistantYtdContext(userId),
    readCashflowBlockForPrompt(userId, now),
    readAccumulationPlanForAdvice(userId, now),
    // The last 30 days (2026-11-30): a failed read is the block's «non è stato letto», never the run's failure.
    readDailyPoints(adminDb, userId, isoDaysBefore(todayIso, DAILY_BLOCK_DAYS - 1), todayIso).catch(() => null),
    readUserPins(userId),
  ]);
  const bondBlock = readBondTermsBlock(bundle.portfolio, now);
  const dailyBlock = formatDailyBlockForPrompt(daily).join('\n');
  const pinsBlock = pins.block ? `\n\n${pins.block}` : '';
  return { dataBlock: `${formatBundleForPrompt(bundle)}\n\n${bondBlock}\n\n${dailyBlock}\n\n${formatAccumulationPlanForPrompt(planRead)}${pinsBlock}`, cashflowBlock };
}

const PATH_REPLACED = 'Su questo account è partito un altro percorso: questo si ferma qui.';
const STAGE_BUSY = "Questa fase è ancora in corso in un'altra richiesta: attendi che finisca, poi riprova.";

type PatchOptions = { keepUpdatedAt?: boolean; onlyIf?: (live: AllocationAdviceDocument) => boolean };

/**
 * A write of THIS path (2026-12-08): the store looks at the document in the same transaction and refuses the
 * write — false — when it is another path's by now, gone, or `onlyIf` no longer holds. The document is one per
 * account: a request whose reader left keeps working, and without the path's name its result landed on the path
 * «Ricomincia» had started meanwhile.
 */
function patchPath(document: AllocationAdviceDocument, patch: Partial<AllocationAdviceDocument>, options: PatchOptions = {}): Promise<boolean> {
  return patchAllocationAdviceAdmin(document.userId, patch, { ...options, pathCreatedAt: document.createdAt });
}

/** A write of the head: refused, the path was replaced — the stage stops there, before or after its call. */
async function writeHead(document: AllocationAdviceDocument, stage: AllocationAdviceStage, patch: Partial<AllocationAdviceDocument>): Promise<void> {
  if ((await patchPath(document, patch)) === false) throw new AllocationAdviceStageError(stage, PATH_REPLACED, false);
}

/** The stage begins: the document says so before the model is called, so a cut leaves it there. */
async function enterStage(document: AllocationAdviceDocument, stage: AllocationAdviceStage, onStage: (stage: AllocationAdviceStage) => void): Promise<void> {
  document.stage = stage;
  document.status = 'running';
  document.error = null;
  await writeHead(document, stage, { stage, status: 'running', error: null });
  onStage(stage);
}

/**
 * A head request sent again on a stage whose result the document already holds (2026-12-08): a stream that
 * dropped left the server working, the result landed, and «Riprova» asks the same stage — which calls no model
 * and WRITES NOTHING. The same for all: the diagnosis, the numbers, the text, the search. It only tells its
 * reader the stage went by: «entering» it would move the document BACK to a stage it left — a second chain on
 * the same path (another tab, the path restarted with the same answers) walking the landed stages would put the
 * document on each of them, the busy check would stop seeing the stage really going, and that stage would be
 * paid twice.
 */
function reenterLanded(stage: AllocationAdviceStage, onStage: (stage: AllocationAdviceStage) => void): void {
  onStage(stage);
}

/**
 * The strategy's first half (2026-12-08): builds the path's context, saves it for the calls after it, and asks
 * the diagnosis in prose. A context that cannot be saved is logged and the path goes on (`readPathContext`).
 */
async function runDiagnosis(
  document: AllocationAdviceDocument,
  onStage: (stage: AllocationAdviceStage) => void,
  priorPlan: AllocationAdvicePriorPlan | null,
  now: Date,
  previousPaths: AllocationAdvicePreviousPaths | null = null
): Promise<void> {
  if (document.diagnosis) return reenterLanded('diagnosis', onStage);
  const { dataBlock, cashflowBlock } = await buildConsulenteContext(document.userId, now);
  const context = buildStrategyContext(document.answers, dataBlock, { priorPlan, cashflowBlock, interview: document.interview, previousPaths });
  await saveAdviceContextAdmin(document.userId, context, document.createdAt).catch((error: unknown) => console.error('[consulente] context not saved', error));
  await enterStage(document, 'diagnosis', onStage);
  const answer = await callModel('diagnosis', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildDiagnosisPrompt(context),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
    maxTokens: ALLOCATION_ADVICE_DIAGNOSIS_MAX_TOKENS,
  });
  if (answer.text === '') throw new AllocationAdviceStageError('diagnosis', 'Il modello non ha scritto la diagnosi. Riprova: di norma la seconda corsa rientra.', true);
  document.diagnosis = { markdown: answer.text, model: answer.model, finishedAt: new Date(), usage: answer.usage };
  await writeHead(document, 'diagnosis', { diagnosis: document.diagnosis });
}

/** The strategy's second half: the proposal in numbers, on the saved context (the cache's prefix) with the diagnosis in front. */
async function runStrategy(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const diagnosis = document.diagnosis;
  if (!diagnosis) throw new AllocationAdviceStageError('strategy', 'Manca la diagnosi da cui partire. Avvia di nuovo la ricerca.', false);
  if (document.strategy?.proposal) return reenterLanded('strategy', onStage);
  const context = await readPathContext(document, now);
  await enterStage(document, 'strategy', onStage);
  const answer = await callModel('strategy', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildProposalPrompt(context, diagnosis.markdown),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
    format: ALLOCATION_NUMBERS_FORMAT,
  });
  const parsed = parseAllocationNumbers(answer.text);
  if (!parsed?.proposal) {
    // The shape is the API's; what fails here is a sum or a bound it does not enforce.
    console.warn('[consulente] strategy proposal refused', parsed ? parsed.refused : 'not the answer object');
    throw new AllocationAdviceStageError('strategy', 'Il modello non ha prodotto una proposta leggibile. Riprova: di norma la seconda corsa rientra.', true);
  }
  // The numbers alone: their text is the next request's (`runExplanation`), and until it lands the strategy is marked.
  document.strategy = { markdown: '', proposal: parsed.proposal, model: answer.model, finishedAt: new Date(), usage: answer.usage, textPending: true };
  await writeHead(document, 'strategy', { strategy: document.strategy });
}

const EXPLANATION_MISSING = 'Manca il testo della proposta. Riprendi il percorso dalla fase che lo scrive.';

/**
 * The strategy's text (2026-12-08), on the numbers the request before decided: one answer that decided AND wrote
 * ran past the function's 300 s on a lived portfolio. The text never changes a number — what it finds wrong it
 * says, and the review reads it. Asked again on a strategy already whole, it calls no model.
 */
async function runExplanation(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { diagnosis, strategy } = document;
  if (!diagnosis || !strategy?.proposal) throw new AllocationAdviceStageError('explanation', 'Manca la proposta da spiegare. Avvia di nuovo la ricerca.', false);
  if (!strategy.textPending) return reenterLanded('explanation', onStage);
  const context = await readPathContext(document, now);
  await enterStage(document, 'explanation', onStage);
  const answer = await callModel('explanation', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildExplanationPrompt(context, diagnosis.markdown, withBlock('', ALLOCATION_PROPOSAL_BLOCK, strategy.proposal)),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
  });
  const markdown = stripFencedBlocks(answer.text).trim();
  if (markdown === '') throw new AllocationAdviceStageError('explanation', 'Il modello non ha scritto il testo della proposta. Riprova: di norma la seconda corsa rientra.', true);
  const { textPending: _mark, ...numbers } = strategy;
  void _mark;
  document.strategy = { ...numbers, markdown, textUsage: answer.usage };
  await writeHead(document, 'explanation', { strategy: document.strategy });
}

/**
 * One of the search's two requests (2026-12-08), on its half of the sub-targets with its own thirty searches.
 * The first writes its result marked `halvesDone: 1`; the second merges its own into it and clears the mark.
 * A proposal with one sleeve has no second half: the first request closes the search and the second calls no model.
 */
async function runInstruments(document: AllocationAdviceDocument, half: 1 | 2, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const stage: AllocationAdviceStage = half === 1 ? 'instruments' : 'instruments2';
  const proposal = document.strategy?.proposal;
  if (!proposal) throw new AllocationAdviceStageError(stage, 'Manca la strategia da cui partire. Avvia di nuovo la ricerca.', false);
  // The numbers without their text: the search needs only the numbers, but the review after it reads the text.
  if (document.strategy?.textPending) throw new AllocationAdviceStageError(stage, EXPLANATION_MISSING, false);
  const first = document.instruments;
  if (half === 2 && !first) throw new AllocationAdviceStageError(stage, 'Manca la prima metà della ricerca. Avvia di nuovo la ricerca.', false);
  if (half === 1 && first) return reenterLanded(stage, onStage);
  const secondHalfEmpty = instrumentSleeveHalves(proposal)[1].length === 0;
  if (half === 2 && (first?.halvesDone !== 1 || secondHalfEmpty)) {
    // Nothing left to search: a «Riprova» came back to a search already whole (nothing to write), or the
    // proposal had one half and the first request closed it (its mark is cleared here).
    if (!first || first.halvesDone !== 1) return reenterLanded(stage, onStage);
    await enterStage(document, stage, onStage);
    document.instruments = mergeInstrumentHalves(first, null);
    await writeHead(document, stage, { instruments: document.instruments });
    return;
  }
  const [bundle, pins] = await Promise.all([buildAssistantYtdContext(document.userId), readUserPins(document.userId)]);
  // The holdings and, under them, the OBBLIGAZIONI block: the agent reads the durations it must confirm.
  // Under them the listing each instrument is held on (2026-12-08): the currency the search must not contradict.
  const holdingsBlock = [...formatPortfolioForPrompt(bundle.portfolio), '', readBondTermsBlock(bundle.portfolio, now), '', formatSavedListings(pins.assets)].join('\n');
  await enterStage(document, stage, onStage);
  const answer = await callModel(stage, {
    model: ALLOCATION_ADVICE_INSTRUMENTS_MODEL,
    prompt: buildInstrumentsPrompt(document.answers, proposal, holdingsBlock, pins.block, half),
    effort: ALLOCATION_ADVICE_INSTRUMENTS_EFFORT,
    webSearch: true,
  });
  // Lenient: the sleeves that parse are kept; what was refused goes to the log, so a block the
  // agent writes wrong is diagnosed, not silently null (the owner's run 4, 2026-10-20).
  const { candidates, refused } = parseInstrumentCandidatesLenient(answer.text);
  if (refused.length > 0) console.warn('[consulente] instrument-candidates partly refused', refused);
  if (candidates === null) console.warn('[consulente] instrument-candidates block missing or unreadable', answer.text.slice(-1500));
  const part: AllocationAdviceInstruments = {
    markdown: stripFencedBlocks(answer.text),
    candidates,
    model: answer.model,
    webSearchUsed: answer.webSearchUsed,
    finishedAt: new Date(),
    usage: answer.usage,
  };
  document.instruments = half === 1 ? (secondHalfEmpty ? part : { ...part, halvesDone: 1 }) : mergeInstrumentHalves(first as AllocationAdviceInstruments, part);
  await writeHead(document, stage, { instruments: document.instruments });
}

async function runReview(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { strategy, instruments } = document;
  // Sent again on a report that landed: the path is at its report, and nothing is moved (see `reenterLanded`).
  if (document.report) return;
  // A search stopped at its first half is not a search to review: the page resumes it from its second request.
  if (strategy?.textPending) throw new AllocationAdviceStageError('review', EXPLANATION_MISSING, false);
  if (!strategy?.proposal || !instruments || instruments.halvesDone === 1) throw new AllocationAdviceStageError('review', 'Mancano strategia o strumenti da rivedere. Avvia di nuovo la ricerca.', false);
  // The review reads no portfolio data block — only PIANO DI ACCUMULO, to judge whether the active plan goes toward the new targets, and the user's pins.
  const [planRead, pins] = await Promise.all([readAccumulationPlanForAdvice(document.userId, now), readUserPins(document.userId)]);
  const accumulationPlan = formatAccumulationPlanForPrompt(planRead);
  await enterStage(document, 'review', onStage);
  const answer = await callModel('review', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildReviewPrompt(
      document.answers,
      strategyTextOf(document),
      withBlock(instruments.markdown, INSTRUMENT_CANDIDATES_BLOCK, instruments.candidates),
      instruments.candidates,
      {
        interview: document.interview,
        accumulationPlan,
        userPins: pins.block,
        exposure: exposureBlock(strategy.proposal, instruments.candidates, pins),
        innerWeights: innerWeightSentences(strategy.proposal, instruments.candidates, pins),
        listings: formatSavedListings(pins.assets),
      }
    ),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
    format: ALLOCATION_ANSWER_FORMAT,
  });
  document.report = reportFromReview('review', answer, strategy.proposal, pins.targets);
  document.status = 'ready';
  await writeHead(document, 'review', { report: document.report, status: 'ready' });
}

/**
 * «Chiedi una modifica» (2026-10-20): the review again, on the same strategy and instruments,
 * with the previous report and every request so far — a couple of minutes on Opus 5.6 instead
 * of a whole new run. The report and its proposal are replaced; the requests stay on the document.
 */
async function runRevise(document: AllocationAdviceDocument, request: string, interview: AllocationAdviceInterview | null, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { strategy, instruments, report } = document;
  if (!strategy?.proposal || !instruments || !report) throw new AllocationAdviceStageError('review', "Non c'è un report finito da rivedere. Avvia la ricerca.");
  const requests = [...(document.revisions ?? []).map((row) => row.request), request];
  const [planRead, pins] = await Promise.all([readAccumulationPlanForAdvice(document.userId, now), readUserPins(document.userId)]);
  const accumulationPlan = formatAccumulationPlanForPrompt(planRead);
  await enterStage(document, 'review', onStage);
  const answer = await callModel('review', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildRevisionPrompt(
      document.answers,
      strategyTextOf(document),
      withBlock(instruments.markdown, INSTRUMENT_CANDIDATES_BLOCK, instruments.candidates),
      instruments.candidates,
      withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal),
      requests,
      {
        interview,
        accumulationPlan,
        userPins: pins.block,
        exposure: exposureBlock(report.proposal ?? strategy.proposal, instruments.candidates, pins),
        innerWeights: innerWeightSentences(report.proposal ?? strategy.proposal, instruments.candidates, pins),
        listings: formatSavedListings(pins.assets),
      }
    ),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
    format: ALLOCATION_ANSWER_FORMAT,
  });
  document.report = reportFromReview('revision', answer, report.proposal, pins.targets);
  document.revisions = [...(document.revisions ?? []), { request, at: new Date() }];
  document.revisionInterview = interview ?? null;
  document.status = 'ready';
  // A new report: the plan written on the old one goes with it (2026-11-19); the client asks a new one.
  document.operatingPlan = null;
  // And the supervisor's reading (2026-12-08): it judged another report. Relaunched from its page, it only flags.
  document.supervisor = null;
  await writeHead(document, 'review', { report: document.report, revisions: document.revisions, revisionInterview: document.revisionInterview, status: 'ready', operatingPlan: null, supervisor: null });
}

// ─── The supervisor, requests of their own (2026-12-08) ────────────────────────
//
// Like the plan they write their OWN status (`document.supervisor`) and nothing of the document's: never
// `enterStage`, never `status`, `stage`, `error`, never `updatedAt`. The one exception is the correction
// that lands: it replaces the report, records itself among the revisions and drops the plan written on the old
// report — in ONE patch with the supervisor's own state, so no reader sees a corrected report with points still
// standing on the old one. A failure stays on the supervisor's status and is rethrown; the report stays readable.

const SUPERVISOR_NO_REPORT = "Non c'è un report finito da far rileggere. Avvia la ricerca.";
const SUPERVISOR_UNREADABLE = 'Il supervisore non ha scritto una lettura leggibile. Premi «Fai rileggere il report»: di norma la seconda volta rientra.';
const SUPERVISOR_UNEXPECTED = 'La lettura del supervisore si è interrotta per un errore imprevisto. Premi «Fai rileggere il report».';
const SECOND_HALF_NOT_DUE = 'Non c\'è una rilettura da completare su questo report.';
const SECOND_HALF_UNREADABLE = 'Il supervisore non ha scritto una lettura leggibile.';
const SECOND_HALF_UNEXPECTED = 'La lettura si è interrotta per un errore imprevisto.';
const SUPERVISOR_BUSY = 'Il supervisore sta ancora lavorando su questo report: attendi che finisca, poi riprova.';
const CORRECTION_NOT_DUE = "Su questo report non c'è una correzione da fare.";
const REMEDIES_UNREADABLE = 'La verifica dei punti non ha prodotto un testo: resta il report di prima, con i punti segnalati.';
const REMEDIES_UNEXPECTED = 'La verifica dei punti si è interrotta per un errore imprevisto: resta il report di prima, con i punti segnalati.';
const CORRECTION_MOVED = 'Il report è cambiato mentre la correzione era in corso: resta quello sulla pagina, con i punti segnalati.';
const CORRECTION_UNREADABLE = 'La correzione non ha prodotto un report leggibile: resta quello di prima, con i punti segnalati.';
const CORRECTION_UNEXPECTED = 'La correzione si è interrotta per un errore imprevisto: resta il report di prima, con i punti segnalati.';
const RECHECK_NOT_DUE = "Non c'è un report corretto da rileggere.";
const RECHECK_UNREADABLE = 'La seconda lettura non è leggibile: i punti restano segnalati senza esito.';
const RECHECK_UNEXPECTED = 'La seconda lettura si è interrotta per un errore imprevisto: i punti restano segnalati senza esito.';

async function patchSupervisor(
  document: AllocationAdviceDocument,
  supervisor: AllocationAdviceSupervisor,
  also: Partial<AllocationAdviceDocument> = {},
  onlyIf?: (live: AllocationAdviceDocument) => boolean
): Promise<boolean> {
  Object.assign(document, also, { supervisor });
  return patchPath(document, { ...also, supervisor }, { keepUpdatedAt: true, ...(onlyIf ? { onlyIf } : {}) });
}

/**
 * A step CLAIMS itself (2026-12-08): its `running` mark is written only if the step is still due on the document
 * as the store has it — two requests that each read it free (two tabs, a chain and a button) no longer both pay.
 * The one that loses stops before its call and writes nothing more.
 */
async function claimStep(
  stage: AllocationAdviceTailStage,
  document: AllocationAdviceDocument,
  supervisor: AllocationAdviceSupervisor,
  stillDue: (live: AllocationAdviceDocument) => boolean
): Promise<void> {
  if ((await patchSupervisor(document, supervisor, {}, stillDue)) === false) throw new AllocationAdviceStageError(stage, SUPERVISOR_BUSY, false);
}

/** A side step's failure: its sentence when it is the product's, the step's generic one otherwise. */
function tailFailure(error: unknown, label: string, unexpected: string): string {
  if (error instanceof AllocationAdviceStageError) return error.message;
  console.error(`[consulente] ${label} failed`, error);
  return unexpected;
}

/** What the supervisor reads beside the context: the search's result and the app's blocks on the proposal under its eyes. */
async function readSupervisorMaterial(document: AllocationAdviceDocument, proposal: AllocationAdviceProposal, instruments: AllocationAdviceInstruments, now: Date): Promise<{ context: string; blocks: SupervisorBlocks }> {
  const [context, planRead, pins] = await Promise.all([readPathContext(document, now), readAccumulationPlanForAdvice(document.userId, now), readUserPins(document.userId)]);
  return {
    context,
    blocks: {
      instrumentsMarkdown: withBlock(instruments.markdown, INSTRUMENT_CANDIDATES_BLOCK, instruments.candidates),
      candidates: instruments.candidates,
      accumulationPlan: formatAccumulationPlanForPrompt(planRead),
      userPins: pins.block,
      exposure: exposureBlock(proposal, instruments.candidates, pins),
      innerWeights: innerWeightSentences(proposal, instruments.candidates, pins),
      listings: formatSavedListings(pins.assets),
    },
  };
}

/** The first half of the first reading (2026-12-22): the sums and the facts. Every reading starts clean — the correction and the second reading of one before go. */
async function runSupervisor(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { report, instruments } = document;
  if ((document.status !== 'ready' && document.status !== 'applied') || !report?.proposal || !instruments) {
    throw new AllocationAdviceStageError('supervisor', SUPERVISOR_NO_REPORT, false);
  }
  // The reads BEFORE the `running` patch: a failure in any of them patches nothing.
  const { context, blocks } = await readSupervisorMaterial(document, report.proposal, instruments, now);
  const base = {
    summary: '',
    findings: [],
    model: null,
    startedAt: now,
    finishedAt: null,
    reportFinishedAt: report.finishedAt,
    // An applied report is never rewritten behind the settings it wrote.
    canCorrect: document.status === 'ready' && pathCanCorrect(document),
    second: null,
    remedies: null,
    correction: null,
    recheck: null,
  };
  await claimStep('supervisor', document, { status: 'running', error: null, ...base }, (live) => !supervisorStepRunning(live, now.getTime()));
  onStage('supervisor');
  try {
    const answer = await callModel('supervisor', {
      model: ALLOCATION_ADVICE_SUPERVISOR_MODEL,
      effort: ALLOCATION_ADVICE_SUPERVISOR_EFFORT,
      format: SUPERVISOR_FORMAT,
      maxTokens: ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS,
      prompt: buildSupervisorPrompt(context, withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal), blocks),
    });
    const parsed = parseSupervisorAnswer(answer.text);
    if (!parsed) throw new AllocationAdviceStageError('supervisor', SUPERVISOR_UNREADABLE, true);
    for (const reason of parsed.refused) console.warn('[consulente] supervisor point refused', reason);
    await patchSupervisor(document, { status: 'ready', error: null, ...base, summary: parsed.summary, findings: parsed.findings, model: answer.model, finishedAt: new Date(), usage: answer.usage });
  } catch (error) {
    const message = tailFailure(error, 'supervisor', SUPERVISOR_UNEXPECTED);
    await patchSupervisor(document, { status: 'failed', error: message, ...base, finishedAt: new Date() });
    throw new AllocationAdviceStageError('supervisor', message, true);
  }
}

/**
 * The reading's second half (2026-12-22): the goals and the choices, with the first half's points under its eyes. Its
 * points join them, its summary replaces the first's; a half that fails leaves the first standing, to be asked again.
 */
async function runSupervisorSecond(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { report, instruments } = document;
  const supervisor = supervisorOf(document);
  if (!supervisor || !secondHalfDue(document) || !report?.proposal || !instruments) throw new AllocationAdviceStageError('supervisor2', SECOND_HALF_NOT_DUE, false);
  const { context, blocks } = await readSupervisorMaterial(document, report.proposal, instruments, now);
  const step: SupervisorStep = { status: 'running', error: null, model: null, startedAt: now, finishedAt: null };
  await claimStep('supervisor2', document, { ...supervisor, second: step }, (live) => secondHalfDue(live) && !supervisorStepRunning(live, now.getTime()));
  onStage('supervisor2');
  try {
    const answer = await callModel('supervisor2', {
      model: ALLOCATION_ADVICE_SUPERVISOR_MODEL,
      effort: ALLOCATION_ADVICE_SUPERVISOR_EFFORT,
      format: SUPERVISOR_FORMAT,
      maxTokens: ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS,
      prompt: buildSupervisorPrompt(context, withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal), blocks, supervisor.findings),
    });
    const parsed = parseSupervisorAnswer(answer.text, supervisor.findings.length);
    if (!parsed) throw new AllocationAdviceStageError('supervisor2', SECOND_HALF_UNREADABLE, true);
    for (const reason of parsed.refused) console.warn('[consulente] supervisor point refused', reason);
    await patchSupervisor(document, {
      ...supervisor,
      summary: parsed.summary || supervisor.summary,
      findings: [...supervisor.findings, ...parsed.findings],
      second: { ...step, status: 'ready', model: answer.model, finishedAt: new Date(), usage: answer.usage },
    });
  } catch (error) {
    const message = tailFailure(error, 'supervisor2', SECOND_HALF_UNEXPECTED);
    await patchSupervisor(document, { ...supervisor, second: { ...step, status: 'failed', error: message, finishedAt: new Date() } });
    throw new AllocationAdviceStageError('supervisor2', message, true);
  }
}

/** What both halves of the correction read: the path's context, the strategy, the search, the report, the points and the app's blocks. */
async function readCorrectionMaterial(
  document: AllocationAdviceDocument,
  proposal: AllocationAdviceProposal,
  instruments: AllocationAdviceInstruments,
  report: AllocationAdviceReport,
  points: readonly SupervisorFinding[],
  now: Date
) {
  const [context, planRead, pins] = await Promise.all([readPathContext(document, now), readAccumulationPlanForAdvice(document.userId, now), readUserPins(document.userId)]);
  const shown = report.proposal ?? proposal;
  return {
    pins,
    args: [
      document.answers,
      strategyTextOf(document),
      withBlock(instruments.markdown, INSTRUMENT_CANDIDATES_BLOCK, instruments.candidates),
      instruments.candidates,
      withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal),
      points,
    ] as const,
    blocks: {
      context,
      accumulationPlan: formatAccumulationPlanForPrompt(planRead),
      userPins: pins.block,
      exposure: exposureBlock(shown, instruments.candidates, pins),
      innerWeights: innerWeightSentences(shown, instruments.candidates, pins),
      listings: formatSavedListings(pins.assets),
    },
  };
}

/**
 * The correction's first half (2026-12-08): the points that are not «lieve» verified on the data and what
 * changes, in prose, kept on the reading for the half that rewrites. It touches nothing of the report; one
 * that fails leaves the old report and the points flagged, and the rewrite is never asked.
 */
async function runRemedies(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { strategy, instruments, report } = document;
  const supervisor = supervisorOf(document);
  if (!supervisor || !remediesDue(document) || !pathCanCorrect(document) || !strategy?.proposal || !instruments || !report) {
    throw new AllocationAdviceStageError('remedies', CORRECTION_NOT_DUE, false);
  }
  const points = correctionPoints(supervisor);
  const material = await readCorrectionMaterial(document, strategy.proposal, instruments, report, points, now);
  const step: SupervisorRemedies = { status: 'running', error: null, model: null, startedAt: now, finishedAt: null, markdown: null };
  await claimStep('remedies', document, { ...supervisor, remedies: step }, remediesDue);
  onStage('remedies');
  try {
    const answer = await callModel('remedies', {
      model: ALLOCATION_ADVICE_STRATEGY_MODEL,
      effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
      prompt: buildRemediesPrompt(...material.args, material.blocks),
    });
    const markdown = answer.text.trim();
    if (markdown === '') throw new AllocationAdviceStageError('remedies', REMEDIES_UNREADABLE, true);
    await patchSupervisor(document, { ...supervisor, remedies: { ...step, status: 'ready', model: answer.model, finishedAt: new Date(), usage: answer.usage, markdown } });
  } catch (error) {
    const message = tailFailure(error, 'remedies', REMEDIES_UNEXPECTED);
    await patchSupervisor(document, { ...supervisor, remedies: { ...step, status: 'failed', error: message, finishedAt: new Date() } });
    throw new AllocationAdviceStageError('remedies', message, true);
  }
}

/**
 * The one correction of a path, second half: the report rewritten on the remedies. The report it writes
 * replaces the old one; a correction that fails leaves the old report and the points flagged.
 */
async function runCorrection(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { strategy, instruments, report } = document;
  const supervisor = supervisorOf(document);
  const remedies = supervisor?.remedies?.markdown;
  if (!supervisor || !correctionDue(document) || !remedies || !pathCanCorrect(document) || !strategy?.proposal || !instruments || !report) {
    throw new AllocationAdviceStageError('correction', CORRECTION_NOT_DUE, false);
  }
  const points = correctionPoints(supervisor);
  const { pins, args, blocks } = await readCorrectionMaterial(document, strategy.proposal, instruments, report, points, now);
  const step: SupervisorStep = { status: 'running', error: null, model: null, startedAt: now, finishedAt: null };
  await claimStep('correction', document, { ...supervisor, correction: step }, correctionDue);
  onStage('correction');
  // Whether the report on the document is still the one this request read when the step ends: a failure is
  // written only then. On a report that moved — a user's revision, another correction that landed first — this
  // request's copy of the reading is of the report BEFORE, and written back it would hide the one that landed.
  let sameReport = true;
  const stillThisReport = (live: AllocationAdviceDocument | null): boolean =>
    live != null && live.createdAt.getTime() === document.createdAt.getTime() && live.report?.finishedAt.getTime() === report.finishedAt.getTime();
  try {
    const answer = await callModel('correction', {
      model: ALLOCATION_ADVICE_STRATEGY_MODEL,
      effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
      format: ALLOCATION_ANSWER_FORMAT,
      prompt: buildCorrectionPrompt(...args, remedies, blocks),
    });
    // Unlike the review, a text that is not the answer object never becomes the report: the old one is a finished
    // report. Nor does an answer whose NUMBERS were refused (a sum, a bound): the step exists to change them, and
    // its words over the old numbers would have «Applica» write what the page no longer says.
    if (!parseAllocationAnswer(answer.text)?.proposal) throw new AllocationAdviceStageError('correction', CORRECTION_UNREADABLE, true);
    // Minutes passed: the report is replaced only if it is still the one this correction read, on a document
    // still `ready` — an applied report is never rewritten, a user's revision is never erased.
    const live = await getAllocationAdviceAdmin(document.userId);
    if (!live || live.status !== 'ready' || live.report?.finishedAt.getTime() !== report.finishedAt.getTime()) {
      sameReport = stillThisReport(live);
      throw new AllocationAdviceStageError('correction', CORRECTION_MOVED, false);
    }
    const corrected = reportFromReview('correction', answer, report.proposal, pins.targets);
    // The proposal fell back to the old one (a class with pinned instruments gone): the numbers were refused after all.
    if (corrected.proposal === report.proposal) throw new AllocationAdviceStageError('correction', CORRECTION_UNREADABLE, true);
    const revisions = [...(document.revisions ?? []), { request: describeCorrectionRevision(points), at: new Date(), by: 'supervisor' as const }];
    const landed = await patchSupervisor(
      document,
      // The points now stand on the corrected report: a user's revision after this is what drops them.
      { ...supervisor, reportFinishedAt: corrected.finishedAt, correction: { ...step, status: 'ready', model: answer.model, finishedAt: new Date(), usage: answer.usage } },
      { report: corrected, revisions, operatingPlan: null },
      // Checked again WITH the write: the read above and this are two instants.
      (stored) => stored.status === 'ready' && stillThisReport(stored)
    );
    if (landed === false) {
      sameReport = false;
      throw new AllocationAdviceStageError('correction', CORRECTION_MOVED, false);
    }
  } catch (error) {
    const message = tailFailure(error, 'correction', CORRECTION_UNEXPECTED);
    if (sameReport) await patchSupervisor(document, { ...supervisor, correction: { ...step, status: 'failed', error: message, finishedAt: new Date() } });
    throw new AllocationAdviceStageError('correction', message, true);
  }
}

/** The second reading, once: the outcome of each point the correction was asked to fix, and what the correction itself broke. It asks nothing more. */
async function runRecheck(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { report, instruments } = document;
  const supervisor = supervisorOf(document);
  if (!supervisor || supervisor.status !== 'ready' || supervisor.correction?.status !== 'ready' || supervisor.recheck?.status === 'ready' || !report?.proposal || !instruments) {
    throw new AllocationAdviceStageError('recheck', RECHECK_NOT_DUE, false);
  }
  const points = correctionPoints(supervisor);
  const first = supervisor.findings.filter((finding) => finding.pass !== 2);
  const { context, blocks } = await readSupervisorMaterial(document, report.proposal, instruments, now);
  const step: SupervisorStep = { status: 'running', error: null, model: null, startedAt: now, finishedAt: null };
  await claimStep('recheck', document, { ...supervisor, recheck: step }, (live) => {
    const stored = supervisorOf(live);
    return stored?.correction?.status === 'ready' && stored.recheck?.status !== 'ready' && !supervisorStepRunning(live, now.getTime());
  });
  onStage('recheck');
  try {
    const answer = await callModel('recheck', {
      model: ALLOCATION_ADVICE_SUPERVISOR_MODEL,
      effort: ALLOCATION_ADVICE_SUPERVISOR_EFFORT,
      format: SUPERVISOR_RECHECK_FORMAT,
      maxTokens: ALLOCATION_ADVICE_SUPERVISOR_MAX_TOKENS,
      prompt: buildSupervisorRecheckPrompt(context, withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal), points, blocks),
    });
    const parsed = parseSupervisorRecheck(answer.text, points, first.length);
    if (!parsed) throw new AllocationAdviceStageError('recheck', RECHECK_UNREADABLE, true);
    for (const reason of parsed.refused) console.warn('[consulente] supervisor outcome refused', reason);
    const findings = [...first.map((finding) => (parsed.outcomes[finding.id] ? { ...finding, ...parsed.outcomes[finding.id] } : finding)), ...parsed.newFindings];
    await patchSupervisor(document, { ...supervisor, findings, recheck: { ...step, status: 'ready', model: answer.model, finishedAt: new Date(), usage: answer.usage } });
  } catch (error) {
    const message = tailFailure(error, 'recheck', RECHECK_UNEXPECTED);
    await patchSupervisor(document, { ...supervisor, recheck: { ...step, status: 'failed', error: message, finishedAt: new Date() } });
    throw new AllocationAdviceStageError('recheck', message, true);
  }
}

// ─── The operating plan, a request of its own (2026-11-19) ─────────────────────
//
// The fifth stage writes `document.operatingPlan` and NOTHING else: never `enterStage`, never
// `status`, `stage`, `error` (the document's status is the report's), never `updatedAt` (its
// patches keep it: `pageShowsReport` and `reopenStoredDraft` compare it). A failure lands on `operatingPlan` and is rethrown; the report stays readable.

const PLAN_NO_REPORT = "Non c'è un report finito su cui scrivere il piano. Avvia la ricerca.";
const PLAN_UNREADABLE = 'Il Consulente non ha scritto un piano leggibile. Premi «Scrivi il piano operativo»: di norma la seconda volta rientra.';
const PLAN_UNEXPECTED = 'Il piano operativo si è interrotto per un errore imprevisto. Premi «Scrivi il piano operativo».';

async function patchOperatingPlan(document: AllocationAdviceDocument, operatingPlan: AllocationAdviceOperatingPlan): Promise<boolean> {
  document.operatingPlan = operatingPlan;
  return patchPath(document, { operatingPlan }, { keepUpdatedAt: true });
}

async function runPlan(document: AllocationAdviceDocument, onStage: (stage: AllocationAdviceStage) => void, now: Date): Promise<void> {
  const { report, instruments, userId } = document;
  // Only on a finished report (`ready` or `applied`); a revision left `failed`, or a run still `running`, is refused.
  if ((document.status !== 'ready' && document.status !== 'applied') || !report?.proposal || !instruments) {
    throw new AllocationAdviceStageError('plan', PLAN_NO_REPORT, false);
  }
  const [assets, settings, cashflowBlock, planRead] = await Promise.all([
    getUserAssetsAdmin(userId),
    fetchSettings(userId),
    readCashflowBlockForPrompt(userId, now),
    readAccumulationPlanForAdvice(userId, now),
  ]);
  // The facts, the account and the reserve are computed with the reads, BEFORE the `running` patch:
  // a failure in any of them patches nothing (2026-11-19).
  const deps = { valueOf: calculateAssetValue, priceOf: unitPriceEur };
  const facts = buildOperatingPlanFacts({
    assets,
    proposal: report.proposal,
    candidates: instruments.candidates,
    keepNames: document.answers.keepAssets,
    limits: settings?.idealAllocation?.instrumentLimits ?? [],
    userTargets: settings?.targets ?? null,
    todayIso: getItalyDateIso(now),
    ...deps,
  });
  const accountId = resolveInvestmentAccountId(settings, assets);
  const account = accountId ? assets.find((asset) => asset.id === accountId) : undefined;
  const accountsEur = assets.filter(isPlanSourceAccount).reduce((sum, asset) => sum + calculateAssetValue(asset), 0);
  // The reserve the click will use; indicative under goal-driven targets (the click recomputes it).
  const { reserveEur } = resolvePlanReserve(assets, buildTargetsFromProposal(report.proposal, settings?.targets ?? null), compareAllocations, deps, 0, accountId ? [accountId] : undefined);
  // The cash the plan starts from (2026-12-08): the reconcile counts the instalments that only refill the reserve on
  // it, with the certain outflows still to pay held aside on top. The click reads the live accounts instead.
  const todayIso = getItalyDateIso(now);
  const heldAside = (report.proposal.plannedOutflows ?? []).filter((outflow) => outflow.dateIso >= todayIso);
  facts.cash = { sourceEur: account ? calculateAssetValue(account) : accountsEur, reserveEur, heldAside };
  const factsBlock = formatOperatingPlanFacts({
    facts,
    firstMonthLabel: monthLabelLong(addMonths(toMonthKey(now), 1)),
    investmentAccount: account ? { name: account.name, balanceEur: calculateAssetValue(account) } : null,
    accountsEur,
    reserveEur,
    heldAside,
  });
  const startedAt = now;
  const reportFinishedAt = report.finishedAt;
  const base = { model: null, startedAt, finishedAt: null, reportFinishedAt };
  if ((await patchOperatingPlan(document, { status: 'running', plan: null, error: null, ...base })) === false) throw new AllocationAdviceStageError('plan', PATH_REPLACED, false);
  onStage('plan');
  try {
    const answer = await callModel('plan', {
      model: ALLOCATION_ADVICE_STRATEGY_MODEL,
      effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
      format: OPERATING_PLAN_FORMAT,
      maxTokens: ALLOCATION_ADVICE_PLAN_MAX_TOKENS,
      prompt: buildPlanPrompt(
        document.answers,
        withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal),
        withBlock(instruments.markdown, INSTRUMENT_CANDIDATES_BLOCK, instruments.candidates),
        instruments.candidates,
        { factsBlock, cashflowBlock, accumulationPlan: formatAccumulationPlanForPrompt(planRead) }
      ),
    });
    const raw = parseOperatingPlanAnswer(answer.text);
    if (!raw) throw new AllocationAdviceStageError('plan', PLAN_UNREADABLE, true);
    const plan = reconcileOperatingPlan(raw, facts);
    await patchOperatingPlan(document, { status: 'ready', plan, error: null, ...base, model: answer.model, finishedAt: new Date(), usage: answer.usage });
  } catch (error) {
    if (!(error instanceof AllocationAdviceStageError)) console.error('[consulente] plan failed', error);
    const message = error instanceof AllocationAdviceStageError ? error.message : PLAN_UNEXPECTED;
    await patchOperatingPlan(document, { status: 'failed', plan: null, error: message, ...base, finishedAt: new Date() });
    throw new AllocationAdviceStageError('plan', message, true);
  }
}

// ─── The interview, a request of its own (2026-11-08) ─────────────────────────

export interface RunInterviewRoundArgs {
  userId: string;
  answers: AllocationAdviceAnswers;
  /** The rounds already asked, each with the answers given; empty for round 1. */
  previousRounds: AllocationAdviceInterviewRound[];
  /** «Chiedi una modifica»: the ONE round about the written request, over the finished report. */
  revision?: { requests: string } | null;
  onRound: (round: Omit<AllocationAdviceInterviewRound, 'answers'>) => void;
  now?: Date;
}

/**
 * One round of the interview: reads the document (`getAllocationAdviceAdmin`, null for a
 * first-time user — the plan in force, or the report a revision is about) and, for a new path, the
 * archive (`readPreviousPaths`, 2026-11-08), builds the strategy's
 * context, calls Opus 5.6 with `interviewRoundSchema` as the structured output and hands the
 * round to `onRound`. It never writes: no `setAllocationAdviceAdmin`, no
 * `patchAllocationAdviceAdmin`, no `enterStage` — the rounds live in the browser's draft until
 * the strategy's body carries them (no server draft of the interview, 2026-11-01). A failure rejects with an
 * `AllocationAdviceStageError` of stage `'interview'`.
 */
export async function runInterviewRound({ userId, answers, previousRounds, revision = null, onRound, now = new Date() }: RunInterviewRoundArgs): Promise<void> {
  const stored = await getAllocationAdviceAdmin(userId);
  let revisionBlock: { requests: string; report: string } | null = null;
  if (revision) {
    const report = stored?.report;
    if (!stored || !report || !stored.strategy?.proposal) throw new AllocationAdviceStageError('interview', "Non c'è un report finito da rivedere. Avvia la ricerca.");
    const requests = [...(stored.revisions ?? []).map((row) => row.request), revision.requests];
    revisionBlock = {
      requests: requests.map((request, index) => `${index + 1}. ${request}`).join('\n'),
      report: withBlock(report.markdown, ALLOCATION_PROPOSAL_BLOCK, report.proposal),
    };
  }
  // A new path reads the paths before it; the revision's round reads its own report instead.
  const [{ dataBlock, cashflowBlock }, previousPaths] = await Promise.all([buildConsulenteContext(userId, now), revision ? null : readPreviousPaths(userId, stored)]);
  const answer = await callModel('interview', {
    model: ALLOCATION_ADVICE_STRATEGY_MODEL,
    prompt: buildInterviewPrompt(answers, dataBlock, {
      cashflowBlock,
      // The plan in force is the last path WITH a report: the live document when it has one, the archive's first otherwise.
      priorPlan: revision ? null : priorPlanOf(previousPaths?.paths[0] ?? stored),
      previousRounds,
      roundNumber: previousRounds.length + 1,
      revision: revisionBlock,
      previousPaths,
    }),
    effort: ALLOCATION_ADVICE_STRATEGY_EFFORT,
    maxTokens: ALLOCATION_ADVICE_INTERVIEW_MAX_TOKENS,
    format: INTERVIEW_FORMAT,
  });
  // Lenient: the questions that parse are kept, the refused go to the log (the silent-cap rule).
  const { round, refused } = parseInterviewRound(answer.text);
  for (const reason of refused) console.warn('[consulente] interview question refused', reason);
  if (!round) throw new AllocationAdviceStageError('interview', 'Il modello non ha prodotto domande leggibili. Riprova.', true);
  onRound({ ...round, model: answer.model, askedAt: new Date() });
}

/**
 * Runs ONE stage for `userId`: the diagnosis creates the document from `answers`, the others
 * continue the persisted one; `revise` reruns the review on a finished report with `request`. Resolves with the document as it stands after the stage; rejects
 * with an `AllocationAdviceStageError` after persisting the failure (stage, words, retryable) — on the document
 * for the head's stages and `revise`, on its own status for a tail's (the supervisor's five, the plan).
 */
export async function runAllocationAdviceStage({ userId, stage, answers, document: given, request, interview = null, onStage, now = new Date() }: RunAllocationAdviceStageArgs): Promise<AllocationAdviceDocument> {
  let document: AllocationAdviceDocument;
  // The plan in force and the paths before, read BEFORE the new document replaces the last one:
  // the strategy continues the plan and compares today with then; the replaced document, when it
  // has a report, is archived first — a crash between the two leaves the old document live.
  let priorPlan: AllocationAdvicePriorPlan | null = null;
  let previousPaths: AllocationAdvicePreviousPaths | null = null;
  if (stage === 'diagnosis') {
    if (!answers) throw new AllocationAdviceStageError('diagnosis', 'Mancano le risposte del percorso. Torna al riepilogo e riparti.');
    const previous = given ?? (await getAllocationAdviceAdmin(userId));
    // The first request sent AGAIN (a stream that dropped, then «Riprova»): the same answers and interview on a
    // path without a report. A diagnosis that landed is kept — the path goes on from it, nothing replaced, nothing
    // paid; one a request may still be writing is not doubled; one that failed starts over, as before.
    const same = isSamePathRequest(previous, answers, interview, now.getTime()) ? previous : null;
    if (same?.diagnosis) {
      document = same;
      onStage('context');
    } else {
      if (same && headStageBusy(same, 'diagnosis', now.getTime())) throw new AllocationAdviceStageError('diagnosis', STAGE_BUSY, true);
      previousPaths = await readPreviousPaths(userId, previous);
      // The plan in force is the last path WITH a report: the live document when it has one, the archive's first
      // otherwise — the live document of a diagnosis asked again is the failed new path, which has none (2026-12-08).
      priorPlan = priorPlanOf(previousPaths.paths[0] ?? null);
      await archivePreviousPath(previous);
      document = newDocument(userId, answers, now, interview);
      await setAllocationAdviceAdmin(document);
      onStage('context');
    }
  } else {
    const found = given ?? (await getAllocationAdviceAdmin(userId));
    if (!found) throw new AllocationAdviceStageError(documentStageOf(stage), 'Non trovo il percorso da continuare. Avvia di nuovo la ricerca.');
    document = found;
    // A revision the platform cut left the document `running` over its finished report: put back before anything
    // reads it (in place: a caller holds this object).
    const settled = settleCutRevision(found, now.getTime());
    if (settled !== found) {
      found.status = settled.status;
      await patchPath(found, { status: settled.status }, { keepUpdatedAt: true });
    }
    // A path with its report has no head left to run: a stale tab resuming a stage of a path another tab
    // finished would put the report back to `running` on that stage. Nothing moved, nothing paid (2026-12-08).
    if (document.report && !isTailStage(stage) && stage !== 'revise') return document;
    // Another request is still on this very stage (its reader left, the server did not): refused before the
    // `try`, the document untouched. A stage whose result is in is not busy: its function moves on, unpaid.
    if (!isTailStage(stage) && stage !== 'revise' && resumeStageOf(document) === stage && headStageBusy(document, stage, now.getTime())) {
      throw new AllocationAdviceStageError(stage, STAGE_BUSY, true);
    }
  }

  // A step of the supervisor going in another request (a reload leaves the page free): no revision, no other
  // reading starts beside it — two requests would each write the report from their own copy. Refused before
  // the `try`: the document is not touched.
  if ((stage === 'revise' || stage === 'supervisor' || stage === 'supervisor2' || stage === 'recheck' || stage === 'plan') && supervisorStepRunning(document, now.getTime())) {
    throw new AllocationAdviceStageError(documentStageOf(stage), SUPERVISOR_BUSY, true);
  }

  try {
    if (stage === 'diagnosis') await runDiagnosis(document, onStage, priorPlan, now, previousPaths);
    else if (stage === 'strategy') await runStrategy(document, onStage, now);
    else if (stage === 'explanation') await runExplanation(document, onStage, now);
    else if (stage === 'instruments') await runInstruments(document, 1, onStage, now);
    else if (stage === 'instruments2') await runInstruments(document, 2, onStage, now);
    else if (stage === 'review') await runReview(document, onStage, now);
    else if (stage === 'supervisor') await runSupervisor(document, onStage, now);
    else if (stage === 'supervisor2') await runSupervisorSecond(document, onStage, now);
    else if (stage === 'remedies') await runRemedies(document, onStage, now);
    else if (stage === 'correction') await runCorrection(document, onStage, now);
    else if (stage === 'recheck') await runRecheck(document, onStage, now);
    else if (stage === 'plan') await runPlan(document, onStage, now);
    else {
      if (!request) throw new AllocationAdviceStageError('review', 'Scrivi cosa vuoi cambiare nel report.');
      await runRevise(document, request, interview, onStage, now);
    }
    return document;
  } catch (error) {
    // A tail's failure is already on its own status (`operatingPlan`, `supervisor`): the document's status, error
    // and stage stay the report's (2026-11-19, 2026-12-08).
    if (isTailStage(stage)) throw error;
    const failure =
      error instanceof AllocationAdviceStageError
        ? error
        : new AllocationAdviceStageError(document.stage ?? documentStageOf(stage), 'Il percorso si è interrotto per un errore imprevisto. Riprova fra qualche istante.', true);
    if (!(error instanceof AllocationAdviceStageError)) console.error('[consulente] run failed', error);
    document.status = 'failed';
    document.error = failure.message;
    // Never 'interview' here (the interview has its own entry point); the narrowing is for the type.
    // Refused by the store when the path was replaced meanwhile: its failure is not the new path's.
    await patchPath(document, { status: 'failed', error: failure.message, stage: failure.stage === 'interview' ? documentStageOf(stage) : failure.stage });
    throw failure;
  }
}

/**
 * Every stage in sequence, for a caller with no ceiling on its time: the head to the report, then the tail as
 * the document asks it (`nextTailStage`) — the two halves of the supervisor's reading, the two halves of its correction and its second
 * reading when a point calls them, the plan. A tail's failure never fails the run.
 */
export async function runAllocationAdvice({ userId, answers, onStage, now = new Date() }: RunAllocationAdviceArgs): Promise<AllocationAdviceDocument> {
  let document: AllocationAdviceDocument | null = null;
  for (const stage of ALLOCATION_ADVICE_HEAD_STAGES) {
    document = await runAllocationAdviceStage({ userId, stage, document, onStage, now, ...(stage === 'diagnosis' ? { answers } : {}) });
  }
  const finished = document as AllocationAdviceDocument;
  const asked: AllocationAdviceTailStage[] = [];
  for (let next = nextTailStage(finished, asked, { supervise: true, now: Date.now() }); next !== null; next = nextTailStage(finished, asked, { supervise: true, now: Date.now() })) {
    asked.push(next);
    try {
      // The stage works on `finished` itself: what it wrote, a failure included, is there for the next reading.
      await runAllocationAdviceStage({ userId, stage: next, document: finished, onStage, now });
    } catch {
      // The failure is on the step's own status; the report is the run's result.
    }
  }
  return finished;
}
