/**
 * The supervisor's pure rules (lib/utils/adviceSupervisor.ts, 2026-12-08): which reading belongs to the
 * report on the page, when its one correction is due, what the tail of a path asks next, the words a point
 * carries into «Chiedi una modifica», and the lenient parse of its two answers
 * (lib/utils/adviceSupervisorSchema.ts). Invented figures only.
 */

import { describe, expect, it } from 'vitest';
import {
  SUPERVISOR_COPY,
  SUPERVISOR_STEP_CUT_AFTER_MS,
  buildSupervisorPage,
  carryFinding,
  correctionDue,
  correctionPoints,
  describeCorrectionRequest,
  describeCorrectionRevision,
  findingRequestText,
  nextTailStage,
  pathCanCorrect,
  remediesDue,
  secondHalfDue,
  sortFindings,
  chainHandover,
  supervisorOf,
  supervisorPhase,
} from '@/lib/utils/adviceSupervisor';
import { STAGE_HANDOVER_MS } from '@/lib/utils/allocationAdviceDocument';
import { SUPERVISOR_MAX_FINDINGS, parseSupervisorAnswer, parseSupervisorRecheck } from '@/lib/utils/adviceSupervisorSchema';
import type { AllocationAdviceDocument, AllocationAdviceSupervisor, SupervisorFinding } from '@/types/allocationAdvice';

const AT = new Date('2026-12-08T10:00:00.000Z');
const LATER = new Date('2026-12-08T10:20:00.000Z');
const NOW = AT.getTime() + 60_000;

const finding = (id: string, severity: SupervisorFinding['severity'], extra: Partial<SupervisorFinding> = {}): SupervisorFinding => ({
  id,
  what: `Punto ${id}.`,
  why: `Pesa perché ${id}.`,
  verify: `Verifica ${id}.`,
  severity,
  ...extra,
});

const supervisor = (extra: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceSupervisor => ({
  status: 'ready',
  error: null,
  summary: 'Il report regge.',
  findings: [],
  model: 'fable-finto',
  startedAt: AT,
  finishedAt: AT,
  reportFinishedAt: AT,
  canCorrect: true,
  remedies: null,
  correction: null,
  recheck: null,
  ...extra,
});

const document = (extra: Partial<AllocationAdviceDocument> = {}): AllocationAdviceDocument =>
  ({
    userId: 'u1',
    status: 'ready',
    answers: {},
    stage: 'review',
    createdAt: AT,
    updatedAt: AT,
    startedAt: AT,
    strategy: null,
    instruments: null,
    report: { markdown: 'r', proposal: null, model: 'o', finishedAt: AT },
    error: null,
    applied: null,
    revisions: [],
    interview: null,
    operatingPlan: null,
    supervisor: null,
    ...extra,
  }) as AllocationAdviceDocument;

const step = (status: 'running' | 'ready' | 'failed', startedAt = AT) => ({ status, error: status === 'failed' ? 'no' : null, model: null, startedAt, finishedAt: status === 'running' ? null : startedAt });
/** The correction's first half: what changes, in prose, kept on the reading for the half that rewrites. */
const remedies = (status: 'running' | 'ready' | 'failed', startedAt = AT) => ({ ...step(status, startedAt), markdown: status === 'ready' ? 'P1: regge. Le due rate si sommano.' : null });

describe('supervisorOf', () => {
  it('is the reading of the report on the page, never the one of a report a revision replaced', () => {
    expect(supervisorOf(document())).toBeNull();
    expect(supervisorOf(document({ supervisor: supervisor() }))?.summary).toBe('Il report regge.');
    expect(supervisorOf(document({ supervisor: supervisor({ reportFinishedAt: LATER }) }))).toBeNull();
    expect(supervisorOf(document({ report: null, supervisor: supervisor() }))).toBeNull();
  });
});

describe('the one correction of a path', () => {
  it('may be asked only while the path has had neither it nor a revision of the user', () => {
    expect(pathCanCorrect(document())).toBe(true);
    expect(pathCanCorrect(document({ revisions: [{ request: 'meno cripto', at: AT }] }))).toBe(false);
    expect(pathCanCorrect(document({ revisions: [{ request: 'P1', at: AT, by: 'supervisor' }] }))).toBe(false);
  });

  it('takes every point that is not «lieve», of the first reading', () => {
    const points = [finding('P1', 'lieve'), finding('P2', 'medio'), finding('P3', 'grave'), finding('P4', 'grave', { pass: 2 })];
    expect(correctionPoints(supervisor({ findings: points })).map((point) => point.id)).toEqual(['P2', 'P3']);
  });

  // The correction is TWO requests (2026-12-08, measured on the mirror: one request that verified the points and
  // rewrote the report took 237 of the function's 300 s): the remedies in prose, then the report rewritten on them.
  // Mutation: `remedies === null` dropped — a first half that failed would be asked again by the same chain.
  it('its first half is due on a ready reading that may correct, has a point to fix and has not asked yet', () => {
    const serious = [finding('P1', 'medio')];
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious }) }))).toBe(true);
    expect(remediesDue(document({ supervisor: supervisor({ findings: [finding('P1', 'lieve')] }) }))).toBe(false);
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious, canCorrect: false }) }))).toBe(false);
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('failed') }) }))).toBe(false);
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready') }) }))).toBe(false);
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious, status: 'running' }) }))).toBe(false);
    expect(remediesDue(document({ supervisor: supervisor({ findings: serious, reportFinishedAt: LATER }) }))).toBe(false);
  });

  // Mutation: `correction === null` dropped — a failed rewrite would be asked again by the same chain; the
  // remedies not asked for — a report rewritten with nothing decided.
  it('its second half is due once the remedies are written, and has not been asked yet', () => {
    const serious = [finding('P1', 'medio')];
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious }) }))).toBe(false);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('failed') }) }))).toBe(false);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('running') }) }))).toBe(false);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready') }) }))).toBe(true);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready'), canCorrect: false }) }))).toBe(false);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready'), correction: step('failed') }) }))).toBe(false);
    expect(correctionDue(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready'), reportFinishedAt: LATER }) }))).toBe(false);
  });

  it('writes the request the review reads, a point per line with its weight and its check, and the short one the document keeps', () => {
    const points = [finding('P2', 'medio'), finding('P3', 'grave')];
    expect(describeCorrectionRequest(points)).toBe(
      ['P2 (medio) — Punto P2. Perché pesa: Pesa perché P2. Da verificare: Verifica P2.', 'P3 (grave) — Punto P3. Perché pesa: Pesa perché P3. Da verificare: Verifica P3.'].join('\n')
    );
    expect(describeCorrectionRevision(points)).toBe('Correzione chiesta dal supervisore: Punto P2. Punto P3.');
  });
});

// Owner, 2026-12-22: the reading in two requests. Mutation: `readingWhole` read as `status === 'ready'` — the path's one
// correction spent on half the points.
describe('the reading in two halves', () => {
  const serious = [finding('P1', 'grave')];
  const at = { supervise: true, now: NOW };

  it('the second is due once the first landed, again after one that failed, never on a whole reading', () => {
    expect(secondHalfDue(document({ supervisor: supervisor({ second: null }) }))).toBe(true);
    expect(secondHalfDue(document({ supervisor: supervisor({ second: step('failed') }) }))).toBe(true);
    expect(secondHalfDue(document({ status: 'applied', supervisor: supervisor({ second: null }) }))).toBe(true);
    expect(secondHalfDue(document({ supervisor: supervisor({ second: step('ready') }) }))).toBe(false);
    expect(secondHalfDue(document({ supervisor: supervisor({ status: 'failed', error: 'no', second: null }) }))).toBe(false);
    expect(secondHalfDue(document({ supervisor: supervisor({ second: null, reportFinishedAt: LATER }) }))).toBe(false);
    expect(secondHalfDue(document({ supervisor: supervisor({ second: step('failed'), remedies: remedies('ready') }) }))).toBe(false);
    // Written in one request, before the halves: whole.
    expect(secondHalfDue(document({ supervisor: supervisor() }))).toBe(false);
  });

  it('no correction starts on half a reading; the chain asks the half, then the correction on the points of both', () => {
    for (const second of [null, step('running'), step('failed')]) expect(remediesDue(document({ supervisor: supervisor({ findings: serious, second }) }))).toBe(false);
    expect(nextTailStage(document({ supervisor: supervisor({ findings: serious, second: null }) }), ['supervisor'], at)).toBe('supervisor2');
    expect(nextTailStage(document({ supervisor: supervisor({ findings: serious, second: step('ready') }) }), ['supervisor', 'supervisor2'], at)).toBe('remedies');
  });

  it('a second half that failed or was cut never holds the plan back; one still going holds the chain', () => {
    expect(nextTailStage(document({ supervisor: supervisor({ findings: serious, second: step('failed') }) }), ['supervisor', 'supervisor2'], at)).toBe('plan');
    const going = document({ supervisor: supervisor({ findings: serious, second: step('running') }) });
    expect(nextTailStage(going, ['supervisor', 'supervisor2'], at)).toBeNull();
    expect(nextTailStage(going, ['supervisor', 'supervisor2'], { ...at, now: AT.getTime() + 301_000, cut: ['supervisor2'] })).toBe('plan');
    expect(supervisorPhase(going.supervisor!, NOW)).toEqual({ kind: 'running', step: 'supervisor2' });
    expect(supervisorPhase(going.supervisor!, AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1)).toEqual({ kind: 'cut', step: 'supervisor2' });
  });

  it('the page keeps the first half and offers to complete it, whether it was left unasked, failed or was cut', () => {
    const complete = { kind: 'finish', label: SUPERVISOR_COPY.finish.supervisor2.label, note: SUPERVISOR_COPY.finish.supervisor2.note };
    const pageOf = (second: ReturnType<typeof step> | null, now = NOW) => buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, second }) }), now, { kind: 'idle' });
    expect(pageOf(null)).toMatchObject({ state: 'ready', notes: [{ text: SUPERVISOR_COPY.halfRead, tone: 'muted' }], action: complete });
    expect(pageOf(step('failed'))).toMatchObject({ state: 'ready', notes: [{ text: SUPERVISOR_COPY.secondHalfFailed('no'), tone: 'warning' }], action: complete });
    expect(pageOf(step('running'), AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1)).toMatchObject({ state: 'cut', notes: [{ text: SUPERVISOR_COPY.cut.supervisor2, tone: 'warning' }], action: complete });
    expect(pageOf(step('running'))).toMatchObject({ state: 'running', action: null });
    for (const second of [null, step('failed')]) expect(pageOf(second).findings).toHaveLength(1);
  });

  // Red with the guard on the first half's error alone: the same sentence stood twice.
  it('says the error of a second half once, when this browser asked it', () => {
    const page = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, second: step('failed') }) }), NOW, { kind: 'failed', error: 'no' });
    expect(page.notes.map((note) => note.text)).toEqual([SUPERVISOR_COPY.secondHalfFailed('no')]);
    const recheck = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, second: step('ready'), remedies: remedies('ready'), correction: step('ready'), recheck: step('failed') }) }), NOW, { kind: 'failed', error: 'no' });
    expect(recheck.notes.map((note) => note.text)).toEqual(['no', SUPERVISOR_COPY.corrected(1)]);
  });

  // Red with `noFindings` read from an empty list alone: «Nessun punto» was said of half a reading.
  it('says there is no point only of a whole reading', () => {
    const none = (second: ReturnType<typeof step> | null | undefined) => buildSupervisorPage(document({ supervisor: supervisor({ findings: [], second }) }), NOW, { kind: 'idle' }).noFindings;
    expect([null, step('failed'), step('running')].map(none)).toEqual([false, false, false]);
    expect([undefined, step('ready')].map(none)).toEqual([true, true]);
  });

  // Red with the condition dropped: a report applied, or of a path already corrected, would be promised a rewriting.
  it('promises a correction after the second half only when one may follow', () => {
    const noteOf = (extra: Partial<AllocationAdviceDocument>, canCorrect = true) => buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, second: null, canCorrect }), ...extra }), NOW, { kind: 'idle' }).action?.note;
    expect(noteOf({})).toBe(SUPERVISOR_COPY.finish.supervisor2.note);
    expect(noteOf({ status: 'applied' })).toBe(SUPERVISOR_COPY.flagsOnly.applied);
    expect(noteOf({ revisions: [{ request: 'meno cripto', at: AT }] }, false)).toBe(SUPERVISOR_COPY.flagsOnly.revised);
  });

  // Red with the handover never recognised: another tab stopped rereading between two steps and gave «Applica» back.
  it('a step that landed a moment ago with the next one unasked is a chain still going, for a few seconds', () => {
    const soon = AT.getTime() + STAGE_HANDOVER_MS;
    const at = (extra: Partial<AllocationAdviceSupervisor>, now = soon) => chainHandover(document({ supervisor: supervisor({ findings: serious, ...extra }) }), now);
    expect(at({ second: null })).toBe('supervisor2');
    expect(at({ second: null }, soon + 1)).toBeNull();
    expect(at({ second: step('ready') })).toBe('remedies');
    expect(at({ second: step('ready'), remedies: remedies('ready') })).toBe('correction');
    expect(at({ second: step('ready'), remedies: remedies('ready'), correction: step('ready') })).toBe('recheck');
    expect(at({ findings: [], second: step('ready') })).toBe('plan');
    // The report just written: the reading of a path, the plan alone after a user's revision.
    expect(chainHandover(document(), soon)).toBe('supervisor');
    expect(chainHandover(document({ revisions: [{ request: 'meno cripto', at: AT }] }), soon)).toBe('plan');
    // A step that failed is not asked again: the chain goes on to the plan.
    expect(at({ second: step('failed') })).toBe('plan');
    expect(at({ second: step('ready'), remedies: remedies('ready'), correction: step('ready'), recheck: step('failed') })).toBe('plan');
    // Nothing due: the chain is over. A browser an hour late does not wait an hour.
    expect(chainHandover(document({ supervisor: supervisor({ second: step('ready') }), operatingPlan: { status: 'ready', plan: null, error: null, model: 'm', startedAt: AT, finishedAt: AT, reportFinishedAt: AT } }), soon)).toBeNull();
    expect(at({ second: null }, AT.getTime() - 3_600_000)).toBeNull();
    const page = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, second: null }) }), soon, { kind: 'idle' });
    expect(page).toMatchObject({ state: 'running', action: null });
  });
});

// A head chain that reaches a report another chain already had read (a stale tab resuming a finished path).
// Mutation: 'unread' treated as true — the reading paid again, the correction and the second reading of the first wiped.
describe('nextTailStage, when the run supervises only a report nobody read', () => {
  const at = { supervise: 'unread' as const, now: NOW };
  const plan = { status: 'ready' as const, plan: null, error: null, model: 'm', startedAt: AT, finishedAt: AT, reportFinishedAt: AT };

  it('asks the reading on a report with none, or with one of a report before', () => {
    expect(nextTailStage(document(), [], at)).toBe('supervisor');
    expect(nextTailStage(document({ supervisor: supervisor({ reportFinishedAt: new Date(AT.getTime() - 60_000) }) }), [], at)).toBe('supervisor');
  });

  it('asks none on a report already read — landed, failed or going — and goes on with what is due', () => {
    expect(nextTailStage(document({ supervisor: supervisor() }), [], at)).toBe('plan');
    expect(nextTailStage(document({ supervisor: supervisor(), operatingPlan: plan }), [], at)).toBeNull();
    expect(nextTailStage(document({ supervisor: supervisor({ status: 'failed', error: 'x', finishedAt: null }) }), [], at)).toBe('plan');
    expect(nextTailStage(document({ supervisor: supervisor({ status: 'running', finishedAt: null, startedAt: new Date(at.now - 5_000) }) }), [], at)).toBeNull();
  });

  it('with true it still asks a new reading whatever the report holds: the page’s «Fai rileggere il report»', () => {
    expect(nextTailStage(document({ supervisor: supervisor(), operatingPlan: plan }), [], { ...at, supervise: true })).toBe('supervisor');
  });
});

describe('nextTailStage', () => {
  const at = { supervise: true, now: NOW };
  const plan = { status: 'ready' as const, plan: null, error: null, model: 'o', startedAt: AT, finishedAt: AT, reportFinishedAt: AT };

  it('asks nothing without a finished report', () => {
    expect(nextTailStage(document({ report: null }), [], at)).toBeNull();
    expect(nextTailStage(document({ status: 'failed' }), [], at)).toBeNull();
    expect(nextTailStage(document({ status: 'running' }), [], at)).toBeNull();
  });

  it('a complete path: the supervisor, then the plan when the reading asks no correction', () => {
    expect(nextTailStage(document(), [], at)).toBe('supervisor');
    const read = document({ supervisor: supervisor({ findings: [finding('P1', 'lieve')] }) });
    expect(nextTailStage(read, ['supervisor'], at)).toBe('plan');
    expect(nextTailStage(document({ ...read, operatingPlan: plan }), ['supervisor', 'plan'], at)).toBeNull();
  });

  it('a reading with a serious point: the remedies, the report rewritten, the second reading, then the plan', () => {
    const serious = supervisor({ findings: [finding('P1', 'grave')] });
    expect(nextTailStage(document({ supervisor: serious }), ['supervisor'], at)).toBe('remedies');
    const decided = document({ supervisor: { ...serious, remedies: remedies('ready') } });
    expect(nextTailStage(decided, ['supervisor', 'remedies'], at)).toBe('correction');
    const corrected = document({ supervisor: { ...serious, remedies: remedies('ready'), correction: step('ready') }, revisions: [{ request: 'P1', at: AT, by: 'supervisor' }] });
    expect(nextTailStage(corrected, ['supervisor', 'remedies', 'correction'], at)).toBe('recheck');
    const reread = document({ ...corrected, supervisor: { ...corrected.supervisor!, recheck: step('ready') } });
    expect(nextTailStage(reread, ['supervisor', 'remedies', 'correction', 'recheck'], at)).toBe('plan');
  });

  // Mutation: the plan skipped after a failure — the run would end with no plan and no row saying so.
  it('a supervisor, a correction or a second reading that fails never holds the plan back, and is not asked twice', () => {
    expect(nextTailStage(document({ supervisor: supervisor({ status: 'failed', error: 'no' }) }), ['supervisor'], at)).toBe('plan');
    // A request that was cut left nothing on the document: the chain remembers it asked.
    expect(nextTailStage(document(), ['supervisor'], at)).toBe('plan');
    // Remedies that failed: the report is never rewritten on nothing, and the plan is still written.
    const failedRemedies = document({ supervisor: supervisor({ findings: [finding('P1', 'grave')], remedies: remedies('failed') }) });
    expect(nextTailStage(failedRemedies, ['supervisor', 'remedies'], at)).toBe('plan');
    const failedCorrection = document({ supervisor: supervisor({ findings: [finding('P1', 'grave')], remedies: remedies('ready'), correction: step('failed') }) });
    expect(nextTailStage(failedCorrection, ['supervisor', 'remedies', 'correction'], at)).toBe('plan');
    const failedRecheck = document({ supervisor: supervisor({ findings: [finding('P1', 'grave')], remedies: remedies('ready'), correction: step('ready'), recheck: step('failed') }) });
    expect(nextTailStage(failedRecheck, ['supervisor', 'remedies', 'correction', 'recheck'], at)).toBe('plan');
  });

  it('the plan of this report is not written again; the plan of another report is', () => {
    const read = supervisor();
    expect(nextTailStage(document({ supervisor: read, operatingPlan: plan }), ['supervisor'], at)).toBeNull();
    expect(nextTailStage(document({ supervisor: read, operatingPlan: { ...plan, reportFinishedAt: LATER } }), ['supervisor'], at)).toBe('plan');
  });

  it('without the supervisor asked (the tail of a revision, a page that resumes), it starts from what the document lacks', () => {
    const resume = { supervise: false, now: NOW };
    expect(nextTailStage(document(), [], resume)).toBe('plan');
    expect(nextTailStage(document({ supervisor: supervisor({ findings: [finding('P1', 'medio')] }), operatingPlan: plan }), [], resume)).toBe('remedies');
    // A tab closed between the two halves: the remedies are kept, the page asks the rewrite alone.
    expect(nextTailStage(document({ supervisor: supervisor({ findings: [finding('P1', 'medio')], remedies: remedies('ready') }), operatingPlan: plan }), [], resume)).toBe('correction');
    // A report corrected before the correction had two halves keeps none: its second reading is still due.
    const corrected = document({ supervisor: supervisor({ findings: [finding('P1', 'medio')], correction: step('ready') }), operatingPlan: plan });
    expect(nextTailStage(corrected, [], resume)).toBe('recheck');
    // A second reading that failed is asked again by a page that resumes (the route accepts it); one that landed is not.
    const failed = { ...corrected, supervisor: { ...corrected.supervisor!, recheck: step('failed') } };
    expect(nextTailStage(failed, [], resume)).toBe('recheck');
    expect(nextTailStage({ ...corrected, supervisor: { ...corrected.supervisor!, recheck: step('ready') } }, [], resume)).toBeNull();
  });

  it('never asks a step another request is still running', () => {
    const running = document({ supervisor: supervisor({ status: 'running', finishedAt: null }) });
    expect(nextTailStage(running, [], { supervise: false, now: NOW })).toBeNull();
    // Past the ceiling of a request the step was cut: the tail goes on.
    expect(nextTailStage(running, [], { supervise: false, now: AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1 })).toBe('plan');
  });

  // The platform cuts a function at 300 s and the step stays `running` on the document, read back at once —
  // before the 330 s that say it cut. Mutation: the guard without `cut` — the run ends with no plan.
  it('a step this chain asked whose request lasted all a function can was cut: the chain goes on, without waiting the ceiling out', () => {
    const justCut = AT.getTime() + 301_000;
    const reading = document({ supervisor: supervisor({ status: 'running', finishedAt: null }) });
    expect(nextTailStage(reading, ['supervisor'], { supervise: true, now: justCut, cut: ['supervisor'] })).toBe('plan');
    const serious = supervisor({ findings: [finding('P1', 'grave')] });
    const deciding = document({ supervisor: { ...serious, remedies: remedies('running') } });
    expect(nextTailStage(deciding, ['supervisor', 'remedies'], { supervise: true, now: justCut, cut: ['remedies'] })).toBe('plan');
    const correcting = document({ supervisor: { ...serious, remedies: remedies('ready'), correction: step('running') } });
    expect(nextTailStage(correcting, ['supervisor', 'remedies', 'correction'], { supervise: true, now: justCut, cut: ['correction'] })).toBe('plan');
    const rereading = document({ supervisor: { ...serious, remedies: remedies('ready'), correction: step('ready'), recheck: step('running') } });
    expect(nextTailStage(rereading, ['supervisor', 'remedies', 'correction', 'recheck'], { supervise: true, now: justCut, cut: ['recheck'] })).toBe('plan');
    // Another request's step, which this chain did not ask, still holds it.
    expect(nextTailStage(correcting, ['supervisor'], { supervise: true, now: justCut })).toBeNull();
  });

  // A stream that drops comes back at once with the step still `running`: the SERVER is still on it. Mutation: «this
  // chain asked it» read as «it was cut» — the plan written on a report the correction is about to replace, then
  // erased by it, and the second reading never asked.
  it('a step this chain asked that is still `running`, and was not cut, holds the chain: the server is still on it', () => {
    const soon = AT.getTime() + 60_000;
    const serious = supervisor({ findings: [finding('P1', 'grave')] });
    const correcting = document({ supervisor: { ...serious, remedies: remedies('ready'), correction: step('running') } });
    expect(nextTailStage(correcting, ['supervisor', 'remedies', 'correction'], { supervise: true, now: soon })).toBeNull();
    expect(nextTailStage(correcting, ['supervisor', 'remedies', 'correction'], { supervise: true, now: soon, cut: [] })).toBeNull();
    const reading = document({ supervisor: supervisor({ status: 'running', finishedAt: null }) });
    expect(nextTailStage(reading, ['supervisor'], { supervise: true, now: soon })).toBeNull();
  });

  // An applied report is never rewritten: a reading taken while it was `ready` asks no correction after «Applica».
  it('asks no correction on an applied report, whatever the reading said while it was ready', () => {
    const applied = document({ status: 'applied', supervisor: supervisor({ findings: [finding('P1', 'grave')] }), operatingPlan: plan });
    expect(correctionDue(applied)).toBe(false);
    expect(nextTailStage(applied, [], { supervise: false, now: NOW })).toBeNull();
  });
});

describe('supervisorPhase', () => {
  it('names what is going, what was cut and what ended', () => {
    expect(supervisorPhase(null, NOW)).toEqual({ kind: 'absent' });
    expect(supervisorPhase(supervisor({ status: 'running', finishedAt: null }), NOW)).toEqual({ kind: 'running', step: 'supervisor' });
    expect(supervisorPhase(supervisor({ status: 'running', finishedAt: null }), AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1)).toEqual({ kind: 'cut', step: 'supervisor' });
    expect(supervisorPhase(supervisor({ status: 'failed', error: 'no' }), NOW)).toEqual({ kind: 'failed', error: 'no' });
    expect(supervisorPhase(supervisor({ remedies: remedies('running') }), NOW)).toEqual({ kind: 'running', step: 'remedies' });
    expect(supervisorPhase(supervisor({ remedies: remedies('running') }), AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1)).toEqual({ kind: 'cut', step: 'remedies' });
    expect(supervisorPhase(supervisor({ remedies: remedies('ready') }), NOW)).toEqual({ kind: 'ready' });
    expect(supervisorPhase(supervisor({ remedies: remedies('ready'), correction: step('running') }), NOW)).toEqual({ kind: 'running', step: 'correction' });
    expect(supervisorPhase(supervisor({ correction: step('ready'), recheck: step('running') }), NOW)).toEqual({ kind: 'running', step: 'recheck' });
    expect(supervisorPhase(supervisor({ correction: step('running') }), AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1)).toEqual({ kind: 'cut', step: 'correction' });
    expect(supervisorPhase(supervisor({ correction: step('ready'), recheck: step('ready') }), NOW)).toEqual({ kind: 'ready' });
  });
});

describe('the points on the page', () => {
  it('sorts them by weight, the serious first, keeping the order within a weight', () => {
    const sorted = sortFindings([finding('P1', 'lieve'), finding('P2', 'grave'), finding('P3', 'medio'), finding('P4', 'grave')]);
    expect(sorted.map((point) => point.id)).toEqual(['P2', 'P4', 'P3', 'P1']);
  });

  it('carries a point into «Chiedi una modifica» in a paragraph the route accepts', () => {
    expect(findingRequestText(finding('P1', 'medio'))).toBe('Il supervisore segnala: Punto P1. Da verificare: Verifica P1.');
    const long = findingRequestText(finding('P1', 'medio', { what: 'a'.repeat(700), verify: 'b'.repeat(700) }));
    expect(long.length).toBeLessThanOrEqual(1000);
    expect(long.endsWith('…')).toBe(true);
  });

  // Mutation: the point replacing what the user was typing — a request half written would be lost on a click.
  it('adds the point under what the request already says, within what the route accepts', () => {
    const text = findingRequestText(finding('P1', 'medio'));
    expect(carryFinding('  ', finding('P1', 'medio'))).toBe(text);
    expect(carryFinding('Togli gli ETF obbligazionari. ', finding('P1', 'medio'))).toBe(`Togli gli ETF obbligazionari.\n${text}`);
    const full = carryFinding('a'.repeat(990), finding('P1', 'medio'));
    expect(full.length).toBe(1000);
    expect(full.startsWith('a'.repeat(990))).toBe(true);
  });
});

describe('buildSupervisorPage', () => {
  const idle = { kind: 'idle' } as const;
  const serious = [finding('P1', 'lieve'), finding('P2', 'grave')];

  it('a report nobody reread: the sentence, and a button that says a serious point is corrected once', () => {
    const page = buildSupervisorPage(document(), NOW, idle);
    expect(page).toMatchObject({ state: 'absent', aside: null, summary: null, findings: [], rows: null });
    expect(page.notes).toEqual([{ text: SUPERVISOR_COPY.absent, tone: 'muted' }]);
    expect(page.action).toEqual({ kind: 'launch', label: SUPERVISOR_COPY.launch, note: SUPERVISOR_COPY.willCorrect });
  });

  // Mutation: the lapsed reading shown as if it stood on the new report — the user would read points the revision removed.
  it("after the user's revision the judgement lapsed, and a new reading only flags", () => {
    const revised = document({ revisions: [{ request: 'Meno azioni', at: AT }], supervisor: null });
    const page = buildSupervisorPage(revised, NOW, idle);
    expect(page.state).toBe('lapsed');
    expect(page.notes[0].text).toBe(SUPERVISOR_COPY.lapsed);
    expect(page.action).toEqual({ kind: 'launch', label: SUPERVISOR_COPY.launch, note: SUPERVISOR_COPY.flagsOnly.revised });
    // A reading kept for another report is lapsed too.
    expect(buildSupervisorPage(document({ supervisor: supervisor({ reportFinishedAt: LATER }) }), NOW, idle).state).toBe('lapsed');
  });

  it('on an applied report, and on a path already corrected, a new reading only flags', () => {
    expect(buildSupervisorPage(document({ status: 'applied' }), NOW, idle).action?.note).toBe(SUPERVISOR_COPY.flagsOnly.applied);
    const corrected = document({ revisions: [{ request: 'P2', at: AT, by: 'supervisor' }], supervisor: supervisor({ status: 'failed', error: 'no' }) });
    expect(buildSupervisorPage(corrected, NOW, idle).action?.note).toBe(SUPERVISOR_COPY.flagsOnly.corrected);
  });

  it('a reading that landed: the summary, who read and when, the points by weight, no button', () => {
    const page = buildSupervisorPage(document({ supervisor: supervisor({ findings: [finding('P1', 'lieve')] }) }), NOW, idle);
    expect(page).toMatchObject({ state: 'ready', summary: 'Il report regge.', notes: [], action: null, rows: null });
    expect(page.aside).toMatch(/^fable-finto · /);
    expect(buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, canCorrect: false }) }), NOW, idle).findings.map((point) => point.id)).toEqual(['P2', 'P1']);
  });

  it('says the supervisor had the report corrected, on how many points', () => {
    const points = [finding('P1', 'lieve'), finding('P2', 'grave', { outcome: 'fixed', outcomeNote: 'Ora le due rate sono sommate.' }), finding('P3', 'medio', { outcome: 'open', outcomeNote: 'Manca la durata.' }), finding('P4', 'medio', { pass: 2 })];
    const page = buildSupervisorPage(document({ supervisor: supervisor({ findings: points, correction: step('ready'), recheck: step('ready') }), revisions: [{ request: 'P2', at: AT, by: 'supervisor' }] }), NOW, idle);
    expect(page.notes).toEqual([{ text: SUPERVISOR_COPY.corrected(2), tone: 'foreground' }]);
    expect(page.action).toBeNull();
    expect(SUPERVISOR_COPY.corrected(1)).toContain('1 punto');
  });

  // Mutation: a tail a closed tab left half-way shown as finished — the correction the reading asked would never run.
  it('a correction — either half — or a second reading that never started is offered, by its name', () => {
    const due = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious }) }), NOW, idle);
    expect(due.action).toEqual({ kind: 'finish', label: SUPERVISOR_COPY.finish.remedies.label, note: SUPERVISOR_COPY.finish.remedies.note });
    const decided = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, remedies: remedies('ready') }) }), NOW, idle);
    expect(decided.action).toEqual({ kind: 'finish', label: SUPERVISOR_COPY.finish.correction.label, note: SUPERVISOR_COPY.finish.correction.note });
    const corrected = document({ supervisor: supervisor({ findings: serious, correction: step('ready') }), revisions: [{ request: 'P2', at: AT, by: 'supervisor' }] });
    expect(buildSupervisorPage(corrected, NOW, idle).action).toEqual({ kind: 'finish', label: SUPERVISOR_COPY.finish.recheck.label, note: SUPERVISOR_COPY.finish.recheck.note });
    const failed = { ...corrected, supervisor: { ...corrected.supervisor!, recheck: step('failed') } };
    const page = buildSupervisorPage(failed, NOW, idle);
    expect(page.notes.map((note) => note.text)).toEqual([SUPERVISOR_COPY.corrected(1), SUPERVISOR_COPY.recheckFailed]);
    expect(page.action?.kind).toBe('finish');
  });

  it('a correction that failed — either half — leaves the old report, says so, and the reading can be asked again', () => {
    for (const failed of [supervisor({ findings: serious, remedies: remedies('failed') }), supervisor({ findings: serious, remedies: remedies('ready'), correction: step('failed') })]) {
      const page = buildSupervisorPage(document({ supervisor: failed }), NOW, idle);
      expect(page.state).toBe('ready');
      expect(page.notes).toEqual([{ text: SUPERVISOR_COPY.correctionFailed('no'), tone: 'warning' }]);
      expect(page.action).toEqual({ kind: 'launch', label: SUPERVISOR_COPY.relaunch, note: SUPERVISOR_COPY.willCorrect });
    }
  });

  it('a reading that failed says why and can be asked again', () => {
    const page = buildSupervisorPage(document({ supervisor: supervisor({ status: 'failed', error: 'Il servizio AI non ha risposto.', summary: '' }) }), NOW, idle);
    expect(page.state).toBe('failed');
    expect(page.notes).toEqual([{ text: 'Il servizio AI non ha risposto.', tone: 'destructive' }]);
    expect(page.action?.label).toBe(SUPERVISOR_COPY.retry);
  });

  // Mutation: a step another request left «running» shown for ever — past the ceiling of a request it is said cut, with its button.
  it('a step going elsewhere is said going, with no button; past the ceiling of a request it is said cut', () => {
    const going = document({ supervisor: supervisor({ status: 'running', finishedAt: null, summary: '' }) });
    const page = buildSupervisorPage(going, NOW, idle);
    expect(page).toMatchObject({ state: 'running', action: null });
    expect(page.notes).toEqual([{ text: SUPERVISOR_COPY.running.supervisor, tone: 'muted' }, { text: SUPERVISOR_COPY.elsewhere, tone: 'muted' }]);
    const cut = buildSupervisorPage(going, AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1, idle);
    expect(cut.state).toBe('cut');
    expect(cut.notes).toEqual([{ text: SUPERVISOR_COPY.cut.supervisor, tone: 'warning' }]);
    expect(cut.action?.label).toBe(SUPERVISOR_COPY.retry);
    // A correction that was cut left the old report: the points stay on the page, and the reading can be asked again.
    for (const cutHalf of [supervisor({ findings: serious, remedies: remedies('running') }), supervisor({ findings: serious, remedies: remedies('ready'), correction: step('running') })]) {
      const cutCorrection = buildSupervisorPage(document({ supervisor: cutHalf }), AT.getTime() + SUPERVISOR_STEP_CUT_AFTER_MS + 1, idle);
      expect(cutCorrection).toMatchObject({ state: 'cut', summary: 'Il report regge.' });
      expect(cutCorrection.findings).toHaveLength(2);
      expect(cutCorrection.action).toEqual({ kind: 'launch', label: SUPERVISOR_COPY.relaunch, note: SUPERVISOR_COPY.willCorrect });
    }
    // The first half going in another request is said for what it is.
    const deciding = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious, remedies: remedies('running') }) }), NOW, idle);
    expect(deciding.notes).toEqual([{ text: SUPERVISOR_COPY.running.remedies, tone: 'muted' }, { text: SUPERVISOR_COPY.elsewhere, tone: 'muted' }]);
  });

  it("while this page's chain runs: its rows, the step on, no button; the points already read stay", () => {
    const page = buildSupervisorPage(document({ supervisor: supervisor({ findings: serious }) }), NOW, { kind: 'running', stage: 'correction', entered: ['supervisor', 'correction'] });
    expect(page.state).toBe('running');
    expect(page.rows).toEqual([{ stage: 'supervisor', state: 'done' }, { stage: 'correction', state: 'active' }]);
    expect(page.action).toBeNull();
    expect(page.findings).toHaveLength(2);
    // Before the first request is sent the chain has no row yet.
    expect(buildSupervisorPage(document(), NOW, { kind: 'running', stage: null, entered: [] }).rows).toEqual([]);
  });

  it('a request that was not sent wrote nothing on the document: the page says its sentence', () => {
    const page = buildSupervisorPage(document(), NOW, { kind: 'failed', error: 'Troppe richieste: riprova tra poco.' });
    expect(page.notes).toEqual([{ text: 'Troppe richieste: riprova tra poco.', tone: 'destructive' }, { text: SUPERVISOR_COPY.absent, tone: 'muted' }]);
    // The same sentence the document already keeps is not said twice.
    const stored = buildSupervisorPage(document({ supervisor: supervisor({ status: 'failed', error: 'no', summary: '' }) }), NOW, { kind: 'failed', error: 'no' });
    expect(stored.notes).toEqual([{ text: 'no', tone: 'destructive' }]);
  });

  it('a report that cannot be reread (a path that failed) offers nothing', () => {
    expect(buildSupervisorPage(document({ status: 'failed' }), NOW, idle).action).toBeNull();
  });
});

describe('parseSupervisorAnswer', () => {
  const point = { what: 'Le due rate convivono.', why: 'Il risparmio scende.', verify: 'Rifai il conto con le due rate.', severity: 'grave' };

  it('numbers the points in the order they were written and keeps the summary', () => {
    const parsed = parseSupervisorAnswer(JSON.stringify({ summary: ' Il report regge, con due riserve. ', findings: [point, { ...point, severity: 'lieve' }] }));
    expect(parsed?.summary).toBe('Il report regge, con due riserve.');
    expect(parsed?.findings).toEqual([{ id: 'P1', ...point }, { id: 'P2', ...point, severity: 'lieve' }]);
    expect(parsed?.refused).toEqual([]);
  });

  it('numbers a second half after the points of the first', () => {
    expect(parseSupervisorAnswer(JSON.stringify({ summary: 's', findings: [point] }), 3)?.findings[0].id).toBe('P4');
  });

  it('a reading with no point is a reading', () => {
    expect(parseSupervisorAnswer(JSON.stringify({ summary: 'Niente da segnalare.', findings: [] }))).toEqual({ summary: 'Niente da segnalare.', findings: [], refused: [] });
  });

  // The silent-cap rule: what is dropped goes to the log.
  it('drops a point with no text or an unknown weight, cuts the ones past the cap, and says each', () => {
    const many = Array.from({ length: SUPERVISOR_MAX_FINDINGS + 2 }, () => point);
    const parsed = parseSupervisorAnswer(JSON.stringify({ summary: 's', findings: [{ ...point, what: ' ' }, { ...point, severity: 'enorme' }, ...many] }));
    expect(parsed?.findings).toHaveLength(SUPERVISOR_MAX_FINDINGS);
    expect(parsed?.findings[0].id).toBe('P1');
    expect(parsed?.refused).toHaveLength(3);
  });

  it('is null on a text that is not the answer object', () => {
    expect(parseSupervisorAnswer('non JSON')).toBeNull();
    expect(parseSupervisorAnswer(JSON.stringify({ findings: 'x' }))).toBeNull();
    expect(parseSupervisorAnswer(JSON.stringify([point]))).toBeNull();
  });
});

describe('parseSupervisorRecheck', () => {
  const asked = [finding('P1', 'grave'), finding('P2', 'medio')];

  it('answers the points it was asked about by their id, and numbers the new ones after the first reading’s', () => {
    const parsed = parseSupervisorRecheck(
      JSON.stringify({
        outcomes: [{ id: 'P1', outcome: 'fixed', note: 'Ora conta le due rate.' }, { id: 'P2', outcome: 'open', note: 'Manca ancora la copertura.' }, { id: 'P9', outcome: 'fixed', note: 'x' }],
        newFindings: [{ what: 'La rata ora supera il risparmio.', why: 'w', verify: 'v', severity: 'medio' }],
      }),
      asked,
      3
    );
    expect(parsed?.outcomes).toEqual({ P1: { outcome: 'fixed', outcomeNote: 'Ora conta le due rate.' }, P2: { outcome: 'open', outcomeNote: 'Manca ancora la copertura.' } });
    expect(parsed?.newFindings).toEqual([{ id: 'P4', what: 'La rata ora supera il risparmio.', why: 'w', verify: 'v', severity: 'medio', pass: 2 }]);
    expect(parsed?.refused).toEqual(['outcome of an unknown point: P9']);
  });

  // A point the second reading forgot stays open: never «fixed» by silence.
  it('a point with no answer stays open, and the log says it', () => {
    const parsed = parseSupervisorRecheck(JSON.stringify({ outcomes: [{ id: 'P1', outcome: 'fixed', note: 'ok' }], newFindings: [] }), asked, 2);
    expect(parsed?.outcomes.P2).toEqual({ outcome: 'open', outcomeNote: '' });
    expect(parsed?.refused).toEqual(['no outcome for P2']);
  });

  it('is null on a text that is not the answer object', () => {
    expect(parseSupervisorRecheck('{', asked, 2)).toBeNull();
    expect(parseSupervisorRecheck(JSON.stringify({ outcomes: 'x' }), asked, 2)).toBeNull();
  });
});
