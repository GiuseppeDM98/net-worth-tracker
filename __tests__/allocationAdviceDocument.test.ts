/**
 * The Consulente's document mapper (lib/utils/allocationAdviceDocument.ts): the dates of every
 * stage converted, the absent parts null, the revisions («Chiedi una modifica», 2026-10-20)
 * always an array.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { betweenStageRows, headStageBusy, isSamePathRequest, mergeInstrumentHalves, settleCutRevision, STAGE_HANDOVER_MS, storedRunView } from '@/lib/utils/allocationAdviceDocument';
import { isRunStale, isStageCut, mapAllocationAdviceData, pageShowsReport, priorPlanOf, redoAtOfReviewLink, resumeStageOf, RUN_ABANDONED_AFTER_MS, runStageStates, STAGE_CUT_AFTER_MS, stageOfRunStage } from '@/lib/utils/allocationAdviceDocument';

const AT = new Date('2026-10-20T10:00:00.000Z');

describe('mapAllocationAdviceData', () => {
  it('maps a running document with nothing landed yet, revisions included', () => {
    const document = mapAllocationAdviceData('u1', { status: 'running', answers: { age: 35 }, stage: 'strategy', createdAt: AT, updatedAt: AT, startedAt: AT });
    expect(document).toMatchObject({ userId: 'u1', status: 'running', stage: 'strategy', diagnosis: null, strategy: null, instruments: null, report: null, error: null, applied: null, revisions: [], supervisor: null });
    expect(document.startedAt).toEqual(AT);
  });

  it('converts the dates of every stage, of the application and of each revision', () => {
    const document = mapAllocationAdviceData('u1', {
      status: 'applied',
      answers: {},
      stage: 'review',
      createdAt: AT,
      updatedAt: AT,
      startedAt: null,
      strategy: { markdown: 's', proposal: null, model: 'o', finishedAt: AT },
      instruments: { markdown: 'i', candidates: null, model: 's', webSearchUsed: true, finishedAt: AT },
      report: { markdown: 'r', proposal: null, model: 'o', finishedAt: AT },
      applied: { at: AT, targetsWritten: true, rolesChanged: 0, goalsWritten: 1 },
      revisions: [{ request: 'meno cripto', at: AT }],
    });
    expect(document.strategy?.finishedAt).toEqual(AT);
    expect(document.instruments?.webSearchUsed).toBe(true);
    expect(document.applied).toEqual({ at: AT, targetsWritten: true, rolesChanged: 0, goalsWritten: 1 });
    expect(document.revisions).toEqual([{ request: 'meno cripto', at: AT }]);
    expect(document.startedAt).toBeNull();
  });
});

describe('priorPlanOf', () => {
  it('is null without a finished report, and the report with its requests, dates and review otherwise', () => {
    const running = mapAllocationAdviceData('u1', { status: 'running', answers: {}, stage: 'strategy', createdAt: AT, updatedAt: AT, startedAt: AT });
    expect(priorPlanOf(running)).toBeNull();
    expect(priorPlanOf(null)).toBeNull();

    const ready = mapAllocationAdviceData('u1', {
      status: 'ready',
      answers: {},
      stage: 'review',
      createdAt: AT,
      updatedAt: AT,
      report: { markdown: 'r', proposal: { reviewByIso: '2028-01-15', reviewReason: 'perché' }, model: 'o', finishedAt: AT },
      revisions: [{ request: 'meno cripto', at: AT }],
    });
    expect(priorPlanOf(ready)).toEqual({ reportMarkdown: 'r', revisions: ['meno cripto'], finishedAt: AT, appliedAt: null, reviewByIso: '2028-01-15', reviewReason: 'perché' });
  });
});

describe('pageShowsReport (2026-10-20)', () => {
  const doc = (status: string, startedAt: Date | null = AT) =>
    mapAllocationAdviceData('u1', { status, answers: {}, stage: 'strategy', createdAt: AT, updatedAt: AT, startedAt });
  const now = AT.getTime() + 60_000;

  it('shows a ready, applied, failed or fresh running document, never while a run of this page is going or failed', () => {
    for (const status of ['ready', 'applied', 'failed', 'running']) {
      expect(pageShowsReport({ document: doc(status), redoAt: null, openedAt: now, runActive: false })).toBe(true);
      expect(pageShowsReport({ document: doc(status), redoAt: null, openedAt: now, runActive: true })).toBe(false);
    }
    expect(pageShowsReport({ document: null, redoAt: null, openedAt: now, runActive: false })).toBe(false);
  });

  // 2026-12-08. Mutation: the old twenty minutes from the run's start — a path of nine requests can last longer,
  // and one cut an hour ago would reopen the screens instead of offering «Riprendi» on the halves already paid.
  it('treats a running document whose last stage began more than a day ago, or without a start, as no report', () => {
    expect(pageShowsReport({ document: doc('running'), redoAt: null, openedAt: AT.getTime() + 60 * 60 * 1000, runActive: false })).toBe(true);
    expect(pageShowsReport({ document: doc('running'), redoAt: null, openedAt: AT.getTime() + RUN_ABANDONED_AFTER_MS, runActive: false })).toBe(true);
    expect(pageShowsReport({ document: doc('running'), redoAt: null, openedAt: AT.getTime() + RUN_ABANDONED_AFTER_MS + 1, runActive: false })).toBe(false);
    expect(pageShowsReport({ document: doc('running', null), redoAt: null, openedAt: now, runActive: false })).toBe(false);
    expect(isRunStale(doc('ready'), AT.getTime() + RUN_ABANDONED_AFTER_MS + 1)).toBe(false);
  });

  // 2026-12-19. Mutation: the `redoAt` of whatever document is there now — the run started from the review's link
  // ended on «La proposta è pronta.» and its report never took the page.
  it('opened by the review link, hides the plan that was there and shows the run started on the page', () => {
    const before = AT.getTime() - 1;
    const shows = (status: string, openedAt: number) => pageShowsReport({ document: doc(status), redoAt: redoAtOfReviewLink(doc(status), openedAt), openedAt, runActive: false });
    expect(shows('applied', now)).toBe(false);
    expect(shows('ready', before)).toBe(true);
    expect(shows('running', before)).toBe(true);
    expect(redoAtOfReviewLink(null, now)).toBeNull();
    // 2026-12-20. Mutation: the two clocks alone — with the browser minutes ahead, the run's own report stays hidden.
    const updatedAt = doc('ready').updatedAt.getTime();
    expect(redoAtOfReviewLink(doc('ready'), updatedAt + 180_000, { updatedAt: updatedAt - 1 })).toBeNull();
    expect(redoAtOfReviewLink(doc('ready'), updatedAt + 180_000, { updatedAt: null })).toBeNull();
    expect(redoAtOfReviewLink(doc('applied'), updatedAt + 180_000, { updatedAt })).toBe(updatedAt);
  });

  it('hides the document «Rifai il percorso» was pressed on, and shows a newer one', () => {
    expect(pageShowsReport({ document: doc('ready'), redoAt: AT.getTime(), openedAt: now, runActive: false })).toBe(false);
    expect(pageShowsReport({ document: doc('ready'), redoAt: AT.getTime() - 1, openedAt: now, runActive: false })).toBe(true);
  });
});

describe('the run’s stage rows (2026-11-07)', () => {
  it('reads revise as the review, and every other request as the row of its name', () => {
    expect(stageOfRunStage('revise')).toBe('review');
    expect(stageOfRunStage('instruments2')).toBe('instruments2');
    expect(stageOfRunStage('correction')).toBe('correction');
  });

  it('lights the stage, marks the ones before it done and the rest pending', () => {
    const states = (rows: ReturnType<typeof runStageStates>) => rows.map((row) => row.state);
    expect(runStageStates({ status: 'running', stage: null })).toEqual([
      { stage: 'context', state: 'pending' },
      { stage: 'diagnosis', state: 'pending' },
      { stage: 'strategy', state: 'pending' },
      { stage: 'explanation', state: 'pending' },
      { stage: 'instruments', state: 'pending' },
      { stage: 'instruments2', state: 'pending' },
      { stage: 'review', state: 'pending' },
      { stage: 'supervisor', state: 'pending' },
      { stage: 'supervisor2', state: 'pending' },
      { stage: 'plan', state: 'pending' },
    ]);
    expect(states(runStageStates({ status: 'running', stage: 'instruments' }))).toEqual(['done', 'done', 'done', 'done', 'active', 'pending', 'pending', 'pending', 'pending', 'pending']);
    expect(states(runStageStates({ status: 'failed', stage: 'strategy' }))).toEqual(['done', 'done', 'failed', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
    expect(states(runStageStates({ status: 'running', stage: 'explanation' }))).toEqual(['done', 'done', 'done', 'active', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
    expect(states(runStageStates({ status: 'failed', stage: 'review' }))).toEqual(['done', 'done', 'done', 'done', 'done', 'done', 'failed', 'pending', 'pending', 'pending']);
    expect(states(runStageStates({ status: 'running', stage: 'plan' }))).toEqual(['done', 'done', 'done', 'done', 'done', 'done', 'done', 'done', 'active']);
    expect(states(runStageStates({ status: 'done', stage: null }))).toEqual(Array(9).fill('done'));
  });

  // Red with the second half listed only once entered (a path under way announced one reading of two), and with it always listed.
  it('announces the reading’s second half from the start, and drops it when the run went past it unasked', () => {
    const holds = (at: Parameters<typeof runStageStates>[0]) => runStageStates(at).some((row) => row.stage === 'supervisor2');
    expect(holds({ status: 'running', stage: 'instruments' })).toBe(true);
    expect(holds({ status: 'running', stage: 'supervisor' })).toBe(true);
    expect(holds({ status: 'running', stage: 'plan', failed: ['supervisor'] })).toBe(false);
    expect(holds({ status: 'done', stage: null })).toBe(false);
    expect(holds({ status: 'done', stage: null, conditional: ['supervisor2'] })).toBe(true);
  });

  // Mutation: the conditional rows always listed — a run with no correction would show two rows left waiting.
  it('shows the correction and the second reading only from the moment the run enters them, after the supervisor', () => {
    const names = (rows: ReturnType<typeof runStageStates>) => rows.map((row) => row.stage);
    expect(names(runStageStates({ status: 'running', stage: 'supervisor' }))).not.toContain('correction');
    const correcting = runStageStates({ status: 'running', stage: 'correction' });
    expect(names(correcting).slice(-3)).toEqual(['supervisor', 'correction', 'plan']);
    expect(correcting.find((row) => row.stage === 'correction')?.state).toBe('active');
    const rereading = runStageStates({ status: 'running', stage: 'recheck', conditional: ['correction'] });
    expect(names(rereading).slice(-4)).toEqual(['supervisor', 'correction', 'recheck', 'plan']);
    expect(rereading.slice(-4).map((row) => row.state)).toEqual(['done', 'done', 'active', 'pending']);
    // The rows a run entered stay, done, once it is past them.
    const planning = runStageStates({ status: 'running', stage: 'plan', conditional: ['correction', 'recheck'] });
    expect(planning.slice(-4).map((row) => row.state)).toEqual(['done', 'done', 'done', 'active']);
    expect(runStageStates({ status: 'done', stage: null, conditional: ['correction'] })).toHaveLength(10);
  });
});

describe('resuming a path that stopped before its report (2026-12-08)', () => {
  const doc = (extra: Record<string, unknown>, updatedAt = AT) => mapAllocationAdviceData('u1', { status: 'failed', answers: {}, stage: 'strategy', createdAt: AT, updatedAt, startedAt: AT, ...extra });
  const diagnosis = { markdown: 'd', model: 'o', finishedAt: AT };
  const strategy = { markdown: 's', proposal: { classes: [] }, model: 'o', finishedAt: AT };
  const instruments = { markdown: 'i', candidates: null, model: 's', webSearchUsed: true, finishedAt: AT };

  it('resumes from the first half the document does not hold', () => {
    expect(resumeStageOf(doc({}))).toBe('diagnosis');
    expect(resumeStageOf(doc({ diagnosis }))).toBe('strategy');
    // A strategy with no proposal is not a strategy to continue.
    expect(resumeStageOf(doc({ diagnosis, strategy: { ...strategy, proposal: null } }))).toBe('strategy');
    // The numbers without their text (2026-12-08): the text's request is the one to resume.
    expect(resumeStageOf(doc({ diagnosis, strategy: { ...strategy, markdown: '', textPending: true } }))).toBe('explanation');
    expect(resumeStageOf(doc({ diagnosis, strategy }))).toBe('instruments');
    expect(resumeStageOf(doc({ diagnosis, strategy, instruments: { ...instruments, halvesDone: 1 } }))).toBe('instruments2');
    expect(resumeStageOf(doc({ diagnosis, strategy, instruments }))).toBe('review');
    expect(resumeStageOf(doc({ diagnosis, strategy, instruments, report: { markdown: 'r', proposal: null, model: 'o', finishedAt: AT } }))).toBeNull();
  });

  it('a running document untouched for longer than a request can last was cut on its stage', () => {
    const running = doc({ status: 'running' });
    expect(isStageCut(running, AT.getTime() + STAGE_CUT_AFTER_MS)).toBe(false);
    expect(isStageCut(running, AT.getTime() + STAGE_CUT_AFTER_MS + 1)).toBe(true);
    expect(isStageCut(doc({ status: 'failed' }), AT.getTime() + STAGE_CUT_AFTER_MS + 1)).toBe(false);
  });
});

describe('mergeInstrumentHalves (the search in two requests, 2026-12-08)', () => {
  const AT2 = new Date('2026-12-08T11:00:00.000Z');
  const sleeve = (assetClass: string, subTarget: string, name: string) => ({ assetClass, subTarget, candidates: [{ name, exchange: 'Borsa Italiana', note: 'ok' }] });
  const usage = (n: number) => ({ inputTokens: n, outputTokens: n, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: n, seconds: n });
  const half = (extra: Record<string, unknown>) => ({ markdown: 'm', candidates: null, model: 'sonnet', webSearchUsed: false, finishedAt: AT, ...extra }) as never;

  it('joins the notes and the sleeves, the first half’s copy of a sleeve both wrote, and drops the mark', () => {
    const merged = mergeInstrumentHalves(
      half({ markdown: 'Prima metà.', candidates: { sleeves: [sleeve('equity', 'Mondo', 'ETF A')] }, halvesDone: 1, webSearchUsed: true, usage: usage(10) }),
      half({ markdown: 'Seconda metà.', candidates: { sleeves: [sleeve('equity', ' mondo ', 'ETF DOPPIO'), sleeve('bonds', 'Breve', 'ETF B')] }, model: 'sonnet-2', finishedAt: AT2, usage: usage(5) })
    );
    expect(merged.markdown).toBe('Prima metà.\n\nSeconda metà.');
    expect(merged.candidates?.sleeves.map((row) => row.candidates[0].name)).toEqual(['ETF A', 'ETF B']);
    expect(merged).toMatchObject({ model: 'sonnet-2', webSearchUsed: true, finishedAt: AT2, usage: usage(15) });
    expect('halvesDone' in merged).toBe(false);
  });

  // Mutation: `candidates: { sleeves }` always — the review would lose its note that the block is missing.
  it('keeps the structure of the half that wrote one, and none only when neither did', () => {
    const good = { sleeves: [sleeve('equity', 'Mondo', 'ETF A')] };
    expect(mergeInstrumentHalves(half({ halvesDone: 1 }), half({ candidates: good })).candidates).toEqual(good);
    expect(mergeInstrumentHalves(half({ candidates: good, halvesDone: 1 }), half({})).candidates).toEqual(good);
    expect(mergeInstrumentHalves(half({ halvesDone: 1 }), half({})).candidates).toBeNull();
  });

  it('with no second half it is the first, whole', () => {
    const merged = mergeInstrumentHalves(half({ markdown: 'Solo.', halvesDone: 1 }), null);
    expect(merged.markdown).toBe('Solo.');
    expect('halvesDone' in merged).toBe(false);
  });
});

describe('the diagnosis and the supervisor on the document (2026-12-08: null when absent)', () => {
  const stamp = (date: Date) => ({ toDate: () => date });
  const AT2 = new Date('2026-12-08T11:00:00.000Z');

  it('maps the diagnosis with its date, the supervisor with its dates and its two steps’, a revision with who asked it', () => {
    const step = { status: 'ready', error: null, model: 'o', startedAt: stamp(AT2), finishedAt: stamp(AT2) };
    const document = mapAllocationAdviceData('u1', {
      status: 'ready',
      answers: {},
      stage: 'review',
      createdAt: AT,
      updatedAt: AT,
      diagnosis: { markdown: 'd', model: 'o', finishedAt: stamp(AT) },
      revisions: [{ request: 'Correzione chiesta dal supervisore: x', at: AT, by: 'supervisor' }, { request: 'meno cripto', at: AT }],
      supervisor: { status: 'ready', error: null, summary: 's', findings: [{ id: 'P1', what: 'w', why: 'y', verify: 'v', severity: 'medio' }], model: 'f', startedAt: stamp(AT), finishedAt: stamp(AT2), reportFinishedAt: stamp(AT2), canCorrect: true, correction: step, recheck: { ...step, status: 'running', finishedAt: null } },
    });
    expect(document.diagnosis).toEqual({ markdown: 'd', model: 'o', finishedAt: AT });
    expect(document.revisions).toEqual([{ request: 'Correzione chiesta dal supervisore: x', at: AT, by: 'supervisor' }, { request: 'meno cripto', at: AT }]);
    expect(document.supervisor).toMatchObject({ startedAt: AT, finishedAt: AT2, reportFinishedAt: AT2, correction: { startedAt: AT2, finishedAt: AT2 }, recheck: { status: 'running', startedAt: AT2, finishedAt: null } });
    expect(document.supervisor?.findings).toHaveLength(1);
    // A reading written before the two halves has no `second`, and stays so: null would read as a half still to ask.
    expect(document.supervisor).not.toHaveProperty('second');
    const halves = (second: unknown) => mapAllocationAdviceData('u1', { status: 'ready', answers: {}, stage: 'review', createdAt: AT, updatedAt: AT, supervisor: { status: 'ready', startedAt: stamp(AT), finishedAt: null, reportFinishedAt: stamp(AT), second } }).supervisor?.second;
    expect(halves(null)).toBeNull();
    expect(halves(step)).toMatchObject({ status: 'ready', startedAt: AT2, finishedAt: AT2 });
  });

  it('maps an older document to diagnosis null and supervisor null', () => {
    const document = mapAllocationAdviceData('u1', { status: 'ready', answers: {}, stage: 'review', createdAt: AT, updatedAt: AT });
    expect(document.diagnosis).toBeNull();
    expect(document.supervisor).toBeNull();
  });
});

describe('the interview on the document (2026-11-08: null when absent)', () => {
  const round = { note: 'n', satisfied: false, questions: [], answers: [], model: 'opus-finto', askedAt: { toDate: () => AT } };

  it('maps interview and revisionInterview, each round\'s askedAt through toDate', () => {
    const document = mapAllocationAdviceData('u1', {
      status: 'ready',
      answers: {},
      stage: 'review',
      createdAt: AT,
      updatedAt: AT,
      interview: { rounds: [round, { ...round, askedAt: AT }], skipped: true },
      revisionInterview: { rounds: [round], skipped: false },
    });
    expect(document.interview?.rounds.map((r) => r.askedAt)).toEqual([AT, AT]);
    expect(document.interview?.skipped).toBe(true);
    expect(document.interview?.rounds[0]).toMatchObject({ note: 'n', model: 'opus-finto', answers: [] });
    expect(document.revisionInterview).toMatchObject({ skipped: false });
    expect(document.revisionInterview?.rounds[0].askedAt).toEqual(AT);
  });

  it('maps an older document to interview null and revisionInterview null', () => {
    const document = mapAllocationAdviceData('u1', { status: 'ready', answers: {}, stage: 'review', createdAt: AT, updatedAt: AT });
    expect(document.interview).toBeNull();
    expect(document.revisionInterview).toBeNull();
  });
});

// ── «Applica» creates the plan of accumulation (2026-11-20) ─────────────────────────────────
describe('the hand-off is gone, and the Consulente route stays light', () => {
  // The exports of the editor's hand-off are removed (2026-11-20).
  it('allocationAdviceDocument no longer exports the hand-off', async () => {
    const exported: Record<string, unknown> = await import('@/lib/utils/allocationAdviceDocument');
    for (const name of ['applyHandoffOf', 'handoffProposalOf', 'CONSULENTE_HANDOFF_HREF']) expect(exported[name], name).toBeUndefined();
    // @ts-expect-error — the type went with the link.
    type Gone = import('@/lib/utils/allocationAdviceDocument').ApplyHandoff;
    expect(true as unknown as Gone).toBe(true);
  });

  // Mutation that turns it red: a static import of '@/lib/utils/advicePlan' — or of the tick's sentences,
  // '@/lib/utils/advicePlanNarrative' (2026-11-20) — in ConsulenteReport.tsx.
  it('only ConsulentePlanTick imports the plan\'s builder and utils; the executor only through import(); the tick only through lazyComponent()', () => {
    const dir = join(process.cwd(), 'components/allocation/consulente');
    const sources = readdirSync(dir).filter((name) => name.endsWith('.tsx'));
    expect(sources).toContain('ConsulentePlanTick.tsx');
    const heavy = /@\/lib\/utils\/(advicePlan|advicePlanNarrative|accumulationPlanUtils|accumulationNarrative|operatingPlanFacts|operatingPlanSchema|allocationAdviceHandoff|weightOptimizer)['"]/;
    const staticExecutor = /from\s+['"]@\/lib\/services\/advicePlanService['"]/;
    const tickImport = /(?:import|from)\s*\(?\s*['"]\.\/ConsulentePlanTick['"]/g;
    for (const name of sources) {
      const text = readFileSync(join(dir, name), 'utf8');
      expect(text, name).not.toMatch(staticExecutor);
      if (name === 'ConsulentePlanTick.tsx') continue;
      expect(text, name).not.toMatch(heavy);
      // A type import is erased; any other import of the tick is the lazy one.
      for (const match of text.matchAll(tickImport)) {
        const line = text.slice(text.lastIndexOf('\n', match.index) + 1, text.indexOf('\n', match.index));
        expect(/^import type /.test(line) || /lazyComponent\(\(\) => import\('\.\/ConsulentePlanTick'\)/.test(line), `${name}: ${line}`).toBe(true);
      }
    }
  });
});

describe('the operating plan on the document (2026-11-19: null when absent)', () => {
  const AT2 = new Date('2026-11-19T10:00:00.000Z');
  // Mutation: a date left as the stored Timestamp.
  it('maps operatingPlan with its three dates through toDate, and null when the field is absent', () => {
    const stored = { status: 'ready', plan: null, error: null, model: 'opus', startedAt: { toDate: () => AT2 }, finishedAt: { toDate: () => AT2 }, reportFinishedAt: { toDate: () => AT } };
    const document = mapAllocationAdviceData('u1', { status: 'ready', answers: {}, stage: 'review', createdAt: AT, updatedAt: AT, operatingPlan: stored });
    expect(document.operatingPlan).toEqual({ status: 'ready', plan: null, error: null, model: 'opus', startedAt: AT2, finishedAt: AT2, reportFinishedAt: AT });
    const running = mapAllocationAdviceData('u1', { status: 'ready', answers: {}, createdAt: AT, updatedAt: AT, operatingPlan: { ...stored, status: 'running', finishedAt: null } });
    expect(running.operatingPlan?.finishedAt).toBeNull();
    expect(mapAllocationAdviceData('u1', { status: 'ready', answers: {}, createdAt: AT, updatedAt: AT }).operatingPlan).toBeNull();
  });
});

// The review of 2026-12-08 on the run split in single requests: what a reload, a dropped stream and a cut
// revision leave on the document, read for what it is.
describe('a path read back from its document (2026-12-08)', () => {
  const base = { answers: { age: 35 }, createdAt: AT, startedAt: AT };
  const diagnosis = { markdown: 'd', model: 'o', finishedAt: AT };
  const numbers = { markdown: '', proposal: { summary: 's' }, model: 'o', finishedAt: AT, textPending: true };
  const report = { markdown: 'r', proposal: null, model: 'o', finishedAt: AT };
  const at = (seconds: number) => AT.getTime() + seconds * 1000;

  // Mutation: the view told by the clock alone — a stage that landed read as still going, then as failed.
  it('a stage whose result is in, with no request after it, is a path stopped BETWEEN two stages — never one still going, never that stage failed', () => {
    const landed = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'strategy', updatedAt: AT, diagnosis, strategy: numbers });
    // The chain of the page that runs it takes an instant to send the next request: not said stopped at once.
    expect(storedRunView(landed, at(5))).toEqual({ kind: 'going', stage: 'strategy' });
    expect(storedRunView(landed, at(STAGE_HANDOVER_MS / 1000 + 1))).toEqual({ kind: 'between', after: 'strategy', resumeFrom: 'explanation' });
    expect(storedRunView(landed, at(400))).toEqual({ kind: 'between', after: 'strategy', resumeFrom: 'explanation' });
    // The first request of a path: the document is born on its context.
    const born = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'context', updatedAt: AT });
    expect(storedRunView(born, at(60))).toEqual({ kind: 'going', stage: 'context' });
    expect(storedRunView(born, at(331))).toEqual({ kind: 'cut', stage: 'context', resumeFrom: 'diagnosis' });
  });

  it('a stage still without its result is going until a request cannot have lasted that long, then cut on that stage', () => {
    const going = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'explanation', updatedAt: AT, diagnosis, strategy: numbers });
    expect(storedRunView(going, at(120))).toEqual({ kind: 'going', stage: 'explanation' });
    expect(storedRunView(going, at(331))).toEqual({ kind: 'cut', stage: 'explanation', resumeFrom: 'explanation' });
  });

  it('the rows of a path stopped between two stages: done to the one that landed, the rest waiting — no spinner, nothing failed', () => {
    const rows = betweenStageRows('explanation');
    expect(rows.filter((row) => row.state === 'done').map((row) => row.stage)).toEqual(['context', 'diagnosis', 'strategy']);
    expect(rows.every((row) => row.state === 'done' || row.state === 'pending')).toBe(true);
  });

  // A revision the platform cut can write nothing: the document stays `running` over a finished report.
  // Mutation: the report hidden behind «in corso» for a day, with «Ricomincia» the one way out.
  it('a revision cut by the platform leaves the report it found: read again as ready, or applied when it was', () => {
    const cut = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'review', updatedAt: AT, diagnosis, strategy: { ...numbers, markdown: 't', textPending: undefined }, report });
    expect(settleCutRevision(cut, at(120))).toBe(cut);
    expect(settleCutRevision(cut, at(331)).status).toBe('ready');
    const applied = { ...cut, applied: { at: new Date(at(-60) + 120_000), targetsWritten: true, rolesChanged: 0, goalsWritten: 0 } };
    expect(settleCutRevision(applied, at(331)).status).toBe('applied');
    // Applied BEFORE the report on the page was written: that report was never applied.
    const older = { ...cut, applied: { at: new Date(at(-3600)), targetsWritten: true, rolesChanged: 0, goalsWritten: 0 } };
    expect(settleCutRevision(older, at(331)).status).toBe('ready');
    // A head stage cut before any report is not this case.
    const head = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'review', updatedAt: AT, diagnosis });
    expect(settleCutRevision(head, at(331))).toBe(head);
    const ready = { ...cut, status: 'ready' as const };
    expect(settleCutRevision(ready, at(331))).toBe(ready);
  });

  // «Riprova» after a stream that dropped sends the first request again: the same answers and interview on a
  // path without a report are that path, not a new one. Mutation: a finished diagnosis thrown away and paid again.
  it('the first request sent again with the same answers and interview is the same path; anything else is a new one', () => {
    const round = { note: 'n', questions: [], answers: [], askedAt: AT, model: 'o' };
    const live = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'diagnosis', updatedAt: AT, answers: { age: 35, goals: [{ name: 'Casa', amount: 1 }] }, interview: { rounds: [round], skipped: false } });
    const sameAnswers = { goals: [{ amount: 1, name: 'Casa' }], age: 35 } as never;
    // The request's interview comes as JSON: its dates are strings.
    const sameInterview = { rounds: [{ ...round, askedAt: AT.toISOString() }], skipped: false } as never;
    expect(isSamePathRequest(live, sameAnswers, sameInterview, at(60))).toBe(true);
    expect(isSamePathRequest(live, { age: 36, goals: [{ name: 'Casa', amount: 1 }] } as never, sameInterview, at(60))).toBe(false);
    expect(isSamePathRequest(live, sameAnswers, null, at(60))).toBe(false);
    expect(isSamePathRequest({ ...live, report: report as never }, sameAnswers, sameInterview, at(60))).toBe(false);
    // A day later the context that path read is old: a new path.
    expect(isSamePathRequest(live, sameAnswers, sameInterview, AT.getTime() + RUN_ABANDONED_AFTER_MS + 1)).toBe(false);
    expect(isSamePathRequest(null, sameAnswers, sameInterview, at(60))).toBe(false);
  });

  it('a head request is busy while the document is running on that very stage, within what a request can last', () => {
    const on = mapAllocationAdviceData('u1', { ...base, status: 'running', stage: 'instruments', updatedAt: AT, diagnosis, strategy: { ...numbers, textPending: undefined } });
    expect(headStageBusy(on, 'instruments', at(60))).toBe(true);
    expect(headStageBusy(on, 'instruments', at(301))).toBe(false);
    expect(headStageBusy(on, 'instruments2', at(60))).toBe(false);
    expect(headStageBusy({ ...on, status: 'failed' }, 'instruments', at(60))).toBe(false);
    // The first request: the document is on its context, or already on the diagnosis.
    expect(headStageBusy({ ...on, stage: 'context' }, 'diagnosis', at(60))).toBe(true);
    expect(headStageBusy({ ...on, stage: 'diagnosis' }, 'diagnosis', at(60))).toBe(true);
  });

  // The run's screen kept a check on a step of the tail that had failed. Mutation: the `failed` rows ignored.
  it('a step of the tail that failed keeps its mark while the run goes on, and when it is done', () => {
    const during = runStageStates({ status: 'running', stage: 'plan', failed: ['supervisor'] });
    expect(during.find((row) => row.stage === 'supervisor')?.state).toBe('failed');
    expect(during.find((row) => row.stage === 'review')?.state).toBe('done');
    expect(during.find((row) => row.stage === 'plan')?.state).toBe('active');
    const done = runStageStates({ status: 'done', stage: null, conditional: ['remedies'], failed: ['remedies'] });
    expect(done.find((row) => row.stage === 'remedies')?.state).toBe('failed');
    expect(done.find((row) => row.stage === 'supervisor')?.state).toBe('done');
  });
});
