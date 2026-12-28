/**
 * `useConsulenteRun` (components/allocation/consulente/useConsulenteRun.ts): the stage's clock —
 * `stageStartedAt` stamped when the run opens, at every `stage` event and at a retry (2026-11-07) — and the
 * chain of 2026-12-08: the HEAD, five requests where a failure stops the run on its stage, then the TAIL on
 * the finished report, which reads the document after every request to know what is due (the supervisor,
 * the correction and the second reading only when a point calls them, the operating plan) and never fails
 * the run. The route is a mocked `authenticatedFetch` answering SSE streams the test feeds; the document is
 * a mocked `getAllocationAdvice`; only `Date` is faked.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { runConsulenteTail, useConsulenteRun } from '@/components/allocation/consulente/useConsulenteRun';
import { initialAnswers } from '@/lib/utils/allocationAdviceDraft';
import type { AllocationAdviceDocument, AllocationAdviceSupervisor } from '@/types/allocationAdvice';

const { authenticatedFetch, getAdvice } = vi.hoisted(() => ({ authenticatedFetch: vi.fn(), getAdvice: vi.fn() }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch }));
vi.mock('@/lib/services/allocationAdviceService', () => ({ getAllocationAdvice: getAdvice }));

/** One SSE response the test writes to, event by event. */
function sseResponse() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  const encoder = new TextEncoder();
  return {
    response: new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    send: (event: object) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)),
    close: () => controller.close(),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const T0 = new Date('2026-06-15T12:00:00').getTime();
const answers = initialAnswers(null, null, []);
const HEAD = ['diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2', 'review'];

// ── The document as the tail reads it: a report, and what each request left on it ──
const REPORT_AT = new Date('2026-06-15T11:00:00');
const CORRECTED_AT = new Date('2026-06-15T11:10:00');
const withReport = (over: Partial<AllocationAdviceDocument> = {}, finishedAt = REPORT_AT): AllocationAdviceDocument => ({
  userId: 'u1',
  status: 'ready',
  answers,
  stage: 'review',
  createdAt: REPORT_AT,
  updatedAt: REPORT_AT,
  startedAt: REPORT_AT,
  strategy: null,
  instruments: null,
  report: { markdown: 'Report.', proposal: null, model: 'opus-finto', finishedAt },
  error: null,
  applied: null,
  interview: null,
  ...over,
});
const reading = (over: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceSupervisor => ({
  status: 'ready', error: null, summary: 'Regge.', findings: [], model: 'fable-finto', startedAt: REPORT_AT, finishedAt: REPORT_AT,
  reportFinishedAt: REPORT_AT, canCorrect: true, remedies: null, correction: null, recheck: null, ...over,
});
const planOn = (reportFinishedAt: Date) => ({ status: 'ready' as const, plan: null, error: null, model: 'opus-finto', startedAt: REPORT_AT, finishedAt: REPORT_AT, reportFinishedAt });
const step = { status: 'ready' as const, error: null, model: 'm', startedAt: REPORT_AT, finishedAt: REPORT_AT };
const POINT = { id: 'P1', what: 'Le due rate convivono.', why: 'Perché.', verify: 'Verifica.', severity: 'grave' as const };

/** The stage each request named, in order. */
const stagesSent = () => authenticatedFetch.mock.calls.map((call) => JSON.parse(call[1].body).stage as string);
const wrapperOf = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
/** Every request answers `done` at once: the chain runs to its end on the documents the test planned. */
function answerEveryRequestDone() {
  authenticatedFetch.mockImplementation(() => {
    const stream = sseResponse();
    stream.send({ type: 'done' });
    stream.close();
    return Promise.resolve(stream.response);
  });
}
const done = async (stream: ReturnType<typeof sseResponse>) => {
  await act(async () => {
    stream.send({ type: 'done' });
    stream.close();
    await flush();
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  authenticatedFetch.mockReset();
  getAdvice.mockReset();
  getAdvice.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useConsulenteRun', () => {
  it('stamps stageStartedAt at the start, at every stage event and at the retry', async () => {
    const streams = [sseResponse(), sseResponse(), sseResponse()];
    authenticatedFetch.mockImplementation(() => Promise.resolve(streams.shift()!.response));
    const [diagnosis, strategy, retried] = [...streams];
    const onFinished = vi.fn();
    const { result } = renderHook(() => useConsulenteRun('u1', onFinished), { wrapper: wrapperOf(new QueryClient()) });

    act(() => {
      result.current.start(answers);
    });
    expect(result.current.state).toMatchObject({ kind: 'running', stage: null, stageStartedAt: T0 });

    vi.setSystemTime(T0 + 1_000);
    await act(async () => {
      diagnosis.send({ type: 'stage', stage: 'context' });
      await flush();
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'running', stage: 'context', stageStartedAt: T0 + 1_000 }));

    vi.setSystemTime(T0 + 2_000);
    await act(async () => {
      diagnosis.send({ type: 'stage', stage: 'diagnosis' });
      await flush();
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'running', stage: 'diagnosis', stageStartedAt: T0 + 2_000 }));

    await done(diagnosis);
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(2));
    // The first request creates the document: it alone carries the answers.
    expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toMatchObject({ userId: 'u1', stage: 'diagnosis', answers });
    expect(JSON.parse(authenticatedFetch.mock.calls[1][1].body)).toEqual({ userId: 'u1', stage: 'strategy' });

    await act(async () => {
      strategy.send({ type: 'stage', stage: 'strategy' });
      strategy.send({ type: 'error', error: 'Proposta interrotta: ornitorinco.', retryable: true });
      strategy.close();
      await flush();
    });
    // «Riprova» from the failed half: the diagnosis is on the document and is not asked again.
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'failed', error: 'Proposta interrotta: ornitorinco.', retryable: true, resumeFrom: 'strategy' }));

    vi.setSystemTime(T0 + 3_000);
    act(() => {
      result.current.retry();
    });
    expect(result.current.state).toMatchObject({ kind: 'running', stage: 'strategy', stageStartedAt: T0 + 3_000 });
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(3));
    expect(JSON.parse(authenticatedFetch.mock.calls[2][1].body)).toEqual({ userId: 'u1', stage: 'strategy' });
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => {
      retried.send({ type: 'error', error: 'x', retryable: false });
      retried.close();
      await flush();
    });
  });

  it('remembers the stage in flight when its request throws, so «Riprova» never re-pays a saved stage (2026-11-07)', async () => {
    const diagnosis = sseResponse();
    authenticatedFetch
      .mockImplementationOnce(() => Promise.resolve(diagnosis.response))
      // The second request answers a non-ok status: `openRunBody` throws the route's sentence.
      .mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({ error: 'Servizio non disponibile.' }), { status: 503 })));
    const { result } = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });

    act(() => {
      result.current.start(answers);
    });
    await done(diagnosis);
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'failed', error: 'Servizio non disponibile.', retryable: true, resumeFrom: 'strategy' }));
  });

  // 2026-12-08: the search is two requests. Mutation: a failed second half sending «Riprova» back to the first.
  it('a second half of the search that fails resumes from itself', async () => {
    const streams = Array.from({ length: 5 }, sseResponse);
    authenticatedFetch.mockImplementation(() => Promise.resolve(streams.shift()!.response));
    const [diagnosis, strategy, explanation, first, second] = [...streams];
    const { result } = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      result.current.start(answers);
    });
    for (const stream of [diagnosis, strategy, explanation, first]) await done(stream);
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(5));
    await act(async () => {
      second.send({ type: 'stage', stage: 'instruments2' });
      second.send({ type: 'error', error: 'Ricerca interrotta.', retryable: true });
      second.close();
      await flush();
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'failed', resumeFrom: 'instruments2' }));
    expect(stagesSent()).toEqual(['diagnosis', 'strategy', 'explanation', 'instruments', 'instruments2']);
  });
});

describe('the interview rides with the run (2026-11-08)', () => {
  it('sends the interview with the diagnosis, keeps it in every state, and «Riprova» on a failed diagnosis resends it', async () => {
    const first = sseResponse();
    authenticatedFetch.mockImplementationOnce(() => Promise.resolve(first.response));
    getAdvice.mockResolvedValueOnce(withReport()).mockResolvedValueOnce(withReport({ supervisor: reading() })).mockResolvedValue(withReport({ supervisor: reading(), operatingPlan: planOn(REPORT_AT) }));
    const { result } = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    const interview = {
      rounds: [{ note: 'Vedo un reddito concentrato.', satisfied: false, questions: [], answers: [], model: 'opus-finto', askedAt: new Date(T0) }],
      skipped: false,
    };

    act(() => {
      result.current.start(answers, 'diagnosis', interview);
    });
    expect(result.current.state).toMatchObject({ kind: 'running', interview });
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(authenticatedFetch.mock.calls[0][1].body);
    expect(sent).toMatchObject({ userId: 'u1', stage: 'diagnosis', interview: { skipped: false } });
    expect(sent.interview.rounds[0].askedAt).toBe(new Date(T0).toISOString());

    await act(async () => {
      first.send({ type: 'stage', stage: 'diagnosis' });
      first.send({ type: 'error', error: 'Diagnosi interrotta: ornitorinco.', retryable: true });
      first.close();
      await flush();
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'failed', resumeFrom: 'diagnosis', interview }));

    answerEveryRequestDone();
    act(() => {
      result.current.retry();
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'done', interview }));
    const bodies = authenticatedFetch.mock.calls.map((call) => JSON.parse(call[1].body));
    expect(bodies[1]).toMatchObject({ stage: 'diagnosis', interview: { skipped: false } });
    // The chain goes on without the interview: the later stages read it from the document.
    for (const body of bodies.slice(2)) expect(Object.keys(body)).toEqual(['userId', 'stage']);
    // No point from the supervisor: neither the correction nor the second reading is asked.
    expect(stagesSent()).toEqual(['diagnosis', ...HEAD, 'supervisor', 'plan']);
  });

  it('without an interview the diagnosis body carries null, as before', async () => {
    const diagnosis = sseResponse();
    authenticatedFetch.mockImplementation(() => Promise.resolve(diagnosis.response));
    const { result } = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      result.current.start(answers);
    });
    expect(result.current.state).toMatchObject({ kind: 'running', interview: null });
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(1));
    expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toEqual({ userId: 'u1', stage: 'diagnosis', answers, interview: null });
    await act(async () => {
      diagnosis.send({ type: 'error', error: 'x', retryable: false });
      diagnosis.close();
      await flush();
    });
  });
});

// 2026-11-19, 2026-12-08. Mutation that turned it red: a tail request's throw let through to `run()`'s catch.
describe('the tail never fails the run', () => {
  it('a supervisor answered 429 and a plan that answers an error event end the run done, and onFinished runs once', async () => {
    let sent = 0;
    authenticatedFetch.mockImplementation(() => {
      sent += 1;
      if (sent === HEAD.length + 1) return Promise.resolve(new Response(JSON.stringify({ error: "Hai fatto troppe richieste al Consulente in un'ora." }), { status: 429 }));
      const stream = sseResponse();
      stream.send(sent === HEAD.length + 2 ? { type: 'error', error: 'Il Consulente non ha scritto un piano leggibile.', retryable: true } : { type: 'done' });
      stream.close();
      return Promise.resolve(stream.response);
    });
    // Neither wrote anything: the document stays a report with no reading and no plan.
    getAdvice.mockResolvedValue(withReport());
    const onFinished = vi.fn();
    const { result } = renderHook(() => useConsulenteRun('u1', onFinished), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      result.current.start(answers);
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'done' }));
    // Each asked once: a step that failed never holds the next one back, and is never asked twice.
    expect(stagesSent()).toEqual([...HEAD, 'supervisor', 'plan']);
    expect(onFinished).toHaveBeenCalledTimes(1);
    // And each is remembered: its row keeps the mark, never the check of a row left behind.
    expect(result.current.state).toMatchObject({ kind: 'done', failed: ['supervisor', 'plan'] });
  });

  // The server goes on when a reader leaves. Mutation: the chain reading «still running» as «cut» — the plan sent
  // while the reading is still being written.
  it('a tail request whose stream drops while the server is still on the step ends the chain there; one that lasted all a function can goes on', async () => {
    const supervising = withReport({ supervisor: reading({ status: 'running', finishedAt: null, startedAt: new Date(T0) }) });
    const dropAt = (elapsedMs: number) => {
      let sent = 0;
      authenticatedFetch.mockReset();
      authenticatedFetch.mockImplementation(() => {
        sent += 1;
        const stream = sseResponse();
        // The supervisor's request ends with no terminal event.
        if (sent === HEAD.length + 1) vi.setSystemTime(T0 + elapsedMs);
        else stream.send({ type: 'done' });
        stream.close();
        return Promise.resolve(stream.response);
      });
    };
    getAdvice.mockImplementation(async () => (stagesSent().includes('supervisor') ? supervising : withReport()));

    dropAt(40_000);
    const dropped = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      dropped.result.current.start(answers);
    });
    await waitFor(() => expect(dropped.result.current.state).toMatchObject({ kind: 'done' }));
    expect(stagesSent()).toEqual([...HEAD, 'supervisor']);

    vi.setSystemTime(T0);
    dropAt(300_000);
    const cut = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      cut.result.current.start(answers);
    });
    // The server reads the cut step as going until 330 s after it started and refuses a plan beside it: the row
    // of the plan is lit, its request waits. Mutation: the wait removed — the plan refused, never written.
    await waitFor(() => expect(cut.result.current.state).toMatchObject({ kind: 'running', stage: 'plan' }));
    await flush();
    expect(stagesSent()).toEqual([...HEAD, 'supervisor']);
    // Still held after the server lets the step go (330 s): the pause is longer than that. Past one real tick.
    vi.setSystemTime(T0 + 331_000);
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(stagesSent()).toEqual([...HEAD, 'supervisor']);
    vi.setSystemTime(T0 + 346_000);
    // The hold wakes on a REAL tick of up to 1 s (only `Date` is faked): the default 1 s wait lost that race under load.
    await waitFor(() => expect(cut.result.current.state).toMatchObject({ kind: 'done' }), { timeout: 5_000 });
    expect(stagesSent()).toEqual([...HEAD, 'supervisor', 'plan']);
  }, 15_000);

  // A stale tab resumes a path another tab finished: every head request comes back done, the report is read.
  // Mutation: `supervise: true` from the run — a second reading paid, the first one's correction wiped.
  it('a run that arrives on a report already read asks no second reading: only what the document still lacks', async () => {
    answerEveryRequestDone();
    getAdvice.mockResolvedValue(withReport({ supervisor: reading() }));
    const { result } = renderHook(() => useConsulenteRun('u1', vi.fn()), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      result.current.start(answers, 'instruments');
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'done' }));
    expect(stagesSent()).toEqual(['instruments', 'instruments2', 'review', 'plan']);
  });

  it('a document that cannot be read ends the chain on the report: the run is done and nothing more is asked', async () => {
    answerEveryRequestDone();
    getAdvice.mockRejectedValue(new Error('offline'));
    const onFinished = vi.fn();
    const { result } = renderHook(() => useConsulenteRun('u1', onFinished), { wrapper: wrapperOf(new QueryClient()) });
    act(() => {
      result.current.start(answers);
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'done' }));
    expect(stagesSent()).toEqual(HEAD);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

// Owner, 2026-12-08: a point that is not «lieve» sends the report back once, a second reading follows, then the plan.
describe('the tail asks what the document says is due', () => {
  const corrected = (over: Partial<AllocationAdviceSupervisor> = {}) =>
    withReport({ supervisor: reading({ findings: [POINT], reportFinishedAt: CORRECTED_AT, correction: step, ...over }), revisions: [{ request: 'Correzione…', at: CORRECTED_AT, by: 'supervisor' }] }, CORRECTED_AT);

  // Mutation: the chain stopping at the supervisor, or the conditional rows listed before the run enters them.
  it('a serious point: the two halves of the correction, the second reading and the plan, each once, the rows named as the run enters them', async () => {
    answerEveryRequestDone();
    getAdvice
      .mockResolvedValueOnce(withReport())
      .mockResolvedValueOnce(withReport({ supervisor: reading({ findings: [POINT] }) }))
      .mockResolvedValueOnce(withReport({ supervisor: reading({ findings: [POINT], remedies: { ...step, markdown: 'P1: regge.' } }) }))
      .mockResolvedValueOnce(corrected())
      .mockResolvedValueOnce(corrected({ recheck: step }))
      .mockResolvedValue({ ...corrected({ recheck: step }), operatingPlan: planOn(CORRECTED_AT) });
    const seen: { stage: string | null; conditional: readonly string[] }[] = [];
    const { result } = renderHook(
      () => {
        const run = useConsulenteRun('u1', vi.fn());
        if (run.state.kind === 'running') seen.push({ stage: run.state.stage, conditional: run.state.conditional ?? [] });
        return run;
      },
      { wrapper: wrapperOf(new QueryClient()) }
    );
    act(() => {
      result.current.start(answers);
    });
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: 'done', conditional: ['remedies', 'correction', 'recheck'] }));
    expect(stagesSent()).toEqual([...HEAD, 'supervisor', 'remedies', 'correction', 'recheck', 'plan']);
    expect(getAdvice).toHaveBeenCalledTimes(6);
    // Whatever renders React kept: a conditional row is never listed before its stage, and stays after it.
    for (const row of seen) {
      const expected = row.stage === 'remedies' ? ['remedies'] : row.stage === 'correction' ? ['remedies', 'correction'] : row.stage === 'recheck' || row.stage === 'plan' ? ['remedies', 'correction', 'recheck'] : [];
      expect(row.conditional, String(row.stage)).toEqual(expected);
    }
  });

  it('only «lieve» points, or a reading that may not correct: straight to the plan', async () => {
    answerEveryRequestDone();
    const lieve = { ...POINT, severity: 'lieve' as const };
    getAdvice.mockResolvedValueOnce(withReport()).mockResolvedValueOnce(withReport({ supervisor: reading({ findings: [lieve] }) })).mockResolvedValue(withReport({ supervisor: reading({ findings: [lieve] }), operatingPlan: planOn(REPORT_AT) }));
    const client = new QueryClient();
    expect((await runConsulenteTail({ ownerId: 'u1', queryClient: client, supervise: true })).map((row) => row.stage)).toEqual(['supervisor', 'plan']);

    authenticatedFetch.mockClear();
    getAdvice.mockReset();
    const flagged = withReport({ supervisor: reading({ findings: [POINT], canCorrect: false }) });
    getAdvice.mockResolvedValueOnce(withReport()).mockResolvedValueOnce(flagged).mockResolvedValue({ ...flagged, operatingPlan: planOn(REPORT_AT) });
    expect((await runConsulenteTail({ ownerId: 'u1', queryClient: client, supervise: true })).map((row) => row.stage)).toEqual(['supervisor', 'plan']);
  });

  // The page's «Completa» on a tail a closed tab left half-way: what is due, without a new reading.
  it('without `supervise` it only finishes what the document lacks, and reports what each request answered', async () => {
    authenticatedFetch.mockImplementation(() => {
      const stream = sseResponse();
      stream.send({ type: 'error', error: 'La seconda lettura non è leggibile.', retryable: true });
      stream.close();
      return Promise.resolve(stream.response);
    });
    getAdvice.mockResolvedValue({ ...corrected(), operatingPlan: planOn(CORRECTED_AT) });
    const sent: string[] = [];
    const steps = await runConsulenteTail({ ownerId: 'u1', queryClient: new QueryClient(), supervise: false, onStage: (stage) => sent.push(stage) });
    expect(steps).toEqual([{ stage: 'recheck', outcome: { ok: false, error: 'La seconda lettura non è leggibile.', retryable: true } }]);
    expect(sent).toEqual(['recheck']);
    expect(stagesSent()).toEqual(['recheck']);
  });
});
