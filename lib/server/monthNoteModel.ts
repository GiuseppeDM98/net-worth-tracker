/**
 * The two model requests of a month note: the prose (no tools) and, for a month of markets, the fact the
 * press tied it to (web search on an allowlist). Neither throws nor outlives its deadline: the caller decides
 * what a missing text means. What is asked and what is kept is pure, in `lib/utils/monthNoteText.ts`.
 */
import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { MONTH_NOTE_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { readCompleteEmailComment } from '@/lib/server/emailAiComment';
import type { MonthShockResult } from '@/lib/utils/monthShock';
import type { MonthNoteMarketFact } from '@/types/monthNote';
import {
  MARKET_FACT_MAX_SEARCHES, MARKET_FACT_NONE, MARKET_FACT_SYSTEM, MONTH_NOTE_MAX_TOKENS, MONTH_NOTE_NEWS_DOMAINS, MONTH_NOTE_SYSTEM,
  formatMarketFactRequest, formatMonthShockForPrompt, namesIn, readMarketFactAnswer, readMonthNoteProse,
} from '@/lib/utils/monthNoteText';

type BetaMessage = Anthropic.Beta.Messages.BetaMessage;

/**
 * The longest each request may take, retry and stream included. The cron claims its last account at 200 s and dies at
 * 300: a request that outlives the function would take the third day's code-only note with it. The SDK's own `timeout`
 * (ten minutes) stops counting at the response's headers, and its pause before a retry ignores the signal.
 */
const PROSE_DEADLINE_MS = 40_000;
const FACT_DEADLINE_MS = 50_000;

/** Lazy, as the emails': a missing ANTHROPIC_API_KEY is a caught failure of the call, never of the import. */
async function createClient(): Promise<Anthropic> {
  const AnthropicClient = (await import('@anthropic-ai/sdk')).default;
  return new AnthropicClient({ apiKey: process.env.ANTHROPIC_API_KEY! });
}

const REQUEST_BASE = {
  model: MONTH_NOTE_MODEL,
  // A policy decline is re-run on the fallback model inside the call (aiModels.ts).
  betas: [SERVER_SIDE_FALLBACK_BETA],
  fallbacks: 'default' as const,
  max_tokens: MONTH_NOTE_MAX_TOKENS,
  thinking: { type: 'adaptive' as const },
  output_config: { effort: 'high' as const },
};

async function answerWithin(deadlineMs: number, request: Parameters<Anthropic['beta']['messages']['stream']>[0]): Promise<BetaMessage> {
  const anthropic = await createClient();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`no answer in ${deadlineMs / 1000} s`));
    }, deadlineMs);
  });
  try {
    return await Promise.race([anthropic.beta.messages.stream(request, { signal: controller.signal, maxRetries: 1 }).finalMessage(), expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** What a note costs is read from the log: nothing else records it. */
function logUsage({ usage }: BetaMessage): void {
  console.info(`[month-note] usage: ${usage.input_tokens} in, ${usage.output_tokens} out, ${usage.server_tool_use?.web_search_requests ?? 0} searches`);
}

/** The model's sentences on the month and the model that wrote them, or null (a throw, a refusal, a cut, a broken rule). */
export async function requestMonthNoteProse(result: MonthShockResult): Promise<{ text: string; model: string } | null> {
  try {
    const message = await answerWithin(PROSE_DEADLINE_MS, { ...REQUEST_BASE, system: MONTH_NOTE_SYSTEM, messages: [{ role: 'user', content: formatMonthShockForPrompt(result) }] });
    logUsage(message);
    const text = readMonthNoteProse(readCompleteEmailComment(message, MONTH_NOTE_MODEL, 'month-note'), namesIn(result));
    if (text === null) console.warn('[month-note] text rejected by the checks');
    return text === null ? null : { text, model: message.model };
  } catch (error) {
    console.error('[month-note] text request failed:', error);
    return null;
  }
}

/** The text of the answer proper: the model may write before and between its searches («Cerco notizie…»), and that is none. */
function answerTextOf(message: BetaMessage): string {
  const lastResult = message.content.map((block) => block.type.endsWith('_tool_result')).lastIndexOf(true);
  return message.content.slice(lastResult + 1).map((block) => (block.type === 'text' ? block.text : '')).join('');
}

/** Every address the searches of the message returned; a search that failed returned none. */
function foundUrlsOf(message: BetaMessage): string[] {
  return message.content.flatMap((block) => (block.type === 'web_search_tool_result' && Array.isArray(block.content) ? block.content.map((result) => result.url) : []));
}

/** A search that broke inside an answer that ended well: «nothing found» is then no finding. A search too many is none. */
const hasBrokenSearch = (message: BetaMessage) =>
  message.content.some((block) => block.type === 'web_search_tool_result' && !Array.isArray(block.content) && block.content.error_code !== 'max_uses_exceeded');

/**
 * What the press tied a month's markets to, searched on the allowlist; null when the model says that no source names an event.
 * `'failed'` is no answer at all (a throw, a deadline, an answer cut short, a broken search) or one the checks refuse: tomorrow it may come.
 */
export async function requestMarketFact(year: number, month: number, direction: 'down' | 'up'): Promise<MonthNoteMarketFact | 'failed' | null> {
  try {
    const message = await answerWithin(FACT_DEADLINE_MS, {
      ...REQUEST_BASE,
      system: MARKET_FACT_SYSTEM,
      // `direct`: by default this tool is called from code that filters its results, and the model would copy the
      // source's address from what that code printed instead of from the results.
      tools: [
        { type: 'web_search_20260209', name: 'web_search', max_uses: MARKET_FACT_MAX_SEARCHES, allowed_domains: [...MONTH_NOTE_NEWS_DOMAINS], allowed_callers: ['direct'] } satisfies Anthropic.Beta.BetaWebSearchTool20260209,
      ],
      messages: [{ role: 'user', content: formatMarketFactRequest(year, month, direction) }],
    });
    logUsage(message);
    if (message.stop_reason !== 'end_turn') {
      console.warn(`[month-note] market fact ${year}-${month}: no answer (stop_reason ${message.stop_reason})`);
      return 'failed';
    }
    const fact = readMarketFactAnswer(answerTextOf(message), foundUrlsOf(message), direction);
    // The answer is about the press and holds nothing of an account: a dropped one is logged, to tell which check refused it.
    console.info(`[month-note] market fact ${year}-${month}: ${fact ? `kept (${fact.sourceDomain})` : `dropped: ${answerTextOf(message).slice(0, 400)}`}`);
    return fact ?? (answerTextOf(message).includes(MARKET_FACT_NONE) && !hasBrokenSearch(message) ? null : 'failed');
  } catch (error) {
    console.error('[month-note] market fact request failed:', error);
    return 'failed';
  }
}
