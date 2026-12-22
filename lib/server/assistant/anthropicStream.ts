import Anthropic from '@anthropic-ai/sdk';
import { ASSISTANT_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { AssistantMemoryItem, AssistantMessage, AssistantMode, AssistantMonthContextBundle, AssistantMonthSelectorValue, AssistantPreferences, AssistantTodayContext } from '@/types/assistant';
import {
  AssistantPromptParts,
  buildChatPrompt,
  buildHistoryAnalysisPrompt,
  buildMonthAnalysisPrompt,
  buildRegisterPrompt,
  buildYearAnalysisPrompt,
  buildYtdAnalysisPrompt,
} from './prompts';
import { ASSISTANT_TOOL_DEFINITIONS, runAssistantTool, type AssistantToolContext } from './tools/registry';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

/**
 * The output budgets (thinking AND text together under adaptive thinking), in ONE place so the
 * route's `maxDuration` and the tests read the same numbers. See the note at the call site.
 */
export const ASSISTANT_CHAT_MAX_TOKENS = 64000;
export const ASSISTANT_STRUCTURED_MAX_TOKENS = 32000;
// Registra (2026-11): a sentence and up to five small JSON blocks, with room to reason on the
// category — far below the chat's budget, so adaptive thinking cannot linger on a receipt.
export const ASSISTANT_REGISTER_MAX_TOKENS = 16000;

/** Rounds of tool calls one answer may run (2026-11-26): past them the tools answer «stop». */
export const ASSISTANT_TOOL_ROUNDS_MAX = 8;
/** Measured from the first request: past it the tools answer «stop». The function dies at 300 s (owner, 2026-11-23). */
export const ASSISTANT_TOOL_DEADLINE_MS = 200_000;
/** Requests the model gets after the limit: one to close, one more if it asks again. */
const CLOSING_REQUESTS_MAX = 2;
/** Times a paused server-side search is sent back before the loop gives up. */
const PAUSE_RESUMES_MAX = 3;
const TOOL_LIMIT_RESULT = 'Limite di calcoli raggiunto: rispondi adesso con i dati che hai, senza chiedere altri strumenti.';

interface StreamAssistantResponseArgs {
  mode: AssistantMode;
  prompt: string;
  // Context bundle is required for month_analysis mode; null for chat mode.
  // Built server-side so the prompt always reflects authoritative Firestore data.
  contextBundle: AssistantMonthContextBundle | null;
  // A free question with no period: the portfolio of today (2026-10-20). Null elsewhere.
  todayContext?: AssistantTodayContext | null;
  // The CASHFLOW 12 MESI block, read by the route for every mode but the budget review (2026-11-07).
  cashflowBlock?: string | null;
  // Registra only: the register block (lib/utils/assistantRegisterContext.ts), built by the route.
  registerBlock?: string | null;
  month?: AssistantMonthSelectorValue | null;
  preferences: AssistantPreferences;
  // Active memory items for this user, injected into the prompt so Claude can
  // reference declared goals, preferences, and facts across conversations.
  memoryItems?: AssistantMemoryItem[];
  enableWebSearch: boolean;
  // Prior messages in the thread, loaded before the new user message is appended.
  // Injected as a multi-turn history so Claude can follow-up coherently.
  conversationHistory?: AssistantMessage[];
  // Every mode but Registra and the budget review (2026-11-26): what the tools read, read once by the route. Absent → no tool.
  toolContext?: AssistantToolContext;
  onStatus: (status: 'searching' | 'writing' | 'computing' | 'saving') => void;
  onText: (text: string) => void;
}

/**
 * Selects the appropriate prompt builder based on the assistant mode.
 *
 * Each analysis mode uses its structured bundle builder, so Claude has reliable numbers and
 * knows exactly what data is/isn't available; the chat uses the free prompt, with the period
 * bundle when a context is attached and today's portfolio otherwise. Every mode it builds also carries the
 * CASHFLOW 12 MESI block (2026-11-07).
 *
 * Returns { system, userContent } — system is the cacheable static block
 * (role, domain, guardrails, this mode's output contract); userContent is
 * everything specific to this request.
 */
function buildPrompt(
  mode: AssistantMode,
  prompt: string,
  contextBundle: AssistantMonthContextBundle | null,
  month: AssistantMonthSelectorValue | null | undefined,
  preferences: AssistantPreferences,
  memoryItems: AssistantMemoryItem[] = [],
  todayContext: AssistantTodayContext | null = null,
  cashflowBlock: string | null = null,
  registerBlock: string | null = null
): AssistantPromptParts {
  // The budget review has its own pipeline and never reaches the chat builder.
  if (mode === 'budget_review') throw new Error('budget_review has its own pipeline (stream/route.ts › budgetReviewResponse)');
  // Registra first: it has no bundle and must never fall through to the chat builder.
  if (mode === 'register') {
    return buildRegisterPrompt(prompt, preferences, memoryItems, registerBlock ?? '', cashflowBlock);
  }

  const MONTH_NAMES = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
  ];
  const monthLabel = month
    ? `${MONTH_NAMES[month.month - 1]} ${month.year}`
    : undefined;

  // Every mode built here receives the cashflow block (since 2026-11-07).
  if (mode === 'month_analysis' && contextBundle) {
    return buildMonthAnalysisPrompt(contextBundle, prompt, preferences, memoryItems, cashflowBlock ?? undefined);
  }

  // Year, YTD, and history modes all use their own structured prompt builder with context.
  // Falls through to chat if context is somehow unavailable.
  if (mode === 'year_analysis' && contextBundle) {
    return buildYearAnalysisPrompt(contextBundle, prompt, preferences, memoryItems, cashflowBlock ?? undefined);
  }

  if (mode === 'ytd_analysis' && contextBundle) {
    return buildYtdAnalysisPrompt(contextBundle, prompt, preferences, memoryItems, cashflowBlock ?? undefined);
  }

  if (mode === 'history_analysis' && contextBundle) {
    return buildHistoryAnalysisPrompt(contextBundle, prompt, preferences, memoryItems, cashflowBlock ?? undefined);
  }

  // Chat mode: pass the bundle when available so Claude has real numbers.
  // The prompt builder uses it without forcing a fixed response structure.
  return buildChatPrompt(prompt, preferences, monthLabel, memoryItems, contextBundle, todayContext, cashflowBlock);
}

/**
 * Builds the multi-turn messages array for the Anthropic API call.
 *
 * Prior messages are injected verbatim so Claude can reference earlier exchanges.
 * Caps vary by mode: chat allows more history (10 pairs) because prompts are
 * lighter; structured analysis modes are capped at 3 pairs because they include
 * large numeric context bundles that already consume significant token budget.
 *
 * The new user turn always uses the full buildPrompt output (with context + memory).
 * History messages use raw stored content — no re-injection of context bundles.
 */
function buildMessagesArray(
  mode: AssistantMode,
  currentUserContent: string,
  history: AssistantMessage[]
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const isStructured = ['month_analysis', 'year_analysis', 'ytd_analysis', 'history_analysis'].includes(mode);
  // Structured modes cap at 3 pairs (6 msgs); chat and Registra allow 10 pairs (20 msgs).
  const maxMessages = isStructured ? 6 : 20;

  const trimmedHistory = history
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-maxMessages)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

  return [...trimmedHistory, { role: 'user', content: currentUserContent }];
}

/**
 * Appended when generation stops at max_tokens. Markdown italics so it reads as an
 * annotation rather than as part of the answer; leading blank line so it lands in its
 * own paragraph after whatever half-finished sentence precedes it.
 */
const TRUNCATION_NOTICE =
  '\n\n_(Risposta interrotta: ho raggiunto il limite di lunghezza. Chiedimi di continuare o restringi la domanda.)_';

/** The whole answer when the tool loop ended on its limit with nothing written (2026-11-26). */
const TOOL_LIMIT_NOTICE = '*Non sono riuscito a chiudere i conti: riprova con una domanda più stretta.*';

/** Under a text that stopped for any other reason than its end — a search paused too often, a limit, a reason unknown today (2026-12-22). */
const INTERRUPTED_NOTICE = '\n\n_(Risposta interrotta prima della fine: chiedimi di continuare o riprova.)_';

/** The whole answer when it ended without a word, whatever the reason (2026-12-22). */
const EMPTY_ANSWER_NOTICE = '*Non è arrivata nessuna risposta: riprova.*';

/**
 * The whole answer when the model declined (`stop_reason: 'refusal'`, an HTTP 200 with no
 * text): the Sonnet 5.x generation declines in more categories than before, and an empty
 * bubble would read as a broken stream rather than as a decision.
 */
const REFUSAL_NOTICE =
  '_(Non posso rispondere a questa richiesta. Riformula la domanda sui tuoi dati finanziari.)_';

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
 * The inner `type` of a failed Anthropic request, wherever the thrown value keeps it.
 *
 * `Anthropic.APIError` (sdk 0.110) lifts it to `error.type` and stores the WHOLE response
 * envelope under `error.error`, so there `error.error.type` is the constant `'error'` and
 * the inner type sits at `error.error.error.type`. A raw envelope `{ error: { type } }` —
 * what the mocks and the pre-SDK callers throw — holds it one level up. Both are read so
 * the overload branch is reached by the real SDK error and by the mocks alike.
 */
function readAnthropicErrorType(error: unknown): string | undefined {
  if (error instanceof Anthropic.APIError) return error.type ?? undefined;
  const body = readNestedObject(error, 'error');
  const innerBody = readNestedObject(body, 'error') ?? body;
  return readStringField(innerBody, 'type');
}

export async function streamAssistantResponse({
  mode,
  prompt,
  contextBundle,
  todayContext = null,
  cashflowBlock = null,
  registerBlock = null,
  month,
  preferences,
  memoryItems = [],
  enableWebSearch,
  conversationHistory = [],
  toolContext,
  onStatus,
  onText,
}: StreamAssistantResponseArgs): Promise<{ text: string; webSearchUsed: boolean; toolCalls: number; toolRounds: number; toolNames: string[] }> {
  let aggregatedText = '';
  let webSearchUsed = false;
  let stopReason: string | null = null;
  // The status says what the server is doing NOW (owner, 2026-11-16: an answer stood still for a
  // minute on its first sentence while the model searched, and the status never came back to
  // writing): 'searching' only from a search's start, 'writing' again at the text that follows it.
  // 'computing' while the tools run (2026-11-26): the text that follows them says 'writing' again.
  let status: 'searching' | 'writing' | 'computing' = 'writing';
  let toolCalls = 0;
  let toolRounds = 0;
  // Each call's name in order, across every round: the route's log line groups them.
  const toolNames: string[] = [];
  // A search between two text blocks: the text that resumes is a new paragraph, or the two sentences
  // run into each other («materie prime.**In sintesi**»).
  let breakBeforeText = false;

  try {
    onStatus('writing');

    // max_tokens is a budget for thinking AND text together: with adaptive thinking the
    // model decides how much to reason, and whatever it spends there is gone from the
    // answer. A cap sized for the prose alone truncates mid-sentence.
    //
    // Raised on 2026-07-29 after the data block became exhaustive (chat was at 3000 and
    // started cutting real answers off), doubled again on request, and on 2026-10-20 the
    // chat went to 64 000 (owner's decision): a consultative question on the allocation
    // («cosa miglioreresti?») made Sonnet 5.5 at effort `high` reason AND write past 12 000
    // and the answer ended on TRUNCATION_NOTICE. The structured modes went to 32 000 the
    // same day, because the data block now carries every instrument, the ledger and the
    // registers. Note the ceiling is not purely free headroom: unused tokens are never
    // billed, but a larger budget also lets adaptive thinking reason longer, which is
    // billed and adds latency. Both values sit inside the model's 128K output limit; the
    // route declares `maxDuration = 300` so a long answer is not cut by the platform. Opus
    // since 2026-11-23 (owner's decision), 5.6 since 2026-12-22, at its default effort `medium`: the budgets are unchanged.
    const isStructuredAnalysis = ['month_analysis', 'year_analysis', 'ytd_analysis', 'history_analysis'].includes(mode);
    const chatMaxTokens = mode === 'register' ? ASSISTANT_REGISTER_MAX_TOKENS : ASSISTANT_CHAT_MAX_TOKENS;
    const { system, userContent } = buildPrompt(mode, prompt, contextBundle, month, preferences, memoryItems, todayContext, cashflowBlock, registerBlock);
    // One chunk of the stream, the same on both paths: status, web search, fallback, stop reason, text.
    const handleEvent = (chunk: Anthropic.Beta.BetaRawMessageStreamEvent): void => {
        if (chunk.type === 'content_block_start' && chunk.content_block?.type === 'server_tool_use') {
          webSearchUsed = true;
          status = 'searching';
          onStatus('searching');
          if (aggregatedText.length > 0) breakBeforeText = true;
        }

        // What the search returned, in the server log: an answer that says «la ricerca web non era
        // disponibile» is otherwise impossible to tell from one that never searched.
        if (chunk.type === 'content_block_start' && chunk.content_block?.type === 'web_search_tool_result') {
          const content = chunk.content_block.content;
          if (Array.isArray(content)) console.info(`[assistant] web search returned ${content.length} results`);
          else console.warn(`[assistant] web search failed: ${content.error_code}`);
        }

        // The switch point of a server-side fallback: the answer goes on, written by another model.
        if (chunk.type === 'content_block_start' && chunk.content_block?.type === 'fallback') {
          console.info(
            `[assistant] ${chunk.content_block.from.model} declined; ${chunk.content_block.to.model} continued`
          );
        }

        // The terminal message_delta carries why generation stopped. Without reading it a
        // truncated answer is indistinguishable from a finished one.
        if (chunk.type === 'message_delta' && chunk.delta?.stop_reason) {
          stopReason = chunk.delta.stop_reason;
        }

        if (
          chunk.type === 'content_block_delta' &&
          chunk.delta.type === 'text_delta'
        ) {
          if (status !== 'writing') {
            status = 'writing';
            onStatus('writing');
          }

          const piece = breakBeforeText && !/\n\s*$/.test(aggregatedText) ? `\n\n${chunk.delta.text}` : chunk.delta.text;
          breakBeforeText = false;
          aggregatedText += piece;
          onText(piece);
        }
    };

    const maxTokens = isStructuredAnalysis ? ASSISTANT_STRUCTURED_MAX_TOKENS : chatMaxTokens;
    const webSearchTool = {
      type: 'web_search_20260209',
      name: 'web_search',
      max_uses: isStructuredAnalysis ? 2 : 3,
      // Not through the code that filters the results, this tool's default (owner, 2026-12-22): three of its runs
      // hung for 90 s each and one answer took 311 s, past the route's 300.
      allowed_callers: ['direct'],
    } satisfies Anthropic.Beta.BetaWebSearchTool20260209;

    if (!toolContext || mode === 'register') {
      const stream = await anthropic.beta.messages.create({
        model: ASSISTANT_MODEL,
        // A policy decline is re-run on the fallback model inside this stream (aiModels.ts). The
        // history replayed below is text only, so a fallback turn needs no block stripping.
        betas: [SERVER_SIDE_FALLBACK_BETA],
        fallbacks: 'default',
        max_tokens: maxTokens,
        // Static role/domain/guardrail/format instructions, identical for every user and
        // every request of this mode. No cache_control: this app's traffic pattern
        // (sporadic single-user requests) rarely lands two calls within the 5-minute
        // cache TTL, so caching would pay the 1.25x write premium without recouping it.
        system: system,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        // Registra never searches the web: the policy already answers false for it, and the request
        // itself sends no tool whatever flag reaches it (2026-11-11).
        ...(enableWebSearch && mode !== 'register' ? { tools: [webSearchTool] } : {}),
        messages: buildMessagesArray(mode, userContent, conversationHistory),
        stream: true,
      });

      for await (const chunk of stream) handleEvent(chunk);
    } else {
      // The tool loop (2026-11-26, doc/guide/assistente-strumenti.md § The tools): each round is a full request —
      // the model asks, the code answers — until it writes. No tool_choice (a 400 on Opus 5.6), no strict.
      const messages: Anthropic.Beta.BetaMessageParam[] = buildMessagesArray(mode, userContent, conversationHistory);
      // ONE list for every request of the answer: a thinking block already in `messages` was written against it.
      const tools = [...(enableWebSearch ? [webSearchTool] : []), ...ASSISTANT_TOOL_DEFINITIONS];
      const startedAt = Date.now();
      let closingRequests = 0;
      let pauses = 0;
      for (;;) {
        const stream = anthropic.beta.messages.stream({
          model: ASSISTANT_MODEL,
          betas: [SERVER_SIDE_FALLBACK_BETA],
          fallbacks: 'default',
          max_tokens: maxTokens,
          system,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium' },
          tools,
          messages,
        });
        stream.on('streamEvent', handleEvent);
        const message = await stream.finalMessage();
        stopReason = message.stop_reason;

        // The server's own search loop paused: send the turn back and it resumes.
        if (message.stop_reason === 'pause_turn') {
          if (++pauses > PAUSE_RESUMES_MAX) break;
          messages.push({ role: 'assistant', content: message.content });
          continue;
        }
        const calls = message.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use');
        // A truncated or refused turn can hold a half-written call: never run it.
        if (message.stop_reason !== 'tool_use' || calls.length === 0) break;
        const limitReached = toolRounds >= ASSISTANT_TOOL_ROUNDS_MAX || Date.now() - startedAt >= ASSISTANT_TOOL_DEADLINE_MS;
        if (limitReached && closingRequests >= CLOSING_REQUESTS_MAX) break;

        status = 'computing';
        onStatus('computing');
        // The whole content goes back, thinking blocks included and unchanged.
        messages.push({ role: 'assistant', content: message.content });
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = limitReached
          ? calls.map((call) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: TOOL_LIMIT_RESULT, is_error: true }))
          : await Promise.all(
              calls.map(async (call) => {
                const { content, isError } = await runAssistantTool(call.name, call.input, toolContext);
                return { type: 'tool_result' as const, tool_use_id: call.id, content, ...(isError ? { is_error: true } : {}) };
              }),
            );
        if (limitReached) closingRequests += 1;
        else {
          toolRounds += 1;
          toolCalls += calls.length;
          toolNames.push(...calls.map((call) => call.name));
        }
        messages.push({ role: 'user', content: results });
        if (aggregatedText.length > 0) breakBeforeText = true;
      }
    }

    // Hitting the ceiling leaves the answer cut off mid-sentence. Saying so turns a
    // response that looks broken into one the user knows how to continue — the same
    // reason the prompt's subcategory valve announces itself instead of truncating
    // quietly (doc/guide/assistente-contesto.md § Prompt builders, the silent-cap rule).
    let text = aggregatedText.trim();
    if ((stopReason === 'tool_use' || stopReason === 'pause_turn') && text.length === 0) {
      // The loop stopped on its limit before the model wrote a word.
      onText(TOOL_LIMIT_NOTICE);
      text = TOOL_LIMIT_NOTICE;
    } else if (stopReason === 'max_tokens' && text.length > 0) {
      onText(TRUNCATION_NOTICE);
      text += TRUNCATION_NOTICE;
    } else if (stopReason === 'max_tokens') {
      // Cut inside its thinking or a call: the notice alone, never an empty bubble (2026-11-26).
      onText(TRUNCATION_NOTICE.trim());
      text = TRUNCATION_NOTICE.trim();
    } else if (stopReason === 'refusal' && text.length === 0) {
      onText(REFUSAL_NOTICE);
      text = REFUSAL_NOTICE;
    } else if (text.length === 0) {
      // Any other end without a word, a stop reason unknown today included: an empty answer would be saved
      // and sent back as history on the next question (2026-12-22).
      console.warn(`[assistant] empty answer: stop_reason ${stopReason}`);
      onText(EMPTY_ANSWER_NOTICE);
      text = EMPTY_ANSWER_NOTICE;
    } else if (stopReason !== 'end_turn') {
      // Saved as it stands, a fragment would read as the whole answer, here and in the next question's history.
      console.warn(`[assistant] answer interrupted: stop_reason ${stopReason}`);
      onText(INTERRUPTED_NOTICE);
      text += INTERRUPTED_NOTICE;
    }

    onStatus('saving');
    return {
      text,
      webSearchUsed,
      toolCalls,
      toolRounds,
      toolNames,
    };
  } catch (error: unknown) {
    if (readAnthropicErrorType(error) === 'overloaded_error') {
      const overloadedError = new Error(
        'I server AI sono temporaneamente sovraccarichi. Riprova tra qualche secondo.'
      ) as Error & { retryable?: boolean; status?: number };
      overloadedError.retryable = true;
      overloadedError.status = 503;
      throw overloadedError;
    }

    throw error;
  }
}
