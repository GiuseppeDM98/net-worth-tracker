import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

vi.mock('server-only', () => ({}));

// The route refuses to run without a key, before it ever reaches the SDK.
vi.hoisted(() => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
});

vi.mock('@/lib/server/apiAuth', () => ({
  requireFirebaseAuth: vi.fn(async () => ({ uid: 'user-1' })),
  assertCanAccessAccount: vi.fn(async () => undefined),
  assertNotDemo: vi.fn(),
  getApiAuthErrorResponse: vi.fn(() => null),
}));

vi.mock('@/lib/server/rateLimit', () => ({
  checkRateLimit: vi.fn(() => ({ allowed: true })),
}));

import { POST } from '@/app/api/ai/analyze-performance/route';
import { PERFORMANCE_ANALYSIS_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';

const OVERLOADED_MESSAGE = 'I server AI sono temporaneamente sovraccarichi. Riprova tra qualche secondo.';

// The envelope the API returns on a 529, exactly as the SDK receives it.
const OVERLOADED_ENVELOPE = {
  type: 'error',
  error: { type: 'overloaded_error', message: 'Overloaded' },
};

function buildRequest(): NextRequest {
  return new NextRequest('http://localhost/api/ai/analyze-performance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer token' },
    body: JSON.stringify({
      userId: 'user-1',
      timePeriod: '1Y',
      metrics: {
        startDate: '2025-01-01T12:00:00.000Z',
        endDate: '2025-12-31T12:00:00.000Z',
        startNetWorth: 100000,
        endNetWorth: 110000,
        netCashFlow: 5000,
        roi: 5,
        cagr: 5,
        timeWeightedReturn: 5,
        moneyWeightedReturn: 5,
        volatility: 8,
        sharpeRatio: 0.6,
        maxDrawdown: -4,
        maxDrawdownDate: '2025-04-30T12:00:00.000Z',
        drawdownDuration: 2,
        recoveryTime: 1,
        numberOfMonths: 12,
        currentYield: 2,
        currentYieldNet: 1.5,
        yocGross: 2.2,
        yocNet: 1.7,
      },
    }),
  });
}

/**
 * Posts one analysis whose upstream call rejects with `failure`. The SDK client is built at
 * module load, so the rejection is injected on the shared `Beta.Messages.prototype.create` (every Sonnet call goes through the beta endpoint for the server-side fallback).
 */
async function postWithUpstreamFailure(failure: unknown) {
  vi.spyOn(Anthropic.Beta.Messages.prototype, 'create').mockReturnValue({ withResponse: () => Promise.reject(failure) } as never);
  const response = await POST(buildRequest());
  return { status: response.status, body: await response.json() };
}

/**
 * Posts one analysis whose upstream answers with `events`, and returns the SSE payloads the
 * dialog would read, in order: each `data:` line parsed, `[DONE]` kept as the string.
 */
async function postWithUpstreamEvents(...requests: unknown[][]) {
  const create = vi.spyOn(Anthropic.Beta.Messages.prototype, 'create');
  for (const events of requests) create.mockReturnValueOnce(upstreamOf(events) as never);
  const response = await POST(buildRequest());
  const body = await response.text();
  return body
    .split('\n\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice(6))
    .map((data) => (data === '[DONE]' ? data : JSON.parse(data)))
    .filter((payload) => payload.model !== UNNAMED_MODEL);
}

const UNNAMED_MODEL = 'model-the-test-does-not-name';

/** What `create` hands the SDK's stream helper: the events, framed as the API frames them (a turn opens, then its text block). */
function upstreamOf(events: unknown[]) {
  const opened = (events[0] as { type?: string } | undefined)?.type === 'message_start';
  const start = opened ? (events[0] as { message: object }).message : { model: UNNAMED_MODEL };
  async function* framed() {
    yield { type: 'message_start', message: { id: 'msg', type: 'message', role: 'assistant', content: [], stop_reason: null, usage: {}, ...start } };
    yield { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: null } };
    for (const event of opened ? events.slice(1) : events) {
      if (event instanceof Error) throw event;
      yield event;
    }
    yield { type: 'message_stop' };
  }
  const data = Object.assign(framed(), { controller: new AbortController() });
  return { withResponse: async () => ({ data, response: new Response(null), request_id: null }) };
}

const textDelta = (text: string) => ({
  type: 'content_block_delta',
  index: 0,
  delta: { type: 'text_delta', text },
});

const stopWith = (stopReason: string) => ({
  type: 'message_delta',
  delta: { stop_reason: stopReason, stop_sequence: null },
  usage: { output_tokens: 10 },
});

describe('POST /api/ai/analyze-performance refusals', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says the model declined, before [DONE], when it refuses with no text', async () => {
    // Sonnet 5.6 declines with HTTP 200 and `stop_reason: 'refusal'`: without the error event
    // the dialog closed on a bare [DONE] and showed an empty report as a finished one.
    const payloads = await postWithUpstreamEvents([stopWith('refusal')]);

    expect(payloads).toEqual([
      { error: 'Il modello ha rifiutato di scrivere questo report. Clicca «Rigenera» per riprovare.' },
      '[DONE]',
    ]);
  });

  it('says the report is incomplete when the model refuses after writing part of it', async () => {
    const payloads = await postWithUpstreamEvents([textDelta('Il portafoglio'), stopWith('refusal')]);

    expect(payloads).toEqual([
      { text: 'Il portafoglio' },
      {
        error:
          'Il modello ha interrotto il report rifiutandosi di continuare: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.',
      },
      '[DONE]',
    ]);
  });

  it('says the report is incomplete when it is cut at max_tokens after some text', async () => {
    // The 16000-token ceiling covers thinking AND text: a cut closed on [DONE] read as a
    // finished report until 2026-10-12.
    const payloads = await postWithUpstreamEvents([textDelta('Il portafoglio'), stopWith('max_tokens')]);

    expect(payloads).toEqual([
      { text: 'Il portafoglio' },
      {
        error:
          'Il report ha raggiunto la lunghezza massima e si è interrotto: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.',
      },
      '[DONE]',
    ]);
  });

  it('says the report was not written when the ceiling is spent before any text', async () => {
    const payloads = await postWithUpstreamEvents([stopWith('max_tokens')]);

    expect(payloads).toEqual([
      {
        error:
          'Il report ha esaurito lo spazio prima di essere scritto. Clicca «Rigenera» per riprovare.',
      },
      '[DONE]',
    ]);
  });

  it('adds nothing to a report that ends normally', async () => {
    const payloads = await postWithUpstreamEvents([textDelta('Il portafoglio'), stopWith('end_turn')]);

    expect(payloads).toEqual([{ text: 'Il portafoglio' }, '[DONE]']);
  });
});

/** Seen red (2026-12-22) with the resume removed, with the paused turn not sent back, and with the last sentence removed. */
describe('POST /api/ai/analyze-performance pauses', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends a paused turn back as it came and goes on with the report', async () => {
    const payloads = await postWithUpstreamEvents(
      [textDelta('Il portafoglio'), stopWith('pause_turn')],
      [textDelta(' cresce.'), stopWith('end_turn')],
    );

    expect(payloads).toEqual([{ text: 'Il portafoglio' }, { text: ' cresce.' }, '[DONE]']);
    const [first, second] = vi.mocked(Anthropic.Beta.Messages.prototype.create).mock.calls.map(([body]) => body);
    expect(second).toEqual({
      ...first,
      messages: [...first.messages, { role: 'assistant', content: [{ type: 'text', text: 'Il portafoglio', citations: null }] }],
    });
  });

  it('says the report is incomplete when the pauses do not end', async () => {
    const paused = [textDelta('a'), stopWith('pause_turn')];
    const payloads = await postWithUpstreamEvents(paused, paused, paused, paused, [textDelta('mai'), stopWith('end_turn')]);

    expect(payloads.slice(-2)).toEqual([
      { error: 'Il report si è interrotto prima della fine: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.' },
      '[DONE]',
    ]);
    expect(Anthropic.Beta.Messages.prototype.create).toHaveBeenCalledTimes(4);
  });

  // Red with a null reason read as finished: a connection closed halfway ends the SDK's iterator without an error.
  it('does not close as finished when the stream ends with no stop reason', async () => {
    expect((await postWithUpstreamEvents([textDelta('Il portafoglio')])).slice(-2)).toEqual([
      { error: 'Il report si è interrotto prima della fine: il testo qui sotto è incompleto. Clicca «Rigenera» per riprovare.' },
      '[DONE]',
    ]);
  });

  it('does not close as finished on a stop reason it does not know', async () => {
    const payloads = await postWithUpstreamEvents([stopWith('schema_enforcement_failed')]);

    expect(payloads).toEqual([{ error: 'Il report si è interrotto prima di essere scritto. Clicca «Rigenera» per riprovare.' }, '[DONE]']);
  });
});

describe('POST /api/ai/analyze-performance upstream failures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers 503 «sovraccarichi» on the real SDK overload error', async () => {
    // Regression: with sdk 0.110 the inner type lives on `error.type` and `error.error` is
    // the whole envelope, so a read of `error.error.type` saw 'error' and fell through to 500.
    const sdkError = Anthropic.APIError.generate(529, OVERLOADED_ENVELOPE, 'Overloaded', new Headers());

    const { status, body } = await postWithUpstreamFailure(sdkError);

    expect(status).toBe(503);
    expect(body).toEqual({ error: OVERLOADED_MESSAGE, retryable: true });
  });

  it('says «sovraccarichi» in the stream when the overload comes halfway through the report', async () => {
    const payloads = await postWithUpstreamEvents([textDelta('Il portafoglio'), new Anthropic.APIError(undefined, OVERLOADED_ENVELOPE, undefined, undefined, 'overloaded_error')]);

    expect(payloads).toEqual([
      { text: 'Il portafoglio' },
      { error: 'I server AI sono temporaneamente sovraccarichi. Clicca "Rigenera" per riprovare.' },
      '[DONE]',
    ]);
  });

  it('reports the inner body message of any other SDK failure', async () => {
    const sdkError = Anthropic.APIError.generate(
      500,
      { type: 'error', error: { type: 'api_error', message: 'Boom' } },
      undefined,
      new Headers()
    );

    const { status, body } = await postWithUpstreamFailure(sdkError);

    expect(status).toBe(500);
    expect(body).toEqual({ error: 'Errore nella chiamata AI: Boom', retryable: false });
  });
});

describe('POST /api/ai/analyze-performance server-side fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks the beta endpoint for the default server-side fallback', async () => {
    const create = vi.spyOn(Anthropic.Beta.Messages.prototype, 'create').mockReturnValue(upstreamOf([]) as never);

    await (await POST(buildRequest())).text();

    expect(create.mock.calls[0][0]).toMatchObject({
      model: PERFORMANCE_ANALYSIS_MODEL,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: 'default',
      stream: true,
      output_config: { effort: 'high' },
      // Seen red (2026-12-22) without it: through its filtering code a search hung for 90 s.
      tools: [{ name: 'web_search', allowed_callers: ['direct'] }],
    });
  });

  it('names the model serving the stream, and the one that took over after a decline', async () => {
    // A mid-stream decline keeps the text already written and continues on the fallback model:
    // the dialog prints the LAST model named, not the constant it asked for.
    const payloads = await postWithUpstreamEvents([
      { type: 'message_start', message: { model: PERFORMANCE_ANALYSIS_MODEL } },
      textDelta('Il portafoglio'),
      {
        type: 'content_block_start',
        index: 1,
        content_block: {
          type: 'fallback',
          from: { model: PERFORMANCE_ANALYSIS_MODEL },
          to: { model: 'claude-sonnet-5' },
        },
      },
      textDelta(' cresce.'),
      stopWith('end_turn'),
    ]);

    expect(payloads).toEqual([
      { model: PERFORMANCE_ANALYSIS_MODEL },
      { text: 'Il portafoglio' },
      { model: 'claude-sonnet-5' },
      { text: ' cresce.' },
      '[DONE]',
    ]);
  });
});
