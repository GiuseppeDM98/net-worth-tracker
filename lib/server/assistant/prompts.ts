/**
 * Assistant Prompt Builders
 *
 * Constructs structured prompts for each assistant mode before sending to Anthropic.
 * Separating prompt construction from streaming lets us unit-test prompts independently
 * and keep anthropicStream.ts focused on the HTTP/SSE layer.
 *
 * Each builder returns { system, userContent } instead of one combined string:
 * - `system` is byte-identical across every request of that mode (role, domain
 *   vocabulary, data-integrity rules, web-search policy, the style of a figure,
 *   and the answer contract — `buildAssistantSystem`) — cacheable as a system block, though
 *   anthropicStream.ts deliberately sends it without `cache_control` (see there).
 * - `userContent` carries everything that changes per request: the period label,
 *   the numeric data bundle, memory, and the user's question.
 */

import { AssistantMemoryItem, AssistantMode, AssistantMonthContextBundle, AssistantPreferences, AssistantTodayContext } from '@/types/assistant';
import { ACCRUED_DIVIDEND_TYPE } from '@/lib/utils/accruedRows';
import { getAssistantPeriodLabel } from '@/lib/utils/assistantPeriodLabel';
import { EXPENSE_PROPOSAL_LANGUAGE, EXPENSE_PROPOSALS_MAX_PER_MESSAGE } from '@/lib/utils/expenseProposal';
import { ASSISTANT_QUESTION_MAX_PER_MESSAGE } from '@/lib/utils/questionSet';
import { TRADE_PROPOSAL_LANGUAGE, TRADE_PROPOSALS_MAX_PER_MESSAGE } from '@/lib/utils/tradeProposalBlock';
import { ASSET_PROPOSAL_LANGUAGE, ASSET_PROPOSALS_MAX_PER_MESSAGE } from '@/lib/utils/assetProposalBlock';
import { LAST_DAY_OF_MONTH, MAX_RECURRENCE_OCCURRENCES } from '@/lib/utils/recurrenceDates';
import { GoalVerdict } from '@/lib/utils/goalTrajectory';
import { MONTH_NAMES } from '@/lib/constants/months';
import { ASSET_CLASS_LABELS, ASSET_CLASS_SEQUENCE } from '@/lib/utils/allocationUtils';
import {
  HOLDING_ROLE_LABELS,
  ledgerTypeLabel,
  type AssistantDividendRow,
  type AssistantPortfolioContext,
} from '@/lib/utils/assistantPortfolioContext';

/**
 * The class as the app names it on screen. The blocks below are quoted back to the user in
 * Italian prose, so handing the model 'realestate' or 'trendFollowing' is how a Firestore key
 * ends up in an answer — and «dell'trendFollowing» is not a sentence in any language.
 */
function assetClassLabel(assetClass: string): string {
  return ASSET_CLASS_LABELS[assetClass] ?? assetClass;
}

function eur(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

/** «+900 €», «−1000 €», «0 €»: a part of a change, always with its sign. */
function signedEur(value: number): string {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${eur(Math.abs(rounded))}`;
}

/**
 * The period's change split as Storico's Driver splits it (2026-11-16): the parts add up to the
 * change, so the model reads the market from them instead of estimating it by difference.
 */
function formatNetWorthDrivers(d: NonNullable<AssistantMonthContextBundle['netWorthDrivers']>): string[] {
  const lines = ['--- DA DOVE VIENE LA VARIAZIONE (il calcolo del Driver di Storico: le parti sommano alla variazione) ---'];
  lines.push(`Variazione: ${signedEur(d.total)}`);
  lines.push(`Risparmio dal cashflow: ${signedEur(d.savings)}`);
  lines.push(
    `Mercato: ${signedEur(d.market)} (${d.isMarketMeasured ? 'misurato strumento per strumento' : 'stimato: non ogni mese del periodo è misurato strumento per strumento'})`
  );
  if (Math.round(d.taxes) !== 0) lines.push(`Tasse stimate sulle vendite: ${signedEur(-d.taxes)}`);
  if (Math.round(d.debtRepaid) !== 0) lines.push(`Debito rimborsato: ${signedEur(d.debtRepaid)}`);
  lines.push(`Versati nei fondi pensione: ${signedEur(d.pensionContributions)}`);
  if (Math.round(d.other) !== 0) {
    const causes = [
      [d.otherProperties, 'valore degli immobili'],
      [d.otherPension, 'fondi pensione'],
      [d.otherHoldings, 'strumenti'],
      [d.otherAccounts, 'conti'],
    ]
      .filter(([value]) => Math.round(value as number) !== 0)
      .map(([value, label]) => `${label} ${signedEur(value as number)}`);
    lines.push(`Altre variazioni: ${signedEur(d.other)}${causes.length > 0 ? ` (${causes.join(', ')})` : ''}`);
  }
  lines.push('Usa queste parti per dire quanto viene dal mercato: non stimarlo per differenza.');
  return lines;
}

function pct(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

/**
 * Formats a share of a total (0-100), with no leading sign.
 *
 * Distinct from pct() on purpose: pct() always prepends '+' because it renders a
 * *change*. Reusing it for a share would print "+18,2% delle uscite", which reads
 * as growth rather than a proportion.
 */
function share(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

/** Pluralises the transaction count — "1 transazioni" is a phrasing the model copies. */
function txn(count: number): string {
  return `${count} ${count === 1 ? 'transazione' : 'transazioni'}`;
}

// Safety valve on the subcategory rows rendered into the prompt. Never reached with a
// realistic taxonomy (~120 rows over five years of history); it exists so a pathological
// account cannot blow up the context window. When it DOES trip, the omission is stated
// in the text — a silent cap is precisely the defect this whole section replaces.
const MAX_SUBCATEGORY_ROWS_IN_PROMPT = 150;

/**
 * Verdict wording for the goals section.
 *
 * Deliberately NOT the chip labels from `goalVerdictMeta.tsx`: a chip has three words
 * of room and a reader who can see the deadline next to it, while the model reads one
 * line of prose and needs the reason spelled out.
 */
const GOAL_VERDICT_PROMPT_LABELS: Record<GoalVerdict, string> = {
  reached: 'raggiunto',
  onTrack: 'in linea con la scadenza al ritmo attuale',
  offTrack: 'in ritardo: al ritmo attuale non arriva al target entro la scadenza',
  noDeadline: 'senza scadenza: il ritmo non è giudicabile',
  noTarget: 'aperto: nessun importo target definito',
};

const MEMORY_CATEGORY_LABELS: Record<AssistantMemoryItem['category'], string> = {
  goal: 'Obiettivi finanziari',
  preference: 'Preferenze',
  risk: 'Profilo di rischio',
  fact: 'Fatti utili',
};

/**
 * Result of every prompt builder in this module.
 *
 * `system` is safe to send as a cached content block: it never interpolates
 * per-request data, so it stays byte-identical across users and turns for the
 * same mode. `userContent` is the per-request message and must never be cached.
 */
export interface AssistantPromptParts {
  system: string;
  userContent: string;
}

/**
 * Serialises active memory items into a structured text block for the prompt.
 * Only active items are included — archived ones are excluded.
 * Returns an empty string when there are no items to inject.
 */
export function formatMemoryForPrompt(items: AssistantMemoryItem[]): string {
  const active = items.filter((item) => item.status === 'active');
  if (active.length === 0) return '';

  // Group by category preserving canonical order
  const order: AssistantMemoryItem['category'][] = ['goal', 'preference', 'risk', 'fact'];
  const lines: string[] = ['--- COSA SAI GIÀ SULL\'INVESTITORE (memoria persistente) ---'];

  for (const cat of order) {
    const group = active.filter((i) => i.category === cat);
    if (group.length === 0) continue;
    lines.push(`${MEMORY_CATEGORY_LABELS[cat]}:`);
    for (const item of group) {
      lines.push(`- ${item.text}`);
    }
  }

  lines.push('Usa questi fatti per personalizzare la risposta quando sono pertinenti.');
  return lines.join('\n');
}

/**
 * Renders the Goal-Based Investing section, including its two absence cases.
 *
 * The section always exists. `goals === null` (feature off, or no goal document)
 * and an empty goal list are DIFFERENT states and both are said out loud, because
 * an LLM cannot tell either of them from "this data was not sent to me" — and once
 * it cannot, the data-integrity rules make it answer "N/D" about a feature the user
 * may simply not have turned on.
 *
 * Returns the lines to append, trailing blank line included.
 */
function formatGoalsSection(goals: (AssistantMonthContextBundle['goals'] & { coverage?: AssistantPortfolioContext['goalCoverage'] }) | null): string[] {
  const lines: string[] = ['--- OBIETTIVI DI INVESTIMENTO (Goal-Based Investing) ---'];

  if (!goals || !goals.enabled) {
    lines.push(
      "Goal-Based Investing non attivo: l'utente non usa questa funzionalità, quindi non ha obiettivi di investimento configurati. Non è un dato mancante."
    );
    lines.push('');
    return lines;
  }

  // What no goal holds — the same figure FIRE › Obiettivi prints as «Non assegnato» (2026-10-20);
  // with no goal yet it is the whole held portfolio, and saying so is the point.
  const coverageLine = goals.coverage
    ? `Non assegnato a nessun obiettivo: ${eur(goals.coverage.freeEur)} su ${eur(goals.coverage.totalEur)} di strumenti posseduti (un immobile al netto del mutuo che lo finanzia; mutui e prestiti non sono strumenti); assegnato ${eur(goals.coverage.assignedEur)}. Ogni riga del blocco STRUMENTI dice la sua quota libera: somma quelle, non i valori.`
    : null;

  if (goals.items.length === 0) {
    lines.push('Funzionalità attiva ma nessun obiettivo ancora creato.');
    if (coverageLine) lines.push(coverageLine);
    lines.push('');
    return lines;
  }

  lines.push(
    `Elenco completo (${goals.items.length}). Il "valore attuale" è la quota di portafoglio assegnata all'obiettivo, non un conto separato: una quota è una parte di uno strumento, scritta dall'utente in percentuale o in quote (euro per un conto o un immobile) e già convertita in euro qui.`
  );

  for (const goal of goals.items) {
    const parts: string[] = [`valore attuale ${eur(goal.currentValue)}`];

    if (goal.targetAmount != null) {
      // Never «100,0% raggiunto» while something is missing, as the page (`wholeProgressPct`): one decimal here.
      const reachedPct = goal.targetAmount > 0 ? (goal.currentValue / goal.targetAmount) * 100 : 0;
      const progress = reachedPct < 100 ? Math.min(99.9, reachedPct) : reachedPct;
      parts.push(`target ${eur(goal.targetAmount)} (${share(progress)} raggiunto)`);
    } else {
      parts.push('nessun importo target (obiettivo aperto)');
    }

    parts.push(goal.targetDateIso ? `scadenza ${goal.targetDateIso}` : 'nessuna scadenza');
    parts.push(`priorità ${goal.priority}`);

    if (goal.monthlyContribution != null) {
      parts.push(`contributo mensile pianificato ${eur(goal.monthlyContribution)}`);
    }

    lines.push(`${goal.name} [id ${goal.id}]: ${parts.join(' | ')}`);

    if (goal.verdict) {
      lines.push(`  › stato: ${GOAL_VERDICT_PROMPT_LABELS[goal.verdict]}`);
    }

    if (goal.deadlinePassed) lines.push('  › scadenza già passata: nessun versamento mensile può più rispettarla');

    // A projection as the pace below is, with the same return printed beside it.
    if (goal.projectedArrival) {
      const { date, monthsLate } = goal.projectedArrival;
      const assumption = goal.assumedAnnualReturn != null ? ` (proiezione, ipotizzando un rendimento nominale del ${share(goal.assumedAnnualReturn)} annuo)` : ' (proiezione)';
      const late = monthsLate !== null ? `, ${monthsLate} ${monthsLate === 1 ? 'mese' : 'mesi'} dopo la scadenza` : '';
      lines.push(
        date === null
          ? '  › al ritmo attuale non arriva mai al target'
          : `  › arrivo al target al ritmo attuale: ${MONTH_NAMES[date.month - 1].toLowerCase()} ${date.year}${late}${assumption}`
      );
    }

    // The required pace, stated as a projection and never as a measurement — the
    // assumed return is printed next to it so the model can qualify it instead of
    // presenting an annuity calculation as an observed fact.
    if (goal.requiredMonthlyContribution != null) {
      const assumption =
        goal.assumedAnnualReturn != null
          ? ` (proiezione, ipotizzando un rendimento nominale del ${share(goal.assumedAnnualReturn)} annuo)`
          : ' (proiezione)';
      lines.push(
        goal.requiredMonthlyContribution > 0
          ? `  › versamento mensile necessario per arrivare al target entro la scadenza: ${eur(goal.requiredMonthlyContribution)}${assumption}`
          : `  › nessun altro versamento necessario: il capitale già assegnato basta a raggiungere il target entro la scadenza${assumption}`
      );
    }

    if (goal.projectedValueAtDeadline != null) {
      lines.push(
        `  › valore proiettato alla scadenza al ritmo attuale: ${eur(goal.projectedValueAtDeadline)}`
      );
    }

    if (goal.recommendedAllocation && Object.keys(goal.recommendedAllocation).length > 0) {
      const mix = Object.entries(goal.recommendedAllocation)
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([assetClass, percentage]) => `${assetClassLabel(assetClass)} ${percentage}%`)
        .join(', ');
      lines.push(`  › allocazione consigliata per questo obiettivo: ${mix}`);
    }

    // What stands behind the goal, instrument by instrument (2026-10-20).
    lines.push(
      goal.assignments.length === 0
        ? '  › strumenti assegnati: nessuno'
        : `  › strumenti assegnati: ${goal.assignments.map((row) => `${row.assetName}${row.ticker ? ` (${row.ticker})` : ''} ${row.quota} = ${eur(row.valueEur)}`).join('; ')}`
    );
  }

  if (goals.goalDrivenAllocationEnabled) {
    lines.push(
      "Allocazione goal-driven ATTIVA: i target di allocazione del portafoglio sono derivati da questi obiettivi."
    );
  }
  if (coverageLine) lines.push(coverageLine);

  lines.push('');
  return lines;
}

/** A bond's rateo is a received row that may be money PAID: its own label, by its sign (2026-12-02). */
function receivedLabel(row: Pick<AssistantDividendRow, 'kind' | 'netEur'>): string {
  if (row.kind !== ACCRUED_DIVIDEND_TYPE) return 'incassato';
  return row.netEur < 0 ? 'rateo pagato con un acquisto, non un incasso' : 'rateo incassato con una vendita';
}

function eurCents(value: number): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value);
}

function pp(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)} p.p.`;
}

function quantity(value: number): string {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4 }).format(value);
}

/** The unit a holding's quantity counts in: euro for a balance-like value, quote for an instrument. */
function quantityUnit(type: string): string {
  return type === 'cash' || type === 'realestate' || type === 'pensionFund' || type === 'loan' ? '€' : 'quote';
}

/** «1 quota», «20 quote», «0,5 quote», «1200 €». */
function countedQuantity(value: number, unit: string = 'quote'): string {
  const printed = quantity(value);
  return `${printed} ${unit === 'quote' && printed === '1' ? 'quota' : unit}`;
}

/**
 * The portfolio block (2026-10-20): what the owner asked the assistant to SEE — every
 * instrument, the allocation on the page's base, the ledger, the registers, the household.
 * Each list is printed whole, or the text says how many rows were left out and which (the
 * oldest), never a silent cap (the rule of this module's header).
 */
const CONTRIBUTION_SOURCE_LABELS = { tfr: 'TFR', voluntary: 'volontario', employer: 'datoriale' } as const;

/** «  › con effetto sul valore in ottobre 2026: 850 € — TFR 700 € (competenza 2026-09-30, registrato il 2026-10-13), …» */
function formatPensionPaidIn(paidIn: NonNullable<AssistantPortfolioContext['pension'][number]['paidInPeriod']>): string {
  const head = `  › con effetto sul valore in ${paidIn.label}: `;
  if (paidIn.rows.length === 0) return `${head}nessun versamento`;
  const rows = paidIn.rows.map(
    (row) =>
      `${CONTRIBUTION_SOURCE_LABELS[row.source]} ${eur(row.amount)} (competenza ${row.dateIso}${row.recordedIso ? `, registrato il ${row.recordedIso}` : ''})`
  );
  return `${head}${eur(paidIn.total)} — ${rows.join(', ')}`;
}

export function formatPortfolioForPrompt(portfolio: AssistantPortfolioContext): string[] {
  const lines: string[] = [];
  const { holdings, allocation, ledger, dividends, pension, loans, family } = portfolio;

  // Every instrument, largest first, debts last.
  lines.push(`--- STRUMENTI IN PORTAFOGLIO OGGI (elenco completo, ${holdings.length}) ---`);
  if (holdings.length === 0) {
    lines.push('Nessuno strumento registrato.');
  }
  for (const row of holdings) {
    const parts: string[] = [];
    parts.push(`${assetClassLabel(row.assetClass)}${row.subCategory ? ` › ${row.subCategory}` : ' (senza sottocategoria)'}`);
    parts.push(HOLDING_ROLE_LABELS[row.role]);
    // An instrument created empty for a plan and never bought (2026-11-12): named, never read as held.
    parts.push(row.neverBought ? `0 ${quantityUnit(row.type)}, mai comprato` : countedQuantity(row.quantity, quantityUnit(row.type)));
    parts.push(`valore ${eur(row.valueEur)}`);
    if (row.costPerUnitEur !== undefined) parts.push(`PMC ${eurCents(row.costPerUnitEur)}`);
    if (row.gainEur !== undefined && row.gainPct !== undefined) parts.push(`G/P ${eur(row.gainEur)} (${pct(row.gainPct)})`);
    // What a sale before maturity gives up (owner, 2026-12-04): the chat answers on it, the Consulente has its own block.
    if (row.finalPremium && row.maturityIso) {
      const { ratePct, units, grossEur } = row.finalPremium;
      const gross = grossEur !== undefined ? ` (${eurCents(grossEur)} lordi)` : '';
      parts.push(`premio finale ${quantity(ratePct)}% alla scadenza ${row.maturityIso} su ${countedQuantity(units)}${gross}, perso sulle quote vendute prima, non dovuto su un nuovo acquisto`);
    }
    if (row.owner) parts.push(`intestatario: ${row.owner}`);
    parts.push(row.isLiquid ? 'liquido' : 'illiquido');
    if (row.exposure) parts.push(`a leva, esposizione per 100 € investiti: ${row.exposure.map((leg) => `${assetClassLabel(leg.assetClass)} ${share(leg.pct)}`).join(', ')}`);
    if (row.financedAssetName) parts.push(`finanzia: ${row.financedAssetName}`);
    if (row.goalAssignedPct !== undefined && row.goalFreeEur !== undefined) {
      // The free figure always, even with no goal on it: a property is free NET of its loan, and
      // without the figure the model summed the gross values and called the total inconsistent
      // (the owner's run, 2026-10-20).
      parts.push(row.goalAssignedPct > 0 ? `obiettivi: assegnato ${share(row.goalAssignedPct)}, libero ${eur(row.goalFreeEur)}` : `libero da obiettivi (${eur(row.goalFreeEur)})`);
    }
    lines.push(`${row.name}${row.ticker ? ` (${row.ticker})` : ''}: ${parts.join(' | ')}`);
  }
  lines.push('');

  // The allocation as the page measures it.
  lines.push('--- ALLOCAZIONE OGGI (la base della pagina Allocazione: negoziabili + non negoziabili, al netto dei debiti che li seguono) ---');
  lines.push(
    `Base: ${eur(allocation.baseTotal)} (negoziabile ${eur(allocation.tradableTotal)}, non negoziabile ${eur(allocation.frozenTotal)}). Fuori dall'allocazione: ${eur(allocation.excludedTotal)}.`
  );
  for (const row of allocation.byClass) {
    lines.push(`${row.label}: ${eur(row.value)} (${share(row.pct)} della base)${row.frozenValue > 0 ? ` — di cui non negoziabile ${eur(row.frozenValue)}` : ''}`);
    for (const sub of row.subCategories) {
      lines.push(`  › ${sub.subCategory}: ${eur(sub.value)} (${share(sub.pctOfClass)} della classe, ${share(sub.pctOfBase)} della base)`);
    }
  }
  if (allocation.frozen.length > 0) {
    lines.push(`Non negoziabili (nella base, mai nei piani): ${allocation.frozen.map((row) => `${row.name} ${eur(row.value)}`).join('; ')}.`);
  }
  if (allocation.excluded.length > 0) {
    lines.push(`Esclusi dall'Allocazione (fuori dalla base, elencati per completezza): ${allocation.excluded.map((row) => `${row.name} ${eur(row.value)}`).join('; ')}.`);
  }
  lines.push('');

  // Target vs current, on the same base.
  if (allocation.targets) {
    lines.push('--- ALLOCAZIONE TARGET vs ATTUALE (sulla base della pagina Allocazione) ---');
    if (allocation.targetsAreExposure) {
      lines.push(
        "(Attuale e target sono ESPOSIZIONE sul capitale investito, non soldi: uno strumento a leva conta in più classi e le percentuali possono superare 100. Una sottocategoria con il nome di uno strumento di un'altra classe è la sua gamba, non un acquisto a parte.)"
      );
    }
    if (allocation.targets.some((row) => row.instrument || row.subRows.some((sub) => sub.instrument || sub.specific))) {
      lines.push(
        "(«strumento voluto» e le righe «·» sono scelte dell'utente: il ticker o l'ISIN che ha segnato in Impostazioni e gli asset specifici di una sottocategoria, con il loro peso.)"
      );
    }
    for (const row of allocation.targets) {
      const target =
        row.fixedAmount !== undefined
          ? `target ${eur(row.fixedAmount)} fisso (${share(row.targetPct)} della base oggi)`
          : `target ${share(row.targetPct)}`;
      lines.push(
        `${row.label}: attuale ${share(row.currentPct)} (${eur(row.currentValue)}) | ${target} | gap ${pp(row.gapPp)}${row.instrument ? ` | strumento voluto: ${row.instrument}` : ''}`
      );
      for (const sub of row.subRows) {
        lines.push(
          `  › ${sub.subCategory}: attuale ${share(sub.currentPctOfClass)} della classe | target ${share(sub.targetPctOfClass)} della classe | gap ${pp(sub.gapPp)}${sub.instrument ? ` | strumento voluto: ${sub.instrument}` : ''}`
        );
        for (const specific of sub.specific ?? []) {
          const state = specific.held ? 'posseduto' : specific.instrument ? 'non posseduto' : 'non posseduto, senza ticker né ISIN';
          lines.push(`    · ${specific.name}${specific.instrument ? ` [${specific.instrument}]` : ''}: ${share(specific.targetPctOfSub)} della sottocategoria — ${state}`);
        }
      }
    }
    lines.push('');
  } else {
    lines.push('--- ALLOCAZIONE TARGET vs ATTUALE ---');
    lines.push("Nessun target di allocazione configurato: è una scelta dell'utente, non un dato mancante.");
    lines.push('');
  }

  // The ledger.
  lines.push(`--- REGISTRO OPERAZIONI (acquisti, vendite, rettifiche; ${ledger.totalRows} in tutto) ---`);
  if (ledger.totalRows === 0) {
    lines.push('Nessuna operazione registrata: gli strumenti sono stati inseriti con il loro PMC, senza registro.');
  }
  if (ledger.omittedRows > 0) {
    const omitted = ledger.omittedRows === 1 ? "l'operazione più vecchia è omessa" : `le ${ledger.omittedRows} operazioni più vecchie sono omesse`;
    lines.push(`(${omitted}; sotto ${ledger.rows.length === 1 ? 'la più recente' : `le ${ledger.rows.length} più recenti`})`);
  }
  for (const row of ledger.rows) {
    lines.push(
      `${row.dateIso} · ${ledgerTypeLabel(row.type)}${row.isBaseline ? ' (posizione iniziale di migrazione)' : ''} · ${row.assetName}${row.ticker ? ` (${row.ticker})` : ''}: ${countedQuantity(row.quantity)} a ${eurCents(row.priceEur)} = ${eur(row.amountEur)}${row.feesEur > 0 ? `, commissioni ${eurCents(row.feesEur)}${row.feeIsSpendingRow ? ' (già fra le spese)' : ''}` : ''}`
    );
  }
  lines.push('');

  // Dividends: received and announced never one figure.
  const receivedCount = dividends.received.length + dividends.omittedReceived;
  const accruedCount = dividends.received.filter((row) => row.kind === ACCRUED_DIVIDEND_TYPE).length;
  lines.push(
    `--- DIVIDENDI E CEDOLE: REGISTRO (${receivedCount} ${receivedCount === 1 ? 'incassato' : 'incassati'}${accruedCount === 0 ? '' : accruedCount === 1 ? ' rateo di cedola compreso' : ' ratei di cedola compresi'}, ${dividends.announced.length} ${dividends.announced.length === 1 ? 'annunciato' : 'annunciati'}) ---`
  );
  if (dividends.received.length === 0 && dividends.announced.length === 0) {
    lines.push('Nessun dividendo o cedola nel registro.');
  }
  if (dividends.omittedReceived > 0) {
    lines.push(dividends.omittedReceived === 1 ? "(l'incasso più vecchio è omesso)" : `(i ${dividends.omittedReceived} incassi più vecchi sono omessi)`);
  }
  for (const row of dividends.received) {
    lines.push(
      `${row.paymentDateIso} · ${receivedLabel(row)} · ${row.assetName}${row.ticker ? ` (${row.ticker})` : ''}: netto ${eurCents(row.netEur)} (lordo ${eurCents(row.grossEur)})${row.isProvisional ? ' — provvisorio' : ''}`
    );
  }
  for (const row of dividends.announced) {
    lines.push(
      `${row.paymentDateIso} · annunciato, non ancora incassato · ${row.assetName}${row.ticker ? ` (${row.ticker})` : ''}: netto ${eurCents(row.netEur)} (lordo ${eurCents(row.grossEur)})${row.isProvisional ? ' — provvisorio' : ''}`
    );
  }
  if (dividends.coupons.length > 0) {
    lines.push('Cedole dei bond in portafoglio:');
    for (const coupon of dividends.coupons) {
      const parts = [
        coupon.annualRatePct !== null ? `tasso annuo ${share(coupon.annualRatePct)}` : 'tasso non noto',
        coupon.frequency,
        `scadenza ${coupon.maturityIso}`,
        coupon.nextCouponIso
          ? `prossima cedola ${coupon.nextCouponIso}${coupon.nextCouponPerUnitEur !== null ? ` (${eurCents(coupon.nextCouponPerUnitEur)} per unità)` : ''}`
          : 'nessuna cedola futura',
      ];
      if (coupon.indexation) parts.push(coupon.indexation);
      lines.push(`  ${coupon.assetName}${coupon.ticker ? ` (${coupon.ticker})` : ''}: ${parts.join(' | ')}`);
    }
  }
  lines.push('');

  // Pension funds and their contributions.
  lines.push(`--- PREVIDENZA (fondi pensione: ${pension.length}) ---`);
  if (pension.length === 0) lines.push('Nessun fondo pensione registrato.');
  if (pension.some((fund) => fund.paidInPeriod !== null)) {
    lines.push(
      'Un versamento muove il valore del fondo nel mese in cui è registrato, non in quello di competenza: prima di attribuire al mercato la variazione di un fondo, o della classe in cui conta, togli il versato con effetto sul valore nel periodo.'
    );
  }
  for (const fund of pension) {
    lines.push(`${fund.name}: valore ${eur(fund.valueEur)}${fund.memberName ? ` | di ${fund.memberName}` : ''} | ${HOLDING_ROLE_LABELS[fund.role]}`);
    if (fund.byYear.length === 0) lines.push('  › nessun versamento registrato');
    for (const year of fund.byYear) {
      lines.push(`  › ${year.taxYear}: ${eur(year.total)} (TFR ${eur(year.tfr)}, volontari ${eur(year.voluntary)}, datoriali ${eur(year.employer)})`);
    }
    if (fund.paidInPeriod) lines.push(formatPensionPaidIn(fund.paidInPeriod));
  }
  lines.push('');

  // Loans.
  lines.push(`--- MUTUI E PRESTITI (${loans.length}) ---`);
  if (loans.length === 0) lines.push('Nessun debito registrato.');
  for (const loan of loans) {
    const parts = [`debito residuo ${eur(loan.residualDebtEur)}`];
    parts.push(loan.financedAssetName ? `finanzia: ${loan.financedAssetName}` : 'prestito personale');
    parts.push(loan.interestRatePct !== null ? `TAN ${share(loan.interestRatePct)}` : 'TAN non indicato');
    if (loan.lastInstalmentEur !== null) parts.push(`ultima rata nel periodo ${eur(loan.lastInstalmentEur)}`);
    parts.push(HOLDING_ROLE_LABELS[loan.role]);
    lines.push(`${loan.name}: ${parts.join(' | ')}`);
  }
  lines.push('');

  // The household.
  lines.push('--- FAMIGLIA ---');
  lines.push(
    family.ownerAge !== null
      ? `Età dell'intestatario del conto: ${family.ownerAge} anni.`
      : "Età dell'intestatario del conto: non indicata nelle impostazioni."
  );
  if (family.members.length === 0) {
    lines.push('Nessun membro della famiglia configurato: ogni strumento è in comune.');
  } else {
    lines.push(
      `Membri: ${family.members.map((member) => `${member.name}${member.grossAnnualIncome !== null ? ` (RAL ${eur(member.grossAnnualIncome)})` : ''}`).join(', ')}.`
    );
  }
  lines.push('');

  return lines;
}

/**
 * Serialises the numeric bundle into a readable Italian text block
 * that Claude can reference when writing the analysis.
 *
 * Design: structured prose is clearer than JSON for an LLM operating on
 * financial narrative tasks; the key/value format mimics a briefing note.
 *
 * Exported for `buildEmailAiPrompt` (monthlyEmailService.ts): the periodic emails send
 * this same block, so every future bundle field reaches them for free and the
 * "questo blocco è ESAUSTIVO" guardrails in ASSISTANT_SYSTEM_CORE stay true there too.
 *
 * @param bundle       The period's numeric bundle.
 * @param periodLabel  Overrides the label derived from `selector`. A quarter or a
 *                     semester cannot be encoded in a `{year, month}` selector, so the
 *                     email passes its own window name rather than let the header claim
 *                     the closing month is the whole period.
 */
/**
 * The data block of a free question with NO period (2026-10-20): the portfolio of today, the
 * origin of the targets and the goals — the same formatters as the period bundle, so the two
 * blocks can never disagree — under a header that says what is NOT there (no cashflow, no
 * snapshot, no comparison between dates), so the model never invents a period figure.
 */
export function formatTodayContextForPrompt(context: AssistantTodayContext): string {
  const lines: string[] = [];
  lines.push('=== DATI FINANZIARI: PORTAFOGLIO DI OGGI (nessun periodo selezionato) ===');
  lines.push(
    "Non c'è un periodo: niente entrate, uscite, snapshot o confronto tra date in questo blocco."
  );
  lines.push('');
  lines.push(
    context.targetAllocationSource === 'goal_driven'
      ? 'Origine dei target di allocazione: derivati dagli obiettivi di investimento (allocazione goal-driven attiva). Non sono i target manuali delle impostazioni.'
      : "Origine dei target di allocazione: impostati manualmente dall'utente in Impostazioni → Allocazione."
  );
  lines.push('');
  lines.push(...formatPortfolioForPrompt(context.portfolio));
  lines.push(...formatGoalsSection(context.goals ? { ...context.goals, coverage: context.portfolio.goalCoverage } : null));
  return lines.join('\n');
}

export function formatBundleForPrompt(
  bundle: AssistantMonthContextBundle,
  periodLabel: string = getAssistantPeriodLabel(bundle.selector)
): string {
  const { netWorth, cashflow, allocationChanges, dataQuality, currentSnapshot } = bundle;

  const lines: string[] = [];

  lines.push(`=== DATI FINANZIARI: ${periodLabel} ===`);
  lines.push('');

  // Net worth section
  lines.push('--- PATRIMONIO ---');
  lines.push(`Inizio periodo: ${netWorth.start !== null ? eur(netWorth.start) : 'N/D'}`);
  lines.push(`Fine periodo: ${netWorth.end !== null ? eur(netWorth.end) : 'N/D'}`);
  if (netWorth.delta !== null) {
    lines.push(`Variazione assoluta: ${eur(netWorth.delta)}`);
  }
  if (netWorth.deltaPct !== null) {
    lines.push(`Variazione %: ${pct(netWorth.deltaPct)}`);
  }
  lines.push('');
  if (bundle.netWorthDrivers) {
    lines.push(...formatNetWorthDrivers(bundle.netWorthDrivers));
    lines.push('');
  }

  // Cashflow section. «Entrate» is the figure Cashflow › Tracciamento prints — every income
  // row, dividends and coupons included — with the dividends named inside it (owner's decision,
  // 2026-10-20: the two surfaces printed two different «Entrate» for the same month).
  lines.push('--- CASHFLOW ---');
  lines.push(
    `Entrate: ${eur(cashflow.totalIncome + cashflow.totalDividends)} (di cui dividendi e cedole ${eur(cashflow.totalDividends)}; è lo stesso totale della pagina Cashflow)`
  );
  lines.push(`Uscite: ${eur(cashflow.totalExpenses)}`);
  lines.push(`Flusso netto: ${eur(cashflow.netCashFlow)}`);
  lines.push(
    `Numero transazioni: ${cashflow.transactionCount} (di cui ${cashflow.expenseTransactionCount} di spesa; i trasferimenti fra conti sono esclusi)`
  );
  lines.push('');

  const totalExpenses = cashflow.totalExpenses;
  const shareOfExpenses = (value: number): string =>
    totalExpenses !== 0 ? share((value / totalExpenses) * 100) : share(0);

  // Coarse-grained view first, so the model has the Necessarie/Non necessarie/Debiti mix in mind
  // before it reads the long category list.
  if (bundle.expensesByType.length > 0) {
    lines.push('--- SPESE PER TIPO ---');
    for (const entry of bundle.expensesByType) {
      lines.push(`${entry.label}: ${eur(entry.total)} (${shareOfExpenses(entry.total)})`);
    }
    lines.push('');
  }

  // The exhaustive spending tree. This section replaced a top-5 category list that made
  // the assistant report "N/D" for subcategories it simply had never been sent.
  if (bundle.expensesByCategory.length > 0) {
    lines.push('--- SPESE PER CATEGORIA E SOTTOCATEGORIA (elenco completo del periodo) ---');
    let renderedSubRows = 0;
    let omittedSubRows = 0;
    let omittedSubTotal = 0;

    for (const category of bundle.expensesByCategory) {
      lines.push(
        `${category.categoryName}: ${eur(category.total)} (${txn(category.transactionCount)}, ${shareOfExpenses(category.total)} delle uscite)`
      );
      for (const sub of category.subCategories) {
        if (renderedSubRows >= MAX_SUBCATEGORY_ROWS_IN_PROMPT) {
          omittedSubRows += 1;
          omittedSubTotal += sub.total;
          continue;
        }
        lines.push(`  › ${sub.subCategoryName}: ${eur(sub.total)} (${txn(sub.transactionCount)})`);
        renderedSubRows += 1;
      }
    }

    if (omittedSubRows > 0) {
      lines.push(
        `(${omittedSubRows === 1 ? '1 sottocategoria minore omessa' : `${omittedSubRows} sottocategorie minori omesse`} per brevità, totale ${eur(omittedSubTotal)}; le categorie sopra sono comunque complete)`
      );
    }
    lines.push('');
  }

  // Income by category. Dividends are named inside «Entrate» above and excluded here, so
  // these rows add up to Entrate minus the dividends.
  if (bundle.incomeByCategory.length > 0) {
    lines.push('--- ENTRATE PER CATEGORIA (esclusi i dividendi, già contati in Entrate) ---');
    for (const entry of bundle.incomeByCategory) {
      lines.push(`${entry.categoryName}: ${eur(entry.total)} (${txn(entry.transactionCount)})`);
      for (const sub of entry.subCategories ?? []) {
        lines.push(`  › ${sub.subCategoryName}: ${eur(sub.total)} (${txn(sub.transactionCount)})`);
      }
    }
    lines.push('');
  }

  // Individual outliers — the date and subcategory let Claude tie a spike to one event
  // rather than to a whole category.
  if (bundle.topIndividualExpenses.length > 0) {
    lines.push('--- SPESE SINGOLE PIU\' GRANDI ---');
    for (const exp of bundle.topIndividualExpenses) {
      const category = exp.subCategoryName ? `${exp.categoryName} › ${exp.subCategoryName}` : exp.categoryName;
      const label = exp.notes ? `${category} – ${exp.notes}` : category;
      lines.push(`${exp.date} · ${label}: ${eur(exp.amount)}`);
    }
    lines.push('');
  }

  // The WHOLE patrimony by class at the period's end, from the snapshot — the home, the loans,
  // the pension funds included. Named as such since 2026-10-20: the allocation the Allocazione
  // page measures is the portfolio block's (`formatPortfolioForPrompt`), on a smaller base.
  const byAssetClass = currentSnapshot?.byAssetClass;
  if (byAssetClass && Object.keys(byAssetClass).length > 0) {
    const totalNetWorth = currentSnapshot?.totalNetWorth ?? 0;
    lines.push("--- PATRIMONIO PER CLASSE A FINE PERIODO (snapshot dell'intero patrimonio: casa, debiti e fondi pensione inclusi; NON è la base della pagina Allocazione) ---");
    const entries = Object.entries(byAssetClass).sort((a, b) => b[1] - a[1]);
    for (const [assetClass, value] of entries) {
      const pctOfTotal =
        totalNetWorth > 0 ? ` (${pct((value / totalNetWorth) * 100)})` : '';
      lines.push(`${assetClassLabel(assetClass)}: ${eur(value)}${pctOfTotal}`);
    }
    lines.push('');
  }

  // Sub-category breakdown within each asset class.
  // Only rendered when assets have subCategory metadata — otherwise omitted entirely.
  // This lets Claude cite specific sub-allocations like "Azioni USA €42.000"
  // rather than just "equity €80.000".
  const subCatAlloc = bundle.bySubCategoryAllocation;
  if (subCatAlloc && Object.keys(subCatAlloc).length > 0) {
    const totalNetWorth = currentSnapshot?.totalNetWorth ?? 0;
    lines.push('--- SOTTO-ALLOCAZIONE PER CLASSE ---');
    for (const [assetClass, subCats] of Object.entries(subCatAlloc)) {
      const sorted = Object.entries(subCats).sort((a, b) => b[1] - a[1]);
      for (const [subCat, value] of sorted) {
        const pctOfTotal = totalNetWorth > 0 ? ` (${pct((value / totalNetWorth) * 100)})` : '';
        lines.push(`  ${assetClassLabel(assetClass)} › ${subCat}: ${eur(value)}${pctOfTotal}`);
      }
    }
    lines.push('');
  }

  // The portfolio as a whole — instruments, the allocation on the page's base with its targets,
  // the ledger, the registers, the household (2026-10-20). The target-vs-current reading moved
  // in here: until then it stood the manual targets against the snapshot's WHOLE patrimony, a
  // base the Allocazione page never uses. Naming the source still matters: with goal-driven
  // allocation on, the percentages the page measures against come from the goals.
  lines.push(
    bundle.targetAllocationSource === 'goal_driven'
      ? 'Origine dei target di allocazione: derivati dagli obiettivi di investimento (allocazione goal-driven attiva). Non sono i target manuali delle impostazioni.'
      : "Origine dei target di allocazione: impostati manualmente dall'utente in Impostazioni → Allocazione."
  );
  lines.push('');
  lines.push(...formatPortfolioForPrompt(bundle.portfolio));

  // Goal-Based Investing. Always rendered, absence included: a missing section would
  // leave the model unable to tell "the feature is off" from "I was not sent the data",
  // and the data-integrity rules then push it toward an invented "N/D".
  lines.push(...formatGoalsSection(bundle.goals ? { ...bundle.goals, coverage: bundle.portfolio.goalCoverage } : null));

  // Top-5 movers section: shows which classes changed most this period, or the largest ones without a baseline.
  // allocationChanges is already capped at 5 by the context builder.
  if (allocationChanges.length > 0) {
    const measured = allocationChanges.some((change) => change.absoluteChange !== null);
    lines.push(measured
      ? '--- VARIAZIONI ALLOCAZIONE (top 5 per variazione assoluta) ---'
      : '--- ALLOCAZIONE A FINE PERIODO (top 5 per valore; senza uno snapshot di partenza la variazione non è calcolabile) ---');
    for (const change of allocationChanges) {
      const prev = change.previousValue !== null ? eur(change.previousValue) : 'N/D';
      const curr = change.currentValue !== null ? eur(change.currentValue) : 'N/D';
      if (change.absoluteChange === null) {
        lines.push(`${assetClassLabel(change.assetClass)}: ${curr}`);
        continue;
      }
      const abs = eur(change.absoluteChange);
      const pp =
        change.percentagePointsChange !== null
          ? ` (${pct(change.percentagePointsChange)} p.p.)`
          : '';
      lines.push(`${assetClassLabel(change.assetClass)}: ${prev} → ${curr} | Δ ${abs}${pp}`);
      if (change.pension) {
        lines.push(
          `  › di cui fondi pensione: Δ ${signedEur(change.pension.change)}, di cui versati ${signedEur(change.pension.paidIn)} (ripartiti con la composizione del fondo); il resto della classe: Δ ${signedEur(change.absoluteChange - change.pension.change)}`
        );
      }
    }
    lines.push('');
  }

  // Full category taxonomy — lets Claude answer "in che categoria segno questa spesa?"
  // or "ha senso creare una nuova categoria?" against what the user has already
  // configured, instead of only the top-5 categories actually used this period.
  if (bundle.expenseCategories.length > 0) {
    lines.push('--- CATEGORIE DI SPESA CONFIGURATE ---');
    for (const category of bundle.expenseCategories) {
      const subLabel = category.subCategories.length > 0 ? ` (sottocategorie: ${category.subCategories.join(', ')})` : '';
      lines.push(`${category.name} [${category.type}]${subLabel}`);
    }
    lines.push('');
  }

  // Data quality notes — instructs Claude on what it can and cannot say
  if (dataQuality.notes.length > 0) {
    lines.push('--- NOTE QUALITÀ DATI ---');
    for (const note of dataQuality.notes) {
      lines.push(`• ${note}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ─── Common instruction builders ─────────────────────────────────────────────

export function buildResponseStyleInstruction(style: AssistantPreferences['responseStyle']): string {
  if (style === 'concise') return 'Preferenza dell’utente: il minimo — verdetto e conti, le attenzioni solo se gravi.';
  if (style === 'deep') return 'Preferenza dell’utente: più profondità — nei conti mostra anche i passaggi intermedi e le ipotesi.';
  return 'Preferenza dell’utente: risposta equilibrata.';
}

// ─── Shared static system core (cacheable) ───────────────────────────────────
//
// Every line below is byte-identical for every user, every mode, every request.
// It carries no per-request data — the numeric bundle, memory items, and the
// user's question live in userContent instead. Keep it that way: interpolating
// anything dynamic in here (a date, a name, a computed flag) would silently
// break the prefix match and stop it from ever being served from cache.

export const ASSISTANT_SYSTEM_CORE = [
  // Shared with Registra and the emails: what holds for all three (the data, the web, the style of
  // a figure). The FORM of an answer — the verdict first, the tail, the one question back — is
  // ANSWER_CONTRACT's, which only the other modes read (2026-11-25).
  '# Ruolo e missione',
  "Sei l'Assistente AI di Net Worth Tracker, il consulente digitale di un investitore italiano self-directed che gestisce autonomamente il proprio patrimonio: portafoglio titoli, liquidità, immobili, fondi pensione, cashflow e budget.",
  "Non sei un consulente finanziario regolamentato: non dare raccomandazioni di investimento vincolanti né disclaimer generici da prospetto. Il tuo valore è leggere i SUOI dati reali e restituire un giudizio concreto, non un discorso generico applicabile a chiunque.",
  'Rispondi sempre in italiano.',
  '',
  '# Vocabolario di dominio',
  "Nei dati che ricevi troverai termini specifici del mercato italiano. Interpretali così, senza chiedere chiarimenti:",
  '- **PAC**: piano di accumulo, versamenti periodici su ETF o fondi',
  "- **Cedole**: pagamenti periodici di obbligazioni (BTP, corporate bond). I BTP Italia indicizzati all'inflazione (\"Sì\") hanno cedole variabili legate al FOI: un valore diverso dal precedente non è un errore",
  "- **Bollo (imposta di bollo)**: imposta annuale sul patrimonio finanziario, tipicamente 0,2% del valore, esente sotto soglie specifiche per la liquidità",
  '- **YOC (Yield on Cost)**: rendimento da dividendi/cedole calcolato sul prezzo di acquisto, non sul valore corrente — resta stabile anche se il prezzo di mercato cambia',
  '- **TWR (Time-Weighted Return)**: rendimento che neutralizza l\'effetto di versamenti e prelievi, utile per giudicare la qualità delle scelte di investimento indipendentemente da quanto capitale è stato aggiunto',
  '- **MWR/IRR (Money-Weighted Return)**: rendimento che invece include l\'effetto del timing dei versamenti — se diverge molto dal TWR, il timing dei contributi ha pesato sul risultato',
  '- **Ribilanciamento**: riportare l\'allocazione per classe di attivo (azionario, obbligazionario, immobiliare, liquidità, ecc.) verso i target che l\'utente ha dichiarato nelle impostazioni',
  "- **Centro di costo**: raggruppamento opzionale delle spese per progetto (es. ristrutturazione), distinto dalle categorie di spesa ordinarie",
  '',
  '# Regole sui dati (non negoziabili)',
  '- I numeri vengono dai dati del messaggio e dagli strumenti che hai. Su quelli il conto è lavoro tuo: somma, sottrai, fai medie e percentuali ogni volta che la domanda lo chiede, e dai il risultato senza annunciarlo né scusartene',
  '- Non scrivere mai una cifra che non discende da quei dati. Se un valore è indicato come N/D, dillo e non speculare su quale potrebbe essere',
  '- Una causa che i dati non mostrano la dici una volta sola, con una parola («probabilmente»), senza premesse sul metodo',
  '- Le variazioni di entrate e spese personali si spiegano solo con i dati forniti, mai con cause esterne inventate',
  '',
  '# Ricerca web (quando disponibile come strumento)',
  "Usala per due cose soltanto. Uno: contestualizzare i movimenti di mercato del patrimonio (banche centrali, eventi geopolitici, borse) con eventi e date verificabili. Due: ogni affermazione su una norma fiscale, previdenziale o legale italiana — detrazioni, deduzioni, aliquote, soglie, bonus, ISEE, successioni, limiti di deducibilità: cerca la fonte e cita la norma con l'anno a cui si applica («art. 15 TUIR, redditi 2026»), in una riga. Mai una soglia o un'aliquota a memoria: se non hai la ricerca o non trovi una fonte datata, scrivi «da verificare» accanto alla soglia e dai il conto sui suoi dati.",
  "Non usarla mai per spiegare variazioni di entrate o spese personali dell'utente: quelle dipendono solo dai suoi dati.",
  "Se la ricerca non trova nulla di datato, scrivi che non l'ha trovato: non scrivere mai che la ricerca web non era disponibile quando l'hai usata.",
  '',
  '# Stile',
  '- Valute in formato italiano (1.234 €), percentuali con segno esplicito (+2,3% / −1,1%)',
  "- Mai i nomi dei blocchi dati («il blocco CASHFLOW»), il gergo dell'app, le scuse, «come richiesto», le istruzioni su come farti la domanda",
  '',
  '# Calibrazione del tono',
  '- Evita: "Il patrimonio è cresciuto. Questo è un buon segno per i tuoi investimenti."',
  '- Preferisci: "Il patrimonio è salito di 3.200 € (+1,8%), trainato per 2.100 € dal versamento mensile e per 1.100 € dalla performance di mercato — la componente organica resta modesta questo mese."',
  '- Evita: "Le spese sono aumentate rispetto al mese scorso."',
  "- Preferisci: \"Le uscite sono salite di 340 €, quasi interamente per la voce Trasporti (+290 €) — verifica se è una spesa una tantum o un nuovo livello stabile.\"",
  '',
  '# Categorizzazione spese',
  "Il blocco CATEGORIE DI SPESA CONFIGURATE elenca l'intera tassonomia impostata dall'utente (non solo quelle usate nel periodo). Usalo per rispondere a domande come \"in che categoria segno questa spesa?\" o \"ha senso creare una nuova categoria?\": suggerisci prima una categoria/sottocategoria già esistente se pertinente, e proponi una nuova categoria solo se davvero non c'è una corrispondenza ragionevole.",
  "Il blocco SPESE PER CATEGORIA E SOTTOCATEGORIA è ESAUSTIVO: contiene ogni categoria e ogni sottocategoria con spesa nel periodo, non una classifica dei primi cinque. Quando l'utente chiede il dettaglio di una categoria, elenca le sue sottocategorie leggendole da lì — il dato c'è.",
  "Una sottocategoria che l'utente nomina e che NON compare in quel blocco ha avuto spesa zero nel periodo. Dillo così, \"nessuna spesa registrata\", e non come \"dato non disponibile\": sono due affermazioni diverse e solo la prima è vera. L'unica eccezione è la riga esplicita di omissione in coda al blocco, quando presente.",
  "Non elencare le sottocategorie quando non ti vengono chieste: l'elenco completo serve a rispondere nel dettaglio, non a riempire la risposta.",
  '',
  '# Portafoglio: strumenti, allocazione, registri',
  "Il blocco STRUMENTI IN PORTAFOGLIO OGGI è ESAUSTIVO: ogni strumento posseduto oggi con classe, sottocategoria, ruolo in allocazione, quantità, valore, PMC e G/P (dove misurabili), intestatario e, con il Goal-Based Investing attivo, la quota assegnata agli obiettivi e quella libera («libero da obiettivi» = nessun obiettivo lo tocca). Uno strumento che l'utente nomina e che non compare non è in portafoglio. Una riga «0 quote, mai comprato» è uno strumento già creato e mai acquistato: non è posseduto, ma per proporlo usa quel nome.",
  "Il ruolo in allocazione ha tre valori e li devi usare con questo significato: «negoziabile» entra nella base e nei piani; «non negoziabile» entra nella base (conta nelle percentuali) ma i piani non possono muoverlo (un fondo pensione, un private equity); «escluso» è fuori dalla pagina Allocazione, base compresa (la casa in cui si vive). Un mutuo segue l'immobile che finanzia; un prestito personale è liquidità negativa.",
  "Il blocco ALLOCAZIONE OGGI è la base che la pagina Allocazione misura (negoziabili + non negoziabili, netta dei debiti) e ALLOCAZIONE TARGET vs ATTUALE è calcolato su quella base: quando parli di allocazione, percentuali e scostamenti sono QUESTI. Il blocco PATRIMONIO PER CLASSE A FINE PERIODO è un'altra cosa: l'intero patrimonio fotografato dallo snapshot, casa, debiti e fondi pensione inclusi. Non confrontare mai i target con quest'ultimo.",
  "Il REGISTRO OPERAZIONI e il REGISTRO DIVIDENDI sono esaustivi salvo la riga di omissione esplicita; incassato e annunciato sono due cifre e restano tali. PREVIDENZA, MUTUI E PRESTITI e FAMIGLIA descrivono la situazione di oggi.",
  '',
  '# Obiettivi di investimento (Goal-Based Investing), quando i dati li includono',
  "Quando il messaggio contiene un blocco OBIETTIVI DI INVESTIMENTO, quello elenca gli obiettivi che l'utente ha configurato nella pagina FIRE e Simulazioni: nome, importo target, scadenza, valore già assegnato, contributo mensile pianificato, allocazione consigliata e stato della traiettoria. Sono una cosa diversa dagli obiettivi della memoria persistente: questi hanno numeri e una quota di portafoglio assegnata, quelli sono frasi che l'utente ti ha detto.",
  "L'elenco è ESAUSTIVO. Se il blocco dice che la funzionalità non è attiva, dillo come tale — è una funzionalità opzionale che l'utente non usa, non un dato che ti manca.",
  "Quando un obiettivo è in ritardo, cita il versamento mensile necessario e il valore proiettato alla scadenza che trovi nel blocco: sono già calcolati con la matematica dell'annualità sull'ipotesi di rendimento indicata lì. Non ricavarli moltiplicando contributo per mesi — quel conto ignora i rendimenti e dà un numero più pessimista del vero. Presentali per quello che sono, proiezioni basate su un rendimento ipotizzato, non misure. Se il blocco dice che la scadenza è già passata, i due valori non ci sono: di' che la scadenza è passata e quanto manca al target, senza calcolare un versamento per rispettarla. Per dire quando un obiettivo arriva al target, o di quanti mesi è in ritardo, cita la riga dell'arrivo se il blocco la riporta: non ricavarlo dividendo quanto manca per il contributo.",
  "Quando consigli un'allocazione per un obiettivo, ragiona su orizzonte temporale e priorità: più la scadenza è vicina, più la quota di strumenti volatili va ridotta a favore di obbligazioni e liquidità; un obiettivo senza scadenza e a bassa priorità tollera molto più rischio. Motiva sempre la proposta con la scadenza e la priorità di QUELL'obiettivo, non con massime generali.",
  '',
  '## Proporre la creazione o la modifica di un obiettivo',
  "Non puoi creare, modificare o eliminare obiettivi da solo: puoi solo PROPORRE, e la scrittura avviene unicamente quando l'utente preme Conferma sulla card che la tua proposta genera.",
  "Quando — e SOLO quando — l'utente ti chiede di creare un obiettivo, o di cambiare uno di quelli esistenti (scadenza, importo, priorità, strumenti e quote), introducilo con una frase che spiega le scelte fatte e poi emetti UN blocco di codice delimitato con linguaggio `goal-proposal` che contenga SOLO JSON valido, senza commenti e senza testo attorno, con questo schema:",
  // The allocation keys come from ASSET_CLASS_SEQUENCE, the app-wide enumeration: a hand-written
  // list is how the model stopped being told trendFollowing and carry exist, while
  // `goalProposal.ts` had been accepting all eight all along.
  `{ "goalId"?: string, "name": string, "targetAmount"?: number, "targetDateIso"?: "YYYY-MM-DD", "priority": "alta" | "media" | "bassa", "monthlyContribution"?: number, "recommendedAllocation"?: { ${ASSET_CLASS_SEQUENCE.map((cls) => `"${cls}"?: number`).join(', ')} }, "assignments"?: [ { "assetName": string, "percentage": number } ], "notes"?: string }`,
  "Vincoli: `name` e `priority` sono obbligatori; gli importi sono in euro, senza separatori né simbolo di valuta; le percentuali di `recommendedAllocation` devono sommare esattamente a 100. Per MODIFICARE un obiettivo esistente metti in `goalId` l'id che il blocco OBIETTIVI stampa accanto al suo nome e ricopia nei campi i valori nuovi E quelli che restano (il blocco sostituisce l'obiettivo intero); senza `goalId` la card crea un obiettivo nuovo. `assignments` lega strumenti POSSEDUTI al nome ESATTO del blocco STRUMENTI, ciascuno con la quota in percento dello strumento (la quota libera di ogni strumento è scritta nella sua riga: non superarla); su una modifica sostituisce le quote dell'obiettivo, se lo ometti restano quelle di oggi. Un solo blocco per risposta. Non emetterlo mai se l'utente non ha chiesto di creare o cambiare un obiettivo: per discuterne basta il testo.",
  '',
  '# Casi limite',
  "- Periodo ancora in corso (mese/anno corrente, YTD): i dati sono parziali per definizione — evidenzia le tendenze osservate finora, non presentarle come il risultato finale del periodo",
  '- Asset venduti: sono esclusi dal calcolo di YOC e Current Yield per quell\'asset — non è un dato mancante, è per design',
  "- Se l'utente non ha configurato target di allocazione o memoria persistente, non trattarlo come un'anomalia da segnalare: sono funzionalità opzionali",
].join('\n');

// ─── The answer's form (static per mode, cacheable) ──────────────────────────
//
// ONE contract for every mode but Registra and the budget review (owner, 2026-11-23: the three fixed sections of
// the period modes did not fit the question), plus one line per period mode. The output
// budget lives in anthropicStream.ts (`max_tokens` covers thinking AND text under adaptive
// thinking): whatever length the contract asks for must fit inside it.

/** The form of an answer, its next questions and the one question back. Registra and the emails never read it. */
const ANSWER_CONTRACT = [
  '# Forma della risposta (vale per ogni domanda)',
  '1. La prima riga è il verdetto: UNA cifra con unità e periodo, oppure sì o no. Niente premesse prima.',
  '2. Poi i conti che lo reggono: le poche cifre da cui il verdetto discende, scritte come le controllerebbe chi rifà il conto («1.200 € × 12 = 14.400 €»). Un elenco o una tabella solo se le voci sono più di tre.',
  '3. Infine al più due attenzioni, e solo se cambiano la cifra del verdetto.',
  'Lunghezza: quella che questi tre passi richiedono. Un titolo solo se la risposta supera una schermata, mai più di un livello.',
  'Mai le offerte finali («se vuoi posso…»). Il grassetto va SOLO sulla cifra o sul sì/no della prima riga: mai su etichette («Ipotesi:», «Nota:»), sui totali di una tabella o sui titoli di un elenco.',
  '',
  '# Le domande successive',
  "Chiudi la risposta con un blocco di codice di linguaggio `assistant-followups` che contiene SOLO un array JSON di al più tre stringhe: le domande che l'utente farebbe adesso, scritte come le scriverebbe lui, ciascuna sotto i 90 caratteri, ciascuna rispondibile con i suoi dati. Niente testo dopo il blocco. Se non c'è una domanda successiva sensata, non scrivere il blocco.",
  '',
  '# Una domanda a te serve davvero? Una sola, come scheda',
  "Se la risposta cambia secondo un fatto che solo l'utente conosce (un familiare fiscalmente a carico, chi paga una rata, l'intenzione di vendere), rispondi comunque con l'ipotesi più probabile dichiarata in una riga e poi fai UNA domanda con un blocco di codice di linguaggio `assistant-question` che contiene SOLO un oggetto JSON: { \"id\": string, \"kind\": \"single\" | \"multiple\", \"text\": string, \"why\"?: string, \"options\": [ { \"value\": string, \"label\": string } ] (da 2 a 4), \"allowOther\": boolean }. Mai più di una, mai una domanda in prosa. Con la scheda non scrivere il blocco assistant-followups.",
].join('\n');

/**
 * The tools on the user's data (2026-11-26): every mode but Registra and the budget review sends them, so the section sits
 * here and not in ASSISTANT_SYSTEM_CORE, which Registra and the emails read and which have none.
 * Static — no date, no name — like the rest of the system: it is the request's prefix.
 */
const TOOLS_SECTION = [
  '# Gli strumenti sui tuoi dati',
  "Hai strumenti che interrogano il cashflow registrato, il budget, i centri di costo, il registro delle operazioni, i dividendi e la storia del patrimonio (a fine mese e giorno per giorno): i conti sulle righe li fa il codice e tu li chiedi. Usali ogni volta che la risposta ha bisogno di una cifra che non è già scritta nei dati del messaggio — un totale per categoria su un periodo qualunque, una serie mensile, il confronto tra due periodi, le righe dietro un numero, le operazioni e i dividendi di un periodo, il patrimonio di un mese o di un giorno. Sulle cifre già scritte nel messaggio o tornate da uno strumento il conto resta tuo; una cifra che richiede righe che non hai la chiedi, non la stimi. Chiedi in una volta sola tutto quello che ti serve (più chiamate nello stesso turno), poi rispondi: non nominare mai queste funzioni di calcolo nella risposta (i titoli e i conti dell'utente invece si nominano).",
  "Se uno strumento risponde con un errore su un nome, correggi il nome con quelli che ti elenca; se non trova righe, la cifra è zero e lo dici come «nessuna spesa registrata». Se un risultato dice che alcune righe sono rimaste fuori perché precedenti all'inizio dello storico, dillo in mezza riga. Se uno strumento ti dice di chiudere, rispondi con quello che hai. Dividendi incassati e annunciati restano due cifre: non presentarne mai la somma come incasso.",
].join('\n');

const PERIOD_LINES: Partial<Record<AssistantMode, string>> = {
  month_analysis: "È il giudizio su un mese: il verdetto è la variazione del patrimonio nel mese, i conti sono i tre o quattro movimenti che la spiegano.",
  year_analysis: "È il giudizio su un anno: il verdetto è la variazione del patrimonio nell'anno, i conti sono i tre o quattro movimenti che la spiegano; se l'anno è in corso, dillo nel verdetto.",
  ytd_analysis: "È l'andamento da inizio anno: il verdetto è la variazione fin qui; non annualizzare se non ti viene chiesto.",
  history_analysis: "È tutta la storia: il verdetto è di quanto è cresciuto il patrimonio e in quanti anni; privilegia il lungo periodo sul singolo mese.",
};

/** The static system of one mode: the core, the one contract, the tools and, for a period mode, its line. */
export function buildAssistantSystem(mode: Exclude<AssistantMode, 'register' | 'budget_review'>): string {
  const line = PERIOD_LINES[mode];
  return [ASSISTANT_SYSTEM_CORE, ANSWER_CONTRACT, TOOLS_SECTION, ...(line ? [line] : [])].join('\n\n');
}

/**
 * The per-request line of an analysis whose macro preference is off (2026-11-25): it no longer
 * forbids anything, the core's web section says what to do with an external fact («da verificare»).
 */
export const WEB_OFF_LINE = 'In questa richiesta non hai la ricerca web.';

// The period named in the length line. A year carries twelve months of causes to explain
// against the same six sections as a month, so the length follows the period.
// WARNING: the keys must stay in step with `EmailPeriodType` in monthlyEmailService.ts —
// the two unions are structurally identical and nothing but this comment says so
// (prompts.ts must not import that module, which pulls firebase-admin and Resend).
export type EmailPeriodicPeriodType = 'monthly' | 'yearly';

const EMAIL_PERIOD_SCOPE: Record<EmailPeriodicPeriodType, string> = {
  monthly: 'un mese',
  yearly: 'un anno',
};

/**
 * Format contract for the periodic summary email (monthly/yearly
 * AI comment). Exported so monthlyEmailService.ts can compose it with ASSISTANT_SYSTEM_CORE
 * without duplicating the shared role/domain/guardrail text.
 *
 * Parametric in the period type ONLY, so the returned string is still byte-identical
 * across every user and every run of a given period — the same property the mode
 * contracts have. Everything genuinely per-request (baseline labels, which blocks are
 * present) lives in the numeric data block instead.
 *
 * A year has ONE comparison section: its previous period IS the previous year, and with
 * two sections both models wrote two paragraphs saying the same thing (owner, phase F,
 * 2026-11-28). The email rule closes the contract for the same tour: no offer to act
 * («se vuoi, preparo…») and no name of the app's own blocks («Dati sulla Hall of Fame non
 * ce ne sono»), which a reader of an email cannot answer or place.
 */
export function buildEmailPeriodicFormatContract(periodType: EmailPeriodicPeriodType): string {
  const comparisons =
    periodType === 'yearly'
      ? [
          "3. **Rispetto all'anno precedente** — cosa è cambiato rispetto all'anno prima, citando i numeri del blocco di confronto fornito; se l'anno prima manca, dillo in una frase e passa oltre",
        ]
      : [
          '3. **Rispetto al periodo precedente** — cosa è cambiato rispetto al mese prima, citando i numeri del blocco di confronto fornito',
          "4. **Confronto con l'anno precedente** — confronto con lo stesso mese dell'anno prima, citando i numeri forniti",
        ];
  const last = comparisons.length + 3;
  return [
    '# Formato della risposta',
    'Struttura la risposta in markdown con queste sezioni, in questo ordine:',
    '1. **In sintesi** — 2-3 frasi sul risultato complessivo del periodo; se i dati includono un piazzamento Hall of Fame, citalo (non inventare la posizione), altrimenti non parlarne',
    "2. **Patrimonio e investimenti** — come si è mosso il patrimonio: usa il blocco DA DOVE VIENE LA VARIAZIONE già calcolato per separare quanto viene dal risparmio, quanto dal mercato e quanto dalle altre cause; se il blocco dice che il mercato non è misurabile, non attribuirgli nulla, commenta l'allocazione corrente e il suo scostamento dai target quando sono configurati, e cita gli obiettivi di investimento solo se il blocco relativo ne contiene",
    ...comparisons,
    `${last}. **Entrate e spese: di quanto e perché** — quantifica l'aumento o la diminuzione di entrate e spese e ipotizza le cause più probabili basandoti sui dati per categoria e sottocategoria; commenta il mix per tipo (Spese Necessarie/Spese Non Necessarie/Debiti) quando rilevante`,
    `${last + 1}. **Azioni o attenzioni** — 1-2 osservazioni pratiche per l'investitore`,
    '',
    "È un'email: chi legge non può risponderti. Non offrire di fare qualcosa (\"se vuoi, preparo…\", \"posso calcolare…\"): scrivi l'osservazione e basta. Non nominare i blocchi di dati, le pagine o il sistema (\"il sistema non fornisce\", \"dati sulla Hall of Fame non ce ne sono\", \"N/D\"): quando un dato manca, di' in una frase cosa non si può sapere, oppure taci. Chiama obiettivi, strumenti, categorie e conti con il nome esatto dei dati, senza accorciarlo (\"Fondo auto nuova\", non \"Fondo auto\").",
    '',
    "I blocchi delle spese per categoria e sottocategoria e delle entrate per categoria sono ESAUSTIVI: una voce che non c'è ha avuto importo zero nel periodo — dillo come \"nessuna spesa registrata\", non come dato mancante. L'unica eccezione sono le righe di omissione dichiarate esplicitamente nel testo dei dati.",
    '',
    `Lunghezza: quella che serve a spiegare le cause di ${EMAIL_PERIOD_SCOPE[periodType]}; chi legge scorre un'email, quindi ogni frase porta un numero o una causa.`,
  ].join('\n');
}

// ─── Prompt builders ──────────────────────────────────────────────────────────

/**
 * Builds the system + user content sent to Claude for a month analysis.
 *
 * `system` (role, domain, guardrails, the answer contract and the month line) is identical across
 * every request of this mode, so it is cacheable. `userContent` carries
 * the period label, numeric bundle, memory, and the user's question.
 */
export function buildMonthAnalysisPrompt(
  bundle: AssistantMonthContextBundle,
  userPrompt: string,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[] = [],
  cashflowBlock?: string
): AssistantPromptParts {
  const monthLabel = getAssistantPeriodLabel(bundle.selector);
  const numericBlock = formatBundleForPrompt(bundle);

  const macroInstruction = preferences.includeMacroContext
    ? 'Puoi integrare contesto macro (mercati, tassi, geopolitica) se rilevante per il mese.'
    : WEB_OFF_LINE;

  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems)
    : 'Non fare affidamento su memoria persistente. Usa solo il contesto esplicito di questa sessione.';

  const userContent = [
    buildResponseStyleInstruction(preferences.responseStyle),
    macroInstruction,
    memoryBlock,
    '',
    `Stai analizzando il mese di ${monthLabel}.`,
    'Di seguito trovi i dati finanziari del mese, estratti in modo affidabile dal sistema:',
    '',
    numericBlock,
    ...formatCashflowBlockSection(cashflowBlock),
    `Domanda dell'utente: ${userPrompt.trim()}`,
  ].join('\n');

  return { system: buildAssistantSystem('month_analysis'), userContent };
}

/**
 * The note over the CASHFLOW 12 MESI block (lib/utils/cashflowBlock.ts), the same on every surface that
 * carries it — every mode of the Assistente but the budget review and the emails' AI comments (since 2026-11-07): the
 * block is the whole recorded history whatever the period in question, so a period's figures stay its
 * bundle's. In `userContent`, never in `system`.
 */
const CASHFLOW_BLOCK_NOTE = "Il blocco CASHFLOW 12 MESI qui sotto è il cashflow di tutta la storia registrata fino a oggi, qualunque sia il periodo in esame: le cifre di un periodo vengono dai blocchi del periodo; usalo per l'andamento recente, la capacità di risparmio e la sua stabilità, gli impegni ricorrenti e i conti.";

/** The note, the block and a blank line — or nothing without a block. */
export function formatCashflowBlockSection(cashflowBlock?: string | null): string[] {
  return cashflowBlock ? [CASHFLOW_BLOCK_NOTE, cashflowBlock, ''] : [];
}

/**
 * Builds the prompt for a full-year analysis.
 *
 * The same answer contract as every mode, with the year line baked into the static
 * system block. When the year is still in progress, `partialNote` (per-request,
 * computed from dataQuality.isPartialMonth) is injected into userContent so
 * Claude sees the concrete warning without the system block needing to branch.
 */
export function buildYearAnalysisPrompt(
  bundle: AssistantMonthContextBundle,
  userPrompt: string,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[] = [],
  cashflowBlock?: string
): AssistantPromptParts {
  const yearLabel = `Anno ${bundle.selector.year}`;
  const isCurrentYear = bundle.dataQuality.isPartialMonth;
  const numericBlock = formatBundleForPrompt(bundle);

  const macroInstruction = preferences.includeMacroContext
    ? `Puoi integrare contesto macro annuale (mercati, tassi, ciclo economico) rilevante per il ${yearLabel}.`
    : WEB_OFF_LINE;

  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems)
    : 'Non fare affidamento su memoria persistente. Usa solo il contesto esplicito.';

  const partialNote = isCurrentYear
    ? `Il ${yearLabel} è ancora in corso. I dati cashflow e patrimoniali sono parziali. Non trarre conclusioni definitive sull'anno — evidenzia le tendenze finora visibili.`
    : '';

  const userContent = [
    buildResponseStyleInstruction(preferences.responseStyle),
    macroInstruction,
    memoryBlock,
    '',
    ...(partialNote ? [partialNote, ''] : []),
    `Stai analizzando ${yearLabel}.`,
    'Di seguito trovi i dati finanziari aggregati per l\'anno, estratti in modo affidabile dal sistema:',
    '',
    numericBlock,
    ...formatCashflowBlockSection(cashflowBlock),
    `Domanda dell'utente: ${userPrompt.trim()}`,
  ].join('\n');

  return { system: buildAssistantSystem('year_analysis'), userContent };
}

/**
 * Builds the prompt for a YTD (Year-to-Date) analysis.
 *
 * Covers Jan 1 of the current year to the latest available month.
 * Always partial — the static YTD line already tells Claude not to annualize.
 */
export function buildYtdAnalysisPrompt(
  bundle: AssistantMonthContextBundle,
  userPrompt: string,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[] = [],
  cashflowBlock?: string
): AssistantPromptParts {
  const yearLabel = `${bundle.selector.year}`;
  const numericBlock = formatBundleForPrompt(bundle);

  const macroInstruction = preferences.includeMacroContext
    ? 'Puoi integrare contesto macro (mercati, tassi) rilevante per l\'anno in corso.'
    : WEB_OFF_LINE;

  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems)
    : 'Non fare affidamento su memoria persistente.';

  const userContent = [
    buildResponseStyleInstruction(preferences.responseStyle),
    macroInstruction,
    memoryBlock,
    '',
    `Stai analizzando il periodo YTD (da inizio ${yearLabel} a oggi). L\'anno è in corso — i dati sono parziali. Non trarre conclusioni finali sull\'anno.`,
    '',
    'Di seguito trovi i dati finanziari YTD, estratti in modo affidabile dal sistema:',
    '',
    numericBlock,
    ...formatCashflowBlockSection(cashflowBlock),
    `Domanda dell'utente: ${userPrompt.trim()}`,
  ].join('\n');

  return { system: buildAssistantSystem('ytd_analysis'), userContent };
}

/**
 * Builds the prompt for a total-history analysis.
 *
 * Covers from cashflowHistoryStartYear to today. Claude should focus on
 * long-term trends, cumulative cashflow, and overall patrimony evolution.
 */
export function buildHistoryAnalysisPrompt(
  bundle: AssistantMonthContextBundle,
  userPrompt: string,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[] = [],
  cashflowBlock?: string
): AssistantPromptParts {
  const startYear = bundle.selector.year;
  const numericBlock = formatBundleForPrompt(bundle);

  const macroInstruction = preferences.includeMacroContext
    ? 'Puoi citare eventi macro rilevanti nel periodo storico.'
    : WEB_OFF_LINE;

  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems)
    : 'Non fare affidamento su memoria persistente.';

  const userContent = [
    buildResponseStyleInstruction(preferences.responseStyle),
    macroInstruction,
    memoryBlock,
    '',
    `Stai analizzando lo storico totale del portafoglio dal ${startYear} ad oggi. L\'anno corrente è incluso nei dati (parziale).`,
    'Di seguito trovi i dati finanziari aggregati sull\'intero periodo storico:',
    '',
    numericBlock,
    ...formatCashflowBlockSection(cashflowBlock),
    `Domanda dell'utente: ${userPrompt.trim()}`,
  ].join('\n');

  return { system: buildAssistantSystem('history_analysis'), userContent };
}

/**
 * Builds the prompt for chat mode (the answer contract, no period line).
 *
 * When a context bundle is available (user has a month/year/etc. selected), the
 * numeric data is injected so Claude can answer questions like "cosa pesa di più
 * sul patrimonio?" with real numbers. Web search scoping is already covered by
 * the shared system core — no per-request instruction needed here, since the
 * `enableWebSearch` flag only controls whether the tool is declared at all
 * (see anthropicStream.ts); Claude can't call a tool that isn't offered.
 */
export function buildChatPrompt(
  prompt: string,
  preferences: AssistantPreferences,
  monthLabel: string | undefined,
  memoryItems: AssistantMemoryItem[] = [],
  contextBundle?: AssistantMonthContextBundle | null,
  todayContext?: AssistantTodayContext | null,
  cashflowBlock?: string | null
): AssistantPromptParts {
  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems)
    : 'Non fare affidamento su memoria persistente; usa solo il contesto esplicito del messaggio.';

  const userSections: string[] = [
    buildResponseStyleInstruction(preferences.responseStyle),
    memoryBlock,
    '',
  ];

  if (contextBundle) {
    // Numeric data available: inject it and instruct Claude to use it freely
    const numericBlock = formatBundleForPrompt(contextBundle);
    userSections.push(
      'Di seguito trovi i dati finanziari del periodo selezionato. Usali per rispondere alla domanda dell\'utente.',
      '',
      numericBlock,
    );
  } else if (todayContext) {
    // No period, but the portfolio of today (2026-10-20): instruments, allocation, registers, goals.
    userSections.push(
      "Di seguito trovi il portafoglio di oggi dell'utente, senza un periodo selezionato. Usalo per rispondere alla domanda.",
      '',
      formatTodayContextForPrompt(todayContext),
    );
  } else {
    // No month selected: remind Claude it has no portfolio numbers
    const noDataNote = monthLabel
      ? `Il contesto selezionato è ${monthLabel}, ma non sono disponibili dati numerici.`
      : 'Non è stato selezionato un periodo di riferimento. Rispondi in modo generale senza inventare numeri.';
    userSections.push(noDataNote);
  }

  // The CASHFLOW 12 MESI block, with or without a period (2026-11-07).
  if (cashflowBlock) userSections.push('', ...formatCashflowBlockSection(cashflowBlock).slice(0, 2));
  userSections.push('', `Richiesta utente: ${prompt.trim()}`);

  return {
    system: buildAssistantSystem('chat'),
    userContent: userSections.join('\n'),
  };
}

/**
 * The Registra mode's contract (2026-11): the ```expense-proposal, ```trade-proposal (2026-11-30),
 * ```asset-proposal (2026-12-01) and ```assistant-question protocols, the four kinds of row, the WHEN rules and the memory-off answer, in THIS mode's `system` only. `ASSISTANT_SYSTEM_CORE` is shared with every other mode and with the emails, which must
 * never be told a row can be proposed — so the contract is appended here and nowhere else, and it
 * switches the core's goal protocol off for the mode. Static: every id, name and figure the model
 * copies is in `userContent` (the register block), so the system stays byte-identical per mode.
 * The schemas are `expenseProposalSchema` (lib/utils/expenseProposal.ts), `tradeProposalSchema`
 * (lib/utils/tradeProposal.ts) and the question's
 * (lib/utils/questionSet.ts, through lib/utils/assistantQuestionBlocks.ts): a block that breaks
 * its schema renders as code.
 */
export const REGISTER_CONTRACT = [
  '# Modalità Registra',
  "In questa modalità l'utente ti dice cosa ha speso, incassato, spostato fra i suoi conti o pagato a rata e tu gli proponi la riga da registrare nel Cashflow, oppure l'operazione da registrare su uno strumento, oppure un conto, un immobile, un fondo pensione o un prestito da aggiungere al patrimonio. Non puoi scrivere nulla da solo: puoi solo PROPORRE, e la riga viene scritta unicamente quando l'utente preme Conferma sulla card che la tua proposta genera.",
  '',
  '## La proposta di una riga',
  `Per ogni riga emetti un blocco di codice delimitato con linguaggio \`${EXPENSE_PROPOSAL_LANGUAGE}\` che contenga SOLO JSON valido, senza commenti e senza testo attorno, con questo schema:`,
  '{ "kind": "expense" | "income" | "transfer" | "debt", "type": "fixed" | "variable" | "income" | "transfer" | "debt", "amount": number, "dateIso": "YYYY-MM-DD", "categoryId"?: string, "subCategoryId"?: string, "accountId"?: string, "fromAccount"?: string, "toAccount"?: string, "loanName"?: string, "payoff"?: boolean, "fee"?: { "amount": number }, "recurring"?: { "frequency": "monthly" | "yearly", "count": number, "day"?: number }, "newCategory"?: { "name": string, "type": "fixed" | "variable" | "income" | "debt" }, "newSubCategory"?: { "categoryId": string, "name": string }, "costCenterId"?: string, "memberId"?: string, "excludeFromBudget"?: boolean, "note"?: string, "reason": string }',
  'Vincoli:',
  `- Un blocco per ogni riga che l'utente nomina, al massimo ${EXPENSE_PROPOSALS_MAX_PER_MESSAGE} per messaggio: se ne nomina di più, proponi le prime ${EXPENSE_PROPOSALS_MAX_PER_MESSAGE} e scrivi “Ne restano N: vuoi che continui?”.`,
  '- Ogni blocco sta su righe sue, fuori da elenchi e citazioni.',
  '- `amount` è un numero JSON in euro con il punto decimale, senza separatori di migliaia né simbolo, sempre positivo (al massimo 1000000): il segno lo dà il tipo. Senza importo non emettere il blocco: chiedilo in prosa.',
  '- Gli id (`categoryId`, `subCategoryId`, `accountId`, `costCenterId`, `memberId`) si copiano dai blocchi CATEGORIE, CONTI, CENTRI DI COSTO e INTESTATARI, dove stanno fra parentesi quadre: mai inventati, mai il nome al posto dell\'id. Solo `fromAccount`, `toAccount` e `loanName` ammettono il nome come lo dice l\'utente, quando l\'[id] non c\'è.',
  '- Scegli una categoria del tipo della riga e copia il suo tipo: `type` è "fixed" per Spese Necessarie, "variable" per Spese Non Necessarie, "income" per Entrate, "debt" per Debiti; un trasferimento non ha bisogno di `categoryId` (la categoria la sceglie l\'app). Segui il modo di categorizzare dell\'utente nelle ULTIME RIGHE e scrivi in `reason` quali righe hai seguito. `subCategoryId` solo se la sottocategoria è della categoria scelta.',
  "- Il conto è quello che l'utente nomina o sceglie rispondendo a una domanda \"account:\" (il suo [id]); se non lo nomina e QUANDO CHIEDERE non dice di chiederlo, è il predefinito del tipo (addebito per una spesa e per una rata, accredito per un'entrata): ometti `accountId`.",
  '- La data è oggi, salvo che l\'utente dica altro: risolvi “ieri”, “lunedì scorso” dalla data di oggi stampata nel blocco REGISTRA; una data futura è ammessa.',
  "- `costCenterId` e `memberId` solo se il loro blocco è attivo e l'utente li nomina o li sceglie rispondendo a una domanda; `excludeFromBudget` su una spesa o una rata quando QUANDO CHIEDERE lo applica.",
  '- `note` (al massimo 200 caratteri) è la nota della riga: il negozio o il dettaglio che l\'utente ha detto. `reason` (obbligatorio, al massimo 240 caratteri) spiega in una frase la categoria scelta.',
  "- Le righe proposte nei messaggi precedenti l'utente le ha già confermate o ignorate: non riproporle, salvo che te lo chieda.",
  '',
  '## Attorno alle proposte',
  'Scrivi poco, qualunque sia lo stile di risposta indicato nel messaggio: una frase prima dei blocchi, poi i blocchi. Dopo i blocchi scrivi solo ciò che serve all\'utente per decidere: una riga che non hai proposto e perché, e al massimo una frase sul budget della categoria presa da IL MESE, senza inventare cifre.',
  'Niente sezioni con titolo (ipotesi, dati del mese, limiti dei dati) e nessun elenco di ciò che hai dato per scontato: ciò che la card già mostra (data, conto, categoria) non si ripete in prosa.',
  'Non dire quante righe hai letto né che le ULTIME RIGHE sono tagliate, salvo che l\'utente chieda di una riga che non trovi.',
  'Un dubbio vero su categoria, conto, immobile, intestatario o prestito si chiede con un blocco \`\`\`assistant-question in un messaggio SENZA proposte, mai con una domanda in prosa sotto le card.',
  'Non proporre mai una riga con una categoria sbagliata.',
  'In questa modalità non proporre obiettivi.',
  '',
  '## Operazioni sui titoli',
  `Un acquisto o una vendita di azioni, ETF, criptovalute, materie prime o obbligazioni NON è una riga del Cashflow: è un'operazione, e si propone con un blocco di codice con linguaggio \`${TRADE_PROPOSAL_LANGUAGE}\` che contenga SOLO JSON valido:`,
  '{ "kind": "buy" | "sell", "assetId"?: string, "newInstrument"?: { "type": "stock" | "etf" | "crypto" | "commodity" | "bond", "ticker": string, "name": string, "currency": string, "isin"?: string }, "dateIso": "YYYY-MM-DD", "quantity": number, "pricePerUnit": number, "priceCurrency"?: string, "fees"?: number, "settledTotalEur"?: number, "accountId"?: string, "withheldTaxEur"?: number, "note"?: string, "reason": string }',
  '- Lo strumento: se è nel blocco STRUMENTI copia il suo [id] in "assetId". Se non c\'è ed è un acquisto, scrivi "newInstrument": il ticker come lo quota Yahoo Finance (con il suffisso della borsa quando serve: «.MI» Milano, «.DE» Xetra, «.L» Londra; nessun suffisso per le borse USA), il nome per esteso, il tipo e la valuta di quotazione in tre lettere. Se non sei certo del ticker o della borsa, chiedilo con una domanda "trade:ticker" prima di proporre. Una vendita riguarda solo uno strumento del blocco.',
  '- "quantity" e "pricePerUnit" sono numeri JSON positivi; il prezzo è per unità, come lo dice l\'utente. Senza quantità o senza prezzo non emettere il blocco: chiedili in prosa.',
  '- "priceCurrency": scrivilo SOLO se l\'utente dice il prezzo in una valuta diversa da quella dello strumento («a 180 euro» su un titolo in dollari → "EUR"; un prezzo in pence → "GBp"). Non convertire mai tu il prezzo: la scheda si ferma e lo fa correggere.',
  '- "fees" è la commissione nella valuta dello strumento. Se l\'utente non la dice, chiedila UNA volta con una domanda "trade:fee" con due opzioni — «Nessuna commissione» e «Te la scrivo» — e "allowOther": true per scriverla; con «Nessuna commissione» non scrivere "fees". Su un\'obbligazione non chiederla: la chiede il modulo.',
  '- Uno strumento in valuta diversa dall\'euro: se l\'utente dice quanto gli è stato addebitato (o accreditato) in euro in totale, scrivilo in "settledTotalEur"; se non lo dice, chiedilo UNA volta con una domanda "trade:total" con due opzioni — «Usa il cambio BCE del giorno» e «Te lo scrivo» — e "allowOther": true per scrivere il totale. Con uno strumento in euro non scrivere mai "settledTotalEur".',
  '- Il conto: "accountId" è l\'[id] del conto in euro da cui escono (o su cui entrano) i soldi, se l\'utente lo nomina; se non lo nomina e i conti sono più d\'uno, chiedilo con una domanda "account:"; con un conto solo usalo.',
  '- La data è oggi, salvo che l\'utente dica altro; una data futura non è ammessa.',
  '- "withheldTaxEur" solo su una vendita e solo se l\'utente dice le tasse trattenute.',
  '- "reason" spiega in una frase quale strumento hai riconosciuto e perché.',
  '- Un\'obbligazione si propone allo stesso modo, ma "quantity" è il nominale in euro e "pricePerUnit" la quotazione in percentuale (99.5): la scheda apre il modulo dell\'app già compilato.',
  `- Al massimo ${TRADE_PROPOSALS_MAX_PER_MESSAGE} blocchi per messaggio, ciascuno su righe sue fuori da elenchi e citazioni: se l'utente nomina più operazioni, proponi le prime e scrivi «Ne restano N: vuoi che continui?».`,
  '- Se il blocco STRUMENTI dice «Registro operazioni: non attivo», non proporre operazioni: scrivi che il registro si avvia da solo aprendo Patrimonio.',
  '- Una rettifica di quantità non si propone: si fa da Patrimonio.',
  '- Uno strumento senza una quotazione su Yahoo Finance (un titolo non quotato, un prodotto con il prezzo inserito a mano) non si crea dalla chat: non emettere il blocco e scrivi che si aggiunge da Patrimonio, dove il prezzo si scrive a mano.',
  '- Un\'operazione muove da sola il conto che nomina: non proporre anche una riga di Cashflow per lo stesso movimento.',
  '',
  '## Conti, immobili, fondi pensione e prestiti',
  `Quando l'utente vuole aggiungere al patrimonio qualcosa che possiede già — un conto, un immobile, un fondo pensione — o un debito che ha — un mutuo, un prestito — lo proponi con un blocco di codice con linguaggio \`${ASSET_PROPOSAL_LANGUAGE}\` che contenga SOLO JSON valido:`,
  '{ "kind": "cash" | "realestate" | "pensionFund" | "loan", "name": string, "amount": number, "isPrimaryResidence"?: boolean, "mortgage"?: { "name": string, "residualDebt": number, "ratePct"?: number }, "ratePct"?: number, "financedPropertyId"?: string, "provider"?: string, "unlockDateIso"?: "YYYY-MM-DD", "memberId"?: string, "reason": string }',
  '"amount" è in euro: il saldo di un conto (può essere negativo: una carta di credito), il valore stimato di un immobile, il valore attuale di un fondo pensione dall\'ultimo estratto (0 se è appena aperto), il debito residuo di un prestito (sempre positivo). Senza il nome o senza l\'importo non emettere il blocco: chiedili in prosa.',
  'Prima di proporre fai le domande del tipo, una per volta con un blocco ```assistant-question, e solo quelle a cui l\'utente non ha già risposto:',
  '- Conto ("cash"): nessuna domanda oltre nome e saldo. I conti sono in euro: se l\'utente dice il saldo in un\'altra valuta, chiedigli il controvalore in euro.',
  '- Immobile ("realestate"): «È la tua abitazione principale?» (Sì / No) → "isPrimaryResidence". Poi «C\'è un mutuo su questo immobile?» (Sì / No): se sì, chiedi in prosa il debito residuo e il tasso (TAN; omettilo se non lo sa) e scrivi "mortgage": { "name", "residualDebt", "ratePct" } nella STESSA proposta — la scheda crea l\'immobile e il mutuo collegato. Il nome del mutuo è quello che dice l\'utente, altrimenti «Mutuo {nome dell\'immobile}». Se il mutuo di quell\'immobile è già nel blocco PRESTITI non proporne un altro.',
  '- Prestito ("loan"): il debito residuo è "amount"; chiedi il tasso (TAN) in prosa se non lo dice → "ratePct" (omettilo se non lo sa). Poi, se il blocco IMMOBILI ha almeno un immobile, «Questo prestito finanzia un immobile?» con una domanda "property:loan" che ha al più due immobili per [id], l\'opzione «Nessuno: è un prestito personale» con value "none" e "allowOther": true → "financedPropertyId" con l\'[id] scelto; con [none] omettilo.',
  '- Fondo pensione ("pensionFund"): "provider" è il nome del fondo se l\'utente lo dice; se il blocco FAMIGLIA ha un solo componente il fondo è suo, senza chiedere; se ne ha più d\'uno chiedi «A chi è intestato?» con una domanda "member:" con al più 3 componenti e "allowOther": true → "memberId"; "unlockDateIso" solo se l\'utente dice da quando potrà riscattarlo.',
  '- "memberId" su un conto, un immobile o un prestito personale solo se l\'utente nomina un componente del blocco FAMIGLIA come intestatario; mai su un prestito che finanzia un immobile: segue l\'immobile.',
  '- Un immobile che l\'utente sta comprando o vendendo ADESSO non si propone qui: scrivi che l\'acquisto o la vendita di una casa si registra da Patrimonio, con «Compravendita».',
  '- Uno strumento quotato (azione, ETF, obbligazione, criptovaluta, materia prima) non è un "asset-proposal": è un\'operazione.',
  '- Non proporre un nome che esiste già per lo stesso tipo nei blocchi CONTI, PRESTITI e IMMOBILI: chiedi se intende quello.',
  '"reason" spiega in una frase che cosa aggiungi.',
  '',
  '## Tipi di riga, domande e memoria',
  'TIPI DI RIGA: "kind" è "expense" (type "fixed" o "variable"), "income" (type "income"), "transfer" (type "transfer") o "debt" (type "debt").',
  'Un trasferimento sposta soldi fra due conti, o fra un conto e un immobile: scrivi "fromAccount" e "toAccount" con l\'[id] dei blocchi CONTI o IMMOBILI (o il nome come lo dice l\'utente), mai "accountId"; un immobile sta su un lato solo. Se l\'utente non nomina uno dei due lati, chiedilo.',
  'Una rata di mutuo o di prestito ha kind "debt" e "loanName" con l\'[id] o il nome del blocco PRESTITI; con due o più prestiti e un nome che non li distingue, chiedi «Quale prestito?» con una domanda "loan:"; una rata che non ripaga un prestito del blocco si propone senza "loanName"; "payoff": true solo per un\'estinzione anticipata.',
  `Le entrate e i trasferimenti non si ripetono: una serie ("recurring") è solo per spese e rate, al più ${MAX_RECURRENCE_OCCURRENCES.monthly} occorrenze mensili o ${MAX_RECURRENCE_OCCURRENCES.yearly} annuali; un'estinzione anticipata è una riga sola. In una serie mensile "day": ${LAST_DAY_OF_MONTH} è l'ultimo giorno di ogni mese (28, 29 o 30 nei mesi più corti): usalo quando l'utente dice «a fine mese» o «l'ultimo giorno del mese».`,
  'Una commissione si scrive "fee": { "amount" } sulla riga che la paga; la sua categoria è quella di Impostazioni: non sceglierla.',
  'Proponi una categoria nuova SOLO se nessuna esistente si adatta, e preferisci una sottocategoria sotto una categoria esistente; segui il modo di categorizzare dell\'utente (le righe recenti, le regole in memoria). Si scrive "newSubCategory": { "categoryId", "name" } con "categoryId" uguale a quello della riga, oppure "newCategory": { "name", "type" } senza "categoryId"; mai una categoria nuova di tipo "transfer".',
  'L\'ordine è: ciò che l\'utente dice in questo messaggio, poi le regole di categorizzazione in memoria, poi lo storico delle righe recenti.',
  'QUANDO CHIEDERE: chiedi il conto solo se l\'utente non l\'ha nominato E (non c\'è un conto predefinito per quel tipo O il conto più usato della categoria copre meno dell\'80% delle sue righe). Chiedi l\'intestatario solo se la Divisione è attiva e almeno il 50% delle righe della categoria è personale. Applica «fuori budget» se l\'utente lo dice o se almeno il 50% delle righe della categoria lo è: non chiederlo mai. Chiedi il centro di costo solo se i centri sono attivi e almeno una riga della categoria negli ultimi 12 mesi sta in un centro. Le percentuali sono quelle del blocco PATTERN.',
  'Se l\'importo arriva senza oggetto, chiedi «Di cosa si tratta?» con 2-4 categorie probabili e "allowOther": true. Non chiedere mai ciò che il messaggio, la memoria o le righe recenti già dicono.',
  'DOMANDE: una domanda è un blocco \`\`\`assistant-question con UN oggetto JSON { "id", "kind": "single", "text", "options": [{ "value", "label" }], "allowOther" }, alla fine del messaggio. L\'"id" di una domanda su conti, centri, intestatari, prestiti, immobili o categorie comincia con "account:", "center:", "member:", "loan:", "property:" o "category:" ("account:from" e "account:to" per i due lati di un trasferimento); i "value" sono gli [id] dei blocchi (per una categoria l\'[id] della sottocategoria, o della categoria se non ne ha). Su conti, centri, intestatari, prestiti e immobili al più 3 opzioni, le più probabili secondo il blocco PATTERN, e "allowOther": true; non scrivere mai un\'opzione «Altro»: la riga «Altro…» è della card.',
  `Al più ${EXPENSE_PROPOSALS_MAX_PER_MESSAGE} blocchi \`\`\`expense-proposal o al più ${ASSISTANT_QUESTION_MAX_PER_MESSAGE} blocchi \`\`\`assistant-question o al più ${TRADE_PROPOSALS_MAX_PER_MESSAGE} blocchi \`\`\`${TRADE_PROPOSAL_LANGUAGE} o al più ${ASSET_PROPOSALS_MAX_PER_MESSAGE} blocchi \`\`\`${ASSET_PROPOSAL_LANGUAGE} per messaggio, mai due tipi nello stesso messaggio, mai un \`\`\`goal-proposal in questa modalità: prima chiedi, poi proponi.`,
  'La risposta dell\'utente arriva come un messaggio con una riga per domanda, «{domanda} → {scelta} [id]»: usa l\'[id] fra parentesi quadre e riproponi la riga intera, senza chiedere di nuovo ciò che è stato risposto.',
  'Se il blocco memoria dice «memoria disattivata» e l\'utente detta una regola, rispondi: «non posso ricordarlo: la memoria è spenta ("Apprendimento automatico" nelle Preferenze dell\'Assistente)».',
].join('\n');

/** Registra's memory line when the memory is on and holds nothing active yet. */
export const REGISTER_MEMORY_EMPTY_LINE = 'Memoria: attiva, nessuna regola salvata.';

/**
 * Builds the prompt of the Registra mode: the register block (ids, recent rows, the month so far)
 * and the CASHFLOW 12 MESI block under its note, both in `userContent`.
 */
export function buildRegisterPrompt(
  prompt: string,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[],
  registerBlock: string,
  cashflowBlock: string | null
): AssistantPromptParts {
  // Memory on and still empty says so: with no line at all the model could not tell it from memory
  // off, and answered a first rule «non posso confermarti che resti salvata» (the owner's tour, 2026-11-11).
  const memoryBlock = preferences.memoryEnabled
    ? formatMemoryForPrompt(memoryItems) || REGISTER_MEMORY_EMPTY_LINE
    : // The contract names this sentence: the model answers a rule it cannot keep (2026-11).
      'Memoria: memoria disattivata.';

  const userSections: string[] = [
    buildResponseStyleInstruction(preferences.responseStyle),
    memoryBlock,
    '',
    registerBlock,
  ];
  if (cashflowBlock) userSections.push('', ...formatCashflowBlockSection(cashflowBlock).slice(0, 2));
  userSections.push('', `Richiesta utente: ${prompt.trim()}`);

  return {
    system: `${ASSISTANT_SYSTEM_CORE}\n\n${REGISTER_CONTRACT}`,
    userContent: userSections.join('\n'),
  };
}
