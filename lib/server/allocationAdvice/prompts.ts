/**
 * The prompts of the Consulente (2026-10-20): the strategy (Opus 5.6), the instrument search
 * (Sonnet 5.6 with web search), the review (Opus 5.6) and, since 2026-11-08, the interview
 * round that precedes the strategy and a revision (Opus 5.6, `buildInterviewPrompt`). Pure
 * string builders, unit-tested; the orchestration is `run.ts`.
 *
 * Each builder returns `{ system, userContent }` like the assistant's (`prompts.ts` there):
 * `system` is byte-identical across users — the role, the rules of the data, the output
 * contract and the fenced-block schema — and everything of the user (the answers, the data
 * block of `formatBundleForPrompt`, the other agent's result) rides in `userContent`.
 *
 * Since 2026-12-08 the strategy is TWO calls on ONE context (`buildStrategyContext`): the diagnosis
 * (`buildDiagnosisPrompt`, prose) and the proposal (`buildProposalPrompt`, numbers, with the diagnosis in
 * front). The context is `shared` — sent first, as its own block — and both calls keep `system` to the core
 * alone and carry their contract AFTER it, in the user turn: the two halves read the same bytes up to their
 * contract. No cache breakpoint rides on it (2026-12-08): the proposal's structured format changes the prefix
 * (`callModel` in run.ts).
 * The supervisor's prompts (`buildSupervisorPrompt`, `buildSupervisorRecheckPrompt`) and the correction it
 * asks, in two requests (`buildRemediesPrompt`, `buildCorrectionPrompt`), close the file: doc/guide/consulente-supervisore.md.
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
import { formatIsoDay, type OperatingPlanFacts, type OperatingPlanInstrument, type PlannedOutflow } from '@/lib/utils/operatingPlan';
import { describeCorrectionRequest } from '@/lib/utils/adviceSupervisor';
import { SUPERVISOR_MAX_FINDINGS, SUPERVISOR_MAX_NEW_FINDINGS } from '@/lib/utils/adviceSupervisorSchema';
import type { SupervisorFinding } from '@/types/allocationAdvice';
import type { LotRule } from '@/lib/utils/bondLot';
import { roundToCents } from '@/lib/utils/cents';
import { formatNumberIt } from '@/lib/utils/formatters';
import { addMonths } from '@/lib/utils/planMonths';

/**
 * A Consulente prompt. `shared`, when present, is the part of the user turn another call of the same model
 * repeats byte for byte: the run sends it first, as its own block.
 */
export interface ConsulentePromptParts extends AssistantPromptParts {
  shared?: string;
}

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

// ─── 1. Strategy (Opus 5.6): the diagnosis, then the proposal (2026-12-08) ─────
// One call wrote both until the run of 2026-12-08, cut at 32 000 tokens after four minutes: reading a lived
// portfolio AND turning it into a proposal that sums did not fit one answer. Now the first call only reads —
// horizons, outflows, constraints, what holds — and the second, with that text in front, only decides.

/** The previous paths (owner, 2026-11-08): what changed since then, and whether the facts or the words moved it. */
const PREVIOUS_PATHS_RULE =
  "Se ci sono PERCORSI PRECEDENTI, «La situazione» dice cosa è cambiato rispetto ad allora — tolleranza, orizzonte, obiettivi, strumenti da tenere — e se il cambiamento nasce dai fatti (reddito, patrimonio, famiglia, obiettivi) o dalle parole dell'utente: se nelle sue parole, di allora o di oggi, leggi paura, fretta o euforia, nominale citando la frase che te lo fa pensare, senza giudicare; un piano che cambia direzione per emozione lo dice e propone il passo più piccolo che la rispetta.";

const DIAGNOSIS_CONTRACT = [
  '# Cosa devi produrre',
  "Questo è il primo di tre passi. Adesso leggi e metti in fila i fatti; nei passi successivi, con questa diagnosi davanti, deciderai i numeri della proposta e poi ne scriverai il testo. Per questo qui non proponi percentuali, classi né strumenti: una diagnosi che anticipa la proposta la vincola prima di aver finito di leggere.",
  'Rispondi in markdown, in prosa, con queste sezioni:',
  '1. **La situazione** — cosa vedi nel portafoglio di oggi e nel cashflow (entrate e loro concentrazione, spesa, capacità di risparmio) rispetto a orizzonte, tolleranza e obiettivi.',
  '2. **Gli orizzonti** — per ogni obiettivo tenuto o nuovo, e per i soldi che non hanno un obiettivo: quando servono, quanto, con quale priorità; quali sono vicini e quali lontani. Un obiettivo con una data ma senza importo, o con un importo ma senza data, lo dici così: è un fatto che la proposta deve conoscere.',
  "3. **Le uscite in arrivo** — in ordine di data, ogni uscita che l'utente ha detto o che i dati mostrano nei prossimi anni: acquisti, rogiti, rate di mutui e prestiti che partono, finiscono o CONVIVONO per un periodo (di' da quando a quando, e quanto pesano insieme ogni mese), spese annunciate. Per ciascuna la data e l'importo, se ci sono, e con che cosa si paga: il conto, una vendita, il risparmio dei mesi prima. Poi quanto risparmio mensile resta in ciascun periodo, tolti gli impegni di quel periodo: se cambia nel tempo, scrivi i periodi uno per uno.",
  "4. **I vincoli** — ciò che la proposta deve rispettare: i ruoli scelti per casa, fondi pensione e illiquidi; gli strumenti da tenere e quelli da evitare; le scelte del blocco «SCELTE DELL'UTENTE SUI TARGET»; la borsa e la politica dei proventi; i titoli con «premio finale», che lo perdono sulle unità vendute prima della scadenza e non lo maturano su un nuovo acquisto.",
  "5. **Cosa regge e cosa no** — dell'allocazione di oggi e, se c'è il blocco IL PIANO IN VIGORE E IL PERCHÉ, del piano che l'utente segue oggi con le ragioni di allora: cosa regge ancora e cosa i dati nuovi o le risposte nuove contraddicono, ogni volta con il fatto che lo dice.",
  '6. **Le decisioni aperte** — le scelte che la proposta dovrà prendere (per esempio quanta parte dare alle obbligazioni che rendono stabile il portafoglio, dove tenere la riserva, quale obiettivo viene prima se il risparmio non basta per tutti), ciascuna con i fatti che pesano da una parte e dall\'altra. Non scegliere qui.',
  '',
  "Ogni cifra viene dal blocco dati o dalle risposte. Quando sommi o sottrai — due rate insieme, il risparmio tolti gli impegni — scrivi gli addendi, così il passo successivo può rifare il conto. Un dato che manca lo dici mancante: non lo stimi.",
  PREVIOUS_PATHS_RULE,
].join('\n');

const PROPOSAL_SCHEMA_TEXT = [
  '{',
  '  "summary": string (2-3 frasi: la proposta in breve),',
  '  "classes": [ { "assetClass": chiave di classe, "targetPercentage": number (della base; 0 se "fixedAmount" è presente), "fixedAmount"?: number (solo "cash": riserva fissa in euro), "rationale": string, "subTargets": [ { "name": string, "targetPercentage": number (della classe; i sotto-target di una classe sommano a 100, oppure lista vuota), "instrument"?: string, "rationale"?: string } ] } ],',
  '  "assetRoles": [ { "assetName": nome ESATTO di uno strumento del blocco STRUMENTI, "role": "tradable" | "frozen" | "excluded", "reason": string } ],',
  '  "goals": [ { "goalId"?: id di un obiettivo esistente, "name": string, "targetAmount"?: number, "targetDateIso"?: "YYYY-MM-DD", "priority": "alta" | "media" | "bassa", "monthlyContribution"?: number, "recommendedAllocation"?: [ { "assetClass": chiave di classe, "percentage": number } ] (le percentuali sommano a 100; nel blocco di una proposta già scritta la stessa allocazione compare come oggetto { chiave di classe: number }), "assignments": [ { "assetName": nome ESATTO di uno strumento posseduto, "percentage": number (quota dello strumento, 0-100) } ], "rationale": string } ],',
  '  "reviewByIso": "YYYY-MM-DD",',
  '  "reviewReason": string,',
  '  "risks": [ string ],',
  '  "plannedOutflows"?: [ { "label": string, "amountEur": number, "dateIso": "YYYY-MM-DD" } ] (le uscite CERTE che l\'utente ha detto con una data e un importo e che pagherà dal conto entro dodici mesi, per esempio le spese di un rogito; non gli obiettivi, non le spese ricorrenti, non le uscite solo probabili; assente se non ce ne sono)',
  '}',
  // A held bond came back as «new» because its name carried «(posseduto, scad. …)» (2026-12-08): the app matches by name.
  "Il nome di un sotto-target e \"instrument\" non portano note fra parentesi («(posseduto)», «(da scegliere)», una scadenza, un commento): sono il nome e basta, e ogni nota va in \"rationale\" o nel testo; uno strumento ancora da scegliere non si scrive in \"instrument\".",
].join('\n');

// The proposal is TWO requests (2026-12-08): the numbers, then the text. One answer that decided and wrote ran
// past the function's 300 s on a lived portfolio, with the diagnosis already apart — the reasoning the numbers take
// left no room for the prose. The rules are ONE list both read: the first decides by them, the second says them.

/** The text's sections, the third request's. */
const PROPOSAL_SECTIONS = [
  "1. **L'allocazione proposta** — ogni classe con la percentuale e il perché; per ogni classe i sotto-target (nome e % della classe); la liquidità come percentuale o come riserva fissa in euro, dicendo quale e perché.",
  '2. **Casa, fondi pensione e illiquidi** — il ruolo scelto dall\'utente e il tuo giudizio su di esso.',
  "3. **Obiettivi** — per ogni obiettivo tenuto o nuovo: a quali strumenti POSSEDUTI legarlo e con quale quota (percentuale dello strumento), coerente con la sua scadenza e priorità; le quote dello stesso strumento su più obiettivi non superano il 100%; un obiettivo che l'utente ha segnato da eliminare non compare. Per un obiettivo o un acquisto con una data di' con che cosa si paga a quella data — gli strumenti legati, la riserva, il risparmio dei mesi prima — e se la somma ci arriva; se gli manca l'importo o la copertura, dillo, e non lasciarlo fuori dal conto del risparmio.",
  `4. **Cosa cambia rispetto a oggi** — le differenze principali con i target attuali e con le classi attuali, in punti percentuali; poi come arrivarci: accumulando con il risparmio mensile (un piano di accumulo che compra le classi sotto target) o vendendo, con la rata mensile come ordine di grandezza (una cifra tonda), dalla mediana del risparmio mensile del blocco CASHFLOW 12 MESI tolti gli impegni che la diagnosi elenca nel periodo (senza quel blocco non stimare la rata); se il blocco PIANO DI ACCUMULO descrive un piano attivo, se va già in quella direzione o va rivisto. ${DURATION_IS_THE_PLANS} Nessuna tabella di rate o di quote per strumento: le cifre esatte le scrive il piano operativo, dopo il report.`,
  '5. **Rischi e revisione** — i rischi del piano e quando rivederlo (una data, motivata: di norma fra 1 e 3 anni, o prima se un obiettivo scade).',
].join('\n');

/** What the numbers are decided by and what the text must say: one list, read by both requests. */
const PROPOSAL_RULES = [
  'Vincoli: le "targetPercentage" delle classi senza "fixedAmount" sommano esattamente a 100; ogni classe compare una volta; i nomi in "assetName" sono copiati ESATTAMENTE dal blocco STRUMENTI; una riga «0 quote, mai comprato» è uno strumento già creato e mai acquistato: non è posseduto e non pesa nell\'allocazione, ma un sotto-target che gli corrisponde lo nomina in "instrument" con quel nome; "assetRoles" contiene solo gli strumenti il cui ruolo deve CAMBIARE o che l\'utente ha nominato (casa, fondi pensione, illiquidi), non tutti; un sotto-target che corrisponde a uno strumento già posseduto lo nomina in "instrument". Il nome di un sotto-target è la SOTTOCATEGORIA che gli strumenti posseduti portano già nel blocco STRUMENTI (es. «All World», «Bond Singoli»): un sotto-target con un nome nuovo resta vuoto finché l\'utente non riclassifica lo strumento a mano — se lo proponi, dillo nel testo. ' +
    // What the user pinned in Impostazioni (owner, 2026-11-23): the block is in the data, only when there is something.
    'Il blocco «SCELTE DELL\'UTENTE SUI TARGET» elenca ciò che l\'utente ha fissato da sé in Impostazioni: gli asset specifici di una sottocategoria con il loro peso, e lo «strumento voluto» di una classe o di una sottocategoria. Non li cambi, non li ripesi e non ne proponi altri per quel livello. Se tieni un sotto-target che ha asset specifici ne ricopi il nome ESATTO e non scrivi "instrument"; se lo togli, di\' nel testo che i suoi asset specifici escono con lui. Per uno «strumento voluto: X» tieni il nome ESATTO del sotto-target e scrivi X in "instrument"; se lo ritieni inadatto dillo nel testo, ma resta quello.',
  // Money and exposure (owner, 2026-12-03): the app converts, the model reasons.
  "Le percentuali di `proposal` sono SOLDI INVESTITI e sommano a 100; i target attuali nei dati, quando il blocco lo dice, sono ESPOSIZIONE e possono superare 100: non confrontarli come se fossero la stessa misura. Uno strumento a leva o che unisce più classi (per esempio un fondo che per 100 € investe 90 € in azioni e 60 € in futures su titoli di Stato) sta per intero nel sotto-target della sua classe: la conversione in esposizione la fa l'app, e le sue gambe nelle altre classi non sono sotto-target da proporre. Nel testo però ragiona sull'esposizione vera: di' quanto investe in ciascuna classe per 100 €, che cosa cambia davvero nel portafoglio e da dove viene il rendimento atteso in più (la gamba aggiunta, meno il costo del finanziamento), con il rischio di un ribasso insieme di azioni e titoli di Stato. Se l'utente si aspetta un effetto diverso da quello vero (per esempio più azioni da un fondo che ne tiene il 90%), correggilo con garbo.",
  // Where the reserve sits (owner, 2026-12-03): the first real run put it all on the account with no word on when that ends.
  "Nella classe Liquidità di' dove sta la riserva: sul conto quello che può servire entro pochi mesi (le spese vicine che l'utente ha nominato, più un cuscinetto), in un fondo monetario il resto, se la cifra e il tempo ripagano commissioni e tasse. Se oggi conviene tenere tutto sul conto, di' perché, e da quando (una data o un evento) e quanta parte riportare in un fondo monetario. Di' in una riga che un fondo monetario non è un conto: per usarlo va venduto e servono alcuni giorni. Il piano operativo non compra fondi monetari: quell'acquisto lo fa l'utente a mano, e va detto. " +
    // A certain outflow (owner, 2026-12-08): a real plan counted the costs of a deed, due days later, as money to invest.
    'La riserva di liquidità NON comprende le uscite di "plannedOutflows": l\'app le tiene da parte in più sul conto finché non sono pagate, e il piano operativo non le investe. Scrivi lì ogni uscita che l\'utente ha detto con una data e un importo, con la sua data e il suo importo, e nominala nel testo della Liquidità; una spesa vicina senza una cifra o senza una data resta nel cuscinetto della riserva.',
  // The goals' contributions and the cash reserve rest on the cashflow block (owner, 2026-11-01).
  'I "monthlyContribution" degli obiettivi stanno dentro la mediana del risparmio mensile del blocco CASHFLOW 12 MESI (se la superano, dillo e perché); la riserva di liquidità si misura sulla spesa mensile mediana e sui conti liquidi del blocco.',
  // The bonds by horizon (owner, 2026-11-08, after the interview's phase F on the mirror): the block OBBLIGAZIONI is the data, the goals' dates the horizons.
  // Two jobs (owner, 2026-12-03, on the mirror tour): until then every bond had to serve a goal, and a stabilising share had no place.
  "Le obbligazioni fanno due lavori, e nel testo li tieni distinti. Il primo è una cifra a una data: la quota che serve gli obiettivi con una scadenza. Il secondo è rendere più stabile il portafoglio: attenuare i ribassi e avere qualcosa da vendere quando le azioni scendono. Per il secondo di' SEMPRE quanta parte del portafoglio gli dai e perché, a partire da età, orizzonte, tolleranza alle perdite e vicinanza del momento in cui userà i soldi: può essere zero, ma è una scelta da motivare, non un'omissione. Conta in questo lavoro anche la gamba obbligazionaria di uno strumento a leva: quella gamba non dà una cifra a una data e non serve un obiettivo con una scadenza.",
  "Nella classe Obbligazioni ogni sotto-target dice nel testo quale orizzonte copre (es. 1-3 anni, 3-7 anni) e quale dei due lavori fa — l'obiettivo che serve, o la stabilità del portafoglio —, a partire dalle scadenze degli obiettivi e dal blocco OBBLIGAZIONI (le scadenze dei titoli); non scrivere la duration di un ETF in numeri: la verifica il secondo agente con la ricerca web, tu descrivi l'orizzonte che il sotto-target deve coprire. Se l'orizzonte di un obiettivo resta scoperto, proponi il sotto-target che lo copre e di' che resta vuoto finché l'utente non ci mette uno strumento; se le scadenze possedute sono già allineate, dillo in una riga. Un titolo con «premio finale» lo perde sulle unità vendute prima della scadenza e non lo matura su un nuovo acquisto: tienine conto prima di ridurne il peso, e nomina il premio quando proponi di ridurlo.",
  // A goal with a date and an amount wants a known sum on that date (owner, 2026-11-20, on the mirror tour of the one-click «Applica»).
  "Un obiettivo con una scadenza e un importo, servito dalle obbligazioni, chiede una cifra certa a quella data: proponi per lui un titolo di Stato tenuto a scadenza (un BTP, o un BTP€i se la cifra va protetta dall'inflazione) che scade entro l'anno dell'obiettivo, in un sotto-target che nel testo nomina l'obiettivo e l'anno di scadenza cercato. Un ETF obbligazionario non ha una scadenza: al posto del titolo lo proponi solo se l'utente nel colloquio ha scelto gli ETF per quell'obiettivo, e allora dici in una riga cosa perde (il suo prezzo a quella data non è garantito).",
].join('\n');

const NUMBERS_CONTRACT = [
  '# Cosa devi produrre',
  "Questo è il secondo di tre passi. Sotto i dati trovi LA DIAGNOSI che hai scritto nel primo passo su questi stessi dati: la situazione, gli orizzonti, le uscite in arrivo, i vincoli, cosa regge e cosa no, le decisioni aperte. Non riscriverla: parti da lì e chiudi ogni decisione aperta. Se una cifra della diagnosi contrasta con i dati, vincono i dati.",
  "In questo passo DECIDI I NUMERI e basta: la risposta è UN oggetto JSON con il solo campo `proposal`. Il testo per l'utente lo scriverai nel passo successivo, con questa proposta davanti: qui non c'è. Ogni \"rationale\" è breve, una o due frasi: il fatto della diagnosi o dei dati che decide quel numero. Dove le regole qui sotto dicono «di' nel testo» o «dillo», adesso prendi la decisione e annotala nel \"rationale\" che le corrisponde: a dirla per esteso pensa il passo successivo.",
  "Che cosa decidi: l'allocazione — ogni classe con la sua percentuale, i sotto-target di ogni classe (nome e % della classe), la liquidità come percentuale o come riserva fissa in euro; i ruoli di casa, fondi pensione e illiquidi che devono cambiare; gli obiettivi — per ogni obiettivo tenuto o nuovo a quali strumenti POSSEDUTI legarlo e con quale quota (percentuale dello strumento), coerente con la sua scadenza e priorità; le quote dello stesso strumento su più obiettivi non superano il 100%; un obiettivo che l'utente ha segnato da eliminare non compare. Per un obiettivo o un acquisto con una data decidi con che cosa si paga a quella data — gli strumenti legati, la riserva, il risparmio dei mesi prima — e se la somma ci arriva: se gli manca l'importo o la copertura scrivilo nel suo \"rationale\", e non lasciarlo fuori dal conto del risparmio. Poi i rischi e quando rivedere il piano (una data, motivata: di norma fra 1 e 3 anni, o prima se un obiettivo scade).",
  "Se i dati contengono il blocco IL PIANO IN VIGORE E IL PERCHÉ, è il piano che l'utente segue oggi e le ragioni di allora: non ripartire da zero. Tieni ciò che la diagnosi dice che regge ancora e cambia ciò che dice contraddetto.",
  '',
  'I campi di `proposal`:',
  PROPOSAL_SCHEMA_TEXT,
  PROPOSAL_RULES,
].join('\n');

const EXPLANATION_CONTRACT = [
  '# Cosa devi produrre',
  "Questo è il terzo di tre passi. Sotto i dati trovi LA DIAGNOSI del primo passo e LA PROPOSTA IN NUMERI che hai deciso nel secondo, su questi stessi dati. Adesso scrivi il testo della proposta per l'utente: markdown, in prosa, nessun oggetto JSON e nessun blocco di codice.",
  "I numeri sono decisi: percentuali, importi, date e nomi li copi dalla proposta come sono. Se scrivendo trovi che un numero non regge con i dati, non correggerlo in silenzio e non tacerlo: dillo sotto «Rischi e revisione» con il fatto che lo contraddice — la revisione che segue lo legge e lo può correggere. Non riscrivere la diagnosi: richiamane i fatti che decidono, uno per scelta.",
  'Le sezioni:',
  PROPOSAL_SECTIONS,
  '',
  "Se i dati contengono il blocco IL PIANO IN VIGORE E IL PERCHÉ, è il piano che l'utente segue oggi e le ragioni di allora: non ripartire da zero. Tieni ciò che la diagnosi dice che regge ancora, cambia ciò che dice contraddetto, e aggiungi la sezione **Rispetto al piano precedente** (fra «Cosa cambia rispetto a oggi» e «Rischi e revisione») che dice cosa confermi, cosa cambi e perché, richieste di modifica di allora comprese.",
  '',
  "Le regole con cui hai deciso i numeri dicono anche che cosa il testo deve dire: dove dicono «di' nel testo», «nel testo» o «dillo», il testo è questo. La proposta che leggi ha questi campi:",
  PROPOSAL_SCHEMA_TEXT,
  PROPOSAL_RULES,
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
 * What both halves of the strategy read, and the supervisor after them: the answers, the interview
 * (2026-11-08), the portfolio's data, the CASHFLOW 12 MESI block (2026-11), the plan in force and the previous
 * paths (2026-11-08), in this order. Built ONCE per path and kept (`run.ts`): the proposal and a «Riprova»
 * read the bytes the diagnosis read, so the cache answers and no figure moves between the two.
 */
export function buildStrategyContext(
  answers: AllocationAdviceAnswers,
  dataBlock: string,
  opts: { priorPlan?: AllocationAdvicePriorPlan | null; cashflowBlock?: string; interview?: AllocationAdviceInterview | null; previousPaths?: AllocationAdvicePreviousPaths | null } = {}
): string {
  const { priorPlan = null, cashflowBlock, interview = null, previousPaths = null } = opts;
  const previousBlock = formatPreviousPathsForPrompt(previousPaths);
  return [
    formatAnswersForPrompt(answers),
    ...interviewLines(interview, 'Tieni conto di queste risposte nella diagnosi e nella proposta.'),
    cashflowBlock ? DATA_INTRO : DATA_INTRO_WITHOUT_CASHFLOW,
    '',
    dataBlock,
    // Under the note every surface carries (owner, 2026-11-07); the blank lines are this prompt's own.
    ...(cashflowBlock ? ['', ...formatCashflowBlockSection(cashflowBlock).slice(0, 2)] : []),
    ...(priorPlan ? ['', formatPriorPlanForPrompt(priorPlan)] : []),
    ...(previousBlock ? ['', previousBlock] : []),
  ].join('\n');
}

/** The strategy's first half: the context, then its contract and its one instruction. `system` is the core alone. */
export function buildDiagnosisPrompt(context: string): ConsulentePromptParts {
  return {
    system: CONSULENTE_CORE,
    shared: context,
    userContent: [DIAGNOSIS_CONTRACT, '', 'Scrivi la diagnosi di questo investitore, come descritto.'].join('\n'),
  };
}

/** The strategy's second request, the numbers: the same context, then its contract, the diagnosis and its one instruction. */
export function buildProposalPrompt(context: string, diagnosisMarkdown: string): ConsulentePromptParts {
  return {
    system: CONSULENTE_CORE,
    shared: context,
    userContent: [
      NUMBERS_CONTRACT,
      '',
      '--- LA DIAGNOSI (scritta da te nel primo passo, su questi stessi dati) ---',
      diagnosisMarkdown,
      '',
      "Decidi i numeri dell'allocazione ottimale per questo investitore, come descritto nel contratto di risposta.",
    ].join('\n'),
  };
}

/** The strategy's third request, the text: the diagnosis and the numbers decided (`proposalBlock`, the proposal as its fenced block), never changed here. */
export function buildExplanationPrompt(context: string, diagnosisMarkdown: string, proposalBlock: string): ConsulentePromptParts {
  return {
    system: CONSULENTE_CORE,
    shared: context,
    userContent: [
      EXPLANATION_CONTRACT,
      '',
      '--- LA DIAGNOSI (scritta da te nel primo passo, su questi stessi dati) ---',
      diagnosisMarkdown,
      '',
      '--- LA PROPOSTA IN NUMERI (decisa da te nel secondo passo: non si cambia) ---',
      proposalBlock.trim(),
      '',
      'Scrivi il testo della proposta per questo investitore, come descritto.',
    ].join('\n'),
  };
}

// ─── 0. The interview (Opus 5.6, 2026-11-08) ─────────────────────────────────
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
  // A real path's twelve questions never asked what a dated purchase costs nor until when two instalments run
  // together, and the supervisor's two gravest points were exactly those (2026-12-08).
  "Gli impegni con una data: quando le risposte o i dati nominano una spesa, un acquisto, una vendita o una rata che comincia o finisce (un rogito, una casa da vendere, un mutuo che parte mentre un altro non è ancora chiuso, un'auto, un matrimonio), chiedi PRIMA di ogni altra cosa quello che manca fra importo, data e fonte dei soldi — il conto, una vendita, il risparmio dei mesi prima — e, quando due impegni si sovrappongono, fino a quando convivono. Senza quei tre dati la strategia non può dire se i soldi bastano: una domanda su una preferenza viene dopo. Un'entrata su cui il piano conta — il ricavato di una vendita, un'eredità, un premio — è un impegno con una data come gli altri: nella STESSA domanda chiedi quanto ed entro quando, perché una tornata dopo può non esserci, e fra le risposte metti «Non lo so ancora» — una data che manca è un dato, e la strategia lo userà per non contare su quei soldi prima che arrivino.",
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

/**
 * The listing an instrument is held on (2026-12-08: a real report named a trading currency the saved Milan listing
 * does not have). The block is the app's, the rule is the same for every user.
 */
const SAVED_LISTINGS_RULE =
  "Il blocco QUOTAZIONI SALVATE dice su quale listino e in quale valuta l'utente tiene ogni strumento: è quello che compra e che l'app prezza. Per uno strumento del blocco non scrivere una valuta di negoziazione, una borsa o un prezzo diversi dai suoi; se una fonte ne riporta altri per lo stesso strumento (per esempio la sua quotazione in dollari su un'altra borsa), di' che esistono e che quello dell'utente è il listino del blocco. La valuta di negoziazione non è la valuta degli investimenti del fondo: se parli del rischio di cambio, tienile distinte.";

/** The fields the block reads of an asset. */
type ListedAsset = { name: string; ticker?: string | null; type: string; currency?: string | null; currentPrice: number; quantity: number; createdEmpty?: boolean };

/** QUOTAZIONI SALVATE: every quoted instrument the user holds or created for a plan; '' with none. A bond's price is a percentage of par: not printed. */
export function formatSavedListings(assets: readonly ListedAsset[]): string {
  const price = (value: number) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4 }).format(value);
  const rows = assets
    .filter((asset) => ['stock', 'etf', 'bond', 'crypto', 'commodity'].includes(asset.type) && !!asset.ticker?.trim() && (asset.quantity > 0 || asset.createdEmpty === true))
    .map((asset) => [asset.name.trim(), asset.ticker!.trim(), (asset.currency ?? 'EUR').toUpperCase(), ...(asset.type !== 'bond' && asset.currentPrice > 0 ? [price(asset.currentPrice)] : [])].join(' · '));
  if (rows.length === 0) return '';
  return ["--- QUOTAZIONI SALVATE (il listino su cui l'utente tiene ogni strumento: ticker · valuta di negoziazione · ultimo prezzo salvato) ---", ...rows].join('\n');
}

/** PESI INTERNI CHE CAMBIANO: the app's sentences (`describeInnerWeightChange`) on the proposal under review; '' with none. */
function formatInnerWeights(sentences: readonly string[] | undefined): string {
  if (!sentences || sentences.length === 0) return '';
  return ["--- PESI INTERNI CHE CAMBIANO (calcolati dall'app sulla proposta qui sopra rispetto ai target di oggi: quello che «Applica» riscrive dentro le classi) ---", ...sentences].join('\n');
}

// ─── 2. Instruments (Sonnet 5.6 + web search) ────────────────────────────────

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
  "Per un sotto-target obbligazionario verifica anche la duration effettiva (o la scadenza media) di ogni ETF e scrivila in \"duration\" (anni): vale anche per gli ETF già posseduti, che il blocco OBBLIGAZIONI elenca senza duration; il «perché» della riga del sotto-target dice quale orizzonte deve coprire — un candidato la cui duration non lo copre non è un candidato.",
  "Per un sotto-target che chiede un titolo tenuto a scadenza, i candidati sono titoli di Stato (BTP, o BTP€i quando il «perché» della riga chiede la protezione dall'inflazione) quotati sulla borsa indicata o sul MOT che scadono entro l'anno nominato nel «perché» della riga del sotto-target, mai dopo, il più vicino a quell'anno per primo: verifica con la ricerca ISIN e data di scadenza e scrivi la data nella \"note\"; un titolo non ha \"duration\".",
  SAVED_LISTINGS_RULE,
  '',
  'Scrivi prima una breve nota in markdown (una riga per sotto-target: cosa hai trovato e cosa non hai potuto verificare), poi UN solo blocco di codice con linguaggio `instrument-candidates` con SOLO JSON valido, con questo schema:',
  CANDIDATES_SCHEMA_TEXT,
].join('\n');

/**
 * One line per sleeve the search must cover: a sub-target, or a class that has none. Each carries its «perché»
 * (2026-12-08): the numbers' request writes there the horizon a bond sleeve covers and the year a bond held to
 * maturity must expire by, and the search is given no other text of the strategy.
 */
function sleeveLines(proposal: AllocationAdviceProposal): string[] {
  const lines: string[] = [];
  const why = (rationale: string | undefined) => (rationale?.trim() ? ` | perché: ${rationale.trim().replace(/\s+/g, ' ')}` : '');
  for (const cls of proposal.classes) {
    const label = ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass;
    if (cls.subTargets.length === 0) {
      lines.push(`${cls.assetClass} (${label}): nessun sotto-target, cerca 1-3 strumenti per l'intera classe con sotto-target "${label}"${why(cls.rationale)}`);
      continue;
    }
    for (const sub of cls.subTargets) {
      lines.push(`${cls.assetClass} (${label}) › ${sub.name}: ${sub.targetPercentage}% della classe${sub.instrument ? ` | strumento indicato dalla strategia: ${sub.instrument}` : ''}${why(sub.rationale)}`);
    }
  }
  return lines;
}

/**
 * The sleeves of each of the search's two requests (2026-12-08, owner: twenty searches ran out on a lived
 * portfolio before its last instruments): the first half rounded up, in the proposal's order. A proposal with
 * one sleeve leaves the second half empty, and the run skips its call.
 */
export function instrumentSleeveHalves(proposal: AllocationAdviceProposal): [string[], string[]] {
  const lines = sleeveLines(proposal);
  const first = Math.ceil(lines.length / 2);
  return [lines.slice(0, first), lines.slice(first)];
}

/** `half`: the request's half of the sleeves (`instrumentSleeveHalves`); absent, every sleeve in one request. */
export function buildInstrumentsPrompt(answers: AllocationAdviceAnswers, proposal: AllocationAdviceProposal, holdingsBlock: string, userPins = '', half?: 1 | 2): AssistantPromptParts {
  const sleeves =
    half === undefined
      ? ['--- SOTTO-TARGET DA COPRIRE ---', ...sleeveLines(proposal)]
      : [
          `--- SOTTO-TARGET DA COPRIRE (parte ${half} di 2: gli altri sotto-target della proposta li copre un'altra richiesta, non cercarli e non scriverli nel blocco) ---`,
          ...instrumentSleeveHalves(proposal)[half - 1],
        ];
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

// ─── 3. Review (Opus 5.6) ─────────────────────────────────────────────────────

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
  // What «Applica» rewrites inside the classes (2026-12-08): a real report was silent on it.
  "Se nei dati c'è il blocco PESI INTERNI CHE CAMBIANO, l'app ha calcolato ogni sotto-target il cui peso dentro la sua classe cambia rispetto ai target di oggi, in euro: è quello che «Applica» riscrive. Nella sezione «L'allocazione proposta» riporta ogni riga del blocco con le sue cifre e di' in una frase perché quel peso cambia, senza ricalcolarle; se cambi le percentuali della strategia, di' che l'app ricalcola quelle cifre nella pagina.",
  '"plannedOutflows" si ricopia dalla strategia com\'è, salvo che il colloquio o una richiesta dell\'utente ne correggano la data o l\'importo.',
  SAVED_LISTINGS_RULE,
  PROPOSAL_SCHEMA_TEXT,
].join('\n');

/** What the review and a revision read beside the two agents' texts; every block is the app's, '' or absent when it has nothing. */
interface ReviewBlocks {
  interview?: AllocationAdviceInterview | null;
  accumulationPlan?: string;
  userPins?: string;
  exposure?: string;
  /** `describeInnerWeightChange`'s sentences on the proposal under review (2026-12-08). */
  innerWeights?: readonly string[];
  /** `formatSavedListings` (2026-12-08). */
  listings?: string;
}

const appBlocks = (opts: ReviewBlocks): string[] => [formatInnerWeights(opts.innerWeights), opts.listings ?? ''].filter((block) => block !== '').flatMap((block) => [block, '']);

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
  opts: ReviewBlocks = {}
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
    ...appBlocks(opts),
    "Riscrivi il report intero applicando l'ultima richiesta, come descritto.",
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}${REVISION_CONTRACT}`, userContent };
}

export function buildReviewPrompt(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  opts: ReviewBlocks = {}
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
    ...appBlocks(opts),
    'Scrivi il report finale come descritto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}`, userContent };
}

// ─── 3b. The supervisor (Fable 5.2) and the correction it asks (2026-12-08) ────
// A third reader on another model: the report's author cannot see its own blind spots, and the user is about
// to press a button that writes targets and a plan. It reads the context the strategy read, the instruments and
// the finished report — never the strategy's text nor the diagnosis (an explanation of the mistake argues for
// it) and never the operating plan, written after it. Its system is its own: the Consulente's core says «proponi».

const SUPERVISOR_CORE = [
  '# Ruolo',
  "Sei il supervisore del Consulente di Net Worth Tracker. Il Consulente è un percorso in cui un altro modello legge il portafoglio, le entrate e le uscite di un investitore italiano self-directed, lo intervista e scrive un report con una proposta di allocazione; se l'utente preme «Applica», l'app scrive i target della proposta e crea un piano di accumulo. Tu sei il secondo lettore: hai gli stessi dati e il report finito, non il ragionamento di chi l'ha scritto. Servi a trovare ciò che l'autore non può vedere da sé — un conto che non torna, un fatto dato per certo, un obiettivo lasciato scoperto — prima che l'utente applichi.",
  "Non riscrivi il report e non proponi un'altra allocazione: una scelta difendibile che avresti fatto diversamente non è un punto. Non sei un consulente finanziario regolamentato.",
  'Rispondi in italiano. Valute in formato italiano (es. €1.234), percentuali con la virgola.',
  '',
  '# Cosa cercare',
  'Rileggi il report contro i dati, le risposte e il colloquio, una sezione alla volta, rifacendo i conti che contano. I generi di errore che pesano di più:',
  "- impegni che per un periodo CONVIVONO contati come se uno sostituisse l'altro (due rate di mutuo fino alla vendita di una casa, un affitto insieme a una rata), e il risparmio mensile che il report usa senza toglierli;",
  '- un obiettivo o un acquisto con una data ma senza importo, o senza che il report dica con che cosa si paga a quella data;',
  '- la rata o il risparmio mandati verso classi che nessun obiettivo chiede, mentre gli acquisti degli obiettivi restano senza copertura;',
  "- un'affermazione che non si può verificare perché le manca il tempo o la cifra («ci si arriva accumulando, senza vendere», senza dire in quanto tempo e con quale versamento);",
  '- un fatto dato per certo che i dati non danno: un premio a scadenza su più unità di quelle che il blocco OBBLIGAZIONI indica, o su un acquisto ancora da fare, una cedola, una duration, una valuta di negoziazione diversa da quella del blocco QUOTAZIONI SALVATE, un costo fiscale;',
  "- il testo e la proposta strutturata (il blocco `allocation-proposal`, cioè ciò che «Applica» scrive) che dicono cose diverse su percentuali, strumenti, obiettivi o date; due sezioni che si contraddicono; cifre diverse da quelle dei blocchi che l'app ha calcolato (ESPOSIZIONE REALE, PESI INTERNI CHE CAMBIANO);",
  "- una risposta dell'utente o del colloquio ignorata o contraddetta senza dirlo; un vincolo che ha posto e che la proposta non rispetta;",
  '- un rischio concreto di QUESTO piano che il report tace.',
  'Sono esempi del genere di cosa, non una lista da spuntare: segnala anche ciò che non vi rientra, e non segnalare nulla solo perché somiglia a una voce.',
  '',
  '# Cosa non è un punto',
  "- Il piano operativo (versamento, mesi, quote, vendite) viene scritto DOPO di te: il report rimanda apposta alla pagina «Il piano operativo» per durata e rate. È un punto invece una durata o una rata che il report afferma e che i dati smentiscono.",
  "- Lo stile, la lunghezza, l'ordine delle sezioni.",
  "- Un dato che non puoi verificare con ciò che hai davanti: scrivilo come cosa da verificare, «lieve», senza affermarne l'errore.",
  `- Un fatto che l'app ha dato all'autore: il tetto ordinario di deduzione dei contributi a un fondo pensione è di ${PENSION_CEILING_NOW} l'anno dal 2026 (${PENSION_CEILING_BEFORE} fino al 2025), e chi ha iniziato a lavorare dal 2007 può dedurre di più nei vent'anni dopo i primi cinque di adesione, senza una cifra nei dati. Un report che lo dice così non sbaglia: è un punto una cifra diversa da queste.`,
  // Owner, 2026-12-08: the code a user saves on a retail government bond is the quoted one, not the one of the
  // placement that carries the premium (`BOND_PREMIUM_NOTE`). The first wording of the list above asked to doubt a
  // premium «il cui codice salvato non lo prevede»: the mistake of the report it was written against, not a finding.
  "- Un fatto che l'app ha dato all'autore: il premio finale di un titolo del blocco OBBLIGAZIONI, sulle unità che il blocco indica. L'ISIN salvato è quello con cui il titolo è quotato, e un titolo di Stato collocato con un codice suo e quotato con un altro non perde per questo il premio: un report che lo conta su quelle unità non sbaglia. È un punto invece un report che nega quel premio o lo mette in dubbio per via del codice.",
  '',
  '# Come scrivere un punto',
  'Ogni punto regge da solo, per un lettore che non ha i dati sotto gli occhi:',
  '- `what`: cosa non torna, citando la frase o la cifra del report e il dato che la smentisce o che manca (una o due frasi);',
  '- `why`: perché pesa sul piano di questo investitore, cioè cosa succede se applica così (una o due frasi);',
  '- `verify`: cosa va verificato o deciso, scritto in modo che chi corregge sappia quale conto rifare;',
  "- `severity`: «grave» se applicando così l'utente può mancare un obiettivo, restare senza i soldi per un impegno o decidere su un fatto falso; «medio» se un conto o una scelta va rifatta prima di applicare, ma il piano non si ribalta; «lieve» per un'imprecisione, una formulazione ambigua, una verifica consigliata che non cambia la proposta.",
  "Un punto «medio» o «grave» fa riscrivere il report una volta, in automatico: usali quando la correzione cambierebbe ciò che l'utente fa, e «lieve» per il resto. Se il report regge, `findings` è vuota: un report senza punti è una risposta buona quanto una lista.",
  '',
].join('\n');

const SUPERVISOR_CONTRACT = [
  '# Cosa devi produrre',
  `La risposta è UN oggetto JSON con due campi, in quest'ordine: \`summary\` — una o due frasi per l'utente, in seconda persona, sul report nel suo insieme — e \`findings\`, i punti dal più pesante: al massimo ${SUPERVISOR_MAX_FINDINGS}, quelli oltre vengono scartati.`,
].join('\n');

/**
 * The reading is two requests (owner, 2026-12-22: in one it took 253 of the function's 300 s, on data half the size of
 * a real path's). Each half hunts its own kinds of mistake among the core's; the second reads the first's points.
 */
const SUPERVISOR_HALF: Record<1 | 2, string> = {
  1: [
    '# La tua metà: i conti e i fatti',
    "La lettura è divisa in due richieste, e questa è la prima. Tra i generi di errore descritti sopra cerca questi: gli impegni che convivono contati come se uno sostituisse l'altro; le affermazioni senza il tempo o la cifra che le renderebbe verificabili; i fatti dati per certi che i dati non danno; il testo, la proposta strutturata, le sezioni e i blocchi dell'app che dicono cose diverse. Rifai i conti da cui il piano dipende.",
    "Gli obiettivi scoperti, la destinazione del risparmio, le risposte dell'utente e i rischi taciuti li legge la seconda richiesta: non cercarli qui. `summary` riguarda i conti e i fatti.",
    '',
  ].join('\n'),
  2: [
    '# La tua metà: gli obiettivi e le scelte',
    "La lettura è divisa in due richieste, e questa è la seconda. Tra i generi di errore descritti sopra cerca questi: un obiettivo o un acquisto senza importo o senza copertura alla sua data; la rata o il risparmio mandati dove nessun obiettivo chiede; una risposta o un vincolo dell'utente ignorati o contraddetti; un rischio concreto di questo piano che il report tace; e ciò che non rientra in nessun genere.",
    "I conti e i fatti li ha già letti la prima richiesta: i suoi punti sono sotto «PUNTI GIÀ SEGNALATI». Non ripeterli e non rifare quei conti: usane le cifre. Se un punto nuovo dipende da uno di quelli, dillo con il suo codice. `summary` riguarda il report nel suo insieme e tiene conto anche di quei punti.",
    '',
  ].join('\n'),
};

const SUPERVISOR_RECHECK_CONTRACT = [
  '# La seconda lettura',
  "Hai già letto questo report una volta e hai segnalato dei punti; chi l'ha scritto lo ha riscritto su tua richiesta. Adesso leggi il report CORRETTO.",
  "La risposta è UN oggetto JSON con due campi, in quest'ordine: `outcomes` e `newFindings`.",
  "- `outcomes`: per OGNI punto dell'elenco «PUNTI MANDATI IN CORREZIONE» il suo `id`, `outcome` — «fixed» se il report corretto lo risolve, anche mostrando con i dati che il punto non reggeva; «open» se resta — e `note`: una frase che dice dove il report corretto lo risolve, o cosa manca ancora. Rifai il conto: una sezione che dichiara la correzione non basta, se la cifra non è cambiata dove serve.",
  `- \`newFindings\`: solo ciò che la correzione stessa ha rotto o introdotto, scritto come un punto (al massimo ${SUPERVISOR_MAX_NEW_FINDINGS}, quelli oltre vengono scartati). Non ripetere i punti dell'elenco né altri punti che il report aveva già prima. Se la correzione non ha rotto nulla, è vuota.`,
  "Non ci sarà un'altra correzione: un punto «open» resta segnalato all'utente, che decide.",
].join('\n');

/** What the supervisor reads beside the context: the search's result and the app's own blocks on the report's proposal. */
export interface SupervisorBlocks {
  instrumentsMarkdown: string;
  candidates: InstrumentCandidates | null;
  accumulationPlan?: string;
  userPins?: string;
  exposure?: string;
  innerWeights?: readonly string[];
  listings?: string;
}

function supervisorBody(context: string, report: string, blocks: SupervisorBlocks): string[] {
  return [
    context,
    '',
    '--- STRUMENTI TROVATI (un altro agente, con ricerca web) ---',
    blocks.instrumentsMarkdown,
    blocks.candidates ? '' : "NOTA: la ricerca non ha prodotto un blocco strutturato valido; c'è solo il suo testo.",
    '',
    ...(blocks.accumulationPlan ? [blocks.accumulationPlan, ''] : []),
    ...(blocks.userPins ? [blocks.userPins, ''] : []),
    ...(blocks.exposure ? [blocks.exposure, ''] : []),
    ...appBlocks(blocks),
    '--- IL REPORT DA RILEGGERE ---',
    report,
    '',
  ];
}

/**
 * A half of the first reading: the context the strategy read, the instruments, the app's blocks, the finished report —
 * and, for the second half, the points of the first (`found`; absent for the first).
 */
export function buildSupervisorPrompt(context: string, report: string, blocks: SupervisorBlocks, found?: readonly SupervisorFinding[]): AssistantPromptParts {
  return {
    system: `${SUPERVISOR_CORE}\n${SUPERVISOR_HALF[found ? 2 : 1]}\n${SUPERVISOR_CONTRACT}`,
    userContent: [
      ...supervisorBody(context, report, blocks),
      ...(found ? ['--- PUNTI GIÀ SEGNALATI (dalla prima richiesta) ---', found.length > 0 ? describeCorrectionRequest(found) : 'Nessuno.', ''] : []),
      'Rileggi il report per la tua metà e scrivi i punti, come descritto.',
    ].join('\n'),
  };
}

/** The second reading: the same material with the CORRECTED report, and the points the correction was asked to fix. */
export function buildSupervisorRecheckPrompt(context: string, correctedReport: string, points: readonly SupervisorFinding[], blocks: SupervisorBlocks): AssistantPromptParts {
  return {
    system: `${SUPERVISOR_CORE}\n${SUPERVISOR_RECHECK_CONTRACT}`,
    userContent: [
      ...supervisorBody(context, correctedReport, blocks),
      '--- PUNTI MANDATI IN CORREZIONE (dalla tua prima lettura) ---',
      describeCorrectionRequest(points),
      '',
      'Rileggi il report corretto e rispondi punto per punto, come descritto.',
    ].join('\n'),
  };
}

/**
 * The correction is two requests (2026-12-08: one that verified the points AND rewrote the report took 237 of
 * the function's 300 s on the mirror, most of it reasoning). The first half's addendum to the review's contract:
 * the supervisor's points are hypotheses to check on the data, and what changes is written in prose — the review's
 * contract stays above it as the frame the rewrite will have to fit.
 */
const REMEDIES_CONTRACT = [
  '',
  '# La verifica dei punti del supervisore',
  'Un secondo lettore su un altro modello, il supervisore, ha riletto il report contro i dati e segnala i punti qui sotto. Sono ipotesi motivate, non ordini: verifica ciascuna sui dati che hai davanti.',
  "In QUESTO passo non riscrivi il report e non scrivi l'oggetto di risposta descritto sopra: lo farà il passo successivo, che leggerà quello che scrivi qui e dovrà rispettare quel contratto. Scrivi solo, in prosa, per ogni punto con il suo codice (P1, P2…):",
  '- se regge o no, con il dato che lo conferma o lo esclude;',
  '- se regge, la correzione: il conto rifatto per intero, con le cifre di prima e di adesso, e cosa cambia nel report (quali sezioni, quali affermazioni) e nella `proposal` (quali pesi, sotto-pesi, versamenti, acquisti, date), con i valori nuovi.',
  "Chiudi con «Cosa cambia nella proposta»: l'elenco completo dei valori nuovi, coerenti tra loro (le classi sommano a 100, i sotto-target alla loro classe), oppure «niente» se nessun punto regge. Non introdurre cambi che nessun punto chiede. Un sotto-target che porta scelte dell'utente non si toglie e non si rinomina.",
].join('\n');

/** The second half's addendum: the remedies are decided, the report is rewritten on them and says who asked. */
const CORRECTION_CONTRACT = [
  '',
  '# La correzione chiesta dal supervisore',
  "Un secondo lettore su un altro modello, il supervisore, ha riletto il report contro i dati e segnala i punti qui sotto. Li hai già verificati uno per uno sui dati nel passo precedente: le tue conclusioni sono sotto «LE CORREZIONI DECISE». Applicale: dove un punto regge, correggi il testo e la `proposal` con le cifre decise; dove non regge, lascia com'è e di' con quale dato lo escludi. Se riscrivendo un conto delle correzioni non torna sui dati, rifallo e scrivi la cifra giusta.",
  "Riscrivi il report INTERO con le stesse sette sezioni. Subito dopo «In una frase» scrivi SEMPRE una sezione in più, «Le correzioni del supervisore»: apri dicendo che il report è stato riletto da un secondo modello e corretto su sua richiesta; poi, per ogni punto con il suo codice (P1, P2…), cosa hai cambiato, con le cifre di prima e di adesso, oppure perché non l'hai cambiato. Non introdurre cambi che nessun punto chiede. La `proposal` riflette il report corretto. Un sotto-target che porta scelte dell'utente non si toglie e non si rinomina.",
].join('\n');

type CorrectionBlocks = ReviewBlocks & { context?: string | null };

/**
 * What both halves of the supervisor's one correction read (2026-12-08): the review's material — the same
 * strategy and instruments — with the report and the points that are not «lieve». Unlike a user's revision
 * they read the context the strategy read, when the run still has it: a point says «redo this sum», and the
 * sum's terms are there. `remedies`: what the first half decided, for the second.
 */
function correctionMaterial(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  previousReport: string,
  points: readonly SupervisorFinding[],
  remedies: string | null,
  opts: CorrectionBlocks
): string[] {
  return [
    // The context opens with the answers: without it they are printed alone, as the review reads them.
    ...(opts.context ? ['--- I DATI SU CUI È NATO IL REPORT ---', opts.context, ''] : [formatAnswersForPrompt(answers)]),
    '--- STRATEGIA PROPOSTA (primo agente) ---',
    strategyMarkdown,
    '',
    '--- STRUMENTI TROVATI (secondo agente, con ricerca web) ---',
    instrumentsMarkdown,
    candidates ? '' : 'NOTA: il secondo agente non ha prodotto un blocco strutturato valido; usa solo il suo testo.',
    '',
    '--- IL REPORT DA CORREGGERE ---',
    previousReport,
    '',
    '--- I PUNTI DEL SUPERVISORE ---',
    describeCorrectionRequest(points),
    '',
    ...(remedies ? ['--- LE CORREZIONI DECISE (scritte da te nel passo precedente, su questi stessi dati) ---', remedies, ''] : []),
    ...(opts.accumulationPlan ? [opts.accumulationPlan, ''] : []),
    ...(opts.userPins ? [opts.userPins, ''] : []),
    ...(opts.exposure ? [opts.exposure, ''] : []),
    ...appBlocks(opts),
  ];
}

/** The correction's first half: each point verified on the data and what changes, in prose. */
export function buildRemediesPrompt(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  previousReport: string,
  points: readonly SupervisorFinding[],
  opts: CorrectionBlocks = {}
): AssistantPromptParts {
  const userContent = [
    ...correctionMaterial(answers, strategyMarkdown, instrumentsMarkdown, candidates, previousReport, points, null, opts),
    'Verifica ogni punto del supervisore sui dati e scrivi le correzioni, come descritto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}${REMEDIES_CONTRACT}`, userContent };
}

/** The correction's second half: the report rewritten whole on the remedies the first half wrote. */
export function buildCorrectionPrompt(
  answers: AllocationAdviceAnswers,
  strategyMarkdown: string,
  instrumentsMarkdown: string,
  candidates: InstrumentCandidates | null,
  previousReport: string,
  points: readonly SupervisorFinding[],
  remedies: string,
  opts: CorrectionBlocks = {}
): AssistantPromptParts {
  const userContent = [
    ...correctionMaterial(answers, strategyMarkdown, instrumentsMarkdown, candidates, previousReport, points, remedies, opts),
    'Riscrivi il report intero applicando le correzioni decise, come descritto.',
  ].join('\n');
  return { system: `${CONSULENTE_CORE}\n${REVIEW_CONTRACT}${CORRECTION_CONTRACT}`, userContent };
}

// ─── 4. The operating plan (Opus 5.6, 2026-11-19) ────────────────────────────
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
  /** The certain outflows still to pay (2026-12-08): held aside on top of the reserve. */
  heldAside?: readonly PlannedOutflow[];
}): string {
  const { facts, firstMonthLabel, investmentAccount, accountsEur, reserveEur } = input;
  const heldAside = input.heldAside ?? [];
  const cashEur = investmentAccount ? investmentAccount.balanceEur : accountsEur;
  const keptEur = reserveEur + heldAside.reduce((sum, outflow) => sum + outflow.amountEur, 0);
  const above = cashEur - keptEur;
  const lines = [
    '--- DATI PER IL PIANO OPERATIVO ---',
    `Mese 1 del piano: ${firstMonthLabel}.`,
    investmentAccount
      ? `Conto per gli investimenti: ${investmentAccount.name.trim()}, saldo ${euroWhole(investmentAccount.balanceEur)}.`
      : `Conto per gli investimenti: non impostato: i conti liquidi sommano ${euroWhole(accountsEur)}.`,
    ...(heldAside.length > 0
      ? [
          `Uscite certe ancora da pagare dal conto, tenute da parte oltre la riserva: ${heldAside.map((outflow) => `${outflow.label.trim()} ${euroWhole(outflow.amountEur)} entro il ${formatIsoDay(outflow.dateIso)}`).join('; ')}.`,
          `Riserva di liquidità dell'allocazione proposta: ${euroWhole(reserveEur)}. Con le uscite certe il piano non spende ${euroWhole(keptEur)}: ${above >= 0 ? `sopra ci sono ${euroWhole(above)}` : `mancano ${euroWhole(-above)}`}.`,
        ]
      : [`Riserva di liquidità dell'allocazione proposta: ${euroWhole(reserveEur)}. ${above >= 0 ? `Sopra la riserva ci sono ${euroWhole(above)}.` : `Mancano ${euroWhole(-above)} alla riserva.`}`]),
    // The count is the reconcile's (`refillReserve`): the model is told the rule, never asked the arithmetic.
    ...(above < 0 ? ["Finché manca qualcosa le rate non comprano: prima le vendite del mese, poi i versamenti ricostituiscono quello che manca, e il piano compra dal mese dopo. Le rate che servono le conta l'app."] : []),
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
  '  "reviewMonth"?: number (il mese del piano in cui riguardare quote e rata, se ha senso riguardarle prima della fine: "reviewMonth" cade in un mese in cui il piano compra, mai mentre le rate ricostituiscono ancora la riserva),',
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
  "- Il piano compra dal conto per gli investimenti e non scende mai sotto la riserva scritta nel blocco: se alla riserva manca qualcosa, le vendite e i primi versamenti la ricostituiscono prima che il piano compri (lo fa l'app, anche con una vendita in un mese successivo). Le uscite certe scritte nel blocco sono tenute da parte oltre la riserva: nemmeno quelle si investono. Tienine conto nella durata e nel versamento, di' in \"summary\" che le prime rate ricostituiscono la riserva quando il blocco dice che manca qualcosa, e non proporre di spendere la riserva.",
  // The keys stay in the fields (2026-12-08): a real plan showed «(N2)» in a departure.
  '- Nei testi ("summary", "reason", "reviewReason", "departures") chiama ogni strumento con il suo nome: le chiavi stanno solo in "ref" e in "reinvestInto".',
  "- Le quote da vendere non superano quelle possedute. Non scrivere prezzi né importi che non siano nei campi: gli importi delle rate li calcola l'app dai tuoi campi.",
  // The lot of a single bond (owner, 2026-11-23): the rule is the same for every user, each lot sits in the facts block.
  "- Un'obbligazione singola si compra e si vende a tagli, scritti nel blocco in quote («taglio minimo N quote», e «poi multipli di M» quando il passo è più piccolo): la posizione non resta sotto il taglio minimo e ogni ordine è un multiplo del passo. L'app la compra nel mese in cui la sua quota accumulata arriva a un ordine possibile, non ogni mese. Non dare un peso \"buy\" a un'obbligazione la cui quota nell'intero piano (il suo peso × il versamento × i mesi in cui il piano compra — quelli che restano tolte le rate che ricostituiscono la riserva —, più la sua parte della liquidità sopra la riserva) resta sotto il taglio: mettila \"hold\" oppure allunga il piano, e dillo in \"departures\". \"sellQuantity\" di un'obbligazione è un multiplo del passo che lascia almeno il taglio minimo, oppure tutte le quote.",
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
