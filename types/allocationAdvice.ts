/**
 * The «Consulente» of the Allocazione page (2026-10-20): a guided path — one question per
 * screen — then an interview of up to three rounds of questions (2026-11-08) — whose answers, with
 * the whole portfolio, go to two agents (Opus 5.6 for the interview, the strategy
 * and the review, Sonnet 5.6 with web search for the instruments); the result is a report, a
 * proposal the user can apply to Impostazioni → Allocazione with one button, and a date to
 * review it by. Since 2026-12-08 the strategy is two calls (a diagnosis in prose, then the proposal in
 * numbers), the search two requests, and a third reader on another model (the supervisor) rereads the
 * finished report: doc/guide/consulente-supervisore.md. The document lives in `allocationAdvice/{userId}`, written by the Admin SDK
 * (the run) and read by the client; «Applica» writes the settings, the roles and the goals
 * through their own paths and then marks the document applied through its route.
 *
 * The proposal's JSON shape is the zod schema of `lib/utils/allocationAdviceProposal.ts`; the
 * types here are inferred from it so the two can never drift.
 */

import type {
  AllocationAdviceAnswers,
  AllocationAdviceInterview,
  AllocationAdviceInterviewRound,
  AllocationAdviceProposal,
  InstrumentCandidates,
} from '@/lib/utils/allocationAdviceProposal';

import type { OperatingPlan } from '@/lib/utils/operatingPlan';

export type { AllocationAdviceAnswers, AllocationAdviceInterview, AllocationAdviceInterviewRound, AllocationAdviceProposal, InstrumentCandidates };

/**
 * The interview's cap (the owner, 2026-11-01; here since 2026-11-08): three rounds of questions after
 * the summary, then the strategy. Here and not in `run.ts`: the schema, the pure interview module
 * and the Wizard read it, and `run.ts` is `server-only`.
 */
export const ALLOCATION_ADVICE_INTERVIEW_MAX_ROUNDS = 3;

/**
 * How many previous paths the interview and the strategy read (2026-11-08, the owner's addition
 * after the interview's phase F on the mirror): the live document when it has a report, then the archive
 * `allocationAdvice/{uid}/history`, the most recent first. Six is about three years of paths at
 * the review dates the Consulente proposes; the older ones stay archived, unread.
 */
export const ALLOCATION_ADVICE_HISTORY_LIMIT = 6;

/** The path's screens, in order. The index is the reducer's `step`. */
export const ALLOCATION_ADVICE_STEPS = [
  'profilo',
  'tolleranza',
  'borsa',
  'politica',
  'obiettivi',
  'ruoli',
  'vincoli',
  'riepilogo',
] as const;

export type AllocationAdviceStep = (typeof ALLOCATION_ADVICE_STEPS)[number];

/** Where a run is, in order; `ready` and `failed` are terminal, `applied` follows `ready`. */
export type AllocationAdviceStatus = 'draft' | 'running' | 'ready' | 'failed' | 'applied';

/**
 * The rows of a run. Up to `review` a stage moves the document (`stage`, `status`); the ones after it — the
 * supervisor (two requests since 2026-12-22: `supervisor`, `supervisor2`) with its correction (two requests: `remedies`,
 * `correction`) and its second reading (2026-12-08), the operating plan (2026-11-19) — work on the
 * finished report with a status of their own and never move the document's.
 */
export type AllocationAdviceStage = 'context' | 'diagnosis' | 'strategy' | 'explanation' | 'instruments' | 'instruments2' | 'review' | 'supervisor' | 'supervisor2' | 'remedies' | 'correction' | 'recheck' | 'plan';

/** The rows every run shows, in order. */
export const ALLOCATION_ADVICE_STAGES: readonly AllocationAdviceStage[] = ['context', 'diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review', 'supervisor', 'plan'];
/** The rows only some runs have, after the supervisor's: shown from the moment a run enters them, never as a row left waiting — the reading's second half apart (`runStageStates`). */
export const ALLOCATION_ADVICE_CONDITIONAL_STAGES: readonly AllocationAdviceStage[] = ['supervisor2', 'remedies', 'correction', 'recheck'];

/**
 * The REQUESTS a run is made of, one model call each (2026-10-20): Vercel's Hobby plan
 * stops a function at 300 s, so the client chains one request per stage and a failed stage is retried from
 * itself. «context» runs inside the first. A request is named after the row it lights; `revise` — «Chiedi una
 * modifica» on a finished report — lights the review's.
 */
export type AllocationAdviceRunStage = Exclude<AllocationAdviceStage, 'context'> | 'revise';
/** The chain up to the report: a failure stops the run on its stage, and «Riprova» starts again from it. */
export const ALLOCATION_ADVICE_HEAD_STAGES = ['diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review'] as const satisfies readonly AllocationAdviceRunStage[];
export type AllocationAdviceHeadStage = (typeof ALLOCATION_ADVICE_HEAD_STAGES)[number];
/** The requests on the finished report: none of them ever fails the run, each keeps its failure on its own status. */
export const ALLOCATION_ADVICE_TAIL_STAGES = ['supervisor', 'supervisor2', 'remedies', 'correction', 'recheck', 'plan'] as const satisfies readonly AllocationAdviceRunStage[];
export type AllocationAdviceTailStage = (typeof ALLOCATION_ADVICE_TAIL_STAGES)[number];
/** Every stage a request may name, `revise` and the interview apart. */
export const ALLOCATION_ADVICE_RUN_STAGES: readonly AllocationAdviceRunStage[] = [...ALLOCATION_ADVICE_HEAD_STAGES, ...ALLOCATION_ADVICE_TAIL_STAGES];

/** What a model call cost, summed over its turns (2026-12-08): the run's measures read it; no page shows it. */
export interface AllocationAdviceUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
  seconds: number;
  /** The characters of the answer's text (2026-12-08): against `outputTokens`, how much of a request went in reasoning. Absent before. */
  textChars?: number;
}

/** The first half of the strategy (2026-12-08): the reading of the situation in prose, which the proposal then turns into numbers. */
export interface AllocationAdviceDiagnosis {
  markdown: string;
  model: string;
  finishedAt: Date;
  usage?: AllocationAdviceUsage;
}

/** One agent's answer: the prose it wrote and the structure parsed out of it (null when it got the block wrong). */
export interface AllocationAdviceStrategy {
  markdown: string;
  proposal: AllocationAdviceProposal | null;
  model: string;
  finishedAt: Date;
  usage?: AllocationAdviceUsage;
  /**
   * The strategy is the numbers, then their text, in two requests (2026-12-08): after the first `markdown` is
   * empty and this is set; the text's request writes it and clears the mark. Absent on a whole strategy, on a
   * report and on the documents of before.
   */
  textPending?: true;
  /** What the text's request cost; `usage` is the numbers'. */
  textUsage?: AllocationAdviceUsage;
}

export interface AllocationAdviceInstruments {
  markdown: string;
  candidates: InstrumentCandidates | null;
  model: string;
  webSearchUsed: boolean;
  finishedAt: Date;
  /**
   * The search is two requests (2026-12-08), each on a half of the sub-targets: after the first this is
   * 1 and the stage is not over; absent on a search that finished (and on the documents of before).
   */
  halvesDone?: 1;
  usage?: AllocationAdviceUsage;
}

export interface AllocationAdviceReport {
  markdown: string;
  /** The reviewed proposal; falls back to the strategy's when the review's block is malformed. */
  proposal: AllocationAdviceProposal | null;
  model: string;
  finishedAt: Date;
  usage?: AllocationAdviceUsage;
}

/**
 * What a NEW run is told about the plan in force (2026-10-20, owner: «il report nuovo tiene conto
 * delle scelte e dei motivi fatti in passato?»): the last report, its requests, when it was
 * applied and when it asked to be reviewed. Built from the previous document before the new one
 * replaces it (`priorPlanOf`), given to the strategy only.
 */
export interface AllocationAdvicePriorPlan {
  reportMarkdown: string;
  revisions: string[];
  finishedAt: Date;
  appliedAt: Date | null;
  reviewByIso: string | null;
  reviewReason: string | null;
}

/** A change asked on the finished report; the review was run again with it (2026-10-20). */
export interface AllocationAdviceRevision {
  request: string;
  at: Date;
  /** Who asked: absent for the user, 'supervisor' for the one correction the supervisor may ask per path (2026-12-08). */
  by?: 'supervisor';
}

// ─── The supervisor (2026-12-08) ───────────────────────────────────────────────

export type SupervisorSeverity = 'lieve' | 'medio' | 'grave';

/** One point the supervisor raises on the finished report. */
export interface SupervisorFinding {
  /** «P1», «P2»…: given by the app in the order the model wrote them; the second reading answers by it. */
  id: string;
  /** What is wrong or missing, in one or two sentences. */
  what: string;
  /** Why it weighs on this investor's plan. */
  why: string;
  /** What the user (or the correction) should check or decide. */
  verify: string;
  severity: SupervisorSeverity;
  /** 2 when the second reading raised it on the corrected report: flagged, never sent to a correction. */
  pass?: 2;
  /** The second reading's answer, only on a point the correction was asked to fix. */
  outcome?: 'fixed' | 'open';
  /** One sentence: where the corrected report fixes it, or what is still missing. */
  outcomeNote?: string;
}

/** One of the supervisor's side steps: the two halves of the correction it asks, the second reading after it. */
export interface SupervisorStep {
  status: 'running' | 'ready' | 'failed';
  /** 'failed' only: the product's sentence. */
  error: string | null;
  model: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  usage?: AllocationAdviceUsage;
}

/**
 * The correction's first half (2026-12-08): each point checked on the data and, where it holds, what changes —
 * in prose, kept for the half that rewrites the report. No page shows it: the corrected report says it in its
 * own section.
 */
export interface SupervisorRemedies extends SupervisorStep {
  /** null while running or failed. */
  markdown: string | null;
}

/**
 * The supervisor's reading of the finished report, with its OWN status like the operating plan's: it never
 * touches the document's `status`, `stage`, `error` or `updatedAt`, so a supervisor that fails leaves
 * the report readable and applicable. A user's «Chiedi una modifica» drops it whole (the judgement was on
 * another report).
 */
export interface AllocationAdviceSupervisor {
  status: 'running' | 'ready' | 'failed';
  /** 'failed' only: the product's sentence. */
  error: string | null;
  /** One or two sentences on the report as a whole — on the first half's subject until the second half lands; '' while running or failed. */
  summary: string;
  findings: SupervisorFinding[];
  model: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  /** `report.finishedAt` of the report the points stand on: the corrected one once the correction lands. */
  reportFinishedAt: Date;
  /**
   * Whether this reading may ask its correction: true on a path that has had neither the supervisor's
   * correction nor a user's revision (decided when the reading starts, from `revisions`).
   */
  canCorrect: boolean;
  /**
   * The reading's second half (2026-12-22): null once the first landed and until it is asked; absent on a reading
   * written whole, before the two halves. Its points join `findings`, its summary replaces the first's.
   */
  second?: SupervisorStep | null;
  /** The correction's first half: null while none was asked (and on a report corrected before the two halves). */
  remedies: SupervisorRemedies | null;
  /** The correction's second half, the report rewritten: null while none was asked. Its points are the findings that are not «lieve». */
  correction: SupervisorStep | null;
  /** The second reading, on the corrected report: null while none ran. */
  recheck: SupervisorStep | null;
  usage?: AllocationAdviceUsage;
}

export interface AllocationAdviceApplied {
  at: Date;
  targetsWritten: boolean;
  rolesChanged: number;
  goalsWritten: number;
  /** The plan of accumulation the same document created (2026-11-20), and what the click did to the open one. */
  planId?: string;
  planAction?: 'create' | 'replace' | 'revise';
}

/**
 * The operating plan the «Piano» stage wrote on the finished report (2026-11-19), with its OWN
 * status: the stage never touches the document's `status`, `stage`, `error` or `updatedAt`, so a
 * failed plan leaves the report readable and applicable.
 */
export interface AllocationAdviceOperatingPlan {
  status: 'running' | 'ready' | 'failed';
  /** 'ready' only. */
  plan: OperatingPlan | null;
  /** 'failed' only: the product's sentence. */
  error: string | null;
  model: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  /** `report.finishedAt` of the report it was written on: a plan of another report is not this report's. */
  reportFinishedAt: Date;
  usage?: AllocationAdviceUsage;
}

export interface AllocationAdviceDocument {
  userId: string;
  status: AllocationAdviceStatus;
  answers: AllocationAdviceAnswers;
  /** The stage a run is in, or the last one it reached. */
  stage: AllocationAdviceStage | null;
  createdAt: Date;
  updatedAt: Date;
  startedAt: Date | null;
  /** The strategy's first half (2026-12-08); null on the documents of before and until it lands. */
  diagnosis?: AllocationAdviceDiagnosis | null;
  strategy: AllocationAdviceStrategy | null;
  instruments: AllocationAdviceInstruments | null;
  report: AllocationAdviceReport | null;
  /** The product's sentence for a failed run, never the SDK's. */
  error: string | null;
  applied: AllocationAdviceApplied | null;
  /** The requests «Chiedi una modifica» sent, in order; the report is the last revision's. The mapper always sets it. */
  revisions?: AllocationAdviceRevision[];
  /** The path's interview, from the strategy's body (2026-11-08); null when absent (older documents, an older client). */
  interview: AllocationAdviceInterview | null;
  /** The round asked before the last «Chiedi una modifica», from the revise's body. */
  revisionInterview?: AllocationAdviceInterview | null;
  /** The operating plan (2026-11-19); null when absent — an older document, a dropped plan. */
  operatingPlan?: AllocationAdviceOperatingPlan | null;
  /** The supervisor's reading (2026-12-08); null when absent — an older document, a reading a user's revision dropped. */
  supervisor?: AllocationAdviceSupervisor | null;
}

/**
 * The paths before this one, as the interview and the strategy read them (2026-11-08): the
 * documents, the most recent first, and whether the archive could be read — a failed read never
 * fails a path, the block says it instead.
 */
export interface AllocationAdvicePreviousPaths {
  paths: AllocationAdviceDocument[];
  archiveRead: boolean;
}

/**
 * The SSE events of `POST /api/allocation-advice/run`. An `interview` request streams exactly one
 * terminal event: `interview` (its round, `askedAt` an ISO string on the wire) or `error`; never `done`.
 */
export type AllocationAdviceRunEvent =
  | { type: 'stage'; stage: AllocationAdviceStage }
  | { type: 'interview'; round: Omit<AllocationAdviceInterviewRound, 'answers'> }
  | { type: 'done'; document: AllocationAdviceDocument }
  | { type: 'error'; error: string; retryable?: boolean };
