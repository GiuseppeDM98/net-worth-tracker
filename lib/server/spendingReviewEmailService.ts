/**
 * The «Revisione delle spese» email (2026-11-29): one closed month read row by row, three to five
 * cuts proposed by the model.
 *
 * Code computes everything the email states as a fact — the verdict, the tiles, the budget lines
 * over their ceiling, the cuts' closing line with its three percentages — from the review of lib/utils/spendingReview.ts. The model
 * receives that review and every row of the month in ONE request (no tool loop) and answers with
 * cuts as structured data; `keepValidCuts` drops any cut that names a category the month lacks, a
 * category made of instalments only, or a saving above what the category spent. Its section comes
 * AFTER the tiles it cites (owner, 2026-11-23): an exception to «the AI comment is a tile in second
 * position».
 *
 * Failure modes: a model that throws, stops before `end_turn` or answers unreadable JSON sends the
 * email with its tiles and one line in place of the cuts — never a silent nothing, never a cut made
 * up by code. A month with no spending row sends nothing (`false`).
 *
 * Server-only: it reads Firestore through the Assistente's tool context and sends through Resend.
 */
import 'server-only';
import { z } from 'zod';
import { Resend } from 'resend';
import type Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { EMAIL_ANALYSIS_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { MONTH_NAMES } from '@/lib/constants/months';
import { NO_SUBCATEGORY_LABEL } from '@/types/expenses';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { roundToCents } from '@/lib/utils/cents';
import {
  buildSpendingReview,
  describeCutsClosing,
  describeReviewVerdict,
  keepValidCuts,
  REVIEW_MIN_HISTORY_MONTHS,
  REVIEW_ROWS_CAP,
  REVIEW_SINGLE_ROW_MIN_EUR,
  type SpendingCut,
  type SpendingReview,
} from '@/lib/utils/spendingReview';
import { foldName } from '@/lib/utils/assistantExpenseQueries';
import { buildAssistantToolContext } from '@/lib/server/assistant/tools/context';
import { computeBudgetState } from '@/lib/server/assistant/tools/budgetState';
import { AssistantToolError, type AssistantToolContext } from '@/lib/server/assistant/tools/define';
import {
  emailAlertRows,
  emailAppLink,
  emailCards,
  emailProse,
  emailRankedRows,
  emailShell,
  emailTile,
  emailVerdict,
  escapeHtml,
  type EmailRankedRow,
} from '@/lib/server/emailHtml';
import type { VerdictTone } from '@/lib/utils/narrative';

/** The model's system: static, byte-identical for every account and month (the month is in the user turn). */
export const SPENDING_REVIEW_SYSTEM = `Sei il revisore delle spese di Net Worth Tracker. Leggi le spese di UN mese chiuso di un investitore italiano e proponi dove tagliare. Rispondi in italiano.

Ricevi: i totali già calcolati (il mese, il mese tipico, ogni categoria contro la sua media, che cosa è salito, che cosa è nuovo, le voci che si ripetono, gli impegni ricorrenti, le voci di budget sforate, i rimborsi del mese) e TUTTE le righe del mese.

Proponi da 3 a 5 tagli, dal più grande al più piccolo. Ogni taglio:
- riguarda UNA categoria, scritta esattamente come compare nei dati;
- ha un risparmio mensile in euro che discende dalle righe: la somma delle righe che non rifaresti, o la differenza tra questo mese e la media della categoria. Mai più di quanto la categoria ha speso nel mese, meno quanto ne rientra;
- poggia su almeno due righe (una voce che si ripete, una categoria salita o nuova, più righe che non rifaresti) oppure su una sola riga da ${REVIEW_SINGLE_ROW_MIN_EUR} € in su. Una riga sotto i ${REVIEW_SINGLE_ROW_MIN_EUR} € che nel mese compare una volta sola non è mai un taglio, nemmeno unita a righe di altro tipo della stessa categoria: il motivo di una spesa una tantum non è nei dati;
- dice perché in una frase che cita le righe o i numeri («4 consegne a domicilio, 86 €»), e come in una frase concreta.
Non proporre mai di tagliare una rata di mutuo o di prestito, le imposte, le spese mediche, né una voce che compare una volta sola ed è già finita, né le righe segnate «fuori budget» o «rimborsata»: sono acquisti per altri che tornano indietro (RIMBORSI DEL MESE). Non inventare righe né cifre: i conti sono fatti, usali. Niente premesse, niente morale, niente consigli generici («fai un budget»).
Se il mese non offre tre tagli difendibili, proponine meno.`;

export const spendingCutSchema = z.object({
  title: z.string().min(1).max(80),
  category: z.string().min(1).max(80),
  monthlySaving: z.number(),
  why: z.string().min(1).max(240),
  how: z.string().min(1).max(240),
});

export const spendingReviewAnswerSchema = z.object({ cuts: z.array(spendingCutSchema).max(8) });

/**
 * The answer's wire form. Only `type` and `schema` go out, as the Consulente's structured stages:
 * the helper's `parse` would make the SDK throw on the whole answer, where one bad cut must not cost
 * the others — `readSpendingCuts` validates cut by cut.
 */
const SPENDING_REVIEW_FORMAT = { type: 'json_schema' as const, schema: betaZodOutputFormat(spendingReviewAnswerSchema).schema };

/** Thinking and text: a batch with no reader waiting, the monthly email's budget. */
export const SPENDING_REVIEW_MAX_TOKENS = 16000;

/** A budget line over its ceiling, with the window its figure covers. */
export interface OverBudgetLine {
  label: string;
  /** «nel mese» or «nell'anno fino a ottobre» (owner, 2026-11-23). */
  window: string;
  ceiling: number;
  spent: number;
}

const monthName = (month: number) => MONTH_NAMES[month - 1].toLowerCase();
const monthTitle = (year: number, month: number) => `${monthName(month)} ${year}`;

/** Whole euros print without decimals, the rest with cents: a cut of 15,50 € stays 15,50 €, never «16 €». */
function formatEur(value: number): string {
  return cachedFormatCurrencyEUR(value, Number.isInteger(roundToCents(value)));
}

function signedEur(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatEur(Math.abs(value))}`;
}

/** «1 voce», «4 voci»: a count in a tile's scope or caption agrees with its noun. */
function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The expense lines of the Budget over their ceiling in the month: a monthly line on the month, an
 * annual one on the year up to that month; income targets are not ceilings. A budget that cannot be
 * read, or none configured, is an email without its «Budget» tile.
 */
export function readOverBudget(context: AssistantToolContext, year: number, month: number): OverBudgetLine[] {
  try {
    const state = computeBudgetState({ year, month }, context);
    if (!state.configured) return [];
    return state.lines
      .filter((line) => line.kind === 'expense' && line.spent > line.ceiling)
      .map((line) => ({
        label: line.label,
        window: line.measuredOver === 'month' ? 'nel mese' : `nell'anno fino a ${monthName(month)}`,
        ceiling: line.ceiling,
        spent: line.spent,
      }));
  } catch (error) {
    if (!(error instanceof AssistantToolError)) throw error;
    console.error('[spending-review] budget unreadable:', error.message);
    return [];
  }
}

/** The user turn: the review's figures, then every row of the month (at most the cap, the omission declared). */
export function formatSpendingReviewForPrompt(review: SpendingReview, overBudget: OverBudgetLine[]): string {
  const [year, month] = review.periodKey.split('-').map(Number);
  const lines: string[] = [];
  lines.push(`MESE: ${monthTitle(year, month)} (dal ${review.fromIso} al ${review.toIso})`);
  lines.push(`TOTALE: ${formatEur(review.total)} su ${review.rows} righe`);
  lines.push(
    review.typicalTotal === null || review.delta === null
      ? `MESE TIPICO: non calcolato: meno di ${REVIEW_MIN_HISTORY_MONTHS} mesi registrati`
      : `MESE TIPICO: ${formatEur(review.typicalTotal)} (mediana di ${review.historyMonths} mesi) · differenza ${signedEur(review.delta)}`,
  );
  lines.push('', 'PER TIPO:', ...review.byType.map((line) => `- ${line.label}: ${formatEur(line.total)}`));
  lines.push('', 'CATEGORIE (mese · media · differenza · righe):');
  for (const line of review.categories) {
    const typical = line.typical === null ? 'n/d' : formatEur(line.typical);
    const delta = line.delta === null ? 'n/d' : signedEur(line.delta);
    const back = line.refunded > 0 ? ` · ne rientrano ${formatEur(line.refunded)}` : '';
    lines.push(`- ${line.category}: ${formatEur(line.month)} · ${typical} · ${delta} · ${line.rows} righe${line.debtOnly ? ' · solo rate' : ''}${back}`);
  }
  lines.push('', 'SALITE:', ...(review.risen.length ? review.risen.map((line) => `- ${line.category}: ${signedEur(line.delta ?? 0)} sulla media`) : ['- nessuna']));
  lines.push('', 'NUOVE:', ...(review.newCategories.length ? review.newCategories.map((name) => `- ${name}`) : ['- nessuna']));
  lines.push(
    '',
    'VOCI CHE SI RIPETONO:',
    ...(review.frequent.length ? review.frequent.map((line) => `- ${line.label}: ${line.rows} righe, ${formatEur(line.total)}`) : ['- nessuna']),
  );
  lines.push(
    '',
    review.committedTotal === null
      ? `IMPEGNI RICORRENTI: non calcolati (più di ${REVIEW_ROWS_CAP} righe)`
      : `IMPEGNI RICORRENTI: ${formatEur(review.committedTotal)}`,
  );
  lines.push(
    '',
    ...(overBudget.length
      ? [
          'BUDGET SFORATO (voce · finestra · tetto · speso):',
          ...overBudget.map((line) => `- ${line.label} · ${line.window} · ${formatEur(line.ceiling)} · ${formatEur(line.spent)}`),
        ]
      : ['BUDGET SFORATO: nessuna voce']),
  );
  lines.push(
    '',
    ...(review.refunds.length
      ? ['RIMBORSI DEL MESE (entrate della stessa sottocategoria di una spesa):', ...review.refunds.map((line) => `- ${line.label}: ${formatEur(line.total)}`)]
      : ['RIMBORSI DEL MESE: nessuno']),
  );
  const refundedSubs = new Set(review.refunds.map((line) => foldName(line.subCategory)));
  const omitted = review.omittedRows > 0 ? `, omesse le ultime ${review.omittedRows} per data` : '';
  lines.push('', `RIGHE DEL MESE (${review.rows}${omitted}):`);
  for (const row of review.allRows) {
    const note = row.notes ? row.notes.replace(/\s+/g, ' ').trim() : '';
    const marks = [
      row.recurring ? 'ricorrente' : '',
      row.outsideBudget ? 'fuori budget' : '',
      row.subCategory && refundedSubs.has(foldName(row.subCategory)) ? 'rimborsata' : '',
    ].filter(Boolean).join(', ');
    lines.push(
      [row.date, row.type, `${row.category} › ${row.subCategory ?? NO_SUBCATEGORY_LABEL}`, formatEur(row.amount), marks, note]
        .join(' | ')
        .trimEnd(),
    );
  }
  return lines.join('\n');
}

/**
 * The cuts in the model's answer, each validated on its own: `null` for an answer that did not end
 * on `end_turn`, a text `JSON.parse` refuses, or no `cuts` array; else the cuts the schema accepts
 * (the wire format does not guarantee the lengths), the others dropped and logged. Not yet gated
 * against the month — that is `keepValidCuts`.
 */
export function readSpendingCuts(message: Anthropic.Beta.BetaMessage): SpendingCut[] | null {
  if (message.stop_reason !== 'end_turn') {
    console.error(`[spending-review] answer stopped on ${message.stop_reason}`);
    return null;
  }
  const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    console.error('[spending-review] answer is not JSON');
    return null;
  }
  const cuts = (parsed as { cuts?: unknown } | null)?.cuts;
  if (!Array.isArray(cuts)) {
    console.error('[spending-review] answer has no cuts array');
    return null;
  }
  const valid: SpendingCut[] = [];
  for (const raw of cuts) {
    const result = spendingCutSchema.safeParse(raw);
    if (result.success) valid.push(result.data);
    else console.error('[spending-review] cut dropped:', result.error.issues.map((issue) => issue.path.join('.')).join(', '));
  }
  return valid;
}

/** The model's cuts for the review, already gated; `[]` on any failure (logged), never a throw. */
export async function requestSpendingCuts(review: SpendingReview, overBudget: OverBudgetLine[]): Promise<SpendingCut[]> {
  try {
    // Lazy import, as the periodic comment's: a missing ANTHROPIC_API_KEY is a caught failure here.
    const AnthropicClient = (await import('@anthropic-ai/sdk')).default;
    const anthropic = new AnthropicClient({ apiKey: process.env.ANTHROPIC_API_KEY! });
    const message = await anthropic.beta.messages
      .stream({
        model: EMAIL_ANALYSIS_MODEL,
        // A policy decline is re-run on the fallback model inside this call (aiModels.ts).
        betas: [SERVER_SIDE_FALLBACK_BETA],
        fallbacks: 'default',
        max_tokens: SPENDING_REVIEW_MAX_TOKENS,
        system: SPENDING_REVIEW_SYSTEM,
        thinking: { type: 'adaptive' },
        // A forced tool_choice is refused with adaptive thinking: the structured answer is the format.
        output_config: { effort: 'high', format: SPENDING_REVIEW_FORMAT },
        messages: [{ role: 'user', content: formatSpendingReviewForPrompt(review, overBudget) }],
      })
      .finalMessage();
    const cuts = readSpendingCuts(message);
    if (cuts === null) return [];
    const kept = keepValidCuts(cuts, review);
    console.info(`[spending-review] ${message.model}: ${cuts.length} cuts proposed, ${kept.length} kept`);
    return kept;
  } catch (error) {
    console.error('[spending-review] model request failed:', error);
    return [];
  }
}

const TILE_CATEGORIES_SHOWN = 8;

function categoryRows(review: SpendingReview): EmailRankedRow[] {
  const largest = Math.max(...review.categories.map((line) => line.month), 0);
  const shown = review.categories.slice(0, TILE_CATEGORIES_SHOWN).map((line) => ({
    label: line.category,
    caption: line.typical === null || line.delta === null ? countOf(line.rows, 'riga', 'righe') : `media ${formatEur(line.typical)} · ${signedEur(line.delta)}`,
    amount: formatEur(line.month),
    fill: largest > 0 ? line.month / largest : 0,
  }));
  const rest = review.categories.slice(TILE_CATEGORIES_SHOWN);
  if (rest.length === 0) return shown;
  const restTotal = roundToCents(rest.reduce((sum, line) => sum + line.month, 0));
  return [...shown, { label: `altre ${rest.length} categorie`, amount: formatEur(restTotal), residual: true }];
}

function verdictTone(review: SpendingReview): VerdictTone {
  if (review.delta === null || Math.abs(review.delta) < 1) return 'neutral';
  return review.delta > 0 ? 'warning' : 'positive';
}

const AI_FOOTER = 'Generato da Assistente AI — verifica sempre le informazioni prima di agire.';
export const NO_CUTS_LINE = "Questo mese l'AI non ha proposto tagli.";

/**
 * The email, in its fixed order: verdict → the link back to the app → «Dove sono andati» → «Cosa è
 * salito» → «Voci che si ripetono» → «Budget» → «Le spese più grandi» → the AI's cuts, after the
 * tiles they cite. A tile with nothing to show is omitted.
 */
export function generateSpendingReviewHtml(review: SpendingReview, overBudget: OverBudgetLine[], cuts: SpendingCut[]): string {
  const [year, month] = review.periodKey.split('-').map(Number);
  const title = monthTitle(year, month);
  const headline = describeReviewVerdict(review, title, formatEur);
  const tiles: string[] = [
    emailVerdict({
      eyebrow: 'Net Worth Tracker · Revisione delle spese',
      scope: title,
      verdict: {
        headline,
        tone: verdictTone(review),
        sentence: [
          { text: `${review.rows} righe in ${review.categories.length} categorie` },
          ...(review.committedTotal !== null && review.committedTotal > 0
            ? [{ text: ', di cui impegni ricorrenti ' }, { text: formatEur(review.committedTotal), mono: true }]
            : []),
          { text: '.' },
        ],
      },
    }),
  ];
  const appLink = emailAppLink(process.env.NEXT_PUBLIC_APP_URL);
  if (appLink) tiles.push(appLink);

  tiles.push(
    emailTile({
      eyebrow: 'Dove sono andati',
      scope: review.typicalTotal === null ? `${review.categories.length} categorie` : `contro la media di ${review.historyMonths} mesi`,
      body: emailRankedRows(categoryRows(review)),
    }),
  );

  const byLabel = new Map(review.categories.map((line) => [line.category, line] as const));
  const risenRows: EmailRankedRow[] = [
    ...review.risen.map((line) => ({
      label: line.category,
      caption: `${signedEur(line.delta ?? 0)} sulla media di ${formatEur(line.typical ?? 0)}`,
      amount: formatEur(line.month),
    })),
    ...review.newCategories.map((name) => ({
      label: name,
      caption: `nuova: nessuna riga negli ultimi ${review.historyMonths} mesi`,
      amount: formatEur(byLabel.get(name)?.month ?? 0),
    })),
  ];
  if (risenRows.length > 0) {
    tiles.push(emailTile({ eyebrow: 'Cosa è salito', scope: countOf(risenRows.length, 'voce', 'voci'), body: emailRankedRows(risenRows) }));
  }

  if (review.frequent.length > 0) {
    tiles.push(
      emailTile({
        eyebrow: 'Voci che si ripetono',
        scope: countOf(review.frequent.length, 'voce', 'voci'),
        body: emailRankedRows(review.frequent.map((line) => ({ label: line.label, caption: `${line.rows} righe`, amount: formatEur(line.total) }))),
      }),
    );
  }

  if (overBudget.length > 0) {
    tiles.push(
      emailTile({
        eyebrow: 'Budget',
        scope: `${overBudget.length} fuori linea`,
        body: emailAlertRows(
          overBudget.map((line) => ({
            label: line.label,
            caption: `${line.window}: ${formatEur(line.spent)} su un tetto di ${formatEur(line.ceiling)}`,
            level: 'exceeded' as const,
          })),
        ),
      }),
    );
  }

  tiles.push(
    emailTile({
      eyebrow: 'Le spese più grandi',
      scope: countOf(review.largestRows.length, 'riga', 'righe'),
      body: emailRankedRows(
        review.largestRows.map((row) => ({
          label: row.notes?.trim() || row.category,
          caption: `${row.date.slice(8, 10)}/${row.date.slice(5, 7)} · ${row.category}${row.subCategory ? ` › ${row.subCategory}` : ''}`,
          amount: formatEur(row.amount),
        })),
      ),
    }),
  );

  if (cuts.length > 0) {
    const closing = describeCutsClosing(review, cuts, monthName(month), formatEur);
    tiles.push(
      emailTile({
        eyebrow: "Tagli proposti dall'AI",
        scope: title,
        body: emailCards(
          'Dove puoi tagliare',
          cuts.map((line) => ({
            title: line.title,
            figure: `${formatEur(line.monthlySaving)} al mese · ${formatEur(roundToCents(line.monthlySaving * 12))} l'anno`,
            lines: [line.why, line.how],
          })),
          closing.total,
          closing.effect ?? undefined,
        ),
        footer: AI_FOOTER,
        muted: true,
      }),
    );
  } else {
    tiles.push(
      emailTile({
        eyebrow: "Tagli proposti dall'AI",
        scope: title,
        body: emailProse(escapeHtml(NO_CUTS_LINE)),
        muted: true,
      }),
    );
  }

  return emailShell({
    title: `Revisione delle spese · ${title}`,
    preheader: headline,
    body: tiles.join('\n'),
    footer: `Generato automaticamente da Net Worth Tracker · Revisione delle spese · ${escapeHtml(title)}`,
  });
}

/** Sends through the periodic emails' Resend client and sender. Throws on a Resend error. */
export async function sendSpendingReviewEmail(recipients: string[], subject: string, html: string): Promise<void> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? 'noreply@example.com',
    to: recipients,
    subject,
    html,
  });
  if (error) throw new Error(`Resend error: ${error.message}`);
}

/**
 * Builds and sends the review of `year`/`month` for `userId`. `false` when the month holds no
 * spending row (nothing sent). A failed context read or a failed send throws — the caller's: the
 * cron releases its claim, «Invia ora» answers 500. The model's failure never throws.
 */
export async function buildAndSendSpendingReview(userId: string, recipients: string[], year: number, month: number, now: Date): Promise<boolean> {
  const context = await buildAssistantToolContext(userId, now);
  const review = buildSpendingReview(context.expenses, year, month, context.clock);
  if (review.rows === 0) return false;
  const overBudget = readOverBudget(context, year, month);
  const cuts = await requestSpendingCuts(review, overBudget);
  await sendSpendingReviewEmail(recipients, `Revisione delle spese · ${monthTitle(year, month)}`, generateSpendingReviewHtml(review, overBudget, cuts));
  return true;
}
