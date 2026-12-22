/**
 * The Consulente's document as it comes out of Firestore, mapped ONCE for both SDKs
 * (2026-10-20): the Admin store (`lib/server/allocationAdvice/store.ts`) and the client reader
 * (`lib/services/allocationAdviceService.ts`) read the same fields and convert the same dates,
 * so a field the run writes can never be read differently by the page. Pure: `toDate` handles
 * both SDKs' Timestamps.
 */

import { toDate } from '@/lib/utils/dateHelpers';
import type { AllocationAdviceAnswers } from '@/lib/utils/allocationAdviceProposal';
import {
  ALLOCATION_ADVICE_CONDITIONAL_STAGES,
  ALLOCATION_ADVICE_HEAD_STAGES,
  ALLOCATION_ADVICE_STAGES,
  type AllocationAdviceDocument,
  type AllocationAdviceHeadStage,
  type AllocationAdviceInstruments,
  type AllocationAdviceInterview,
  type AllocationAdviceOperatingPlan,
  type AllocationAdvicePriorPlan,
  type AllocationAdviceRunStage,
  type AllocationAdviceStage,
  type AllocationAdviceSupervisor,
  type AllocationAdviceUsage,
  type SupervisorRemedies,
  type SupervisorStep,
} from '@/types/allocationAdvice';

type Data = Record<string, unknown>;

/** The operating plan as stored (2026-11-19): its three dates through `toDate`, the plan as written; null when absent. */
function operatingPlanOrNull(value: unknown): AllocationAdviceOperatingPlan | null {
  if (!value || typeof value !== 'object') return null;
  const stored = value as Data;
  return {
    ...(stored as unknown as AllocationAdviceOperatingPlan),
    startedAt: toDate(stored.startedAt as Date),
    finishedAt: dateOrNull(stored.finishedAt),
    reportFinishedAt: toDate(stored.reportFinishedAt as Date),
  };
}

function dateOrNull(value: unknown): Date | null {
  return value ? toDate(value as Date) : null;
}

function remediesOrNull(value: unknown): SupervisorRemedies | null {
  const step = supervisorStepOrNull(value);
  return step ? { ...step, markdown: typeof (value as { markdown?: unknown }).markdown === 'string' ? (value as { markdown: string }).markdown : null } : null;
}

function supervisorStepOrNull(value: unknown): SupervisorStep | null {
  if (!value || typeof value !== 'object') return null;
  const stored = value as Data;
  return { ...(stored as unknown as SupervisorStep), startedAt: toDate(stored.startedAt as Date), finishedAt: dateOrNull(stored.finishedAt) };
}

/** The supervisor's reading as stored (2026-12-08): its dates and its steps' through `toDate`; null when absent. */
function supervisorOrNull(value: unknown): AllocationAdviceSupervisor | null {
  if (!value || typeof value !== 'object') return null;
  const stored = value as Data;
  return {
    ...(stored as unknown as AllocationAdviceSupervisor),
    findings: Array.isArray(stored.findings) ? (stored.findings as AllocationAdviceSupervisor['findings']) : [],
    startedAt: toDate(stored.startedAt as Date),
    finishedAt: dateOrNull(stored.finishedAt),
    reportFinishedAt: toDate(stored.reportFinishedAt as Date),
    // Absent stays absent: a reading written before the two halves is whole.
    ...('second' in stored ? { second: supervisorStepOrNull(stored.second) } : {}),
    remedies: remediesOrNull(stored.remedies),
    correction: supervisorStepOrNull(stored.correction),
    recheck: supervisorStepOrNull(stored.recheck),
  };
}

/** The interview as stored (2026-11-08): each round's `askedAt` through `toDate`, the rest as written; null when absent (older documents). */
function interviewOrNull(value: unknown): AllocationAdviceInterview | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { rounds?: unknown; skipped?: unknown };
  const rounds = Array.isArray(record.rounds) ? (record.rounds as Data[]) : [];
  return {
    rounds: rounds.map((round) => ({ ...(round as unknown as AllocationAdviceInterview['rounds'][number]), askedAt: toDate(round.askedAt as Date) })),
    skipped: record.skipped === true,
  };
}

function withFinishedAt<T extends { finishedAt: unknown }>(value: unknown): (Omit<T, 'finishedAt'> & { finishedAt: Date }) | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as T;
  return { ...record, finishedAt: toDate(record.finishedAt as Date) };
}

/**
 * How long a `running` document keeps its page: a day from the start of its last stage (`updatedAt`, which every
 * stage stamps). Within it a stage that was cut is offered again from where it stopped (`isStageCut`,
 * `resumeStageOf`); past it the context the path read is a day old, and the page reopens the screens.
 * Until 2026-12-08 the window was twenty minutes from the run's start — shorter than a path of nine requests can last.
 */
export const RUN_ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

export function isRunStale(document: AllocationAdviceDocument, now: number): boolean {
  return document.status === 'running' && (document.startedAt === null || now - document.updatedAt.getTime() > RUN_ABANDONED_AFTER_MS);
}

/**
 * Whether the page shows the report (or its «in corso» / failed view) instead of the screens.
 * A run started on THIS page keeps its own screen until it ends (`runActive`): the first
 * production run of 2026-10-20 flipped to the report's «in corso» view after the first stage,
 * because the document became `running` and the query reread it — the stages lost their
 * spinner and «Ricomincia il percorso» appeared mid-run. «Rifai il percorso» (`redoAt`) hides the
 * document it was pressed on; a newer one shows again.
 */
export function pageShowsReport(args: { document: AllocationAdviceDocument | null; redoAt: number | null; openedAt: number; runActive: boolean }): boolean {
  const { document, redoAt, openedAt, runActive } = args;
  if (document === null || runActive) return false;
  const visible = document.status === 'ready' || document.status === 'applied' || document.status === 'failed' || (document.status === 'running' && !isRunStale(document, openedAt));
  return visible && (redoAt === null || redoAt !== document.updatedAt.getTime());
}

/**
 * The `redoAt` of a page opened by the review's link (`?rivedi=1`): the document that was there at the opening is
 * hidden as if «Rifai il percorso» had been pressed on it; one BORN after the opening shows. Once a run has started
 * from the link, `replaced` (the `updatedAt` of the document it took the place of, null for none) decides instead of the
 * two clocks: `createdAt` is the server's, and a browser minutes ahead of it would hide the run's own report.
 */
export function redoAtOfReviewLink(document: AllocationAdviceDocument | null, openedAt: number, replaced?: { updatedAt: number | null } | null): number | null {
  if (document === null) return null;
  const updatedAt = document.updatedAt.getTime();
  const wasThere = replaced ? updatedAt === replaced.updatedAt : document.createdAt.getTime() <= openedAt;
  return wasThere ? updatedAt : null;
}

// ─── The run's stage rows (2026-11-07) ────────────────────────────────────────

export type StageRowState = 'done' | 'active' | 'pending' | 'failed';

/** The display stage of a run request: `revise` re-enters the review. */
export function stageOfRunStage(stage: AllocationAdviceRunStage): AllocationAdviceStage {
  return stage === 'revise' ? 'review' : stage;
}

/**
 * The rows of a run with their state: `running` lights `stage` and marks the ones before it
 * done (`null`: all pending, the run is opening); `failed` marks `stage` failed; `done` marks all
 * done. ONE reading for the run's screen, the rail and the report's «in corso» view. The rows are the ones
 * every run has plus, after the supervisor's, the conditional ones this run entered (`conditional`, and
 * `stage` itself): a correction no reading asked is never a row left waiting (2026-12-08). The reading's second half waits
 * from the start, since every whole reading has it (2026-12-22), and goes only when the run went past it unasked. `failed`: the steps
 * of the tail that did not land while the run went on — a tail's failure never stops the run, and its row keeps
 * the mark instead of the check of a row left behind (2026-12-08).
 */
export function runStageStates(at: {
  status: 'running' | 'failed' | 'done';
  stage: AllocationAdviceStage | null;
  conditional?: readonly AllocationAdviceStage[];
  failed?: readonly AllocationAdviceStage[];
}): { stage: AllocationAdviceStage; state: StageRowState }[] {
  const isReadingAhead = at.status !== 'done' && (at.stage === null || (ALLOCATION_ADVICE_STAGES.includes(at.stage) && at.stage !== 'plan'));
  const entered = ALLOCATION_ADVICE_CONDITIONAL_STAGES.filter((stage) => stage === at.stage || at.conditional?.includes(stage) || (stage === 'supervisor2' && isReadingAhead));
  const stages = ALLOCATION_ADVICE_STAGES.flatMap((stage) => (stage === 'supervisor' ? [stage, ...entered] : [stage]));
  const reached = at.status === 'done' ? stages.length : at.stage === null ? -1 : stages.indexOf(at.stage);
  return stages.map((stage, index) => ({
    stage,
    state: index < reached ? (at.failed?.includes(stage) ? 'failed' : 'done') : index === reached ? (at.status === 'failed' ? 'failed' : 'active') : 'pending',
  }));
}

/** The rows of a path stopped BETWEEN two stages: done up to the one that landed, the rest waiting — nothing turns, nothing failed. */
export function betweenStageRows(resumeFrom: AllocationAdviceHeadStage): { stage: AllocationAdviceStage; state: StageRowState }[] {
  return runStageStates({ status: 'running', stage: resumeFrom }).map((row) => (row.state === 'active' ? { ...row, state: 'pending' as const } : row));
}

/**
 * How long a `running` document is believed on ONE stage: a request cannot outlive the function's 300 s
 * (`maxDuration` of the run's route) and every stage stamps `updatedAt` when it begins, so past 330 s the
 * stage was cut and the page offers to resume it.
 */
export const STAGE_CUT_AFTER_MS = 330 * 1000;

export function isStageCut(document: AllocationAdviceDocument, now: number): boolean {
  return document.status === 'running' && now - document.updatedAt.getTime() > STAGE_CUT_AFTER_MS;
}

/** What a request of the run's route can last (its `maxDuration`): past it, the request that entered a stage is gone. */
export const RUN_REQUEST_CEILING_MS = 300 * 1000;

/**
 * How long the page that runs a path may take between one request's end and the next one's start: a stage's
 * result that has been on the document for longer, with nothing after it, was left by a page that is gone.
 */
export const STAGE_HANDOVER_MS = 20 * 1000;

/** The head's request a document's stage belongs to: the document is born on its context, which the diagnosis' request builds. */
function headStageOf(stage: AllocationAdviceStage | null): AllocationAdviceHeadStage | null {
  if (stage === null || stage === 'context') return 'diagnosis';
  return (ALLOCATION_ADVICE_HEAD_STAGES as readonly AllocationAdviceStage[]).includes(stage) ? (stage as AllocationAdviceHeadStage) : null;
}

/**
 * A `running` document read by a page that did not start it (2026-12-08): `going` while a request can still be
 * on its stage; `cut` when that stage has been silent longer than a request lasts; `between` when the stage's
 * result is IN and no request followed — the page that chained the requests was reloaded or closed. The clock
 * alone told the last one wrong twice: «ancora in corso» for 330 s with nothing running, then that stage «non è
 * arrivata in fondo» when it had.
 */
export type StoredRunView =
  | { kind: 'going'; stage: AllocationAdviceStage | null }
  | { kind: 'cut'; stage: AllocationAdviceStage | null; resumeFrom: AllocationAdviceHeadStage | null }
  | { kind: 'between'; after: AllocationAdviceStage | null; resumeFrom: AllocationAdviceHeadStage };

export function storedRunView(document: AllocationAdviceDocument, now: number): StoredRunView {
  const resumeFrom = resumeStageOf(document);
  const on = headStageOf(document.stage);
  const silent = now - document.updatedAt.getTime();
  if (resumeFrom !== null && on !== null && resumeFrom !== on) {
    return silent > STAGE_HANDOVER_MS ? { kind: 'between', after: document.stage, resumeFrom } : { kind: 'going', stage: document.stage };
  }
  return silent > STAGE_CUT_AFTER_MS ? { kind: 'cut', stage: document.stage, resumeFrom } : { kind: 'going', stage: document.stage };
}

/**
 * Whether another request is believed to be on this head stage right now (2026-12-08): the document is
 * `running` on it and a request could still be alive. A stream that drops leaves the server working, and
 * «Riprova» would start the same stage beside it — two calls paid, the later write over the newer data.
 */
export function headStageBusy(document: AllocationAdviceDocument, stage: AllocationAdviceHeadStage, now: number): boolean {
  return document.status === 'running' && headStageOf(document.stage) === stage && now - document.updatedAt.getTime() < RUN_REQUEST_CEILING_MS;
}

/** Keys sorted, dates as ISO strings, `undefined` dropped: two values that say the same compare equal whichever SDK or JSON they came through. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item
  );
}

/**
 * Whether the first request of a path is THIS path's, sent again (2026-12-08): the same answers and the same
 * interview, on a document without a report, within the day a path keeps its page. «Riprova» after a stream that
 * dropped sends the first request again while the server may have finished the diagnosis, or be still on it;
 * a path the user really starts over has other answers or another interview — the rounds are asked anew.
 */
export function isSamePathRequest(
  live: AllocationAdviceDocument | null,
  answers: AllocationAdviceAnswers,
  interview: AllocationAdviceInterview | null,
  now: number
): boolean {
  if (!live || live.report || now - live.createdAt.getTime() > RUN_ABANDONED_AFTER_MS) return false;
  return canonical(live.answers) === canonical(answers) && canonical(live.interview ?? null) === canonical(interview ?? null);
}

/**
 * A revision the platform cut (2026-12-08): the request died after marking the document `running`, and nothing
 * will ever move it — the report it found is still whole, and no head stage resumes over a report. Read as the
 * report it found: `applied` when the application is of that report, `ready` otherwise. The page reads the
 * document through this, and the run puts it back in the store at its next request.
 */
export function settleCutRevision(document: AllocationAdviceDocument, now: number): AllocationAdviceDocument {
  if (document.status !== 'running' || !document.report || !isStageCut(document, now)) return document;
  const applied = document.applied !== null && document.applied !== undefined && document.applied.at.getTime() > document.report.finishedAt.getTime();
  return { ...document, status: applied ? 'applied' : 'ready' };
}

/**
 * The request a path that stopped before its report resumes from, read from what the document holds
 * (2026-12-08): a reload no longer loses the halves already paid. Null once there is a report — what
 * follows it is the tail's (`nextTailStage`).
 */
export function resumeStageOf(document: AllocationAdviceDocument): AllocationAdviceHeadStage | null {
  if (document.report) return null;
  if (!document.diagnosis) return 'diagnosis';
  if (!document.strategy?.proposal) return 'strategy';
  if (document.strategy.textPending) return 'explanation';
  if (!document.instruments) return 'instruments';
  if (document.instruments.halvesDone === 1) return 'instruments2';
  return 'review';
}

function sumUsage(a: AllocationAdviceUsage | undefined, b: AllocationAdviceUsage | undefined): AllocationAdviceUsage | undefined {
  if (!a || !b) return a ?? b;
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    webSearches: a.webSearches + b.webSearches,
    seconds: a.seconds + b.seconds,
    ...(a.textChars !== undefined || b.textChars !== undefined ? { textChars: (a.textChars ?? 0) + (b.textChars ?? 0) } : {}),
  };
}

/**
 * The search's two requests as ONE result (2026-12-08): the notes one under the other, the sleeves of both — a
 * sleeve both wrote keeps the first's —, the mark of the half gone. `second` null closes a search whose second
 * half had nothing to cover. The structure is null only when neither half wrote a readable block.
 */
export function mergeInstrumentHalves(first: AllocationAdviceInstruments, second: AllocationAdviceInstruments | null): AllocationAdviceInstruments {
  const { halvesDone: _mark, ...whole } = first;
  void _mark;
  if (!second) return whole;
  const seen = new Set<string>();
  const sleeves = [...(first.candidates?.sleeves ?? []), ...(second.candidates?.sleeves ?? [])].filter((sleeve) => {
    const key = `${sleeve.assetClass}|${sleeve.subTarget.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const usage = sumUsage(first.usage, second.usage);
  return {
    markdown: [first.markdown, second.markdown].filter((text) => text.trim() !== '').join('\n\n'),
    candidates: first.candidates === null && second.candidates === null ? null : { sleeves },
    model: second.model,
    webSearchUsed: first.webSearchUsed || second.webSearchUsed,
    finishedAt: second.finishedAt,
    ...(usage ? { usage } : {}),
  };
}

/** The plan in force a new run must read, or null when the last document has no finished report. */
export function priorPlanOf(document: AllocationAdviceDocument | null | undefined): AllocationAdvicePriorPlan | null {
  if (!document?.report) return null;
  return {
    reportMarkdown: document.report.markdown,
    // The supervisor's correction keeps its name («Correzione chiesta dal supervisore: …»): the next path reads who asked.
    revisions: (document.revisions ?? []).map((row) => row.request),
    finishedAt: document.report.finishedAt,
    appliedAt: document.applied?.at ?? null,
    reviewByIso: document.report.proposal?.reviewByIso ?? null,
    reviewReason: document.report.proposal?.reviewReason ?? null,
  };
}

export function mapAllocationAdviceData(userId: string, data: Data): AllocationAdviceDocument {
  const applied = data.applied as Data | null | undefined;
  return {
    userId,
    status: data.status as AllocationAdviceDocument['status'],
    answers: data.answers as AllocationAdviceAnswers,
    stage: (data.stage as AllocationAdviceDocument['stage']) ?? null,
    createdAt: toDate(data.createdAt as Date),
    updatedAt: toDate(data.updatedAt as Date),
    startedAt: dateOrNull(data.startedAt),
    diagnosis: withFinishedAt<NonNullable<AllocationAdviceDocument['diagnosis']>>(data.diagnosis),
    strategy: withFinishedAt<NonNullable<AllocationAdviceDocument['strategy']>>(data.strategy),
    instruments: withFinishedAt<NonNullable<AllocationAdviceDocument['instruments']>>(data.instruments),
    report: withFinishedAt<NonNullable<AllocationAdviceDocument['report']>>(data.report),
    error: (data.error as string | null | undefined) ?? null,
    applied: applied ? { ...(applied as unknown as NonNullable<AllocationAdviceDocument['applied']>), at: toDate(applied.at as Date) } : null,
    revisions: Array.isArray(data.revisions)
      ? (data.revisions as Data[]).map((row) => ({ request: String(row.request ?? ''), at: toDate(row.at as Date), ...(row.by === 'supervisor' ? { by: 'supervisor' as const } : {}) }))
      : [],
    interview: interviewOrNull(data.interview),
    revisionInterview: interviewOrNull(data.revisionInterview),
    operatingPlan: operatingPlanOrNull(data.operatingPlan),
    supervisor: supervisorOrNull(data.supervisor),
  };
}
