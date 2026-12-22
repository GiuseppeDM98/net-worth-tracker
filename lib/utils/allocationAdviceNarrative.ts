/**
 * Every sentence of the Consulente (2026-10-20): the screens' questions and readings, the
 * run's stages, the report's verdict and page readings, the «rivedi entro» line the
 * Allocazione header prints. Pure; no component writes copy.
 */

import type { Narrative, PageVerdictModel } from '@/lib/utils/narrative';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { formatCurrency, formatDate, formatNumberIt, formatPercentageIt } from '@/lib/utils/formatters';
import type { LegRename, ProposalExposure } from '@/lib/utils/proposalExposure';
import { ADVICE_SOURCE_GONE } from '@/lib/utils/accumuloCopy';
import type { AdvicePlanBuild } from '@/lib/utils/advicePlan';
import type { AdvicePlanStep } from '@/lib/services/advicePlanService';
import type { AllocationAdviceDocument, AllocationAdviceInterview, AllocationAdviceStage, AllocationAdviceStep } from '@/types/allocationAdvice';
import type { AllocationAdviceProposal } from '@/lib/utils/allocationAdviceProposal';
import { supervisorOf } from '@/lib/utils/adviceSupervisor';
import { describeReviewInvite, reviewDueState } from '@/lib/utils/adviceReviewDate';

const prose = (text: string): Narrative[number] => ({ text });
const figure = (text: string): Narrative[number] => ({ text, mono: true });

// ─── The screens ──────────────────────────────────────────────────────────────

export const STEP_COPY: Record<AllocationAdviceStep, { eyebrow: string; question: string; help: string }> = {
  profilo: {
    eyebrow: 'Chi sei',
    question: 'Quanti anni hai e per quanti anni investi?',
    help: "L'orizzonte è il tempo prima di cui non ti serve toccare questi soldi. Più è lungo, più il piano può reggere oscillazioni.",
  },
  tolleranza: {
    eyebrow: 'Le perdite',
    question: 'Quanto reggi a vedere il portafoglio in rosso?',
    help: 'Le tre cifre sono calcolate sulla base della tua Allocazione di oggi: non una percentuale astratta, i tuoi euro.',
  },
  borsa: {
    eyebrow: 'Dove compri',
    question: 'Su quale borsa compri, e con quale broker?',
    help: 'Il secondo agente cerca strumenti quotati lì, con ISIN e ticker verificati.',
  },
  politica: {
    eyebrow: 'I proventi',
    question: 'Preferisci strumenti ad accumulazione o a distribuzione?',
    help: 'Ad accumulazione reinvestono dividendi e cedole; a distribuzione li incassi. Per chi accumula la prima è quasi sempre più efficiente fiscalmente.',
  },
  obiettivi: {
    eyebrow: 'Gli obiettivi',
    question: 'Questi obiettivi rispecchiano la realtà?',
    help: 'Uno per schermata: confermalo, correggilo o segnalo da eliminare. Alla fine puoi dire cosa manca: il Consulente lo proporrà con gli strumenti giusti.',
  },
  ruoli: {
    eyebrow: 'Casa, pensione, illiquidi',
    question: 'Cosa conta nella tua allocazione e cosa resta fuori?',
    help: '«Non negoziabile» conta nelle percentuali ma i piani non lo toccano: un fondo pensione obbligazionario abbassa l\'obbligazionario da comprare. «Escluso» è fuori da tutto: la casa in cui vivi.',
  },
  vincoli: {
    eyebrow: 'I vincoli',
    question: 'Cosa vuoi tenere, cosa evitare?',
    help: "Uno strumento da tenere resta nel piano anche se il Consulente ne preferirebbe un altro; un'esclusione vale per la ricerca.",
  },
  riepilogo: {
    eyebrow: 'Riepilogo',
    question: 'Tutto giusto? Avvio la ricerca.',
    help: 'Due agenti: uno propone la strategia e la rivede alla fine, l\'altro cerca sul web gli strumenti per ogni sotto-target. Qualche minuto.',
  },
};

export const LOSS_TOLERANCE_OPTIONS = [
  { value: 'bassa' as const, label: 'Bassa', hint: 'Un −10% mi farebbe vendere o dormire male.' },
  { value: 'media' as const, label: 'Media', hint: 'Reggerei un −25% senza vendere, con fatica.' },
  { value: 'alta' as const, label: 'Alta', hint: 'Reggerei un −40% senza vendere, e comprerei ancora.' },
];

export const DISTRIBUTION_POLICY_OPTIONS = [
  { value: 'accumulazione' as const, label: 'Accumulazione', hint: 'Reinveste i proventi, nessuna tassazione annua sui dividendi.' },
  { value: 'distribuzione' as const, label: 'Distribuzione', hint: 'Incassi dividendi e cedole in conto.' },
  { value: 'indifferente' as const, label: 'Scegli tu', hint: 'Il Consulente motiva la scelta.' },
];

export const EXCHANGE_OPTIONS = ['Borsa Italiana (Milano, XMIL)', 'Xetra (Francoforte)', 'Euronext (Parigi / Amsterdam)', 'London Stock Exchange'];
/** The value of the list's last row: a free text field opens under it (2026-10-20). */
export const EXCHANGE_OTHER = 'other';
export const EXCHANGE_OTHER_LABEL = 'Altra…';
/** An exchange the list knows, or not: the field decides whether to show the free text. */
export function isListedExchange(exchange: string): boolean {
  return EXCHANGE_OPTIONS.includes(exchange);
}

/** «−10% sono 6000 €» — the loss scenario rows of step 2. */
export function describeLossScenario(pct: number, eur: number): Narrative {
  return [figure(`−${pct}%`), prose(' sarebbero '), figure(formatCurrency(eur, 'EUR', 0)), prose(' in meno.')];
}

/** «Chiedi una modifica» on the report (2026-10-20): what it does, in the tile's words. */
export const REVISION_COPY = {
  reading: 'Una richiesta rilancia solo la revisione e il piano operativo (Opus 5.6, due o tre minuti): strategia e strumenti restano, il report e la proposta vengono riscritti e «Applica» scrive quelli nuovi.',
  label: 'Cosa vuoi cambiare',
  placeholder: 'es. vorrei liberarmi degli ETF obbligazionari e concentrarmi sui bond singoli, per arrivare a 50.000 € in titoli di Stato',
  running: 'Rivedo il report con la tua richiesta. Intanto puoi leggere le altre pagine.',
  runningPlan: 'Il report è rivisto. Scrivo il piano operativo.',
  replyEyebrow: 'Il Consulente risponde',
  done: 'Il report è riscritto: lo rileggi da «In una frase». Per altro, scrivi una nuova richiesta.',
} as const;

// ─── The book (2026-11-08) ────────────────────────────────────────────────────

/**
 * The words of the report read as a book: the page's eyebrow, the pager, the «Indice» modal, the
 * risks page's aside, the instruments page's reading without candidates. Strings only: the
 * Allocazione page loads this module (`describeReviewBy`), and it stays zod-free.
 */
export const BOOK_COPY = {
  eyebrow: (n: number, total: number, title: string) => `Pagina ${n} di ${total} · ${title}`,
  back: 'Indietro',
  next: 'Avanti',
  index: 'Indice',
  indexEyebrow: (total: number) => `Il report · ${total === 1 ? '1 pagina' : `${total} pagine`}`,
  indexTitle: 'Vai a una pagina',
  indexReading: "Ogni pagina si legge da sola; «Applica» è l'ultima.",
  reviewAside: (date: string) => `rivedi entro il ${date}`,
  instrumentsTextOnly: 'La ricerca ha scritto solo testo: è quello di questa pagina.',
} as const;

// ─── The interview (2026-11-08) ───────────────────────────────────────────────

/** Every label of the interview: the summary's footer, the scene, the report's «Il colloquio» and «Chiedi una modifica» pages (2026-11-08; pages since 2026-11-11). */
export const INTERVIEW_COPY = {
  /** The summary, with no round yet. */
  start: 'Avvia il colloquio',
  skipAndRun: 'Salta il colloquio e avvia la ricerca',
  /** The summary, with rounds. */
  resume: 'Torna al colloquio',
  restart: 'Ricomincia il colloquio',
  /** The scene. */
  eyebrow: (round: number, total: number) => `Colloquio · tornata ${round} di ${total}`,
  waitingHeadline: 'Il Consulente legge le tue risposte e i tuoi dati.',
  asking: 'Il Consulente legge le tue risposte e i tuoi dati…',
  back: 'Indietro',
  skip: 'Salta il colloquio',
  next: 'Continua',
  run: 'Avvia la ricerca',
  retry: 'Riprova',
  notConfigured: 'Servizio AI non configurato',
  /** The report's «Il colloquio» page. */
  tileTitle: 'Il colloquio',
  roundEyebrow: (index: number) => `Tornata ${index}`,
  unanswered: 'non risposta',
  noQuestions: 'nessuna domanda',
  skippedAside: 'saltato',
  /** The «Chiedi una modifica» page. */
  revise: 'Rivedi il report',
  skipQuestions: 'Salta le domande',
  revisionAsked: 'Il Consulente ha chiesto',
} as const;

/**
 * The ONE singular/plural rule of «tornata», read by the prompt's header, the tile's aside and the
 * summary. Here and not in `allocationAdviceInterview.ts`: the Allocazione page loads this module
 * (`describeReviewBy`), and that one reaches zod through `questionSet` (2026-11-08, +34 KB gz seen
 * on `/dashboard/allocation` before the move).
 */
export function describeRoundCount(n: number): string {
  return n === 1 ? '1 tornata' : `${n} tornate`;
}

/** The «Il colloquio» page's aside: «2 tornate», «2 tornate · saltato»; null with zero rounds (no page, 2026-11-01). */
export function describeInterviewAside(interview: AllocationAdviceInterview | null | undefined): string | null {
  if (!interview || interview.rounds.length === 0) return null;
  const count = describeRoundCount(interview.rounds.length);
  return interview.skipped ? `${count} · ${INTERVIEW_COPY.skippedAside}` : count;
}

// ─── The run ──────────────────────────────────────────────────────────────────

export const STAGE_COPY: Record<AllocationAdviceStage, { label: string; detail: string }> = {
  context: { label: 'Leggo il portafoglio', detail: 'Strumenti, allocazione, registro, obiettivi, previdenza, famiglia.' },
  // The strategy in three calls (2026-12-08): the reading in prose, the proposal's numbers, then their text.
  diagnosis: { label: 'Leggo la situazione', detail: 'Opus 5.6 mette in fila orizzonti, uscite in arrivo, vincoli e cosa regge del piano di oggi.' },
  strategy: { label: 'Propongo la strategia', detail: 'Opus 5.6 decide i numeri: classi, percentuali, obiettivi.' },
  explanation: { label: 'Scrivo la proposta', detail: 'Opus 5.6 spiega le scelte, sui numeri appena decisi.' },
  // The search in two requests (2026-12-08), a half of the sub-targets each.
  instruments: { label: 'Cerco gli strumenti, prima metà', detail: 'Sonnet 5.6 verifica sul web quotazione, ISIN e costi sulla tua borsa.' },
  instruments2: { label: 'Cerco gli strumenti, seconda metà', detail: 'Gli altri sotto-target, con le loro ricerche.' },
  review: { label: 'Rivedo il tutto', detail: 'Opus 5.6 unisce strategia e strumenti nel report finale.' },
  supervisor: { label: 'Il supervisore rilegge i conti', detail: 'Fable 5.2 controlla cifre e fatti del report sui tuoi dati.' },
  // The reading's second half (2026-12-22): announced from the start, its request sent when the first landed.
  supervisor2: { label: 'Il supervisore rilegge le scelte', detail: "Fable 5.2 controlla che obiettivi, vincoli e rischi siano coperti; se nelle due letture c'è un punto serio lo fa correggere, una volta." },
  // The three rows only some runs have: named for what they are, shown from the moment the run enters them.
  // The correction is two requests (2026-12-08): the points verified on the data, then the report rewritten.
  remedies: { label: 'Verifico i punti del supervisore', detail: 'Opus 5.6 controlla ogni punto sui dati e decide cosa cambia.' },
  correction: { label: 'Riscrivo il report corretto', detail: 'Opus 5.6 riscrive il report con le correzioni decise.' },
  recheck: { label: 'Il supervisore rilegge il report corretto', detail: 'Fable 5.2 dice, punto per punto, se la correzione lo ha risolto.' },
  plan: { label: 'Scrivo il piano operativo', detail: 'Opus 5.6 traduce il report in versamento, mesi, quote e vendite.' },
};

export function describeRunHeadline(stage: AllocationAdviceStage | null): string {
  if (stage === null) return 'Avvio il percorso.';
  return `${STAGE_COPY[stage].label}.`;
}

/**
 * The report's «in corso» view on a path this page did not start (a reload, another tab): still going, or cut
 * on a stage — a request cannot outlive its function, so a stage silent for longer was cut and is offered again
 * from where it stopped (2026-12-08).
 */
export const RUN_RESUME_COPY = {
  going: 'Il percorso è ancora in corso: la pagina rilegge ogni fase appena viene salvata.',
  cutHeadline: 'Il percorso si è fermato.',
  cut: (stage: AllocationAdviceStage | null) =>
    `${stage ? `La fase «${STAGE_COPY[stage].label}»` : 'Una fase'} non è arrivata in fondo. Riprendi da lì: quello che è già scritto resta, e non lo paghi di nuovo.`,
  /** The stage's result is in and no request followed it: the page that ran the path was reloaded or closed. */
  between: (after: AllocationAdviceStage | null) =>
    `${after ? `La fase «${STAGE_COPY[after].label}» è arrivata in fondo` : 'Una fase è arrivata in fondo'}, ma quella dopo non è partita: la pagina che guidava il percorso è stata chiusa o ricaricata. Riprendi da lì: quello che è già scritto resta, e non lo paghi di nuovo.`,
  resume: 'Riprendi da qui',
  /** On the last page of a path that failed before its report. */
  resumeFailed: 'Riprendi dalla fase non riuscita',
  restart: 'Ricomincia il percorso',
} as const;

/** What a stage usually takes, in minutes: a path measured on the 5.6 models on 2026-12-22, each stage rounded to the minute (an invented account, lighter than a real one: doc/guide/consulente.md § The measures). */
export const STAGE_TYPICAL_MINUTES: Record<AllocationAdviceStage, number> = {
  context: 0,
  diagnosis: 1,
  strategy: 1,
  explanation: 1,
  instruments: 1,
  instruments2: 2,
  review: 1,
  supervisor: 3,
  supervisor2: 3,
  remedies: 1,
  correction: 1,
  recheck: 1,
  plan: 1,
};

/** «di solito ~N min»; null when N is 0 (the context: the row prints no duration). */
export function describeStageTypical(stage: AllocationAdviceStage): string | null {
  const minutes = STAGE_TYPICAL_MINUTES[stage];
  if (minutes <= 0) return null;
  return `di solito ~${minutes} min`;
}

// ─── The report ───────────────────────────────────────────────────────────────

/** The report page's verdict: the proposal's summary as the sentence, the headline by status. */
export function buildConsulenteVerdict(document: AllocationAdviceDocument, todayIso?: string): PageVerdictModel {
  const proposal = document.report?.proposal ?? document.strategy?.proposal ?? null;
  if (document.status === 'failed') {
    return {
      headline: 'Il percorso non si è concluso.',
      tone: 'negative',
      sentence: [prose(document.error ?? 'Riprova fra qualche istante.')],
    };
  }
  if (document.status === 'applied' && document.applied) {
    // Near or past the review date the verdict says so and points at «Rifai il percorso», which
    // starts from the plan in force (2026-10-20).
    const due = todayIso ? reviewDueState(document, todayIso) : ({ state: 'none' } as const);
    const invite = describeReviewInvite(due);
    return {
      headline: 'Allocazione applicata.',
      tone: due.state === 'due' ? 'warning' : 'positive',
      sentence: [
        prose(`Scritta il ${formatDate(document.applied.at)}`),
        ...(proposal ? [prose('; da rivedere entro il '), figure(formatDate(new Date(proposal.reviewByIso))), prose('.')] : [prose('.')]),
        ...(invite ? [prose(` ${invite} «Rifai il percorso», nell'ultima pagina, riparte dal piano in vigore e dal suo perché.`)] : []),
      ],
    };
  }
  if (!proposal) {
    return {
      headline: 'Il Consulente ha scritto il report, senza una proposta leggibile.',
      tone: 'warning',
      sentence: [prose("Leggi il testo nelle pagine che seguono; «Applica» non è disponibile perché il blocco strutturato non è valido. Rifai il percorso per ottenerne uno.")],
    };
  }
  // The report says who asked its last rewrite (2026-12-08): the supervisor's one correction of the path.
  const corrected = supervisorOf(document)?.correction?.status === 'ready';
  return {
    headline: 'La proposta è pronta.',
    tone: 'neutral',
    sentence: [
      prose(proposal.summary.trim()),
      prose(' Da rivedere entro il '),
      figure(formatDate(new Date(proposal.reviewByIso))),
      prose('.'),
      ...(corrected ? [prose(' Il supervisore ha chiesto una correzione: questo è il report corretto.')] : []),
    ],
  };
}

export interface ProposalClassRow {
  assetClass: string;
  label: string;
  currentPct: number;
  proposedPct: number;
  /** Set on a fixed cash reserve. */
  fixedAmount?: number;
  deltaPp: number;
  subTargets: { name: string; pct: number; instrument?: string }[];
}

/** Current vs proposed, class by class, the classes of the proposal first and the held ones it drops after. */
export function buildProposalRows(proposal: AllocationAdviceProposal, currentPctByClass: Record<string, number>): ProposalClassRow[] {
  const rows: ProposalClassRow[] = proposal.classes.map((cls) => {
    const currentPct = currentPctByClass[cls.assetClass] ?? 0;
    const proposedPct = cls.fixedAmount !== undefined ? 0 : cls.targetPercentage;
    return {
      assetClass: cls.assetClass,
      label: ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass,
      currentPct,
      proposedPct,
      ...(cls.fixedAmount !== undefined ? { fixedAmount: cls.fixedAmount } : {}),
      deltaPp: cls.fixedAmount !== undefined ? 0 : proposedPct - currentPct,
      subTargets: cls.subTargets.map((sub) => ({ name: sub.name, pct: sub.targetPercentage, ...(sub.instrument ? { instrument: sub.instrument } : {}) })),
    };
  });
  const named = new Set<string>(proposal.classes.map((cls) => cls.assetClass));
  for (const [assetClass, currentPct] of Object.entries(currentPctByClass)) {
    if (named.has(assetClass) || currentPct <= 0) continue;
    rows.push({ assetClass, label: ASSET_CLASS_LABELS[assetClass] ?? assetClass, currentPct, proposedPct: 0, deltaPp: -currentPct, subTargets: [] });
  }
  return rows;
}

/** «Azioni passa dal 47% al 55%; Obbligazioni dal 7% al 15%.» — the two largest moves, or «nessuna classe si muove di più di un punto». */
export function describeProposalReading(rows: ProposalClassRow[]): Narrative {
  const moves = rows.filter((row) => Math.abs(row.deltaPp) >= 1).sort((a, b) => Math.abs(b.deltaPp) - Math.abs(a.deltaPp)).slice(0, 2);
  if (moves.length === 0) return [prose('Nessuna classe si muove di più di un punto rispetto a oggi.')];
  const out: Narrative = [];
  moves.forEach((row, index) => {
    if (index > 0) out.push(prose('; '));
    out.push(prose(`${row.label} passa dal `), figure(`${Math.round(row.currentPct)}%`), prose(' al '), figure(`${Math.round(row.proposedPct)}%`));
  });
  out.push(prose('.'));
  return out;
}

const classLabel = (assetClass: string) => ASSET_CLASS_LABELS[assetClass] ?? assetClass;

/** «ETF 90/60: per 100 € investiti, 90 € in Azioni e 60 € in Obbligazioni.», then the whole, then what Patrimonio does not know. */
export function describeExposure(exposure: ProposalExposure): string[] {
  const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0]);
  const out = exposure.instruments.map(
    (item) => `${item.name}: per 100 € investiti, ${list(Object.entries(item.mix).map(([cls, pct]) => `${formatNumberIt(pct, 0)} € in ${classLabel(cls)}`))}.`
  );
  if (exposure.leverage > 1.0005) out.push(`Nel complesso il portafoglio si muove come se fosse investito al ${formatPercentageIt(exposure.leverage * 100, 1)}.`);
  for (const item of exposure.instruments.filter((row) => row.unrecorded)) {
    out.push(`In Patrimonio ${item.name} è registrato senza composizione: finché non la aggiungi, Allocazione lo conta tutto in ${classLabel(item.assetClass)}.`);
  }
  return out;
}

/** Under «I target»: why they pass 100. */
export function describeAppliedExposure(exposure: ProposalExposure): string {
  return `Sono scritti come esposizione, la misura della pagina Allocazione: sommano ${formatPercentageIt(exposure.leverage * 100, 1)}, perché uno strumento a leva conta in più classi.`;
}

/**
 * Under «I target», one line per leg the click names in Patrimonio (`planAppliedTargets().renames`, 2026-12-07):
 * which part of which instrument takes which sub-category — said BEFORE the click, the page writes an instrument.
 */
export function describeAppliedLegNames(renames: readonly LegRename[]): string[] {
  const lines = renames.map((rename) => {
    const what = rename.legIndex === null ? `«${rename.assetName}»` : `la parte in ${classLabel(rename.assetClass)} di «${rename.assetName}»`;
    return `In Patrimonio ${what} prende la sottocategoria «${rename.subCategory}», la stessa riga dei target.`;
  });
  // Two rows of Patrimonio under one name (the same fund with two brokers) are one sentence.
  return [...new Set(lines)];
}

/**
 * The status line when the click found Patrimonio changed under a leg it was about to name (`planLegNames`):
 * nothing was written, and the page reads the instruments and the targets again.
 */
export const APPLY_PATRIMONIO_CHANGED = 'Niente è stato scritto: Patrimonio è cambiato da quando hai aperto la pagina. La pagina lo ha riletto: controlla le righe sotto «I target» e applica di nuovo.';

/** What «Applica» writes; with a plan, what the same click does to it (2026-11-20). */
export function describeApplySummary(input: { targets: boolean; roles: number; goals: number; plan?: AdvicePlanBuild['action'] | null }): string {
  const parts: string[] = [];
  if (input.targets) parts.push('i target in Impostazioni → Allocazione');
  if (input.roles > 0) parts.push(`${input.roles} ${input.roles === 1 ? 'ruolo' : 'ruoli'} degli asset`);
  if (input.goals > 0) parts.push(`${input.goals} ${input.goals === 1 ? 'obiettivo' : 'obiettivi'}`);
  if (parts.length === 0) return 'Niente selezionato: scegli almeno una voce.';
  if (input.plan) return `Scrive ${parts.join(', ')} ${PLAN_CLAUSE[input.plan]}.`;
  return `Scrive ${parts.join(', ')}. Puoi sempre cambiarli a mano dopo.`;
}

const PLAN_CLAUSE = { create: 'e crea il piano di accumulo', replace: 'e sostituisce la bozza del piano', revise: 'e rivede il piano di accumulo' } as const;

export { ADVICE_SOURCE_GONE };

/** With its preposition: «ad attivare», the euphonic d before a vowel. */
const FAILED_STEP: Record<AdvicePlanStep, string> = {
  setting: 'a salvare il conto per gli investimenti',
  instruments: 'a creare gli strumenti',
  plan: 'a scrivere il piano',
  activate: 'ad attivare il piano',
};

/** After a failed click: what it wrote, the step, the reason, and the button that starts again from there. */
export function describeAdvicePlanFailure(
  error: { step: AdvicePlanStep; done: readonly AdvicePlanStep[]; message: string },
  wroteSettings: boolean
): string {
  const before = `${wroteSettings ? 'Ho scritto target, ruoli e obiettivi. ' : ''}${error.done.includes('instruments') ? 'Ho creato gli strumenti. ' : ''}`;
  // The account gone: its sentence already names the button.
  if (error.message === ADVICE_SOURCE_GONE) return `${before}${error.message}`;
  const reason = error.message.trim().replace(/\.$/, '');
  return `${before}Non sono riuscito ${FAILED_STEP[error.step]}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}. Premi «Crea il piano di accumulo»: riparte da lì.`;
}

// The review date of an applied plan lives in its own module (2026-12-08): Allocazione and the plan's path
// read only that of the Consulente, and loading it from here carried every sentence of this file — and the
// supervisor's page behind them — onto their routes (doc/guide/velocita.md § Registro).
export { describeReviewBy, describeReviewInvite, REVIEW_INVITE_LABEL, REVIEW_SOON_DAYS, reviewDueState, type ReviewDue } from '@/lib/utils/adviceReviewDate';

/** The plan of accumulation on «Applica» (2026-11-20): its tick, its states, the outcome of the click. */
export const ADVICE_PLAN_TICK_COPY = {
  // A new BTP€i (owner, 2026-11-20): Borsa Italiana's quote is a real price, the coefficient makes it euro.
  coefficientLabel: (name: string) => `Coefficiente di indicizzazione di ${name}`,
  coefficientPlaceholder: 'es. 1,2345',
  coefficientHint: 'Il coefficiente di oggi, dal sito del MEF o dal tuo broker.',
  labelCreate: 'Il piano di accumulo',
  labelReplace: 'Il piano di accumulo, al posto della bozza che hai in Accumulo',
  labelRevise: 'Rivede il piano di accumulo attivo',
  loading: 'Preparo il piano…',
  plansFailed: 'Non ho letto i piani di accumulo: ricarica la pagina per creare il piano da qui.',
  noAccount: 'Per creare il piano serve un conto da cui comprare: aggiungine uno in Patrimonio.',
  targetsUnticked: 'Il piano va verso i nuovi target: applicali insieme.',
  sourceQuestion: 'Da quale conto?',
  sourcePlaceholder: 'Scegli il conto',
  sourceRemembered: 'Lo ricordo come Conto per gli investimenti.',
  instrumentsLabel: 'Strumenti da creare',
  notesEyebrow: "Corretto dall'app",
  createAction: 'Crea il piano di accumulo',
  creating: 'Creo il piano…',
  done: { create: 'Piano creato.', replace: 'Bozza sostituita e piano attivato.', revise: 'Piano rivisto.' },
} as const;

// ─── The operating plan (2026-11-19, doc/guide/consulente-piano.md) ───────────

export const OPERATING_PLAN_PAGE_COPY = {
  buy: 'Compra',
  hold: 'Smetti di comprare',
  sell: 'Vendi',
  departures: 'Dove si discosta dal report',
  corrections: "Corretto dall'app",
  footnote: "Le rate esatte le calcola l'app quando crei il piano: dipendono dai prezzi di quel giorno.",
  allShares: 'tutte le quote',
  // The swap (owner, 2026-11-20): the sale's proceeds buy one instrument in its month.
  swapBuys: (name: string) => `con il ricavato compra ${name}`,
  bySwap: 'con lo scambio',
  taxUnknown: { rate: "tasse non stimabili: manca l'aliquota", 'cost-basis': 'tasse non stimabili: manca il costo fiscale' },
  rowAbsent: "Il piano operativo non c'è ancora.",
  rowRunning: 'Scrivo il piano operativo…',
  action: 'Scrivi il piano operativo',
} as const;

/** «12 mesi · 500,00 € al mese»: the aside of the page «Il piano operativo». */
export function describePlanAside(plan: { months: number; monthlyInflowEur: number }): string {
  return `${plan.months} ${plan.months === 1 ? 'mese' : 'mesi'} · ${formatCurrency(plan.monthlyInflowEur)} al mese`;
}

/** «Tasse stimate delle vendite: €X», plus «, senza N vendite non stimabili»; null when no sale is estimable. */
export function describePlanTaxTotal(sales: ReadonlyArray<{ estimatedTaxEur?: number | null }>): string | null {
  const estimable = sales.filter((sale) => typeof sale.estimatedTaxEur === 'number');
  if (estimable.length === 0) return null;
  const total = estimable.reduce((sum, sale) => sum + (sale.estimatedTaxEur as number), 0);
  const unknown = sales.length - estimable.length;
  const without = unknown === 0 ? '' : unknown === 1 ? ', senza 1 vendita non stimabile' : `, senza ${unknown} vendite non stimabili`;
  return `Tasse stimate delle vendite: ${formatCurrency(Math.round(total * 100) / 100)}${without}`;
}
