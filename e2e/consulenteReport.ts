/**
 * The Consulente's REPORT in a browser, shared by its specs (desktop and 390; 2026-11-08, moved
 * here from the report's spec when the report became a book). A helper, not a spec: no project
 * collects it.
 *
 * `plant` writes a literal document in `allocationAdvice/test-user-1` through firebase-admin on the
 * emulator: two classes at 70 and 30, the goal «Fondo fenicottero» on «ETF ornitorinco», an
 * interview of two rounds with one decline, the request «meno cripto» with the round asked before
 * it. The `headings` variant writes the review's seven sections, so the book has its eleven pages — the
 * supervisor's among them since 2026-12-08, on every report that can be reread —; the
 * `plain` variant a text without headings, so the book has one text page «Il report». The `applied`
 * status is `ready` after «Applica» with the targets written (2026-11-12; since 2026-11-20 the page offers
 * «Crea il piano di accumulo» there).
 * `rememberHeld` / `restoreHeld` put back what the account held, or delete the document.
 *
 * The operating plan (2026-11-19): `plant`'s `operatingPlan` option stores one on the report
 * (`ready` with `fakeOperatingPlan`, built by `reconcileOperatingPlan` so the stored object is what
 * the code would store, or `failed` with `FAKE_PLAN_ERROR`); `writeOperatingPlan` and
 * `writeRevisedReport` are what the faked run route writes before it answers.
 *
 * The supervisor (2026-12-08): `plant`'s `supervisor` option stores a reading on the report, `revisions: 'none'`
 * a path nobody revised (the only one a reading may correct), `silentMs` a `running` document whose stage was
 * last heard of that long ago (past 330 s it is cut, and the page offers «Riprendi da qui»);
 * `writeSupervisorReading`, `writeSupervisorRemedies`, `writeSupervisorCorrection` and `writeSupervisorRecheck` are what the faked run
 * route writes before it answers.
 *
 * No run is started: every spec that reads a report fakes the run route (`installFakeRun`).
 */

import { expect, type Page } from '@playwright/test';
import { reconcileOperatingPlan, type OperatingPlan } from '../lib/utils/operatingPlan';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';

export type ReportStatus = 'ready' | 'failed' | 'running' | 'applied';
export type ReportVariant = 'headings' | 'plain';

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore, Timestamp } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return { db: getFirestore(app), Timestamp };
}

/** The review's seven sections, as the contract prescribes them; invented words. */
export const SEVEN_SECTIONS = [
  '## 1. In una frase',
  'Il report del Consulente, finto: più azioni, meno liquidità.',
  "## 2. L'allocazione proposta",
  'Settanta in azioni e trenta in obbligazioni.',
  '## 3. Gli strumenti',
  "L'ETF ornitorinco copre le azioni.",
  '## 4. Gli obiettivi',
  'Il Fondo fenicottero, metà sull\'ETF ornitorinco.',
  '## 5. Casa, fondi pensione e illiquidi',
  'La casa resta fuori dal piano.',
  '## 6. Cosa fare adesso',
  'Versa 2000 € al mese sull\'ETF ornitorinco.',
  '## 7. Rischi e revisione',
  'Un calo delle azioni pesa di più.',
].join('\n');

/** The printable pages of the `headings` book, in order (every page but «Chiedi una modifica» and «Applica»). */
export const PRINTABLE_TITLES = ['In una frase', "L'allocazione proposta", 'Gli strumenti', 'Gli obiettivi', 'Casa, fondi pensione e illiquidi', 'Cosa fare adesso', 'Rischi e revisione', 'Il colloquio'];

/** A literal document, every date a Timestamp; the answers and the proposal shaped by the schemas of lib/utils/allocationAdviceProposal.ts. */
export const FAKE_PLAN_ERROR = 'Piano finto non leggibile: ornitorinco.';

/** An invented plan on the fixture's instruments, reconciled: 70 on «ETF ornitorinco» held, 30 on «ETF fenicottero breve» new. `marker` is its summary. */
export function fakeOperatingPlan(marker: string): OperatingPlan {
  const plan = reconcileOperatingPlan(
    {
      summary: marker,
      monthlyInflowEur: 2000,
      months: 12,
      rows: [
        { ref: 'S1', action: 'buy', targetPercentage: 70, reason: 'Il nucleo azionario.' },
        { ref: 'N1', action: 'buy', targetPercentage: 30, reason: 'La parte che frena.' },
      ],
      reviewMonth: 6,
      reviewReason: 'A metà strada.',
      departures: [],
    },
    {
      instruments: [
        { ref: 'S1', kind: 'held', name: 'ETF ornitorinco', assetClass: 'equity', assetId: 'finto-ornitorinco' },
        { ref: 'N1', kind: 'new', name: 'ETF fenicottero breve', assetClass: 'bonds' },
      ],
      held: { S1: { quantity: 100, priceEur: 100, valueEur: 10000, keep: false, tax: { kind: 'exempt' } } },
    },
  );
  // Firestore takes no `undefined`: the plan as JSON.
  return JSON.parse(JSON.stringify(plan)) as OperatingPlan;
}

/** The stored plan field, every date a Timestamp; `reportFinishedAt` the report's own. */
function operatingPlanField(Timestamp: typeof import('firebase-admin/firestore').Timestamp, outcome: 'ready' | 'failed', reportFinishedAt: FirebaseFirestore.Timestamp, marker: string) {
  const now = Timestamp.fromDate(new Date());
  return outcome === 'ready'
    ? { status: 'ready', plan: fakeOperatingPlan(marker), error: null, model: 'opus-finto', startedAt: now, finishedAt: now, reportFinishedAt }
    : { status: 'failed', plan: null, error: FAKE_PLAN_ERROR, model: null, startedAt: now, finishedAt: now, reportFinishedAt };
}

/** What the faked plan stage writes: the plan on the report the document holds (the run's instant when it holds none). */
export async function writeOperatingPlan(outcome: 'ready' | 'failed', marker: string) {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  const reportFinishedAt = (snap.get('report.finishedAt') as FirebaseFirestore.Timestamp | undefined) ?? Timestamp.fromDate(new Date());
  await ref.set({ operatingPlan: operatingPlanField(Timestamp, outcome, reportFinishedAt, marker) }, { merge: true });
}

/** What the faked revise writes on a document that exists: a new report instant, the old plan dropped. */
export async function writeRevisedReport() {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('report')) return;
  await ref.update({ 'report.finishedAt': Timestamp.fromDate(new Date()), operatingPlan: null });
}

/** The supervisor's invented points: one serious (sent to the correction), one light (flagged only). */
export const SUPERVISOR_SERIOUS = { id: 'P1', what: 'Le due rate dei pinguini convivono per otto mesi e il report ne conta una.', why: 'Il risparmio mensile scende di 400 € finti.', verify: 'Rifai il conto del versamento con le due rate.', severity: 'grave' };
export const SUPERVISOR_LIGHT = { id: 'P2', what: 'La data di revisione cade di domenica.', why: 'Conta poco.', verify: 'Sposta la data al lunedì.', severity: 'lieve' };
export const SUPERVISOR_SUMMARY = 'Il report finto regge, con una riserva sui pinguini.';
export const SUPERVISOR_OUTCOME_NOTE = 'Ora le due rate dei pinguini sono sommate.';

type Stamp = FirebaseFirestore.Timestamp;
const supervisorStep = (now: Stamp) => ({ status: 'ready', error: null, model: 'opus-finto', startedAt: now, finishedAt: now });

function supervisorField(now: Stamp, reportFinishedAt: Stamp, findings: object[], canCorrect: boolean) {
  return { status: 'ready', error: null, summary: SUPERVISOR_SUMMARY, findings, model: 'fable-finto', startedAt: now, finishedAt: now, reportFinishedAt, canCorrect, remedies: null, correction: null, recheck: null };
}

/** What the faked supervisor's first half writes: a reading on the report the document holds, its second half still to ask; it may correct only on a path nobody revised. */
export async function writeSupervisorReading(kind: 'light' | 'serious') {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('report')) return;
  const now = Timestamp.fromDate(new Date());
  const canCorrect = snap.get('status') === 'ready' && ((snap.get('revisions') as unknown[] | undefined) ?? []).length === 0;
  const findings = kind === 'serious' ? [SUPERVISOR_SERIOUS] : [];
  await ref.update({ supervisor: { ...supervisorField(now, snap.get('report.finishedAt') as Stamp, findings, canCorrect), second: null } });
}

/** What the faked second half writes: the light point after the first's, and the reading is whole. */
export async function writeSupervisorSecond() {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('supervisor')) return;
  const now = Timestamp.fromDate(new Date());
  await ref.update({ 'supervisor.findings': [...(snap.get('supervisor.findings') as object[]), SUPERVISOR_LIGHT], 'supervisor.second': supervisorStep(now) });
}

/** What the faked first half of the correction writes: the remedies on the reading, nothing of the report. */
export async function writeSupervisorRemedies() {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('supervisor')) return;
  const now = Timestamp.fromDate(new Date());
  await ref.update({ 'supervisor.remedies': { ...supervisorStep(now), markdown: 'P1: regge. Le due rate dei pinguini si sommano.' } });
}

/** What the faked correction writes, in one update: the corrected report's instant, who asked, the old plan dropped, the reading moved onto it. */
export async function writeSupervisorCorrection() {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('supervisor')) return;
  const now = Timestamp.fromDate(new Date());
  await ref.update({
    'report.finishedAt': now,
    'report.markdown': `${SEVEN_SECTIONS}\n`.replace("## 2. L'allocazione proposta", "## Le correzioni del supervisore\nP1: le due rate dei pinguini ora sono sommate.\n## 2. L'allocazione proposta"),
    revisions: [...((snap.get('revisions') as object[] | undefined) ?? []), { request: `Correzione chiesta dal supervisore: ${SUPERVISOR_SERIOUS.what}`, at: now, by: 'supervisor' }],
    operatingPlan: null,
    'supervisor.reportFinishedAt': now,
    'supervisor.correction': supervisorStep(now),
  });
}

/** What the faked second reading writes: the outcome beside the point the correction was asked to fix. */
export async function writeSupervisorRecheck() {
  const { db, Timestamp } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  const snap = await ref.get();
  if (!snap.exists || !snap.get('supervisor')) return;
  const now = Timestamp.fromDate(new Date());
  await ref.update({
    'supervisor.findings': [{ ...SUPERVISOR_SERIOUS, outcome: 'fixed', outcomeNote: SUPERVISOR_OUTCOME_NOTE }, SUPERVISOR_LIGHT],
    'supervisor.recheck': supervisorStep(now),
  });
}

/** The stored document's plan status, or null. */
export async function storedOperatingPlanStatus(): Promise<string | null> {
  const { db } = await admin();
  const snap = await db.collection('allocationAdvice').doc(UID).get();
  return (snap.get('operatingPlan.status') as string | undefined) ?? null;
}

export interface PlantOptions {
  operatingPlan?: 'ready' | 'failed';
  /** A reading stored on the report: the light point alone, or the serious one too (never corrected: the fixture's path was revised unless `revisions` says none). */
  supervisor?: 'light' | 'serious';
  /** With `supervisor`: the correction's first half left `running` a moment ago by another request (a reload, another tab). */
  correcting?: boolean;
  /** With `supervisor`: another page's chain between the two halves — the first landed now, the second about to be asked. */
  betweenHalves?: boolean;
  /** `'none'`: a path nobody revised — the only one a reading may correct. Default: the user's «meno cripto». */
  revisions?: 'user' | 'none';
  /** A `running` document whose stage was last heard of this long ago. */
  silentMs?: number;
  /**
   * What a `running` document was doing (2026-12-08). `'landed'`: the proposal's text is written and the
   * search never started — the page that drove the path was closed between two requests. `'revision'`:
   * a revision asked on a finished report, whose request the platform cut. Default: the search, unfinished.
   */
  running?: 'landed' | 'revision';
}

export async function plant(status: ReportStatus, variant: ReportVariant = 'headings', options: PlantOptions = {}) {
  const { db, Timestamp } = await admin();
  // A minute ago: a report or a step that landed just now with the next one due reads as a chain still going (`chainHandover`).
  const now = Timestamp.fromDate(new Date(Date.now() - (options.betweenHalves ? 0 : 60_000)));
  const heard = Timestamp.fromDate(new Date(Date.now() - (options.silentMs ?? 0)));
  const answers = {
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
  const proposal = {
    summary: 'Più azioni, meno liquidità: un portafoglio finto per la spec.',
    classes: [
      { assetClass: 'equity', targetPercentage: 70, rationale: 'Orizzonte lungo.', subTargets: [] },
      { assetClass: 'bonds', targetPercentage: 30, rationale: 'La parte che frena.', subTargets: [] },
    ],
    assetRoles: [],
    goals: [{ name: 'Fondo fenicottero', priority: 'media', assignments: [{ assetName: 'ETF ornitorinco', percentage: 50 }], rationale: 'Un obiettivo finto.' }],
    reviewByIso: '2027-06-15',
    reviewReason: 'Fra un anno.',
    risks: ['Un calo del 30% delle azioni.'],
  };
  // The strategy's first half (2026-12-08): with it a path that stopped at the search resumes from the search.
  const diagnosis = { markdown: '## La situazione\n\nDiagnosi finta.', model: 'opus-finto', finishedAt: now };
  const strategy = { markdown: variant === 'headings' ? '## La situazione\n\nTesto della strategia.\n\n## Obiettivi\n\nIl Fondo fenicottero.' : '# Strategia finta\n\nTesto della strategia.', proposal, model: 'opus-finto', finishedAt: now };
  const instruments = {
    markdown: 'Strumenti finti.',
    candidates: {
      sleeves: [
        { assetClass: 'equity', subTarget: 'Azioni mondo', candidates: [{ name: 'ETF ornitorinco', exchange: 'Borsa Italiana', note: 'Finto.' }] },
        // A bond sleeve with the duration the agent verified (2026-11-08): the page prints it.
        { assetClass: 'bonds', subTarget: 'Euro 1-3 anni', candidates: [{ name: 'ETF fenicottero breve', exchange: 'Borsa Italiana', note: 'Finto.', duration: 1.9 }] },
      ],
    },
    model: 'sonnet-finto',
    webSearchUsed: true,
    finishedAt: now,
  };
  const report = { markdown: variant === 'headings' ? SEVEN_SECTIONS : 'Il report del Consulente, finto, senza titoli.\n\nUn secondo paragrafo.', proposal, model: 'opus-finto', finishedAt: now };
  // The interview before the strategy: two rounds, invented figures, one decline (2026-11-08).
  const reddito = { id: 'reddito', kind: 'single', text: 'Quanto dipendi da quella fonte?', why: "l'86% delle entrate", options: [{ value: 'tutto', label: 'Interamente' }, { value: 'meta', label: 'Circa metà' }], allowOther: true };
  const riserva = { id: 'riserva', kind: 'multiple', text: 'Cosa conta come riserva di emergenza?', why: '2 mesi di spesa', options: [{ value: 'conti', label: 'I conti correnti' }, { value: 'btp', label: 'I BTP a breve' }], allowOther: true };
  const casa = { id: 'casa', kind: 'single', text: 'La casa resta fuori dal piano?', why: 'il 40% del patrimonio', options: [{ value: 'fuori', label: 'Sì, resta fuori' }, { value: 'dentro', label: 'No, potrei venderla' }], allowOther: true };
  const interview = {
    rounds: [
      { note: "Vedo un reddito concentrato: l'86% delle entrate da una fonte sola.", satisfied: false, questions: [reddito, riserva], answers: [{ questionId: 'reddito', value: 'meta' }, { questionId: 'riserva', value: '__decline__' }], model: 'opus-finto', askedAt: now },
      { note: 'Resta da capire la casa.', satisfied: true, questions: [casa], answers: [{ questionId: 'casa', value: 'fuori' }], model: 'opus-finto', askedAt: now },
    ],
    skipped: false,
  };
  const cedere = { id: 'cedere', kind: 'single', text: 'Cosa accetti di cedere per avere meno cripto?', why: 'il 5% del portafoglio', options: [{ value: 'rendimento', label: "Un po' di rendimento atteso" }, { value: 'niente', label: 'Niente: solo spostare' }], allowOther: true };
  const revisionInterview = { rounds: [{ note: 'Prima di togliere le cripto, una domanda.', satisfied: true, questions: [cedere], answers: [{ questionId: 'cedere', value: 'rendimento' }], model: 'opus-finto', askedAt: now }], skipped: false };
  const revisions = options.revisions === 'none' ? [] : [{ request: 'meno cripto', at: now }];
  const base = { answers, createdAt: now, updatedAt: status === 'running' ? heard : now, startedAt: status === 'running' ? heard : now, applied: null, revisions, interview, revisionInterview: options.revisions === 'none' ? null : revisionInterview, diagnosis };
  const document =
    status === 'ready'
      ? { ...base, status, stage: 'review', strategy, instruments, report, error: null }
      : status === 'applied'
        // «Applica» done with the targets written (2026-11-12): the page offers the plan of accumulation.
        ? { ...base, status, stage: 'review', strategy, instruments, report, error: null, applied: { at: now, targetsWritten: true, rolesChanged: 0, goalsWritten: 0 } }
      : status === 'failed'
        ? { ...base, status, stage: 'instruments', strategy, instruments: null, report: null, error: 'Ricerca finta interrotta: ornitorinco.' }
        : options.running === 'revision'
          ? { ...base, status, stage: 'review', strategy, instruments, report, error: null }
          : { ...base, status, stage: options.running === 'landed' ? 'explanation' : 'instruments', strategy, instruments: null, report: null, error: null };
  const operatingPlan = options.operatingPlan && document.report ? operatingPlanField(Timestamp, options.operatingPlan, now, 'Il piano piantato.') : null;
  const supervisor =
    options.supervisor && document.report
      ? {
          ...supervisorField(now, now, options.supervisor === 'serious' ? [SUPERVISOR_SERIOUS, SUPERVISOR_LIGHT] : [SUPERVISOR_LIGHT], options.correcting === true),
          ...(options.betweenHalves ? { second: null } : {}),
          remedies: options.correcting ? { status: 'running', error: null, model: null, startedAt: now, finishedAt: null, markdown: null } : null,
        }
      : null;
  await db.collection('allocationAdvice').doc(UID).set({ ...document, operatingPlan, supervisor });
}

let held: FirebaseFirestore.DocumentData | null = null;

/** In `beforeAll`: what the account holds, to put back. */
export async function rememberHeld() {
  const { db } = await admin();
  const snap = await db.collection('allocationAdvice').doc(UID).get();
  held = snap.exists ? (snap.data() ?? null) : null;
}

/** In `afterAll`: the held document back, or none. */
export async function restoreHeld() {
  const { db } = await admin();
  const ref = db.collection('allocationAdvice').doc(UID);
  if (held) await ref.set(held);
  else await ref.delete();
}

/** The book's card: the one region named «Pagina n di N · …». */
export const bookCard = (page: Page) => page.getByRole('region', { name: /^Pagina \d+ di \d+ · / });

/** The page has settled: the card names it and ONE scene is on screen, the new page's (the leaving one is gone). */
export async function expectPage(page: Page, label: string | RegExp, id?: string) {
  await expect(bookCard(page)).toHaveAttribute('aria-label', label);
  if (id) {
    await expect(page.locator('[data-scene]')).toHaveCount(1);
    await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', id);
  }
}

/** Opens the report (the book or the running view) at `search` (e.g. `?pagina=strumenti`). */
export async function openReport(page: Page, search = '') {
  await page.goto(`/dashboard/allocation/consulente${search}`, { waitUntil: 'load' });
  await expect(bookCard(page).or(page.getByRole('region', { name: 'Le fasi' }))).toBeVisible({ timeout: 60_000 });
}
