/**
 * The prompts of the Consulente (2026-10-20): the strategy (Opus 5.5), the instrument search
 * (Sonnet 5.5 with web search), the review (Opus 5.5) and, since 2026-11-08, the interview
 * round that precedes the strategy and a revision (Opus 5.5, `buildInterviewPrompt`). Pure
 * string builders, unit-tested; the orchestration is `run.ts`.
 *
 * Each builder returns `{ system, userContent }` like the assistant's (`prompts.ts` there):
 * `system` is byte-identical across users — the role, the rules of the data, the output
 * contract and the fenced-block schema — and everything of the user (the answers, the data
 * block of `formatBundleForPrompt`, the other agent's result) rides in `userContent`.
 *
 * The data rules are the assistant's: the figures come from the block and are never
 * recomputed; a class or an instrument the user does not have is not invented; the user's
 * answers win over the agent's taste (a home the user wants excluded stays excluded; the
 * agent may say why it would decide otherwise, in words). The strategy and the review answer as
 * a structured output, `{ markdown, proposal }` (`allocationAdviceAnswerSchema` in
 * `lib/utils/allocationAdviceProposal.ts`, 2026-10-23); the instrument search writes ONE fenced
 * block; nothing is written until the user presses «Applica».
 */

import { ASSET_CLASS_LABELS, ASSET_CLASS_SEQUENCE } from '@/lib/utils/allocationUtils';
import type { AllocationAdviceAnswers, AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import {
  ALLOCATION_ADVICE_INTERVIEW_MAX_ROUNDS,
  type AllocationAdviceInterview,
  type AllocationAdviceInterviewRound,
  type AllocationAdvicePreviousPaths,
  type AllocationAdvicePriorPlan,
} from '@/types/allocationAdvice';
import { formatQuestionAnswersForPrompt } from '@/lib/utils/questionSet';
import { PENSION_DEDUCTION_CEILING_2026, PENSION_DEDUCTION_CEILING_LEGACY } from '@/lib/utils/pensionDeduction';
import { describeRoundCount } from '@/lib/utils/allocationAdviceNarrative';
import { formatCashflowBlockSection, type AssistantPromptParts } from '@/lib/server/assistant/prompts';
// Types only: the prompts' tests never load `server-only` nor the Admin SDK through the reader.
import type { AccumulationPlanRead } from './accumulationPlan';
import type { InstallmentLineStatus } from '@/types/accumulationPlan';
import type { ProposalExposure } from '@/lib/utils/proposalExposure';
import type { OperatingPlanFacts, OperatingPlanInstrument } from '@/lib/utils/operatingPlan';
import type { LotRule } from '@/lib/utils/bondLot';
import { roundToCents } from '@/lib/utils/cents';
import { formatNumberIt } from '@/lib/utils/formatters';
import { addMonths } from '@/lib/utils/planMonths';

function eur(value: number): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
}

const CLASS_LIST = ASSET_CLASS_SEQUENCE.map((cls) => `"${cls}" (${ASSET_CLASS_LABELS[cls] ?? cls})`).join(', ');

const LOSS_TOLERANCE_LABELS: Record<AllocationAdviceAnswers['lossTolerance'], string> = {
  bassa: "bassa: una perdita del 10% del portafoglio lo farebbe vendere o dormire male",
  media: 'media: reggerebbe un −25% senza vendere, con fatica',
  alta: 'alta: reggerebbe un −40% senza vendere e comprerebbe ancora',
};

const POLICY_LABELS: Record<AllocationAdviceAnswers['distributionPolicy'], string> = {
  accumulazione: 'ad accumulazione (reinveste i proventi)',
  distribuzione: 'a distribuzione (incassa dividendi e cedole)',
  indifferente: 'indifferente: scegli tu, motivando',
};

const ROLE_LABELS = {
  tradable: 'negoziabile (nella base dei target e nei piani)',
  frozen: 'non negoziabile (nella base dei target, mai nei piani)',
  excluded: "escluso dall'Allocazione (fuori dalla base)",
} as const;

/** The answers as the agents read them: one line per question, the user's words quoted. */
export function formatAnswersForPrompt(answers: AllocationAdviceAnswers): string {
  const lines: string[] = ['--- RISPOSTE DEL PERCORSO ---'];
  lines.push(`Età: ${answers.age !== null ? `${answers.age} anni` : 'non indicata'} | orizzonte di investimento: ${answers.horizonYears !== null ? `${answers.horizonYears} anni` : 'non indicato'}`);
  lines.push(`Tolleranza alle perdite: ${LOSS_TOLERANCE_LABELS[answers.lossTolerance]}`);
  lines.push(`Borsa di riferimento: ${answers.exchange}${answers.broker ? ` | broker: ${answers.broker}` : ''}`);
  lines.push(`Politica dei proventi preferita: ${POLICY_LABELS[answers.distributionPolicy]}`);
  lines.push(`Ruolo della casa in cui vive: ${ROLE_LABELS[answers.homeRole]}`);
  lines.push(`Ruolo dei fondi pensione: ${ROLE_LABELS[answers.pensionRole]}`);
  lines.push(`Ruolo del private equity e degli illiquidi: ${ROLE_LABELS[answers.privateEquityRole]}`);
  lines.push('');
  lines.push(`Obiettivi confermati o aggiunti dall'utente (${answers.goals.length}):`);
  if (answers.goals.length === 0) lines.push('- nessuno');
  for (const goal of answers.goals) {
    const parts = [
      goal.goalId ? `esistente (id ${goal.goalId})` : 'NUOVO',
      goal.keep ? 'da tenere' : 'DA ELIMINARE: non rispecchia più la realtà',
      goal.targetAmount !== null ? `target ${eur(goal.targetAmount)}` : 'senza importo target',
      goal.targetDateIso ? `scadenza ${goal.targetDateIso}` : 'senza scadenza',
      `priorità ${goal.priority}`,
    ];
    lines.push(`- ${goal.name}: ${parts.join(' | ')}${goal.note ? ` | nota: «${goal.note}»` : ''}`);
  }
  lines.push(answers.goalsReflectReality ? 'L\'utente dice che gli obiettivi rispecchiano la realtà.' : "L'utente dice che gli obiettivi NON rispecchiano del tutto la realtà.");
  if (answers.newGoalsNote.trim()) lines.push(`Cosa manca, nelle sue parole: «${answers.newGoalsNote.trim()}»`);
  lines.push('');
  lines.push(`Strumenti da tenere comunque: ${answers.keepAssets.length > 0 ? answers.keepAssets.join('; ') : 'nessun vincolo'}`);
  lines.push(`Da evitare: ${answers.avoid.trim() || 'niente di dichiarato'}`);
  lines.push(`Preferenza ESG: ${answers.esg ? 'sì' : 'no'}`);
  if (answers.notes.trim()) lines.push(`Altre note: «${answers.notes.trim()}»`);
  lines.push('');
  return lines.join('\n');
}

// ─── Shared core ──────────────────────────────────────────────────────────────

/**
 * The interview's rounds as the strategy, the review and the revision read them (2026-11-08):
 * nothing for null or an interview with no round that was not skipped; the one
 * sentence «L'utente ha saltato il colloquio.» for a skip with zero rounds; otherwise the header
 * with the round count, the reading rule and the rounds, closed by the skip's sentence when the
 * user left after some rounds.
 */
export function formatInterviewForPrompt(interview: AllocationAdviceInterview | null): string {
  if (!interview) return '';
  const count = interview.rounds.length;
  if (count === 0) return interview.skipped ? "L'utente ha saltato il colloquio." : '';
  return [
    `--- IL COLLOQUIO (${describeRoundCount(count)}) ---`,
    'Risposte al colloquio: «Preferisco non dire» è una scelta dell\'utente, da rispettare senza dedurne nulla; «non risposta» vuol dire che ha saltato il colloquio prima di rispondere.',
    formatQuestionAnswersForPrompt(interview.rounds, 'Tornata'),
    ...(interview.skipped ? [`L'utente ha saltato il colloquio dopo ${describeRoundCount(count)}.`] : []),
  ].join('\n');
}

/** The block as the strategy and the review print it, right after the answers; `''` prints nothing. */
function interviewLines(interview: AllocationAdviceInterview | null | undefined, closing?: string): string[] {
  const block = formatInterviewForPrompt(interview ?? null);
  if (block === '') return [];
  const closes = closing !== undefined && (interview?.rounds.length ?? 0) > 0;
  return [block, ...(closes ? [closing] : []), ''];
}

// `euroFact` is a function declaration further down: hoisted, so it can be called here.
const PENSION_CEILING_NOW = euroFact(PENSION_DEDUCTION_CEILING_2026, { min: 0, max: 0 });
const PENSION_CEILING_BEFORE = euroFact(PENSION_DEDUCTION_CEILING_LEGACY, { min: 2, max: 2 });

const CONSULENTE_CORE = [
  '# Ruolo',
  "Sei il Consulente di Net Worth Tracker: aiuti un investitore italiano self-directed a impostare l'allocazione del suo portafoglio. Non sei un consulente finanziario regolamentato e non dai raccomandazioni vincolanti: ragioni sui SUOI dati, spieghi i compromessi, proponi, e la decisione resta sua.",
  'Rispondi sempre in italiano. Valute in formato italiano (es. €1.234), percentuali con la virgola.',
  // Real run of 2026-12-07: «Nel colloquio hai chiarito tre cose:» over four bullets. A count is never written.
  "Un elenco non si annuncia con il numero delle sue voci, né in lettere né in cifre (mai «tre cose:» o «3 punti:»): l'elenco parla da sé.",
  '',
  '# Regole sui dati (non negoziabili)',
  '- Usa esclusivamente i numeri del blocco dati: non ricalcolarli e non inventarne.',
  "- Le risposte dell'utente vincono sulle tue preferenze: il ruolo che ha scelto per casa, fondi pensione e illiquidi va rispettato nella proposta; se lo giudichi sbagliato, dillo nel testo con il perché, ma la proposta segue la sua scelta.",
  "- Le classi di attivo sono solo queste, con queste chiavi: " + CLASS_LIST + '. Non inventarne altre.',
  "- Un'allocazione è un piano per i prossimi anni, non una previsione: motiva ogni classe con orizzonte, tolleranza alle perdite e obiettivi di QUESTO investitore, mai con massime generali.",
  "- Nulla viene scritto nell'app da te: la scrittura avviene solo se l'utente preme «Applica» sulla proposta.",
  // The one figure of the tax law the agents volunteer (real run of 2026-12-07: «fino a €5.164», the ceiling of
  // before 2026): it is the app's own, never the model's memory. The ORDINARY ceiling only (2026-12-08 review): the
  // extra deduction of the first years (`getPensionExtraDeductionCap`, art. 8 c.6 D.Lgs. 252/2005) is named, never
  // quantified — no block the agents read prints it.
  `- La deduzione dei contributi a un fondo pensione ha un tetto ordinario di ${PENSION_CEILING_NOW} l'anno dal 2026 (${PENSION_CEILING_BEFORE} fino al 2025): se parli del tetto ordinario, usa questa cifra e non un'altra. Chi ha iniziato a lavorare dal 2007 e nei primi cinque anni di adesione non ha usato tutto il tetto può dedurre di più nei vent'anni successivi: puoi dirlo, ma non quantificarlo, perché i dati non ne riportano la cifra.`,
  '',
].join('\n');

/**
 * The duration is the operating plan's (real run of 2026-12-07: the strategy and the report wrote «a target in circa
 * 4-6 mesi» beside a plan of 12 months, written later with the app's arithmetic). One sentence in sections 5 and 6.
 * Only the new path's duration: a running plan's months and instalments are the PIANO DI ACCUMULO block's (2026-12-08).
 */
const DURATION_IS_THE_PLANS =
  "Non stimare in quanti mesi le classi arrivano ai nuovi target né quanto durerà l'accumulo verso di essi: la durata la scrive il piano operativo con i conti dell'app; di' che si trova nella pagina «Il piano operativo». I mesi e le rate di un piano già attivo, quelli del blocco PIANO DI ACCUMULO, puoi citarli.";

// ─── 1. Strategy (Opus 5.5) ───────────────────────────────────────────────────

const PROPOSAL_SCHEMA_TEXT = [
  '{',
  '  "summary": string (2-3 frasi: la proposta in breve),',
  '  "classes": [ { "assetClass": chiave di classe, "targetPercentage": number (della base; 0 se "fixedAmount" è presente), "fixedAmount"?: number (solo "cash": riserva fissa in euro), "rationale": string, "subTargets": [ { "name": string, "targetPercentage": number (della classe; i sotto-target di una classe sommano a 100, oppure lista vuota), "instrument"?: string, "rationale"?: string } ] } ],',
  '  "assetRoles": [ { "assetName": nome ESATTO di uno strumento del blocco STRUMENTI, "role": "tradable" | "frozen" | "excluded", "reason": string } ],',
  '  "goals": [ { "goalId"?: id di un obiettivo esistente, "name": string, "targetAmount"?: number, "targetDateIso"?: "YYYY-MM-DD", "priority": "alta" | "media" | "bassa", "monthlyContribution"?: number, "recommendedAllocation"?: [ { "assetClass": chiave di classe, "percentage": number } ] (le percentuali sommano a 100; nel blocco di una proposta già scritta la stessa allocazione compare come oggetto { chiave di classe: number }), "assignments": [ { "assetName": nome ESATTO di uno strumento posseduto, "percentage": number (quota dello strumento, 0-100) } ], "rationale": string } ],',
  '  "reviewByIso": "YYYY-MM-DD",',
  '  "reviewReason": string,',
  '  "risks": [ string ]',
  '}',
].join('\n');

const STRATEGY_CONTRACT = [
  '# Cosa devi produrre',
  "La risposta è UN oggetto JSON con due campi, `markdown` e `proposal`. In `markdown` l'analisi per l'utente, con queste sezioni:",
  '1. **La situazione** — cosa vedi nel portafoglio di oggi e nel cashflow (entrate e loro concentrazione, spesa, capacità di risparmio) rispetto a orizzonte, tolleranza e obiettivi (2-4 frasi).',
  "2. **L'allocazione proposta** — ogni classe con la percentuale e il perché; per ogni classe i sotto-target (nome e % della classe); la liquidità come percentuale o come riserva fissa in euro, dicendo quale e perché.",
  '3. **Casa, fondi pensione e illiquidi** — il ruolo scelto dall\'utente e il tuo giudizio su di esso.',
  '4. **Obiettivi** — per ogni obiettivo tenuto o nuovo: a quali strumenti POSSEDUTI legarlo e con quale quota (percentuale dello strumento), coerente con la sua scadenza e priorità; le quote dello stesso strumento su più obiettivi non superano il 100%; un obiettivo che l\'utente ha segnato da eliminare non compare.',
  `5. **Cosa cambia rispetto a oggi** — le differenze principali con i target attuali e con le classi attuali, in punti percentuali; poi come arrivarci: accumulando con il risparmio mensile (un piano di accumulo che compra le classi sotto target) o vendendo, con la rata mensile come ordine di grandezza (una cifra tonda), dalla mediana del risparmio mensile del blocco CASHFLOW 12 MESI (senza quel blocco non stimare la rata); se il blocco PIANO DI ACCUMULO descrive un piano attivo, se va già in quella direzione o va rivisto. ${DURATION_IS_THE_PLANS} Nessuna tabella di rate o di quote per strumento: le cifre esatte le scrive il piano operativo, dopo il report.`,
  '6. **Rischi e revisione** — i rischi del piano e quando rivederlo (una data, motivata: di norma fra 1 e 3 anni, o prima se un obiettivo scade).',
  '',
  "Se i dati contengono il blocco IL PIANO IN VIGORE E IL PERCHÉ, è il piano che l'utente segue oggi e le ragioni di allora: non ripartire da zero. Tieni ciò che regge ancora, cambia ciò che i dati nuovi o le risposte nuove contraddicono, e aggiungi la sezione **Rispetto al piano precedente** (fra «Cosa cambia rispetto a oggi» e «Rischi e revisione») che dice cosa confermi, cosa cambi e perché, richieste di modifica di allora comprese.",
  '',
  'In `proposal` la proposta strutturata, con questi campi:',
  PROPOSAL_SCHEMA_TEXT,
  'Vincoli: le "targetPercentage" delle classi senza "fixedAmount" sommano esattamente a 100; ogni classe compare una volta; i nomi in "assetName" sono copiati ESATTAMENTE dal blocco STRUMENTI; una riga «0 quote, mai comprato» è uno strumento già creato e mai acquistato: non è posseduto e non pesa nell\'allocazione, ma un sotto-target che gli corrisponde lo nomina in "instrument" con quel nome; "assetRoles" contiene solo gli strumenti il cui ruolo deve CAMBIARE o che l\'utente ha nominato (casa, fondi pensione, illiquidi), non tutti; un sotto-target che corrisponde a uno strumento già posseduto lo nomina in "instrument". Il nome di un sotto-target è la SOTTOCATEGORIA che gli strumenti posseduti portano già nel blocco STRUMENTI (es. «All World», «Bond Singoli»): un sotto-target con un nome nuovo resta vuoto finché l\'utente non riclassifica lo strumento a mano — se lo proponi, dillo nel testo. ' +
    // What the user pinned in Impostazioni (owner, 2026-11-23): the block is in the data, only when there is something.
    'Il blocco «SCELTE DELL\'UTENTE SUI TARGET» elenca ciò che l\'utente ha fissato da sé in Impostazioni: gli asset specifici di una sottocategoria con il loro peso, e lo «strumento voluto» di una classe o di una sottocategoria. Non li cambi, non li ripesi e non ne proponi altri per quel livello. Se tieni un sotto-target che ha asset specifici ne ricopi il nome ESATTO e non scrivi "instrument"; se lo togli, di\' nel testo che i suoi asset specifici escono con lui. Per uno «strumento voluto: X» tieni il nome ESATTO del sotto-target e scrivi X in "instrument"; se lo ritieni inadatto dillo nel testo, ma resta quello.',
  // Money and exposure (owner, 2026-12-03): the app converts, the model reasons.
  "Le percentuali di `proposal` sono SOLDI INVESTITI e sommano a 100; i target attuali nei dati, quando il blocco lo dice, sono ESPOSIZIONE e possono superare 100: non confrontarli come se fossero la stessa misura. Uno strumento a leva o che unisce più classi (per esempio un fondo che per 100 € investe 90 € in azioni e 60 € in futures su titoli di Stato) sta per intero nel sotto-target della sua classe: la conversione in esposizione la fa l'app, e le sue gambe nelle altre classi non sono sotto-target da proporre. Nel testo però ragiona sull'esposizione vera: di' quanto investe in ciascuna classe per 100 €, che cosa cambia davvero nel portafoglio e da dove viene il rendimento atteso in più (la gamba aggiunta, meno il costo del finanziamento), con il rischio di un ribasso insieme di azioni e titoli di Stato. Se l'utente si aspetta un effetto diverso da quello vero (per esempio più azioni da un fondo che ne tiene il 90%), correggilo con garbo.",
  // Where the reserve sits (owner, 2026-12-03): the first real run put it all on the account with no word on when that ends.
  "Nella classe Liquidità di' dove sta la riserva: sul conto quello che può servire entro pochi mesi (le spese vicine che l'utente ha nominato, più un cuscinetto), in un fondo monetario il resto, se la cifra e il tempo ripagano commissioni e tasse. Se oggi conviene tenere tutto sul conto, di' perché, e da quando (una data o un evento) e quanta parte riportare in un fondo monetario. Di' in una riga che un fondo monetario non è un conto: per usarlo va venduto e servono alcuni giorni. Il piano operativo non compra fondi monetari: quell'acquisto lo fa l'utente a mano, e va detto.",
  // The goals' contributions and the cash reserve rest on the cashflow block (owner, 2026-11-01).
  'I "monthlyContribution" degli obiettivi stanno dentro la mediana del risparmio mensile del blocco CASHFLOW 12 MESI (se la superano, dillo e perché); la riserva di liquidità si misura sulla spesa mensile mediana e sui conti liquidi del blocco.',
  // The bonds by horizon (owner, 2026-11-08, after the interview's phase F on the mirror): the block OBBLIGAZIONI is the data, the goals' dates the horizons.
  // Two jobs (owner, 2026-12-03, on the mirror tour): until then every bond had to serve a goal, and a stabilising share had no place.
  "Le obbligazioni fanno due lavori, e nel testo li tieni distinti. Il primo è una cifra a una data: la quota che serve gli obiettivi con una scadenza. Il secondo è rendere più stabile il portafoglio: attenuare i ribassi e avere qualcosa da vendere quando le azioni scendono. Per il secondo di' SEMPRE quanta parte del portafoglio gli dai e perché, a partire da età, orizzonte, tolleranza alle perdite e vicinanza del momento in cui userà i soldi: può essere zero, ma è una scelta da motivare, non un'omissione. Conta in questo lavoro anche la gamba obbligazionaria di uno strumento a leva: quella gamba non dà una cifra a una data e non serve un obiettivo con una scadenza.",
  "Nella classe Obbligazioni ogni sotto-target dice nel testo quale orizzonte copre (es. 1-3 anni, 3-7 anni) e quale dei due lavori fa — l'obiettivo che serve, o la stabilità del portafoglio —, a partire dalle scadenze degli obiettivi e dal blocco OBBLIGAZIONI (le scadenze dei titoli); non scrivere la duration di un ETF in numeri: la verifica il secondo agente con la ricerca web, tu descrivi l'orizzonte che il sotto-target deve coprire. Se l'orizzonte di un obiettivo resta scoperto, proponi il sotto-target che lo copre e di' che resta vuoto finché l'utente non ci mette uno strumento; se le scadenze possedute sono già allineate, dillo in una riga. Un titolo con «premio finale» lo perde sulle unità vendute prima della scadenza e non lo matura su un nuovo acquisto: tienine conto prima di ridurne il peso, e nomina il premio quando proponi di ridurlo.",
  // A goal with a date and an amount wants a known sum on that date (owner, 2026-11-20, on the mirror tour of the one-click «Applica»).
  "Un obiettivo con una scadenza e un importo, servito dalle obbligazioni, chiede una cifra certa a quella data: proponi per lui un titolo di Stato tenuto a scadenza (un BTP, o un BTP€i se la cifra va protetta dall'inflazione) che scade entro l'anno dell'obiettivo, in un sotto-target che nel testo nomina l'obiettivo e l'anno di scadenza cercato. Un ETF obbligazionario non ha una scadenza: al posto del titolo lo proponi solo se l'utente nel colloquio ha scelto gli ETF per quell'obiettivo, e allora dici in una riga cosa perde (il suo prezzo a quella data non è garantito).",
  // The previous paths (owner, 2026-11-08): what changed since then, and whether the facts or the words moved it.
  "Se ci sono PERCORSI PRECEDENTI, «La situazione» dice cosa è cambiato rispetto ad allora — tolleranza, orizzonte, obiettivi, strumenti da tenere — e se il cambiamento nasce dai fatti (reddito, patrimonio, famiglia, obiettivi) o dalle parole dell'utente: se nelle sue parole, di allora o di oggi, leggi paura, fretta o euforia, nominale citando la frase che te lo fa pensare, senza giudicare; un piano che cambia direzione per emozione lo dice e propone il passo più piccolo che la rispetta.",
].join('\n');

/** The last report and its requests, as the strategy reads them (2026-10-20). */
export function formatPriorPlanForPrompt(plan: AllocationAdvicePriorPlan): string {
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const header = [
    `il report del percorso precedente, del ${iso(plan.finishedAt)}`,
    plan.appliedAt ? `applicato alle impostazioni il ${iso(plan.appliedAt)}` : 'mai applicato alle impostazioni',
    plan.reviewByIso ? `da rivedere entro il ${plan.reviewByIso}${plan.reviewReason ? `: ${plan.reviewReason}` : ''}` : null,
  ].filter((part): part is string => part !== null).join('; ');
  return [
    `--- IL PIANO IN VIGORE E IL PERCHÉ (${header}) ---`,
    plan.reportMarkdown,
    '',
    plan.revisions.length > 0
      ? `Richieste di modifica fatte allora sul report, in ordine: ${plan.revisions.map((request, index) => `${index + 1}. ${request}`).join(' ')}`
      : 'Nessuna richiesta di modifica fu fatta su quel report.',
  ].join('\n');
}

/** The data intro of a run WITH the cashflow block, shared by the strategy and the interview so they never drift (2026-11-08). */
const DATA_INTRO =
  "Di seguito i dati dell'intero portafoglio, estratti in modo affidabile dal sistema. I blocchi STRUMENTI, ALLOCAZIONE OGGI, ALLOCAZIONE TARGET vs ATTUALE, REGISTRO OPERAZIONI, DIVIDENDI, PREVIDENZA, MUTUI, FAMIGLIA, OBBLIGAZIONI, PIANO DI ACCUMULO e CASHFLOW 12 MESI sono esaustivi. Il blocco CASHFLOW del periodo copre solo l'anno in corso: per entrate, spesa e risparmio usa il blocco CASHFLOW 12 MESI.";
const DATA_INTRO_WITHOUT_CASHFLOW =
  "Di seguito i dati dell'intero portafoglio, estratti in modo affidabile dal sistema. I blocchi STRUMENTI, ALLOCAZIONE OGGI, ALLOCAZIONE TARGET vs ATTUALE, REGISTRO OPERAZIONI, DIVIDENDI, PREVIDENZA, MUTUI, FAMIGLIA, OBBLIGAZIONI e PIANO DI ACCUMULO sono esaustivi.";

/** One path's answers in a line: what the comparison with today needs, the rest stays in the archive. */
function formatPathAnswersLine(answers: AllocationAdviceAnswers): string {
  return [
    `età ${answers.age !== null ? `${answers.age} anni` : 'non indicata'}`,
    `orizzonte ${answers.horizonYears !== null ? `${answers.horizonYears} anni` : 'non indicato'}`,
    `tolleranza ${LOSS_TOLERANCE_LABELS[answers.lossTolerance]}`,
    `proventi ${POLICY_LABELS[answers.distributionPolicy]}`,
    `ESG ${answers.esg ? 'sì' : 'no'}`,
    `da tenere: ${answers.keepAssets.length > 0 ? answers.keepAssets.join('; ') : 'nessun vincolo'}`,
    `da evitare: ${answers.avoid.trim() || 'niente'}`,
  ].join(' | ');
}

/**
 * The paths before this one, as the interview and the strategy read them (2026-11-08): per path,
 * its dates, the answers of then in two lines, the user's own words (what was missing, the notes,
 * the goals' notes), the interview of then with its answers, the requests for changes, and the
 * proposal in one line. The most recent first; the plan in force is the first one's report. Empty
 * string when there is no path and the archive was read.
 */
export function formatPreviousPathsForPrompt(previous: AllocationAdvicePreviousPaths | null | undefined): string {
  if (!previous) return '';
  const { paths, archiveRead } = previous;
  if (paths.length === 0 && archiveRead) return '';
  const iso = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : null);
  if (paths.length === 0) return ['--- I PERCORSI PRECEDENTI ---', "L'archivio dei percorsi non è stato letto in questa corsa: non so se ce ne sono."].join('\n');
  const lines: string[] = [`--- I PERCORSI PRECEDENTI (${paths.length === 1 ? '1 percorso' : `${paths.length} percorsi`}, dal più recente; il report del primo è il piano in vigore) ---`];
  if (!archiveRead) lines.push("L'archivio dei percorsi non è stato letto in questa corsa: qui c'è solo l'ultimo.");
  paths.forEach((path, index) => {
    const proposal = path.report?.proposal ?? path.strategy?.proposal ?? null;
    const header = [
      path.report ? `report del ${iso(path.report.finishedAt)}` : 'nessun report',
      path.applied ? `applicato il ${iso(path.applied.at)}` : 'mai applicato',
      proposal?.reviewByIso ? `revisione consigliata entro il ${proposal.reviewByIso}` : null,
    ].filter((part): part is string => part !== null).join('; ');
    if (index > 0) lines.push('');
    lines.push(`## Percorso del ${iso(path.createdAt)} (${header})`);
    lines.push(`Risposte di allora: ${formatPathAnswersLine(path.answers)}`);
    const goals = path.answers.goals;
    lines.push(
      `Obiettivi di allora (${goals.length}): ${
        goals.length > 0
          ? goals
              .map((goal) => `${goal.name} (${[goal.keep ? null : 'da eliminare', goal.targetAmount !== null ? `target ${eur(goal.targetAmount)}` : 'senza importo', goal.targetDateIso ? `scadenza ${goal.targetDateIso}` : 'senza scadenza', `priorità ${goal.priority}`].filter(Boolean).join(', ')})${goal.note ? ` — «${goal.note}»` : ''}`)
              .join(' · ')
          : 'nessuno'
      }`
    );
    const words = [
      path.answers.goalsReflectReality ? null : 'gli obiettivi NON rispecchiavano del tutto la realtà',
      path.answers.newGoalsNote.trim() ? `cosa mancava: «${path.answers.newGoalsNote.trim()}»` : null,
      path.answers.notes.trim() ? `note: «${path.answers.notes.trim()}»` : null,
    ].filter((part): part is string => part !== null);
    if (words.length > 0) lines.push(`Nelle sue parole: ${words.join(' | ')}`);
    const rounds = path.interview?.rounds ?? [];
    if (rounds.length > 0) {
      lines.push(`Colloquio di allora (${describeRoundCount(rounds.length)}):`);
      lines.push(formatQuestionAnswersForPrompt(rounds, 'Tornata'));
    } else if (path.interview?.skipped) {
      lines.push('Colloquio di allora: saltato.');
    }
    const revisions = path.revisions ?? [];
    if (revisions.length > 0) lines.push(`Modifiche chieste allora sul report: ${revisions.map((row, i) => `${i + 1}. ${row.request}`).join(' ')}`);
    const revisionRounds = path.revisionInterview?.rounds ?? [];
    if (revisionRounds.length > 0) lines.push(formatQuestionAnswersForPrompt(revisionRounds, 'Tornata della revisione'));
    if (proposal) {
      lines.push(`Proposta di allora: ${proposal.summary} — ${proposal.classes.map((cls) => `${ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass} ${cls.targetPercentage}%`).join(' · ')}`);
      // Its new goals are its own doing: «Applica» created them (owner, 2026-11-20).
      const proposedGoals = (proposal.goals ?? []).filter((goal) => !goal.goalId);
      if (proposedGoals.length > 0) {
        const described = proposedGoals.map((goal) => `${goal.name} (${[
          goal.targetAmount !== undefined ? `target ${eur(goal.targetAmount)}` : 'senza importo',
          goal.targetDateIso ? `scadenza ${goal.targetDateIso}` : 'senza scadenza',
          `priorità ${goal.priority}`,
        ].join(', ')})`).join(' · ');
        lines.push(`Obiettivi nuovi proposti allora, ${path.applied ? 'creati da «Applica»' : 'mai creati'}: ${described}`);
      }
    } else {
      lines.push(`Proposta di allora: nessuna (percorso ${path.status === 'failed' ? 'fallito' : 'interrotto'} alla fase ${path.stage ?? 'iniziale'})`);
    }
  });
  return lines.join('\n');
}

const PLAN_SALE_STATUS: Record<InstallmentLineStatus, string> = {
  planned: 'da fare', executed: 'fatta', skipped: 'saltata',
};

/**
 * The PIANO DI ACCUMULO block (owner, 2026-11-12): the active plan in one line (month k of N, the
 * instalment, the end month), what it buys with its quotas and what it sells — or which absence
 * it is: «nessun piano» and «non letto» are two different facts (The Absence-Has-Three-Names
 * Rule). Never the model nor its criteria. Read by the strategy, the interview, the review and
 * the revision; the instruments stage does not get it.
 */
export function formatAccumulationPlanForPrompt(state: AccumulationPlanRead): string {
  const header = '--- PIANO DI ACCUMULO ---';
  if (!state.read) return `${header}\nIl piano di accumulo non è stato letto in questa corsa: non so se ce n'è uno.`;
  const plan = state.plan;
  if (!plan) return `${header}\nNessun piano di accumulo attivo.`;
  // A plan that refills the reserve first says so, and names its first instalment (owner, 2026-11-20).
  const from = Math.max(plan.monthIndex, 1);
  const first = plan.firstBuy;
  const waitsFirst = first === null || first.index > from;
  const waiting = first === null ? 0 : first.index - from;
  const firstClause = first === null
    ? 'non resta nessuna rata da comprare.'
    : `${plan.monthIndex === 0 ? 'i mesi' : 'questo mese e i successivi'} fino a ${addMonths(first.month, -1)} ricostituiscono solo la riserva `
      + `(${waiting} ${waiting === 1 ? 'mese' : 'mesi'} senza acquisti), prima rata ${eur(first.amountEur)} a ${first.month}.`;
  const head = plan.monthIndex === 0
    ? `Piano attivo, non ancora partito: parte a ${plan.startMonth}, ${plan.months} mesi fino a ${plan.endMonth}`
      + (waitsFirst ? `; ${firstClause}` : `, prima rata ${eur(first.amountEur)}.`)
    : waitsFirst
      ? `Piano attivo: mese ${plan.monthIndex} di ${plan.months}, ultimo mese ${plan.endMonth}; ${firstClause}`
      : `Piano attivo: mese ${plan.monthIndex} di ${plan.months}, rata del mese ${eur(plan.instalmentEur)}, ultimo mese ${plan.endMonth}.`;
  // The shares of the plan's money, never the end weights: a held position has a weight and buys nothing (2026-11-20).
  const buys = plan.buys.length === 0
    ? 'niente'
    : plan.buys.map((buy) => `${buy.name} ${formatNumberIt(buy.sharePct, Number.isInteger(buy.sharePct) ? 0 : 1)}% (${eur(buy.amountEur)})`).join(' · ');
  const holds = plan.holds.length === 0 ? [] : [`Tiene al loro peso, senza comprarli: ${plan.holds.map((hold) => hold.name).join(' · ')}.`];
  // An absent month is month 1, as the plan's own sales read it.
  const sells = plan.sells.length === 0 ? 'niente' : plan.sells.map((sell) =>
    `${sell.name}, ${sell.quantity === null ? 'tutte le quote' : `${sell.quantity} quote`}, al mese `
    + `${sell.monthIndex ?? 1} (${PLAN_SALE_STATUS[sell.status]})`
    + (sell.reinvestName ? `, e con il ricavato compra ${sell.reinvestName} nello stesso mese` : '')).join(' · ');
  return [header, head, `Compra, in parti dei soldi del piano: ${buys}.`, ...holds, `Vende: ${sells}.`].join('\n');
}

/**
 * The strategy's user turn: the answers, the interview (2026-11-08), the portfolio's data, the
 * CASHFLOW 12 MESI block (2026-11), the plan in force and the previous paths (2026-11-08), in
 * this order. `system` is the same for every user, with or without the blocks.
 */
export function buildStrategyPrompt(
  answers: AllocationAdviceAnswers,
  dataBlock: string,
  opts: { priorPlan?: AllocationAdvicePriorPlan | null; cashflowBlock?: string; interview?: AllocationAdviceInterview | null; previousPaths?: AllocationAdvicePreviousPaths | null } = {}
): AssistantPromptParts {
  const { priorPlan = null, cashflowBlock, interview = null, previousPaths = null } = opts;
  const previousBlock = formatPreviousPathsForPrompt(previousPaths);
  const userContent = [
    formatAnswersForPrompt(answers),
    ...interviewLines(interview, 'Tieni conto di queste risposte nella sezione «La situazione».'),
    cashflowBlock ? DATA_INTRO : DATA_INTRO_WITHOUT_CASHFLOW,
    '',
    dataBlock,
    // Under the note every surface carries (owner, 2026-11-07); the blank lines are this prompt's own.
    ...(cashflowBlock ? ['', ...formatCashflowBlockSection(cashflowBlock).slice(0, 2)] : []),
    ...(priorPlan ? ['', formatPriorPlanForPrompt(priorPlan)] : []),
    ...(previousBlock ? ['', previousBlock, ''] : []),
    "Proponi l'allocazione ottimale per questo investitore, come descritto nel contratto di risposta.",
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${STRATEGY_CONTRACT}`, userContent };
}

// ─── 0. The interview (Opus 5.5, 2026-11-08) ─────────────────────────────────
// The critical friend before the strategy (2026-11-08, doc/guide/consulente.md § The run): up to three rounds of
// 0–4 questions, each born from a figure or an answer; the same stage asks ONE round about a
// written «Chiedi una modifica». No advice, no proposal: the contract overrides the core's
// «proponi» for this stage. The caps are written here and the round number in the user turn
// (the silent-cap rule).

export const INTERVIEW_CONTRACT = [
  '# In questa fase',
  'In questa fase non proponi né consigli: chiedi.',
  "Hai davanti le risposte del percorso e i dati dell'intero portafoglio e del cashflow. Fai da amico critico: chiedi SOLO ciò che i dati o le risposte rendono dubbio e che cambierebbe la strategia. Esempi del genere di dubbio: un reddito concentrato su una sola fonte con un orizzonte lungo e una tolleranza alle perdite alta; un obiettivo entro pochi anni con molte azioni; una riserva di emergenza che i conti liquidi non coprono; una rata di prestito accanto a «niente da evitare».",
  'Non chiedere ciò che le risposte dicono già. Non dare consigli, non proporre allocazioni, non giudicare il mercato.',
  "Le obbligazioni: se il blocco OBBLIGAZIONI elenca titoli o ETF, o la classe dovrà avere peso nel piano, chiedi a cosa servono (quale obiettivo, quale orizzonte), se l'utente preferisce titoli singoli, ETF o entrambi, e quali scadenze vuole coprire — nel `why` le scadenze che il blocco riporta, mai una duration in numeri: il blocco non ne riporta. Se un obiettivo ha una scadenza e un importo e le obbligazioni lo servono, fra le opzioni c'è un titolo singolo che scade vicino a quella data, tenuto a scadenza, e nel `why` dici perché: la cifra a scadenza è nota, un ETF obbligazionario a quella data non la garantisce.",
  // 2026-12-03: the round before a revision promised «con «Applica» la sottocategoria sparisce», and the guard put it back.
  "Le scelte del blocco «SCELTE DELL'UTENTE SUI TARGET» restano: né una revisione né «Applica» le tolgono, le rinominano o le ripesano. Se la richiesta di modifica chiede di farlo, dillo nella `note` — la sottocategoria resta, e per toglierla l'utente deve prima togliere quegli strumenti in Impostazioni › Allocazione e poi rifare il percorso — e non fare domande su come distribuire il suo peso; mai scrivere che quella sottocategoria sparirà. Le domande restano solo per il resto della richiesta: se non c'è altro, `satisfied` è true e `questions` è vuota.",
  '',
  '# Cosa devi produrre',
  "La risposta è UN oggetto JSON con tre campi, in quest'ordine: `note`, `satisfied`, `questions`.",
  '- `note`: 1-2 frasi, scritte PRIMA delle domande: cosa vedi nei dati e nelle risposte.',
  '- `satisfied`: true quando nessun dubbio resta aperto; allora `questions` può essere vuota.',
  "- `questions`: da 0 a 4 domande; quelle oltre la quarta vengono scartate. Ognuna ha `id` (breve, unico nella tornata), `kind` (\"single\" se la risposta è una, \"multiple\" se possono essere più), `text` (la domanda, in seconda persona), `why` (una riga: il numero o la risposta che l'ha fatta nascere, citato — es. «la tua unica fonte di reddito copre l'86% delle entrate»), `options` (da 2 a 4 opzioni concrete, con i numeri quando i dati li danno: `value` breve e unico nella domanda, `label` leggibile; una domanda con meno di 2 opzioni viene scartata) e `allowOther`: sempre true.",
  "- Non mettere fra le opzioni «Altro» né «Preferisco non dire»: l'app li aggiunge a ogni domanda. «Preferisco non dire» è una scelta dell'utente da rispettare.",
  "- Le tornate sono al massimo tre e il numero della tornata è scritto alla fine dei dati. Dopo la terza non ce n'è una quarta: se qualcosa resta aperto, dillo nella `note`.",
  // The previous paths (owner, 2026-11-08): a change since then is a question; an emotion in the words is said, not judged.
  "- Se ci sono PERCORSI PRECEDENTI, confronta le risposte di oggi con quelle di allora — tolleranza, orizzonte, obiettivi, strumenti da tenere: un cambiamento che i dati non spiegano è una domanda, e nel `why` citi la risposta di allora e quella di oggi. Se nelle parole dell'utente, di allora o di oggi, leggi paura, fretta o euforia, dillo nella `note` con la frase che te lo fa pensare, senza giudicare, e chiedi se è il momento giusto per cambiare piano.",
].join('\n');

/**
 * One round's user turn: the answers, the strategy's data intro and block, the cashflow block
 * under its note, the plan in force and the previous paths (a new path only, 2026-11-08), the
 * previous rounds, and either the round number («Questa è la tornata N di 3.») or the revision's
 * report and requests. Everything of the user rides here; `system` is byte-identical across
 * users, rounds and the revision option.
 */
export function buildInterviewPrompt(
  answers: AllocationAdviceAnswers,
  dataBlock: string,
  opts: {
    cashflowBlock: string;
    priorPlan: AllocationAdvicePriorPlan | null;
    previousRounds: AllocationAdviceInterviewRound[];
    roundNumber: number;
    revision?: { requests: string; report: string } | null;
    previousPaths?: AllocationAdvicePreviousPaths | null;
  }
): AssistantPromptParts {
  const { cashflowBlock, priorPlan, previousRounds, roundNumber, revision = null, previousPaths = null } = opts;
  const previousBlock = formatPreviousPathsForPrompt(previousPaths);
  const userContent = [
    formatAnswersForPrompt(answers),
    DATA_INTRO,
    '',
    dataBlock,
    '',
    ...formatCashflowBlockSection(cashflowBlock).slice(0, 2),
    ...(priorPlan ? ['', formatPriorPlanForPrompt(priorPlan)] : []),
    ...(previousBlock ? ['', previousBlock] : []),
    ...(previousRounds.length > 0 ? ['', '--- LE TORNATE PRECEDENTI ---', formatQuestionAnswersForPrompt(previousRounds, 'Tornata')] : []),
    '',
    ...(revision
      ? [
          '--- IL REPORT DA RIVEDERE ---',
          revision.report,
          '',
          "--- LE RICHIESTE DELL'UTENTE, in ordine (l'ultima è quella nuova) ---",
          revision.requests,
          '',
          "Questa tornata riguarda SOLO l'ultima richiesta di modifica: chiedi cosa intende, cosa accetta di cedere e cosa non va toccato, se i dati o il report lo rendono dubbio. È l'unica tornata: non ce ne sarà un'altra.",
        ]
      : [
          `Questa è la tornata ${roundNumber} di ${ALLOCATION_ADVICE_INTERVIEW_MAX_ROUNDS}.${roundNumber === ALLOCATION_ADVICE_INTERVIEW_MAX_ROUNDS ? " È l'ultima: non ci sarà una quarta tornata." : ''}`,
        ]),
    'Leggi risposte e dati e scrivi la tornata come descritto nel contratto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${INTERVIEW_CONTRACT}`, userContent };
}

// ─── 2. Instruments (Sonnet 5.5 + web search) ────────────────────────────────

const CANDIDATES_SCHEMA_TEXT = [
  '```instrument-candidates',
  '{ "sleeves": [ { "assetClass": chiave di classe, "subTarget": nome del sotto-target, "candidates": [ { "name": string, "isin"?: string, "ticker"?: string, "yahooSymbols"?: [ string ] (da 1 a 3 simboli con cui Yahoo Finance quota lo strumento: il primo sulla borsa indicata dall\'utente, poi altri listini in euro, es. "SWDA.MI", "EUNL.DE", "IWDA.AS"), "exchange": string, "policy"?: "accumulazione" | "distribuzione", "ter"?: number (percento annuo, es. 0.2), "duration"?: number (anni: la duration effettiva di un ETF obbligazionario, verificata), "domicile"?: string, "exposure"?: { chiave di classe: number } (solo per un fondo a leva o che unisce più classi: quanto investe in ciascuna classe per 100 € investiti, es. { "equity": 90, "bonds": 60 }), "alreadyHeld"?: boolean, "note": string, "source"?: string (URL o fonte) } ], "caveat"?: string } ] }',
  '```',
].join('\n');

const INSTRUMENTS_CONTRACT = [
  '# Cosa devi fare',
  "Per OGNI sotto-target della proposta trova da 1 a 3 strumenti (ETF/ETC UCITS, o titoli di Stato quando il sotto-target lo richiede) negoziabili sulla borsa indicata dall'utente, con la politica dei proventi che preferisce. Usa la ricerca web per verificare: quotazione sulla borsa indicata, ISIN, ticker, TER, domicilio. Cita la fonte di ogni verifica.",
  "Se l'utente possiede già uno strumento adatto a un sotto-target, è il primo candidato e lo segni «alreadyHeld»: cambiare strumento ha un costo fiscale.",
  "Gli strumenti del blocco «SCELTE DELL'UTENTE SUI TARGET» non si sostituiscono, e per il loro sotto-target (o la loro classe) non proponi altri candidati: i candidati sono quelli, con il nome che l'utente ha scritto; per uno «strumento voluto», che è solo un codice, \"name\" è il nome vero dello strumento, mai il codice. Per quelli «non posseduto» che hanno il solo ISIN verifica la quotazione sulla borsa indicata e i simboli di Yahoo Finance; quelli con un ticker non li cerchi per la quotazione: il ticker fissa già listino e valuta (la composizione, la leva o la duration le cerchi come sotto); quelli senza ticker né ISIN non li cerchi. Un asset specifico può essere un'azione.",
  'Non inventare ISIN o ticker: un dato che non riesci a verificare lo ometti e lo dici in "caveat". Per ogni strumento che l\'utente non possiede scrivi in "yahooSymbols" i simboli di Yahoo Finance che hai verificato con la ricerca: il primo sulla borsa indicata, poi fino a due altri listini in euro dello stesso strumento (stesso ISIN) — l\'app userà il primo che ha un prezzo recente. Per un titolo di Stato basta l\'ISIN. Non dare giudizi di mercato né previsioni.',
  // The order of the searches (real run of 2026-12-07: twenty pinned, held ISINs re-confirmed, and the searches ran
  // out before the 90/60 of the leveraged fund on the issuer's page). `max_uses` is set in run.ts.
  // The first step holds for held and pinned instruments too (2026-12-08 review): the mix and the duration were being
  // pushed last. A held pin often has no ISIN in the data (the pins print a code only when typed, the holdings name
  // and ticker): an absent code is omitted, never written from memory.
  "Una ricerca per strumento, non per sotto-target. Le ricerche sono limitate: spendile in quest'ordine. Prima ciò che i dati dell'app non sanno e da cui il piano dipende, anche per gli strumenti posseduti o fissati: quanto investe in ciascuna classe, e con quale leva, un fondo che usa la leva o unisce più classi (sulla scheda dell'emittente), e la duration di un ETF obbligazionario. Poi gli strumenti che l'utente non possiede ancora o che non ha fissato lui; di quelli che possiede già conferma solo quotazione e ISIN. Per ultimi, per il resto, gli strumenti che il blocco «SCELTE DELL'UTENTE SUI TARGET» segna «posseduto»: nome, ticker e ISIN li copi dai dati dell'utente quando ci sono, senza cercarli; un codice che i dati non riportano lo ometti, e li cerchi solo se restano ricerche. Parla all'utente in seconda persona («lo possiedi già»), mai in prima.",
  "Per un fondo che usa la leva o che unisce più classi (azioni e futures su titoli di Stato, un bilanciato) verifica sulla scheda dell'emittente quanto investe in ciascuna classe e scrivilo in \"exposure\", anche se l'utente lo possiede già; le coperture del cambio non sono una classe. Un fondo di una sola classe senza leva non ha \"exposure\"; un dato che non trovi lo ometti e lo dici in \"caveat\".",
  "Per un sotto-target obbligazionario verifica anche la duration effettiva (o la scadenza media) di ogni ETF e scrivila in \"duration\" (anni): vale anche per gli ETF già posseduti, che il blocco OBBLIGAZIONI elenca senza duration; il testo della strategia dice quale orizzonte il sotto-target deve coprire — un candidato la cui duration non lo copre non è un candidato.",
  "Per un sotto-target che chiede un titolo tenuto a scadenza, i candidati sono titoli di Stato (BTP, o BTP€i quando il testo chiede la protezione dall'inflazione) quotati sulla borsa indicata o sul MOT che scadono entro l'anno nominato dal testo della strategia, mai dopo, il più vicino a quell'anno per primo: verifica con la ricerca ISIN e data di scadenza e scrivi la data nella \"note\"; un titolo non ha \"duration\".",
  '',
  'Scrivi prima una breve nota in markdown (una riga per sotto-target: cosa hai trovato e cosa non hai potuto verificare), poi UN solo blocco di codice con linguaggio `instrument-candidates` con SOLO JSON valido, con questo schema:',
  CANDIDATES_SCHEMA_TEXT,
].join('\n');

export function buildInstrumentsPrompt(answers: AllocationAdviceAnswers, proposal: AllocationAdviceProposal, holdingsBlock: string, userPins = ''): AssistantPromptParts {
  const sleeves: string[] = ['--- SOTTO-TARGET DA COPRIRE ---'];
  for (const cls of proposal.classes) {
    const label = ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass;
    if (cls.subTargets.length === 0) {
      sleeves.push(`${cls.assetClass} (${label}): nessun sotto-target, cerca 1-3 strumenti per l'intera classe con sotto-target "${label}"`);
      continue;
    }
    for (const sub of cls.subTargets) {
      sleeves.push(`${cls.assetClass} (${label}) › ${sub.name}: ${sub.targetPercentage}% della classe${sub.instrument ? ` | strumento indicato dalla strategia: ${sub.instrument}` : ''}`);
    }
  }
  const userContent = [
    `Borsa di riferimento: ${answers.exchange}${answers.broker ? ` (broker ${answers.broker})` : ''}. Politica dei proventi: ${POLICY_LABELS[answers.distributionPolicy]}. ESG: ${answers.esg ? 'preferiti' : 'nessuna preferenza'}.`,
    answers.avoid.trim() ? `Da evitare: ${answers.avoid.trim()}` : '',
    '',
    sleeves.join('\n'),
    '',
    ...(userPins ? [userPins, ''] : []),
    holdingsBlock,
    'Trova gli strumenti per ogni sotto-target, come descritto.',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
  return { system: `${CONSULENTE_CORE}\n${INSTRUMENTS_CONTRACT}`, userContent };
}

/**
 * The proposal's real exposure as the review and a revision read it (2026-12-03): computed by the app on the proposal
 * under review, `''` when every instrument is plain.
 */
export function formatProposalExposure(exposure: ProposalExposure | null): string {
  if (!exposure) return '';
  const pct = (value: number) => `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(value)}%`;
  const label = (assetClass: string) => ASSET_CLASS_LABELS[assetClass] ?? assetClass;
  return [
    "--- ESPOSIZIONE REALE (calcolata dall'app sulla proposta qui sopra, in % dei soldi investiti oltre la riserva fissa) ---",
    ...exposure.instruments.map((item) =>
      `${item.name} (${label(item.assetClass)}${item.subTarget ? ` › ${item.subTarget}` : ''}): per 100 € investiti ${Object.entries(item.mix).map(([cls, value]) => `${label(cls)} ${pct(value)}`).join(', ')}${item.unrecorded ? ' — in Patrimonio è registrato senza composizione: la pagina Allocazione lo conta tutto nella sua classe finché l\'utente non la aggiunge' : ''}`),
    ...exposure.rows.map((row) => `${label(row.assetClass)}: soldi ${pct(row.moneyPct)} | esposizione ${pct(row.exposurePct)}`),
    `Totale: esposizione ${pct(exposure.leverage * 100)} dei soldi investiti.`,
  ].join('\n');
}

// ─── 3. Review (Opus 5.5) ─────────────────────────────────────────────────────

const REVIEW_CONTRACT = [
  '# Cosa devi produrre',
  "La risposta è UN oggetto JSON con due campi, `markdown` e `proposal`. In `markdown` il report finale per l'utente, che unisce la strategia e gli strumenti trovati. Sezioni, in quest'ordine:",
  "1. **In una frase** — il verdetto sull'allocazione proposta rispetto a quella di oggi.",
  "2. **L'allocazione proposta** — ogni classe con percentuale e perché; i sotto-target sotto ogni classe.",
  "3. **Gli strumenti** — per ogni sotto-target lo strumento consigliato (la borsa, e l'ISIN quando i dati o la ricerca lo riportano; uno che manca non lo scrivi a memoria), perché lui, e se è già in portafoglio; per gli obbligazionari la duration e l'orizzonte (l'obiettivo) che coprono; se la ricerca non ha verificato qualcosa, dillo.",
  '4. **Gli obiettivi** — ogni obiettivo con gli strumenti legati e le quote.',
  '5. **Casa, fondi pensione e illiquidi** — il ruolo e il giudizio.',
  `6. **Cosa fare adesso** — i passi concreti, in ordine, con i costi fiscali di un eventuale cambio di strumento; poi la strada che la strategia indica per arrivare ai target — accumulare con il risparmio mensile o vendere, e la rata come la strategia la stima, senza ricalcolarla — e, se il blocco PIANO DI ACCUMULO descrive un piano attivo, se va verso i nuovi target o va rivisto. ${DURATION_IS_THE_PLANS} Le cifre del piano — versamento, mesi, quote, vendite — le scrive il passo successivo, nella pagina «Il piano operativo»: qui ragiona a parole, niente tabelle di rate né quote per strumento.`,
  '7. **Rischi e revisione** — e la data entro cui rivedere il piano.',
  '',
  'In `proposal` la proposta con gli stessi campi della strategia (il suo blocco `allocation-proposal` nei dati qui sotto), rivista alla luce degli strumenti: in ogni sotto-target "instrument" nomina lo strumento scelto (il nome, e l\'ISIN quando i dati o la ricerca lo riportano; uno che manca non lo scrivi a memoria), salvo un sotto-target con asset specifici, che come nella strategia non scrive "instrument"; le percentuali, i ruoli, gli obiettivi e la data di revisione restano coerenti con il testo. Se non cambi nulla della strategia, ricopia la sua proposta. I sotto-target e le classi del blocco «SCELTE DELL\'UTENTE SUI TARGET» restano con il nome ESATTO che hanno nella strategia: non li rinomini, non li togli e non ne cambi lo strumento; nella sezione «Gli strumenti» li presenti come scelte dell\'utente.',
  "Le percentuali di `proposal` restano SOLDI INVESTITI e sommano a 100. Se nei dati c'è il blocco ESPOSIZIONE REALE, l'app ha calcolato quanto pesa davvero ogni classe contando la leva: nella sezione «L'allocazione proposta» riporta quelle cifre accanto ai soldi investiti e spiega in parole semplici che cosa cambiano, senza ricalcolarle; se cambi le percentuali della strategia, di' che l'app le ricalcola sotto il testo. I target che «Applica» scrive sono l'esposizione: dillo in una riga.",
  "Non perdere due parti della strategia: dove sta la riserva (conto e fondo monetario, quanta, da quando) e la quota di obbligazioni che rende stabile il portafoglio, anche quando è zero, con il suo perché.",
  PROPOSAL_SCHEMA_TEXT,
].join('\n');

/** The revision's addendum: the same report, rewritten on the user's request, the request judged aloud. */
const REVISION_CONTRACT = [
  '',
  '# La revisione su richiesta',
  "L'utente ha letto il report e chiede una modifica. Riscrivi il report INTERO con le stesse sette sezioni, applicando la richiesta dove è sensata e coerente con i dati e con le risposte del percorso. Subito dopo «In una frase» scrivi SEMPRE una sezione in più, «La tua richiesta», in poche righe: è la risposta che l'utente legge per prima. Di' cosa hai cambiato, con le cifre di prima e di adesso, oppure cosa non hai cambiato e perché; e dillo apertamente se la richiesta non è sensata o ha un costo (fiscale, di rischio, per gli obiettivi). Le richieste precedenti restano applicate, salvo contrasto con l'ultima. La `proposal` riflette il report rivisto. Se la richiesta chiede di togliere o rinominare un sotto-target che porta scelte dell'utente, non farlo: spiega che deve prima togliere quegli strumenti in Impostazioni › Allocazione.",
].join('\n');

/**
 * «Chiedi una modifica» (2026-10-20): the review run again on the same strategy and
 * instruments, with the previous report and every request so far, the new one last.
 */
export function buildRevisionPrompt(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  previousReport: string,
  requests: readonly string[],
  opts: { interview?: AllocationAdviceInterview | null; accumulationPlan?: string; userPins?: string; exposure?: string } = {}
): AssistantPromptParts {
  // The REVISION's round (asked on the written request, 2026-11-08), never the path's: that one
  // reached the revision through the strategy and the previous report it already carries.
  const round = opts.interview ?? null;
  const userContent = [
    formatAnswersForPrompt(answers),
    '--- STRATEGIA PROPOSTA (primo agente) ---',
    strategyMarkdown,
    '',
    '--- STRUMENTI TROVATI (secondo agente, con ricerca web) ---',
    instrumentsMarkdown,
    candidates ? '' : 'NOTA: il secondo agente non ha prodotto un blocco strutturato valido; usa solo il suo testo.',
    '',
    '--- IL REPORT PRECEDENTE (da rivedere) ---',
    previousReport,
    '',
    "--- LE RICHIESTE DELL'UTENTE, in ordine (l'ultima è quella nuova) ---",
    ...requests.map((request, index) => `${index + 1}. ${request}`),
    '',
    ...(round && round.rounds.length > 0
      ? [
          "Prima di questa revisione il Consulente ha fatto una tornata di domande sull'ultima richiesta:",
          formatInterviewForPrompt(round),
          "Applica l'ultima richiesta alla luce di queste risposte.",
          '',
        ]
      : []),
    ...(opts.accumulationPlan ? [opts.accumulationPlan, ''] : []),
    ...(opts.userPins ? [opts.userPins, ''] : []),
    ...(opts.exposure ? [opts.exposure, ''] : []),
    "Riscrivi il report intero applicando l'ultima richiesta, come descritto.",
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}${REVISION_CONTRACT}`, userContent };
}

export function buildReviewPrompt(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  opts: { interview?: AllocationAdviceInterview | null; accumulationPlan?: string; userPins?: string; exposure?: string } = {}
): AssistantPromptParts {
  const userContent = [
    formatAnswersForPrompt(answers),
    ...interviewLines(opts.interview),
    '--- STRATEGIA PROPOSTA (primo agente) ---',
    strategyMarkdown,
    '',
    '--- STRUMENTI TROVATI (secondo agente, con ricerca web) ---',
    instrumentsMarkdown,
    candidates ? '' : 'NOTA: il secondo agente non ha prodotto un blocco strutturato valido; usa solo il suo testo.',
    '',
    ...(opts.accumulationPlan ? [opts.accumulationPlan, ''] : []),
    ...(opts.userPins ? [opts.userPins, ''] : []),
    ...(opts.exposure ? [opts.exposure, ''] : []),
    'Scrivi il report finale come descritto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}`, userContent };
}

// ─── 4. The operating plan (Opus 5.5, 2026-11-19) ────────────────────────────
// The «Piano» stage translates the finished report into ONE structured object: the monthly inflow,
// the months, a row per instrument by the KEY of the DATI PER IL PIANO OPERATIVO block, the review
// month. The app checks it (`reconcileOperatingPlan`); the instalments stay the engine's.

/**
 * Euros as the facts block prints them: «€12.000», the symbol first and the thousands grouped from
 * four digits (it-IT alone leaves «1200» ungrouped), as the core's «Valute in formato italiano
 * (es. €1.234)» asks the model to write them back.
 */
function euroFact(value: number, fractionDigits: { min: number; max: number }): string {
  // `signDisplay: 'negative'`: a float's −0 (a reserve of nothing, 2026-11-19) or a value rounding to zero prints «€0», never «€-0».
  const options = { minimumFractionDigits: fractionDigits.min, maximumFractionDigits: fractionDigits.max, useGrouping: 'always', signDisplay: 'negative' } as unknown as Intl.NumberFormatOptions;
  return `€${new Intl.NumberFormat('it-IT', options).format(value)}`;
}
const euroWhole = (value: number) => euroFact(value, { min: 0, max: 0 });
const euroPrice = (value: number) => euroFact(value, { min: 2, max: 2 });
const euroCents = (value: number) => euroFact(value, { min: 0, max: 2 });
const quantityFact = (value: number) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 6 }).format(value);
const pctFact = (value: number) => `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(value)}%`;

const TAX_UNKNOWN_FACT = { rate: "tasse non stimabili (manca l'aliquota)", 'cost-basis': 'tasse non stimabili (manca il costo fiscale)' } as const;

function classFact(instrument: OperatingPlanInstrument): string {
  const label = ASSET_CLASS_LABELS[instrument.assetClass] ?? instrument.assetClass;
  return instrument.subCategory ? `${label} › ${instrument.subCategory}` : label;
}

/** A single bond's lot (2026-11-23), in QUOTES: the unit `sellQuantity` is written in. */
function lotFact(lot: LotRule): string {
  const step = lot.stepUnits !== lot.minUnits ? `, poi multipli di ${quantityFact(lot.stepUnits)}` : '';
  return `taglio minimo ${quantityFact(lot.minUnits)} quote${step}`;
}

/** The weight the user gave a specific asset inside its sub-category, last on the row; nothing without one. */
const wantedFact = (instrument: OperatingPlanInstrument): string[] => (instrument.wanted ? [`peso voluto nella sotto-categoria ${pctFact(instrument.wanted.pct)}`] : []);

/** One held instrument's line: key, name, class, quotes, price and — while it holds something — value, tax, then a bond's lot and final premium, «DA TENERE», limits. */
function heldFactLine(instrument: OperatingPlanInstrument, fact: OperatingPlanFacts['held'][string], withClass: boolean): string {
  // Names as the user typed them may carry outer spaces (2026-11-19): the block prints them trimmed.
  const parts = [instrument.ref, instrument.name.trim(), ...(withClass ? [classFact(instrument)] : [])];
  if (fact.quantity > 0) {
    parts.push(`${quantityFact(fact.quantity)} quote`, euroPrice(fact.priceEur), euroWhole(fact.valueEur));
    const tax = fact.tax;
    parts.push(tax.kind === 'taxed' ? `tasse stimate ${euroCents(roundToCents(fact.valueEur * tax.perEuro))}` : tax.kind === 'exempt' ? 'esente' : TAX_UNKNOWN_FACT[tax.reason]);
  } else {
    // Created empty for a plan, or sold down to 0 and chosen again: either way it holds nothing (owner, 2026-11-19).
    parts.push('0 quote, non posseduto', euroPrice(fact.priceEur));
  }
  if (instrument.lot) parts.push(lotFact(instrument.lot));
  if (fact.premium) {
    const { units, perUnitEur } = fact.premium;
    parts.push(`premio finale ${euroCents(roundToCents(units * perUnitEur))} a scadenza su ${quantityFact(units)} quote, perso su quelle vendute prima`);
  }
  if (fact.keep) parts.push('DA TENERE');
  const limits = [fact.minPct !== undefined ? `minimo ${pctFact(fact.minPct)}` : null, fact.maxPct !== undefined ? `massimo ${pctFact(fact.maxPct)}` : null].filter((part): part is string => part !== null);
  if (limits.length > 0) parts.push(`limite: ${limits.join(' · ')}`);
  return [...parts, ...wantedFact(instrument)].join(' · ');
}

/**
 * The DATI PER IL PIANO OPERATIVO block: the plan's first month, the investment account (or the
 * accounts' sum), the reserve the click will use and how far the cash is from it, then every key
 * with its legend — the held instruments a plan can buy, the money-market funds, the new
 * instruments of the report. Never an asset id, a tax rate or a held ISIN; a section with no row
 * prints «nessuno», but for «Fuori dal piano» (2026-11-23), there only when it has rows.
 */
export function formatOperatingPlanFacts(input: {
  facts: OperatingPlanFacts;
  /** «dicembre 2026»: the month after `now`, Italian. */
  firstMonthLabel: string;
  investmentAccount: { name: string; balanceEur: number } | null;
  /** Σ of the source accounts. */
  accountsEur: number;
  /** The reserve the click will use. */
  reserveEur: number;
}): string {
  const { facts, firstMonthLabel, investmentAccount, accountsEur, reserveEur } = input;
  const cashEur = investmentAccount ? investmentAccount.balanceEur : accountsEur;
  const above = cashEur - reserveEur;
  const lines = [
    '--- DATI PER IL PIANO OPERATIVO ---',
    `Mese 1 del piano: ${firstMonthLabel}.`,
    investmentAccount
      ? `Conto per gli investimenti: ${investmentAccount.name.trim()}, saldo ${euroWhole(investmentAccount.balanceEur)}.`
      : `Conto per gli investimenti: non impostato: i conti liquidi sommano ${euroWhole(accountsEur)}.`,
    `Riserva di liquidità dell'allocazione proposta: ${euroWhole(reserveEur)}. ${above >= 0 ? `Sopra la riserva ci sono ${euroWhole(above)}.` : `Mancano ${euroWhole(-above)} alla riserva.`}`,
  ];
  const section = (header: string, rows: string[]) => lines.push(header, ...(rows.length > 0 ? rows : ['nessuno']));
  const of = (kind: OperatingPlanInstrument['kind']) => facts.instruments.filter((instrument) => instrument.kind === kind);
  section(
    "Strumenti posseduti che un piano può comprare (chiave · nome · classe › sotto-categoria · quote · prezzo · valore · tasse stimate se venduto tutto · taglio minimo in quote per un'obbligazione singola):",
    of('held').map((instrument) => heldFactLine(instrument, facts.held[instrument.ref], true))
  );
  section('Fondi monetari (si possono vendere, mai comprare):', of('cashFund').map((instrument) => heldFactLine(instrument, facts.held[instrument.ref], false)));
  section(
    'Strumenti nuovi indicati dal report (0 quote, da creare):',
    of('new').map((instrument) => [instrument.ref, instrument.prefill?.isin ? `${instrument.name.trim()} (${instrument.prefill.isin})` : instrument.name.trim(), classFact(instrument), ...(instrument.lot ? [lotFact(instrument.lot)] : []), ...wantedFact(instrument)].join(' · '))
  );
  // The specific assets nobody can price (owner, 2026-11-23): said to the plan, with no key to write.
  if (facts.outOfPlan?.length) lines.push('Fuori dal piano (asset specifici non posseduti, senza ticker né ISIN):', ...facts.outOfPlan.map((name) => name.trim()));
  return lines.join('\n');
}

export const PLAN_CONTRACT = [
  '# Cosa devi produrre',
  "La risposta è UN oggetto JSON: il PIANO OPERATIVO, cioè il piano di accumulo mensile che porta il portafoglio di oggi verso l'allocazione del report. Il report è già scritto e non lo riscrivi: lo traduci in operazioni che l'utente può eseguire. L'app creerà il piano da questo oggetto, con un clic.",
  'Campi:',
  '{',
  '  "summary": string (2-3 frasi: il piano in breve, a parole),',
  '  "monthlyInflowEur": number (quanto l\'utente versa nel piano ogni mese, in euro: dentro la mediana del risparmio mensile del blocco CASHFLOW 12 MESI; se la superi, dillo in "departures" con il perché; se il blocco non dà una mediana, usa la rata che il report indica come ordine di grandezza e dillo in "departures"),',
  '  "months": number (la durata in mesi, da 1 a 60: quella che serve a coprire lo scarto dai target del report con il versamento che l\'utente può sostenere — non più lunga del necessario, non così corta da chiedere un versamento sopra la mediana; in "summary" scrivi perché dura così: se il report non stima una durata, la durata non è uno scarto da scrivere in "departures"; se ne scrive una e la tua è diversa, dillo lì),',
  '  "rows": [ { "ref": chiave copiata ESATTAMENTE dal blocco DATI PER IL PIANO OPERATIVO (S…, N…, M…), "action": "buy" | "hold" | "sell", "targetPercentage": number, "sellQuantity"?: number (quote intere da vendere; assente = tutte), "sellMonth"?: number (il mese del piano in cui vendere, da 1 a "months"; assente = 1), "reinvestInto"?: string (solo su una riga "sell": la chiave della riga "buy" che il ricavato compra tutto nel mese della vendita, lo scambio), "reason": string (una frase: perché) } ],',
  '  "reviewMonth"?: number (il mese del piano in cui riguardare quote e rata, se ha senso riguardarle prima della fine),',
  '  "reviewReason": string,',
  '  "departures": [ string ] (dove il piano si discosta dal report o dalla strategia, una frase ciascuna; vuoto se non si discosta)',
  '}',
  'Regole:',
  '- Una riga per OGNI chiave S: "buy" (il piano lo compra), "hold" (smetti di comprarlo: resta dov\'è) o "sell". Una riga "buy" per ogni chiave N che il piano compra. Le chiavi M compaiono solo se le vendi.',
  '- "targetPercentage" è il peso a cui il piano porta lo strumento fra gli strumenti che compra: le righe "buy" sommano esattamente a 100; "hold" e "sell" hanno 0. I pesi seguono l\'allocazione e i sotto-target del report; rispetta i limiti scritti accanto a uno strumento.',
  '- Le righe con «peso voluto nella sotto-categoria» sono asset specifici scelti dall\'utente: si dividono la quota della loro sotto-categoria in proporzione a quei pesi. Gli strumenti sotto «Fuori dal piano» non hanno una riga: nominali in "departures".',
  '- Vendi solo quando serve ad arrivare ai target in un tempo ragionevole o a uscire da uno strumento che il report sostituisce: ogni vendita ha un costo fiscale, scritto nel blocco («tasse stimate»), e la sua ragione lo pesa. Non vendere MAI uno strumento segnato DA TENERE: puoi solo smettere di comprarlo.',
  '- Una vendita in un mese successivo al primo fa entrare il suo ricavato nelle rate da quel mese: usala per diluire le tasse o per non restare fuori dal mercato.',
  // The swap (owner, 2026-11-20): the proceeds buy one instrument at once, never the reserve.
  '- Scrivi "reinvestInto" solo quando il report dice di vendere uno strumento per comprarne un altro con quei soldi (uno scambio): il ricavato compra tutto lo strumento indicato nel mese della vendita, senza passare dalla riserva né dalle rate. "targetPercentage" della riga comprata conta solo i soldi delle rate: una riga comprata solo con lo scambio ha "targetPercentage" 0. Senza "reinvestInto" il ricavato entra nel piano come ogni vendita.',
  "- Il piano compra dal conto per gli investimenti e non scende mai sotto la riserva scritta nel blocco: se alla riserva manca qualcosa, le vendite e i primi versamenti la ricostituiscono prima che il piano compri (lo fa l'app, anche con una vendita in un mese successivo). Tienine conto nella durata e nel versamento, e non proporre di spendere la riserva.",
  "- Le quote da vendere non superano quelle possedute. Non scrivere prezzi né importi che non siano nei campi: gli importi delle rate li calcola l'app dai tuoi campi.",
  // The lot of a single bond (owner, 2026-11-23): the rule is the same for every user, each lot sits in the facts block.
  "- Un'obbligazione singola si compra e si vende a tagli, scritti nel blocco in quote («taglio minimo N quote», e «poi multipli di M» quando il passo è più piccolo): la posizione non resta sotto il taglio minimo e ogni ordine è un multiplo del passo. L'app la compra nel mese in cui la sua quota accumulata arriva a un ordine possibile, non ogni mese. Non dare un peso \"buy\" a un'obbligazione la cui quota nell'intero piano (il suo peso × il versamento × i mesi, più la sua parte della liquidità sopra la riserva) resta sotto il taglio: mettila \"hold\" oppure allunga il piano, e dillo in \"departures\". \"sellQuantity\" di un'obbligazione è un multiplo del passo che lascia almeno il taglio minimo, oppure tutte le quote.",
  // The final premium of a bond (owner, 2026-11-23): same rule for every user, each premium sits in the facts block.
  "- Un'obbligazione con «premio finale» lo paga a scadenza solo sulle quote indicate nel blocco, comprate all'emissione e mai vendute: non venderle prima della scadenza se l'allocazione si raggiunge in altro modo; se le vendi, dillo in \"departures\" (l'importo perso lo scrive l'app). Le quote comprate ora non danno diritto al premio: non contarlo fra le ragioni per comprarne altre.",
  '- Usa esclusivamente i numeri dei blocchi: non ricalcolarli e non inventarne.',
].join('\n');

/**
 * The «Piano» stage's user turn: the answers, the report with its `allocation-proposal` block, the
 * instruments with their block, the DATI PER IL PIANO OPERATIVO block, the CASHFLOW 12 MESI block
 * and the PIANO DI ACCUMULO block, in this order. `system` is the same for every user: every fact
 * (the keys, the month, the account) sits here.
 */
export function buildPlanPrompt(
  answers: AllocationAdviceAnswers,
  reportMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  opts: { factsBlock: string; cashflowBlock: string; accumulationPlan: string }
): AssistantPromptParts {
  const userContent = [
    formatAnswersForPrompt(answers),
    '--- IL REPORT (la revisione) ---',
    reportMarkdown,
    '',
    '--- STRUMENTI TROVATI ---',
    instrumentsMarkdown,
    candidates ? '' : 'NOTA: il secondo agente non ha prodotto un blocco strutturato valido; usa solo il suo testo.',
    '',
    opts.factsBlock,
    '',
    ...formatCashflowBlockSection(opts.cashflowBlock),
    opts.accumulationPlan,
    '',
    'Scrivi il piano operativo come descritto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${PLAN_CONTRACT}`, userContent };
}
