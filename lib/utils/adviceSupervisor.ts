/**
 * The supervisor of the Consulente (2026-12-08, doc/guide/consulente-supervisore.md): a third reader, on
 * another model, that rereads the finished report without the strategy's reasoning and raises points — what,
 * why it weighs, what to verify, how serious. The rules that are not the model's live here, pure:
 *
 * - a reading belongs to ONE report (`supervisorOf`): a user's «Chiedi una modifica» drops it;
 * - a reading is TWO requests (2026-12-22): the sums and the facts, then the goals and the choices, which reads the
 *   first's points and adds its own (`secondHalfDue`); no correction starts on half a reading;
 * - a path gets ONE automatic correction (`pathCanCorrect`, `remediesDue`, `correctionDue`): every point that
 *   is not «lieve» goes back to the author in TWO requests — the remedies in prose, then the report rewritten
 *   on them — and a second reading says point by point whether it was fixed;
 * - the requests on the finished report follow one order (`nextTailStage`): the two halves of the supervisor's
 *   reading, the two of its correction, its second reading, the operating plan — none of them ever fails the run.
 *
 * The page «Il supervisore» of the book is read here too (`buildSupervisorPage`, `SUPERVISOR_COPY`): what it
 * says and which ONE button it offers, from the document and from the chain this browser is running.
 *
 * Client-safe: the page «Il supervisore» and the run's chain read it; the answers' schema is server-only
 * (`adviceSupervisorSchema.ts`).
 */

import { formatDate } from '@/lib/utils/formatters';
import { STAGE_HANDOVER_MS, type StageRowState } from '@/lib/utils/allocationAdviceDocument';
import type {
  AllocationAdviceDocument,
  AllocationAdviceStage,
  AllocationAdviceSupervisor,
  AllocationAdviceTailStage,
  SupervisorFinding,
  SupervisorSeverity,
} from '@/types/allocationAdvice';

/**
 * How long a `running` step of the supervisor is believed: a request cannot outlive the function's 300 s
 * (`maxDuration` of the run's route), so one still `running` after 330 s was cut and can be asked again.
 */
export const SUPERVISOR_STEP_CUT_AFTER_MS = 330 * 1000;

/** What «Chiedi una modifica» accepts (the route's `revisionRequestSchema`). */
const REQUEST_MAX = 1000;

const SEVERITY_RANK: Record<SupervisorSeverity, number> = { grave: 0, medio: 1, lieve: 2 };

/** The supervisor's reading of the report on the page; null when absent or read on a report since replaced. */
export function supervisorOf(document: AllocationAdviceDocument): AllocationAdviceSupervisor | null {
  const { report, supervisor } = document;
  if (!report || !supervisor) return null;
  return supervisor.reportFinishedAt.getTime() === report.finishedAt.getTime() ? supervisor : null;
}

/** Whether a reading started now may ask its correction: the path has had neither it nor a revision of the user. */
export function pathCanCorrect(document: AllocationAdviceDocument): boolean {
  return (document.revisions ?? []).length === 0;
}

/** The points a correction is asked to fix: the first reading's, «lieve» apart. */
export function correctionPoints(supervisor: AllocationAdviceSupervisor): SupervisorFinding[] {
  return supervisor.findings.filter((finding) => finding.severity !== 'lieve' && finding.pass !== 2);
}

/** Whether the reading is whole: both halves in, or written in one before 2026-12-22 (no `second`). */
function readingWhole(supervisor: AllocationAdviceSupervisor): boolean {
  return supervisor.status === 'ready' && (supervisor.second === undefined || supervisor.second?.status === 'ready');
}

/**
 * The reading's second half (2026-12-22: the whole reading in one request took 253 of the function's 300 s): due once the
 * first landed, and due again after a half that failed or was cut — never once a correction worked on the points.
 */
export function secondHalfDue(document: AllocationAdviceDocument): boolean {
  const supervisor = supervisorOf(document);
  if (document.status !== 'ready' && document.status !== 'applied') return false;
  return supervisor !== null && supervisor.status === 'ready' && !readingWhole(supervisor) && !supervisor.remedies && !supervisor.correction;
}

/** The reading on the page when it may still have its report corrected; null otherwise. */
function correctable(document: AllocationAdviceDocument): AllocationAdviceSupervisor | null {
  const supervisor = supervisorOf(document);
  // An applied report is never rewritten, whatever the reading said while it was still `ready`.
  if (document.status !== 'ready') return null;
  return supervisor !== null && readingWhole(supervisor) && supervisor.canCorrect && supervisor.correction === null && correctionPoints(supervisor).length > 0 ? supervisor : null;
}

/**
 * The correction is two requests (2026-12-08: one that verified the points AND rewrote the report took 237 of
 * the function's 300 s on the mirror). The first: each point checked on the data and what changes, in prose.
 * Asked once per reading — one that failed or was cut leaves the old report, like the second half's.
 */
export function remediesDue(document: AllocationAdviceDocument): boolean {
  const supervisor = correctable(document);
  return supervisor !== null && !supervisor.remedies;
}

/** The second half: the report rewritten on the remedies the first half wrote. Once per reading. */
export function correctionDue(document: AllocationAdviceDocument): boolean {
  return correctable(document)?.remedies?.status === 'ready';
}

/** The correction's request as the review reads it: a point per line, with its weight and its check. */
export function describeCorrectionRequest(points: readonly SupervisorFinding[]): string {
  return points.map((point) => `${point.id} (${point.severity}) — ${point.what} Perché pesa: ${point.why} Da verificare: ${point.verify}`).join('\n');
}

/** The correction as the document keeps it among the revisions: who asked, and what. */
export function describeCorrectionRevision(points: readonly SupervisorFinding[]): string {
  return `Correzione chiesta dal supervisore: ${points.map((point) => point.what).join(' ')}`;
}

export type SupervisorStepName = Extract<AllocationAdviceStage, 'supervisor' | 'supervisor2' | 'remedies' | 'correction' | 'recheck'>;

export type SupervisorPhase =
  | { kind: 'absent' }
  | { kind: 'running'; step: SupervisorStepName }
  /** A step still `running` past the ceiling of a request: cut, to be asked again. */
  | { kind: 'cut'; step: SupervisorStepName }
  | { kind: 'failed'; error: string }
  | { kind: 'ready' };

/** Where the supervisor is: ONE reading for the page, the run's rows and the tail. */
export function supervisorPhase(supervisor: AllocationAdviceSupervisor | null, now: number): SupervisorPhase {
  if (!supervisor) return { kind: 'absent' };
  const going = (step: SupervisorStepName, startedAt: Date): SupervisorPhase => ({ kind: now - startedAt.getTime() > SUPERVISOR_STEP_CUT_AFTER_MS ? 'cut' : 'running', step });
  if (supervisor.status === 'running') return going('supervisor', supervisor.startedAt);
  if (supervisor.status === 'failed') return { kind: 'failed', error: supervisor.error ?? '' };
  if (supervisor.second?.status === 'running') return going('supervisor2', supervisor.second.startedAt);
  if (supervisor.correction?.status === 'running') return going('correction', supervisor.correction.startedAt);
  // Read after the second half: remedies left `running` under a correction that landed are history.
  if (!supervisor.correction && supervisor.remedies?.status === 'running') return going('remedies', supervisor.remedies.startedAt);
  if (supervisor.recheck?.status === 'running') return going('recheck', supervisor.recheck.startedAt);
  return { kind: 'ready' };
}

/**
 * Whether a step of the supervisor is going on this report right now — this page's chain or another request's
 * (a reload, another tab). While it is, nothing that rewrites the report or writes from it may start.
 */
export function supervisorStepRunning(document: AllocationAdviceDocument, now: number): boolean {
  return supervisorPhase(supervisorOf(document), now).kind === 'running';
}

/** The step of the supervisor the document still owes, by its name; null when it owes none. */
function supervisorStepDue(document: AllocationAdviceDocument, now: number): Exclude<SupervisorStepName, 'supervisor'> | null {
  const next = nextTailStage(document, [], { supervise: false, now });
  return next === 'supervisor' || next === 'plan' ? null : next;
}

/**
 * The few seconds between a step of the tail that landed — the report itself the first — and the request of the next,
 * on a page that did not start the chain (2026-12-22): nothing is `running`, yet the page that chains the requests is
 * about to ask. Read as over, a second tab stopped rereading and gave «Applica» back on a report about to be corrected.
 * A step already on the document, failed included, is never the next: the chain goes on without it. Null when nothing is
 * due, or past `STAGE_HANDOVER_MS`: the page that chained them is gone. The distance is read
 * both ways, so a browser whose clock runs late does not wait for as long as it is late.
 */
export function chainHandover(document: AllocationAdviceDocument, now: number): SupervisorStepName | 'plan' | null {
  const supervisor = supervisorOf(document);
  const steps = { supervisor, supervisor2: supervisor?.second, remedies: supervisor?.remedies, correction: supervisor?.correction, recheck: supervisor?.recheck };
  const written = (Object.keys(steps) as SupervisorStepName[]).filter((step) => steps[step]);
  // The chain that follows a path asks the reading; the one that follows a user's revision, the plan alone.
  const due = nextTailStage(document, written, { supervise: pathCanCorrect(document) ? 'unread' : false, now });
  if (!due || !document.report) return null;
  const landed = [document.report, ...Object.values(steps)].map((step) => step?.finishedAt?.getTime() ?? 0);
  return Math.abs(now - Math.max(...landed)) <= STAGE_HANDOVER_MS ? due : null;
}

/** The operating plan is due when none was written on the report on the page. */
function planDue(document: AllocationAdviceDocument): boolean {
  const { report, operatingPlan } = document;
  return report !== null && (!operatingPlan || operatingPlan.reportFinishedAt.getTime() !== report.finishedAt.getTime());
}

/**
 * What the tail of a path asks next, read from the document as the last request left it; null when nothing is
 * due. `asked` lists what this chain already sent — nothing is asked twice, so a step that failed or was cut
 * never holds the next one back. `supervise`: the chain opens with the supervisor (a complete path, the page's
 * «Fai rileggere il report»); without it the chain only finishes what the document lacks (after a user's
 * revision: the plan alone). `cut`: the steps of this chain whose request lasted all a function can — the
 * platform cut them, and they will never leave `running` by themselves.
 */
export function nextTailStage(
  document: AllocationAdviceDocument,
  asked: readonly AllocationAdviceTailStage[],
  opts: { supervise: boolean | 'unread'; now: number; cut?: readonly AllocationAdviceTailStage[] }
): AllocationAdviceTailStage | null {
  if (!document.report || (document.status !== 'ready' && document.status !== 'applied')) return null;
  const supervisor = supervisorOf(document);
  // `true` is the page's «Fai rileggere il report»: a new reading, whatever the report holds. `'unread'` is the
  // run's, after the review: only a report nobody read — a head chain that reaches a path another chain finished
  // (a stale tab) would otherwise pay a second reading and wipe the first one's correction (2026-12-08).
  if (!asked.includes('supervisor') && (opts.supervise === true || (opts.supervise === 'unread' && supervisor === null))) return 'supervisor';
  // A step still going holds the chain — another request's, or this chain's own when its STREAM dropped and the
  // server went on (2026-12-08: read as cut, the plan was written on a report the correction then replaced, and
  // erased with it). One the platform cut (`cut`: its request lasted the function's 300 s, read back before the
  // 330 that say so on the document) holds nothing: the chain goes on.
  const phase = supervisorPhase(supervisor, opts.now);
  if (phase.kind === 'running' && !opts.cut?.includes(phase.step)) return null;
  if (!asked.includes('supervisor2') && secondHalfDue(document)) return 'supervisor2';
  if (!asked.includes('remedies') && remediesDue(document)) return 'remedies';
  if (!asked.includes('correction') && correctionDue(document)) return 'correction';
  // A second reading that failed or was cut is asked again by a page that resumes: the route accepts it.
  if (!asked.includes('recheck') && supervisor?.status === 'ready' && supervisor.correction?.status === 'ready' && supervisor.recheck?.status !== 'ready') return 'recheck';
  if (!asked.includes('plan') && planDue(document)) return 'plan';
  return null;
}

/** The points as the page lists them: the serious first, the order of the reading within a weight. */
export function sortFindings(findings: readonly SupervisorFinding[]): SupervisorFinding[] {
  return findings.map((finding, index) => ({ finding, index })).sort((a, b) => SEVERITY_RANK[a.finding.severity] - SEVERITY_RANK[b.finding.severity] || a.index - b.index).map((row) => row.finding);
}

/** What a point's button writes into «Chiedi una modifica»: the point and its check, within what the route accepts. */
export function findingRequestText(finding: SupervisorFinding): string {
  const text = `Il supervisore segnala: ${finding.what} Da verificare: ${finding.verify}`;
  return text.length <= REQUEST_MAX ? text : `${text.slice(0, REQUEST_MAX - 1)}…`;
}

/** The request after a point's button: the point alone, or under what the user already wrote — never in its place. */
export function carryFinding(request: string, finding: SupervisorFinding): string {
  const text = findingRequestText(finding);
  const current = request.trim();
  if (current === '') return text;
  const joined = `${current}\n${text}`;
  return joined.length <= REQUEST_MAX ? joined : `${joined.slice(0, REQUEST_MAX - 1)}…`;
}

// ─── The page «Il supervisore» ────────────────────────────────────────────────

/** Every word of the page «Il supervisore» (Italian: the product's). */
export const SUPERVISOR_COPY = {
  reading: 'Un terzo lettore, su un altro modello, rilegge il report finito sui tuoi dati senza vedere il ragionamento di chi lo ha scritto.',
  absent: 'Il supervisore non ha ancora riletto questo report.',
  lapsed: 'Dopo la modifica il giudizio del supervisore non vale più: riguardava il report di prima.',
  launch: 'Fai rileggere il report',
  relaunch: 'Fai rileggere di nuovo',
  retry: 'Riprova la rilettura',
  willCorrect: 'Se trova un punto medio o grave lo fa correggere, una volta sola, e rilegge il report corretto.',
  flagsOnly: {
    revised: 'Dopo una tua modifica segnala soltanto: il report non viene riscritto, i punti restano da leggere.',
    applied: "L'allocazione è già applicata: segnala soltanto, il report non viene riscritto.",
    corrected: 'La correzione di questo percorso è già stata chiesta: segnala soltanto.',
  },
  running: {
    supervisor: 'Il supervisore sta rileggendo i conti e i fatti del report.',
    supervisor2: 'Il supervisore sta rileggendo gli obiettivi e le scelte del report.',
    remedies: 'Il Consulente sta verificando i punti segnalati sui dati.',
    correction: 'Il Consulente sta riscrivendo il report con le correzioni.',
    recheck: 'Il supervisore sta rileggendo il report corretto.',
  },
  elsewhere: "Avviato da un'altra scheda o prima di un ricaricamento: la pagina lo rilegge finché non finisce.",
  cut: {
    supervisor: 'La rilettura si è interrotta prima della fine.',
    supervisor2: 'La seconda parte della rilettura si è interrotta prima della fine: quello che leggi qui sotto è solo la prima.',
    remedies: 'La verifica dei punti si è interrotta prima della fine: il report è quello di prima.',
    correction: 'La correzione si è interrotta prima della fine: il report è quello di prima.',
    recheck: 'La seconda lettura si è interrotta prima della fine.',
  },
  corrected: (points: number) =>
    `Il supervisore ha fatto correggere ${points === 1 ? '1 punto' : `${points} punti`}: il report che leggi è quello corretto, e accanto a ogni punto c'è l'esito della seconda lettura.`,
  correctionFailed: (error: string) => `La correzione chiesta dal supervisore non è riuscita: il report è quello di prima e i punti restano aperti. ${error}`,
  recheckFailed: 'La seconda lettura non è riuscita: i punti corretti restano senza esito.',
  secondHalfFailed: (error: string) => `La seconda parte della rilettura non è riuscita: quello che leggi qui è solo la prima. ${error}`,
  finish: {
    supervisor2: {
      label: 'Completa la rilettura',
      note: "Se completi la rilettura, il supervisore passa agli obiettivi e alle scelte. Poi, se fra i punti delle due parti ce n'è uno medio o grave, fa riscrivere il report e il piano operativo, una volta sola: finora non è stato corretto niente.",
    },
    remedies: {
      label: 'Fai correggere i punti',
      note: 'Il supervisore ha chiesto una correzione che non è partita: il Consulente verifica i punti medi e gravi e riscrive il report, poi il supervisore lo rilegge.',
    },
    correction: {
      label: 'Fai riscrivere il report',
      note: 'Il Consulente ha verificato i punti, ma il report non è ancora stato riscritto: lo riscrive ora, poi il supervisore lo rilegge.',
    },
    recheck: { label: 'Fai rileggere il report corretto', note: 'Il report è stato corretto, ma il supervisore non lo ha ancora riletto.' },
  },
  halfRead: 'È la prima parte della rilettura, i conti e i fatti: mancano gli obiettivi e le scelte.',
  noFindings: 'Nessun punto da segnalare.',
  findingsLabel: 'I punti del supervisore',
  severity: { grave: 'Grave', medio: 'Medio', lieve: 'Lieve' },
  why: 'Perché pesa',
  verify: 'Da verificare',
  outcome: { fixed: 'Corretto', open: 'Ancora aperto' },
  secondPass: 'dalla seconda lettura',
  carry: 'Chiedi questa modifica',
} as const;

/** The chain this browser is running on the report (`useConsulenteSupervisor`), as the page reads it. */
export type SupervisorRunView =
  | { kind: 'idle' }
  /** `entered`: the requests sent so far, `stage` the one on (null before the first). */
  | { kind: 'running'; stage: AllocationAdviceTailStage | null; entered: readonly AllocationAdviceTailStage[] }
  /** A request that did not land — sent or not: its sentence. */
  | { kind: 'failed'; error: string };

export interface SupervisorPageNote {
  text: string;
  tone: 'muted' | 'foreground' | 'warning' | 'destructive';
}

export interface SupervisorPageModel {
  state: 'absent' | 'lapsed' | 'running' | 'cut' | 'failed' | 'ready';
  /** «{model} · {date}» of a reading that landed. */
  aside: string | null;
  summary: string | null;
  notes: SupervisorPageNote[];
  /** By weight; the points of the reading on the page, kept while a correction runs on them. */
  findings: SupervisorFinding[];
  /** «Nessun punto» is said of a WHOLE reading alone: half a reading may still raise one (2026-12-22). */
  noFindings: boolean;
  /** The rows of the chain this browser runs; null when it runs none. */
  rows: { stage: AllocationAdviceStage; state: StageRowState }[] | null;
  /** The page's ONE button: a new reading, or the step a closed tab left unasked. */
  action: { kind: 'launch' | 'finish'; label: string; note: string } | null;
}

/**
 * The page «Il supervisore» from the document and the chain on this browser: ONE state, the sentences above the
 * points, the points, and the one button with what it will do. A new reading corrects only on a path that had
 * neither its correction nor a revision of the user, and never on an applied report (the route decides the same
 * way when the reading starts).
 */
export function buildSupervisorPage(document: AllocationAdviceDocument, now: number, run: SupervisorRunView): SupervisorPageModel {
  const supervisor = supervisorOf(document);
  const phase = supervisorPhase(supervisor, now);
  const read = supervisor !== null && supervisor.status === 'ready';
  const notes: SupervisorPageNote[] = [];
  const userRevised = (document.revisions ?? []).some((revision) => revision.by !== 'supervisor');
  const lapsed = supervisor === null && (userRevised || (document.supervisor ?? null) !== null);

  const launchNote = document.status === 'applied' ? SUPERVISOR_COPY.flagsOnly.applied : pathCanCorrect(document) ? SUPERVISOR_COPY.willCorrect : userRevised ? SUPERVISOR_COPY.flagsOnly.revised : SUPERVISOR_COPY.flagsOnly.corrected;
  const launch = (label: string): SupervisorPageModel['action'] => ({ kind: 'launch', label, note: launchNote });
  const finished = document.report !== null && (document.status === 'ready' || document.status === 'applied');
  const pending = finished ? supervisorStepDue(document, now) : null;
  // The second half of a reading that may not correct only flags, as a new reading would.
  const finish: SupervisorPageModel['action'] = pending ? { kind: 'finish', ...SUPERVISOR_COPY.finish[pending], ...(pending === 'supervisor2' && !(supervisor?.canCorrect && document.status === 'ready') ? { note: launchNote } : {}) } : null;
  const handover = run.kind === 'idle' ? chainHandover(document, now) : null;
  // Either half of the correction that failed left the old report.
  const correctionFailure = supervisor?.correction?.status === 'failed' ? supervisor.correction : !supervisor?.correction && supervisor?.remedies?.status === 'failed' ? supervisor.remedies : null;

  // A step that failed on the document says its own sentence below, the same this browser's chain ended on.
  const told = [phase.kind === 'failed' ? phase.error : null, correctionFailure?.error, supervisor?.second?.status === 'failed' ? supervisor.second.error : null];
  if (run.kind === 'failed' && !told.includes(run.error)) notes.push({ text: run.error, tone: 'destructive' });

  let state: SupervisorPageModel['state'];
  let action: SupervisorPageModel['action'] = null;
  if (run.kind === 'running') {
    state = 'running';
  } else if (phase.kind === 'running') {
    state = 'running';
    notes.push({ text: SUPERVISOR_COPY.running[phase.step], tone: 'muted' }, { text: SUPERVISOR_COPY.elsewhere, tone: 'muted' });
  } else if (handover && handover !== 'plan') {
    state = 'running';
    notes.push({ text: SUPERVISOR_COPY.running[handover], tone: 'muted' }, { text: SUPERVISOR_COPY.elsewhere, tone: 'muted' });
  } else if (phase.kind === 'cut') {
    state = 'cut';
    notes.push({ text: SUPERVISOR_COPY.cut[phase.step], tone: 'warning' });
    action = finish ?? launch(phase.step === 'supervisor' ? SUPERVISOR_COPY.retry : SUPERVISOR_COPY.relaunch);
  } else if (phase.kind === 'failed') {
    state = 'failed';
    notes.push({ text: phase.error, tone: 'destructive' });
    action = launch(SUPERVISOR_COPY.retry);
  } else if (phase.kind === 'absent') {
    state = lapsed ? 'lapsed' : 'absent';
    notes.push({ text: lapsed ? SUPERVISOR_COPY.lapsed : SUPERVISOR_COPY.absent, tone: 'muted' });
    action = launch(SUPERVISOR_COPY.launch);
  } else {
    state = 'ready';
    if (supervisor?.correction?.status === 'ready') notes.push({ text: SUPERVISOR_COPY.corrected(correctionPoints(supervisor).length), tone: 'foreground' });
    if (correctionFailure) notes.push({ text: SUPERVISOR_COPY.correctionFailed(correctionFailure.error ?? ''), tone: 'warning' });
    if (supervisor?.second === null) notes.push({ text: SUPERVISOR_COPY.halfRead, tone: 'muted' });
    if (supervisor?.second?.status === 'failed') notes.push({ text: SUPERVISOR_COPY.secondHalfFailed(supervisor.second.error ?? ''), tone: 'warning' });
    if (supervisor?.recheck?.status === 'failed' && !(run.kind === 'failed' && run.error === supervisor.recheck.error)) notes.push({ text: SUPERVISOR_COPY.recheckFailed, tone: 'warning' });
    // A correction that failed left the path uncorrected: a new reading may still ask it.
    action = finish ?? (correctionFailure ? launch(SUPERVISOR_COPY.relaunch) : null);
  }

  return {
    state,
    aside: read && supervisor.finishedAt ? `${supervisor.model ?? 'modello'} · ${formatDate(supervisor.finishedAt)}` : null,
    summary: read ? supervisor.summary : null,
    notes,
    findings: read ? sortFindings(supervisor.findings) : [],
    noFindings: read && readingWhole(supervisor) && supervisor.findings.length === 0,
    rows:
      run.kind === 'running'
        ? run.entered.map((stage) => ({ stage, state: stage === run.stage ? ('active' as const) : ('done' as const) }))
        : null,
    // Nothing is asked on a report that cannot be reread (a path that failed keeps its text only).
    action: finished ? action : null,
  };
}
