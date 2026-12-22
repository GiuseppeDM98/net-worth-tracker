import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import { formatTimePeriodLabel } from '@/lib/utils/formatters';
import { PerformanceMetrics, TimePeriod } from '@/types/performance';
import {
  assertCanAccessAccount,
  assertNotDemo,
  getApiAuthErrorResponse,
  requireFirebaseAuth,
} from '@/lib/server/apiAuth';
import { PERFORMANCE_ANALYSIS_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { checkRateLimit } from '@/lib/server/rateLimit';

/** A report takes minutes (149 s measured with three searches, 2026-12-22): without this the plan's default decides. */
export const maxDuration = 300;

/** How many times a report paused by the server's search loop is sent back before it is told as incomplete. */
const PAUSE_RESUMES_MAX = 3;

const ANALYZE_RATE_LIMIT_MAX = 10;
const ANALYZE_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * API Route for AI-powered performance analysis using Anthropic Claude
 *
 * STREAMING PATTERN:
 * - Uses Server-Sent Events (SSE) for real-time text generation
 * - Client receives progressive chunks as Claude generates the response
 * - Format: `data: {JSON}\n\n` with final `data: [DONE]\n\n` signal
 *
 * DATA FLOW:
 * 1. Client sends POST request with userId, metrics, timePeriod
 * 2. Server validates parameters and builds Italian prompt
 * 3. Anthropic API streams response chunks (Claude may invoke web_search autonomously)
 * 4. Server forwards text chunks to client via SSE (tool use blocks are ignored)
 * 5. Client appends chunks progressively for real-time UI updates
 *
 * WEB SEARCH:
 * - Claude uses the native web_search_20260209 tool to fetch recent market events
 * - No preprocessing needed — Claude decides what to search and when
 * - tool_use and web_search_tool_result stream blocks are silently ignored
 *
 * ERROR HANDLING:
 * - 400: Missing or invalid parameters
 * - 500: Anthropic API failure or stream error
 * - Errors logged with [API /ai/analyze-performance] prefix
 */

// Initialize Anthropic client with API key from environment
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

/** One request of the report: its events as they come, and the turn the SDK rebuilds from them. */
interface ReportStream {
  events: AsyncIterator<Anthropic.Beta.BetaRawMessageStreamEvent>;
  finalMessage: () => Promise<Anthropic.Beta.BetaMessage>;
}

/**
 * Opens one request of the report and resolves once the API has answered.
 * May throw — the caller maps the first request's error to an HTTP response, a resume's to an SSE line.
 *
 * MODEL CONFIG:
 * - PERFORMANCE_ANALYSIS_MODEL (lib/constants/aiModels.ts) for optimal cost/quality balance
 * - Adaptive thinking at effort `high` for deeper financial reasoning
 * - web_search_20260209: Claude autonomously searches for market events (max 3 uses),
 *   called directly and not through the code that filters its results: one of those runs hung for 90 s (2026-12-22)
 *
 * - Server-side fallback (`fallbacks: 'default'`, 2026-10-12): a policy decline is re-run on the
 *   fallback model inside the same stream, so the report may be written — in part or whole — by
 *   another model; the stream names it (`buildPerformanceSseStream`)
 *
 * `signal` is the SDK's own request option: aborting it closes the upstream HTTP stream, which is
 * what stops the generation (and its billing) when the reader walks away.
 */
async function openReportStream(messages: Anthropic.Beta.BetaMessageParam[], signal: AbortSignal): Promise<ReportStream> {
  const stream = anthropic.beta.messages.stream(
    {
      model: PERFORMANCE_ANALYSIS_MODEL,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: 'default',
      max_tokens: 16000, // covers thinking AND text together
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high' },
      tools: [
        {
          // Native web search — no external API key needed; billed at $10/1000 searches + token costs.
          type: 'web_search_20260209',
          name: 'web_search',
          max_uses: 3, // limit to keep latency reasonable
          allowed_callers: ['direct'],
        },
      ],
      messages,
    },
    { signal }
  );
  // Listening before the wait: the events that arrive with the answer would be lost to a later iterator.
  const events = stream[Symbol.asyncIterator]();
  await stream.withResponse();
  return { events, finalMessage: () => stream.finalMessage() };
}

interface AnthropicFailure {
  /** `type` of the error body attached to the thrown value, when it carries one. */
  bodyType?: string;
  /** `message` of that same error body, when it carries one. */
  bodyMessage?: string;
  /** The thrown value's own `message`, the fallback when the body has none. */
  message?: string;
}

/** The object stored at `key`, when `value` is an object holding one there. */
function readNestedObject(value: unknown, key: string): object | undefined {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined;
  const nested = (value as Record<string, unknown>)[key];
  return typeof nested === 'object' && nested !== null ? nested : undefined;
}

/** The string stored at `key`, when `value` holds one there. */
function readStringField(value: object | undefined, key: string): string | undefined {
  if (value === undefined || !(key in value)) return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === 'string' ? field : undefined;
}

/**
 * Reads a failed request from every shape the thrown value can take.
 *
 * `Anthropic.APIError` (sdk 0.110) lifts the inner type to `error.type` and stores the
 * WHOLE response envelope under `error.error`, so there `error.error.type` is the constant
 * `'error'` and the body that matters sits at `error.error.error`. A raw envelope
 * `{ error: { type, message } }` holds it one level up. Both are unwrapped so an overload
 * is recognised in both; the thrown value's own
 * `message` stays the fallback, and a non-object yields the default sentence downstream.
 */
function readAnthropicFailure(error: unknown): AnthropicFailure {
  if (typeof error !== 'object' || error === null) return {};
  const failure: AnthropicFailure = {};
  if ('message' in error && typeof error.message === 'string') failure.message = error.message;
  const body = readNestedObject(error, 'error');
  const innerBody = readNestedObject(body, 'error') ?? body;
  const bodyType =
    error instanceof Anthropic.APIError ? error.type ?? undefined : readStringField(innerBody, 'type');
  if (bodyType !== undefined) failure.bodyType = bodyType;
  const bodyMessage = readStringField(innerBody, 'message');
  if (bodyMessage !== undefined) failure.bodyMessage = bodyMessage;
  return failure;
}

/**
 * The dialog's reading when the model declined (`stop_reason: 'refusal'`, an HTTP 200): the
 * Sonnet 5.x generation declines in more categories than before, and without a sentence an
 * empty report closed on `[DONE]` as a finished one (2026-10-12; the assistant's twin is
 * `REFUSAL_NOTICE` in lib/server/assistant/anthropicStream.ts). A refusal after some text
 * leaves that text on screen, so its sentence says the report is incomplete.
 */
const REFUSAL_EMPTY_MESSAGE =
  'Il modello ha rifiutato di scrivere questo report. Clicca «Rigenera» per riprovare.';
const REFUSAL_PARTIAL_MESSAGE =
  'Il modello ha interrotto il report rifiutandosi di continuare: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.';

/**
 * The same reading for a cut at `max_tokens` (2026-10-12): the 16000-token ceiling covers
 * thinking AND text, and a cut closed on `[DONE]` like a finished report. Spent before any
 * text, nothing was written.
 */
const TRUNCATED_EMPTY_MESSAGE =
  'Il report ha esaurito lo spazio prima di essere scritto. Clicca «Rigenera» per riprovare.';
const TRUNCATED_PARTIAL_MESSAGE =
  'Il report ha raggiunto la lunghezza massima e si è interrotto: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.';

/** Any other end that is not the model's own (2026-12-22): a pause past its resumes, or a reason this route does not know. */
const INTERRUPTED_EMPTY_MESSAGE =
  'Il report si è interrotto prima di essere scritto. Clicca «Rigenera» per riprovare.';
const INTERRUPTED_PARTIAL_MESSAGE =
  'Il report si è interrotto prima della fine: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.';

/** The `{ error }` sentence a stop reason owes the reader, or null for a finished report. */
function describeIncompleteReport(stopReason: string | null, hasWrittenText: boolean): string | null {
  if (stopReason === 'refusal') return hasWrittenText ? REFUSAL_PARTIAL_MESSAGE : REFUSAL_EMPTY_MESSAGE;
  if (stopReason === 'max_tokens') return hasWrittenText ? TRUNCATED_PARTIAL_MESSAGE : TRUNCATED_EMPTY_MESSAGE;
  // No reason at all is a connection closed halfway: the SDK's iterator ends without an error (2026-12-22).
  if (stopReason !== 'end_turn') return hasWrittenText ? INTERRUPTED_PARTIAL_MESSAGE : INTERRUPTED_EMPTY_MESSAGE;
  return null;
}

/**
 * Wraps the report's requests in a ReadableStream formatted as Server-Sent Events.
 *
 * A `pause_turn` is the server's search loop stopping halfway (2026-12-22): the turn goes back as it came,
 * after the same question, and the model goes on writing. Until then a paused report closed as a finished one.
 *
 * SSE FORMAT: `data: {JSON}\n\n` chunks, terminated by `data: [DONE]\n\n`.
 * Tool use and thinking blocks are silently skipped — only text_delta chunks
 * (Claude's written response) are forwarded to the client. A refusal or a `max_tokens` cut read
 * from the terminal `message_delta` becomes one `{ error }` chunk before `[DONE]`.
 *
 * THE MODEL THAT WROTE IT (server-side fallback, 2026-10-12): `message_start` names the model
 * serving the stream and a `fallback` content block names the one that took over after a
 * decline; each becomes a `{ model }` chunk, the last one being the model the dialog prints.
 *
 * CANCELLATION (2026-09-20): the reader closing the dialog is not a failure. Until this date the
 * upstream generation ran to its end after the client had gone (8–14 s, paid for) and the next
 * `enqueue` threw «Invalid state: Controller is already closed» into the log. `upstream` is the
 * one abort switch: the request's own signal and this stream's `cancel()` both flip it, the SDK
 * iterator then throws its abort error into the `catch` below, and nothing is written to a consumer that is no longer
 * there — no SSE line, no log line.
 */
function buildPerformanceSseStream(
  firstRequest: ReportStream,
  question: Anthropic.Beta.BetaMessageParam[],
  upstream: AbortController
): ReadableStream {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      try {
        let hasWrittenText = false;
        let stopReason: string | null = null;
        const messages = [...question];
        let report = firstRequest;
        let resumes = 0;
        for (;;) {
          const { value: chunk, done } = await report.events.next();
          if (upstream.signal.aborted) return;
          if (done) {
            if (stopReason !== 'pause_turn' || resumes >= PAUSE_RESUMES_MAX) break;
            resumes += 1;
            messages.push({ role: 'assistant', content: (await report.finalMessage()).content });
            report = await openReportStream(messages, upstream.signal);
            stopReason = null;
            continue;
          }
          if (chunk.type === 'message_start') {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ model: chunk.message.model })}\n\n`)
            );
          }
          if (chunk.type === 'content_block_start' && chunk.content_block.type === 'fallback') {
            const { from, to } = chunk.content_block;
            console.info(`[API /ai/analyze-performance] ${from.model} declined; ${to.model} continued`);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ model: to.model })}\n\n`));
          }
          // The terminal message_delta carries why generation stopped.
          if (chunk.type === 'message_delta' && chunk.delta.stop_reason) {
            stopReason = chunk.delta.stop_reason;
          }
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
            hasWrittenText = true;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`)
            );
          }
        }
        if (upstream.signal.aborted) return;
        const incomplete = describeIncompleteReport(stopReason, hasWrittenText);
        if (incomplete) {
          console.warn(`[API /ai/analyze-performance] Report incomplete: stop_reason ${stopReason}`);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: incomplete })}\n\n`));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (streamError: unknown) {
        // An abort can also surface as a throw (an `enqueue` racing the cancel, or the SDK's
        // APIUserAbortError): the consumer is gone either way, so there is no one to tell.
        if (upstream.signal.aborted) return;
        console.error('[API /ai/analyze-performance] Stream error:', streamError);
        const failure = readAnthropicFailure(streamError);
        const errorMsg =
          failure.bodyType === 'overloaded_error'
            ? 'I server AI sono temporaneamente sovraccarichi. Clicca "Rigenera" per riprovare.'
            : (failure.bodyMessage || failure.message || 'Errore durante la generazione');
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: errorMsg })}\n\n`));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      }
    },
    cancel() {
      upstream.abort();
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const decodedToken = await requireFirebaseAuth(request);

    if (!process.env.ANTHROPIC_API_KEY) {
      console.error('[API /ai/analyze-performance] ANTHROPIC_API_KEY not configured');
      return NextResponse.json(
        { error: 'AI service not configured. Please add ANTHROPIC_API_KEY to environment variables.' },
        { status: 500 }
      );
    }

    const requestBody = await request.json();
    const { userId, metrics: performanceMetrics, timePeriod } = requestBody;

    await assertCanAccessAccount(decodedToken, userId);
    assertNotDemo(decodedToken, userId);

    const rateLimitResult = checkRateLimit(
      `${userId}:analyze`,
      ANALYZE_RATE_LIMIT_MAX,
      ANALYZE_RATE_LIMIT_WINDOW_MS
    );
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: 'Hai raggiunto il limite di richieste AI. Riprova piu tardi.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimitResult.retryAfterSeconds) },
        }
      );
    }

    if (!userId || !performanceMetrics || !timePeriod) {
      console.error('[API /ai/analyze-performance] Missing parameters:', {
        userId: !!userId,
        metrics: !!performanceMetrics,
        timePeriod: !!timePeriod,
      });
      return NextResponse.json(
        { error: 'Missing required parameters: userId, metrics, timePeriod' },
        { status: 400 }
      );
    }

    console.log('[API /ai/analyze-performance] Request received for user:', userId, 'period:', timePeriod);

    const prompt = buildAnalysisPrompt(performanceMetrics, timePeriod);

    // One switch for «the reader left»: `request.signal` fires when the client aborts its fetch,
    // the SSE stream's `cancel()` when the response body is dropped. Either stops the generation.
    const upstream = new AbortController();
    if (request.signal.aborted) upstream.abort();
    else request.signal.addEventListener('abort', () => upstream.abort(), { once: true });

    const question: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }];
    let firstRequest: ReportStream;
    try {
      firstRequest = await openReportStream(question, upstream.signal);
    } catch (apiError: unknown) {
      // Closed before the first byte: nobody reads this response, and it is not an error to log.
      // 499 is the de-facto «client closed request» status.
      if (upstream.signal.aborted) return new NextResponse(null, { status: 499 });
      console.error('[API /ai/analyze-performance] Anthropic API error:', apiError);
      const failure = readAnthropicFailure(apiError);
      if (failure.bodyType === 'overloaded_error') {
        return NextResponse.json(
          { error: 'I server AI sono temporaneamente sovraccarichi. Riprova tra qualche secondo.', retryable: true },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: 'Errore nella chiamata AI: ' + (failure.bodyMessage || failure.message), retryable: false },
        { status: 500 }
      );
    }

    return new NextResponse(buildPerformanceSseStream(firstRequest, question, upstream), {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    const authErrorResponse = getApiAuthErrorResponse(error);
    if (authErrorResponse) {
      return authErrorResponse;
    }
    console.error('[API /ai/analyze-performance] Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate AI analysis', details: (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * Build Italian prompt for Claude with performance metrics context
 *
 * PROMPT DESIGN:
 * - Professional analyst persona (Italian financial expert)
 * - Instructs Claude to use web_search to find recent market events for the period
 * - Structured metrics presentation (4 categories: Rendimento, Rischio, Contesto, Dividendi)
 * - Clear instructions for concise, actionable analysis
 * - Markdown formatting requested (bold, bullet points) for better readability
 * - Includes translated period label + date range for better context
 *
 * @param metrics - PerformanceMetrics object with all calculated metrics
 * @param timePeriod - TimePeriod string (YTD, 1Y, 3Y, 5Y, ALL, CUSTOM)
 * @returns Formatted Italian prompt string
 */
function buildAnalysisPrompt(
  performanceMetrics: PerformanceMetrics,
  timePeriod: string,
): string {
  // Format period label in Italian with date range for context
  const periodLabel = formatTimePeriodLabel(timePeriod as TimePeriod, performanceMetrics);
  const dateRange = `(${format(performanceMetrics.startDate, 'dd/MM/yyyy', { locale: it })} - ${format(performanceMetrics.endDate, 'dd/MM/yyyy', { locale: it })})`;

  // Include current date to help Claude contextualize the analysis period
  const today = format(new Date(), 'dd/MM/yyyy', { locale: it });

  return `Oggi è il ${today}. Sei un esperto analista finanziario italiano.

Prima di rispondere, usa la web search per trovare i principali eventi di mercato nel periodo ${periodLabel} ${dateRange}: decisioni delle banche centrali, eventi geopolitici rilevanti, rally o correzioni di mercato significativi.

Poi analizza le seguenti metriche di performance del portafoglio per il periodo ${periodLabel} ${dateRange}:

**Metriche di Rendimento:**
- ROI sul capitale iniziale (guadagno netto dei versamenti diviso il capitale del primo mese, NON il rendimento del periodo): ${formatMetric(performanceMetrics.roi)}
- Flussi neutralizzati dalle formule: ${performanceMetrics.flowSource === 'cashflow' ? 'il risparmio del cashflow (contributi netti)' : `il capitale entrato nella base misurato su registro e quantità (${performanceMetrics.measuredFlowMonths} mesi su ${performanceMetrics.numberOfMonths}${performanceMetrics.flowSource === 'mixed' ? ', altrove il risparmio del cashflow' : ''})`}
- CAGR: ${formatMetric(performanceMetrics.cagr)}
- Time-Weighted Return: ${formatMetric(performanceMetrics.timeWeightedReturn)}
- Money-Weighted Return (IRR): ${formatMetric(performanceMetrics.moneyWeightedReturn)}

**Metriche di Rischio:**
- Volatilità: ${formatMetric(performanceMetrics.volatility)}
- Sharpe Ratio: ${formatMetric(performanceMetrics.sharpeRatio)}
- Max Drawdown: ${formatMetric(performanceMetrics.maxDrawdown)} (${performanceMetrics.maxDrawdownDate || 'n/a'})
- Durata Drawdown: ${performanceMetrics.drawdownDuration || 'n/a'} mesi
- Recovery Time: ${performanceMetrics.recoveryTime || 'n/a'} mesi

**Metriche di Contesto:**
- Patrimonio Iniziale: ${formatCurrency(performanceMetrics.startNetWorth)}
- Patrimonio Finale: ${formatCurrency(performanceMetrics.endNetWorth)}
- Contributi Netti: ${formatCurrency(performanceMetrics.netCashFlow)}
- Durata: ${performanceMetrics.numberOfMonths} mesi

${performanceMetrics.yocGross !== null ? `**Metriche Dividendi:**
- YOC Lordo: ${formatMetric(performanceMetrics.yocGross)}
- YOC Netto: ${formatMetric(performanceMetrics.yocNet)}
- Current Yield Lordo: ${formatMetric(performanceMetrics.currentYield)}
- Current Yield Netto: ${formatMetric(performanceMetrics.currentYieldNet)}` : ''}

Fornisci un'analisi concisa e actionable, che si legge in un paio di minuti, che:
1. Interpreta le metriche chiave e cosa significano per questo portafoglio
2. Decomponi la variazione del patrimonio: quanta parte della crescita (o perdita) è organica (rendimenti) vs apporti di nuovo capitale. Se TWR e MWR divergono significativamente, spiega cosa implica sul timing dei contributi
3. Identifica gli eventi chiave dei mercati finanziari nel periodo analizzato (trovati con la web search) e spiega come potrebbero aver influenzato la performance del portafoglio
4. Evidenzia i punti di forza della performance
5. Identifica aree di miglioramento o rischi da considerare
6. Se appropriato, offri 1-2 suggerimenti concreti

Usa solo le metriche fornite sopra; non inventare cifre. Se una metrica è "n/a", dillo senza speculare sul suo valore.

Usa un tono professionale ma accessibile. Rispondi in italiano con formattazione markdown (grassetto per concetti chiave, bullet points per elenchi).`;
}

/**
 * Format metric value as percentage string
 * Handles null values gracefully (shows "n/a" instead of error)
 *
 * @param value - Numeric metric value or null
 * @returns Formatted string like "12.34%" or "n/a"
 */
function formatMetric(value: number | null): string {
  if (value === null) return 'n/a';
  return `${value.toFixed(2)}%`;
}

/**
 * Format currency value as EUR string
 * Uses Italian locale formatting (€1.234,56)
 *
 * @param value - Numeric currency value or null
 * @returns Formatted string like "€1.234,56" or "n/a"
 */
function formatCurrency(value: number | null): string {
  if (value === null) return 'n/a';
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}
