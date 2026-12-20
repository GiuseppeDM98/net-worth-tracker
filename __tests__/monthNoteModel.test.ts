/**
 * The two requests of a month note (lib/server/monthNoteModel.ts): what is sent, and what is kept of the
 * answer. Nothing here calls the model: `@anthropic-ai/sdk` answers a canned message through
 * `beta.messages.stream(...).finalMessage()`. Figures invented and round.
 * Seen red (2026-12-20) with an address the search did not return kept, with the text before the last tool result read, and
 * with the `end_turn` test dropped, and with a request that never answers left to the SDK's ten minutes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { MONTH_NOTE_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { MARKET_FACT_SYSTEM, MONTH_NOTE_MAX_TOKENS, MONTH_NOTE_NEWS_DOMAINS, MONTH_NOTE_SYSTEM, formatMarketFactRequest, formatMonthShockForPrompt } from '@/lib/utils/monthNoteText';
import { story } from './fixtures/monthShockStories';

vi.mock('server-only', () => ({}));
const { streamMock } = vi.hoisted(() => ({ streamMock: vi.fn() }));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class AnthropicMock {
    beta = { messages: { stream: streamMock } };
  },
}));

import { requestMarketFact, requestMonthNoteProse } from '@/lib/server/monthNoteModel';

const DEED = detectMonthShocks(story('deed'));
const PROSE = 'Le spese del rogito hanno pesato più di tutto. Il resto del patrimonio è rimasto fermo.';
const CLAUSE = "le borse sono scese dopo l'annuncio di nuovi dazi americani";
const SOURCE = 'https://www.cnbc.com/x';

type Block = Record<string, unknown>;
const plainText = (text: string): Block => ({ type: 'text', text, citations: null });
const found = (...urls: string[]): Block => ({ type: 'web_search_tool_result', content: urls.map((url) => ({ type: 'web_search_result', url })) });
const SEARCHED = found('https://www.ansa.it/y', SOURCE);
const ANSWER = plainText(`${CLAUSE}.\n${SOURCE}`);

function answers(content: Block[], extra: Record<string, unknown> = {}) {
  streamMock.mockReturnValue({
    finalMessage: async () => ({ model: MONTH_NOTE_MODEL, stop_reason: 'end_turn', content, usage: { input_tokens: 900, output_tokens: 200, server_tool_use: { web_search_requests: 2 } }, ...extra }),
  });
}

const log: string[] = [];
beforeEach(() => {
  log.length = 0;
  vi.spyOn(console, 'info').mockImplementation((line) => void log.push(String(line)));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  streamMock.mockReset();
});

const usageLines = () => log.filter((line) => line.startsWith('[month-note] usage:'));

describe('the prose', () => {
  it('is asked with the month’s facts and no tool', async () => {
    answers([plainText(PROSE)]);
    await requestMonthNoteProse(DEED);
    const request = streamMock.mock.calls[0][0];
    expect(request).toMatchObject({
      model: MONTH_NOTE_MODEL, betas: [SERVER_SIDE_FALLBACK_BETA], fallbacks: 'default', thinking: { type: 'adaptive' },
      output_config: { effort: 'high' }, system: MONTH_NOTE_SYSTEM, messages: [{ role: 'user', content: formatMonthShockForPrompt(DEED) }],
    });
    expect(request).not.toHaveProperty('tools');
  });

  it('is kept with the model that answered, the fallback’s too', async () => {
    answers([{ type: 'thinking', thinking: 'x' }, plainText(PROSE)]);
    expect(await requestMonthNoteProse(DEED)).toEqual({ text: PROSE, model: MONTH_NOTE_MODEL });
    expect(usageLines()).toEqual(['[month-note] usage: 900 in, 200 out, 2 searches']);
    answers([plainText(PROSE)], { model: 'claude-sonnet-5' });
    expect(await requestMonthNoteProse(DEED)).toEqual({ text: PROSE, model: 'claude-sonnet-5' });
  });

  it('is null for a refusal, a cut, a text that breaks a rule, and a request that throws', async () => {
    for (const stop_reason of ['refusal', 'max_tokens', 'pause_turn']) {
      answers([plainText(PROSE)], { stop_reason });
      expect(await requestMonthNoteProse(DEED), stop_reason).toBeNull();
    }
    answers([plainText('Hai speso 10000 euro più del solito.')]);
    expect(await requestMonthNoteProse(DEED)).toBeNull();
    streamMock.mockImplementation(() => {
      throw new Error('overloaded');
    });
    expect(await requestMonthNoteProse(DEED)).toBeNull();
  });
});

describe('the market fact', () => {
  const ask = () => requestMarketFact(2026, 12, 'down');

  it('is searched on the allowlist, twice at most, with no code between the results and the model', async () => {
    answers([SEARCHED, ANSWER]);
    await ask();
    const request = streamMock.mock.calls[0][0];
    expect(request).toMatchObject({ model: MONTH_NOTE_MODEL, betas: [SERVER_SIDE_FALLBACK_BETA], fallbacks: 'default', system: MARKET_FACT_SYSTEM, messages: [{ role: 'user', content: formatMarketFactRequest(2026, 12, 'down') }] });
    expect(request.tools).toEqual([{ type: 'web_search_20260209', name: 'web_search', max_uses: 2, allowed_domains: [...MONTH_NOTE_NEWS_DOMAINS], allowed_callers: ['direct'] }]);
  });

  it('is kept with the source written under it, joined across its blocks', async () => {
    answers([SEARCHED, plainText('le borse sono scese'), plainText(` dopo l'annuncio di nuovi dazi americani.\n${SOURCE}`)]);
    expect(await ask()).toEqual({ text: CLAUSE, sourceUrl: SOURCE, sourceDomain: 'cnbc.com' });
    expect(usageLines()).toHaveLength(1);
  });

  it('takes a source any of the searches returned, and none they did not', async () => {
    answers([SEARCHED, found('https://www.ansa.it/z'), ANSWER]);
    expect(await ask()).toMatchObject({ sourceUrl: SOURCE });
    answers([found('https://www.ansa.it/y'), ANSWER]);
    expect(await ask()).toBe('failed');
    const broken = (error_code: string): Block => ({ type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code } });
    answers([broken('unavailable'), plainText('NESSUNO')]);
    expect(await ask()).toBe('failed');
    answers([SEARCHED, broken('max_uses_exceeded'), plainText('NESSUNO')]);
    expect(await ask()).toBeNull();
    answers([SEARCHED, broken('unavailable'), ANSWER]);
    expect(await ask()).toMatchObject({ sourceUrl: SOURCE });
    answers([SEARCHED, plainText(CLAUSE)]);
    expect(await ask()).toBe('failed');
  });

  it('never reads what was written before the last result', async () => {
    answers([plainText('Cerco notizie del mese.'), SEARCHED, ANSWER]);
    expect(await ask()).toMatchObject({ text: CLAUSE });
    answers([SEARCHED, ANSWER, SEARCHED, plainText('NESSUNO')]);
    expect(await ask()).toBeNull();
    // Another server tool answers with a result block of its own.
    answers([SEARCHED, plainText('Leggo i risultati.'), { type: 'bash_code_execution_tool_result', content: {} }, ANSWER]);
    expect(await ask()).toMatchObject({ text: CLAUSE });
  });

  it('is null only when the model finds nothing: a clause the checks refuse may come right tomorrow', async () => {
    answers([SEARCHED, plainText('NESSUNO')]);
    expect(await ask()).toBeNull();
    answers([SEARCHED, ANSWER]);
    expect(await requestMarketFact(2026, 12, 'up')).toBe('failed');
  });

  it('has failed, which is not «nothing found», on a paused or cut answer and on a throw', async () => {
    for (const stop_reason of ['pause_turn', 'max_tokens']) {
      answers([SEARCHED, ANSWER], { stop_reason });
      expect(await ask()).toBe('failed');
    }
    streamMock.mockImplementation(() => {
      throw new Error('400');
    });
    expect(await ask()).toBe('failed');
  });
});

describe('a name the user gave', () => {
  it('may come back in the prose with its digits', async () => {
    answers([plainText("L'acquisto di Trilocale 2 ha segnato il mese.")]);
    expect(await requestMonthNoteProse({ ...DEED, purchases: [{ assetId: 'casa', name: 'Trilocale 2' }] })).toMatchObject({ text: "L'acquisto di Trilocale 2 ha segnato il mese." });
    expect(await requestMonthNoteProse(DEED)).toBeNull();
  });
});

describe('a request with no answer', () => {
  afterEach(() => vi.useRealTimers());

  it('is given up, and aborted, well within what the function has left', async () => {
    vi.useFakeTimers();
    streamMock.mockReturnValue({ finalMessage: () => new Promise(() => undefined) });
    const prose = requestMonthNoteProse(DEED);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(await prose).toBeNull();
    const fact = requestMarketFact(2026, 12, 'down');
    await vi.advanceTimersByTimeAsync(50_000);
    expect(await fact).toBe('failed');
    for (const [request, options] of streamMock.mock.calls) {
      expect(request.max_tokens).toBe(MONTH_NOTE_MAX_TOKENS);
      expect(options).toMatchObject({ maxRetries: 1 });
      expect(options.signal.aborted).toBe(true);
    }
  });

  it('leaves no deadline running behind an answer', async () => {
    vi.useFakeTimers();
    answers([SEARCHED, ANSWER]);
    await requestMarketFact(2026, 12, 'down');
    expect(vi.getTimerCount()).toBe(0);
  });
});
