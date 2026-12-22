/**
 * The supervisor on the page (2026-12-08, doc/guide/consulente-supervisore.md): the book's page «Il supervisore»
 * (components/allocation/consulente/ConsulenteBook.tsx, `supervisorPieces`) — the points by weight, each with a
 * button that carries it into «Chiedi una modifica», the ONE button that asks a reading or the step left
 * unasked —, the hook that runs its chain (`useConsulenteSupervisor`) and the view of a path this page did not
 * start (`ConsulenteStoredRun`): going, or cut on its stage with «Riprendi da qui». The route is a mocked
 * `authenticatedFetch` answering SSE streams, the document a mocked `getAllocationAdvice`. Invented figures.
 */

import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AllocationAdviceDocument, AllocationAdviceSupervisor, SupervisorFinding } from '@/types/allocationAdvice';
import type { AllocationAdviceProposal } from '@/lib/utils/allocationAdviceProposal';
import { initialAnswers } from '@/lib/utils/allocationAdviceDraft';
import { buildConsulenteVerdict, buildProposalRows, RUN_RESUME_COPY } from '@/lib/utils/allocationAdviceNarrative';
import { buildSupervisorPage, findingRequestText, SUPERVISOR_COPY, type SupervisorRunView } from '@/lib/utils/adviceSupervisor';
import { STAGE_CUT_AFTER_MS, STAGE_HANDOVER_MS } from '@/lib/utils/allocationAdviceDocument';

const { authenticatedFetch, getAdvice } = vi.hoisted(() => ({ authenticatedFetch: vi.fn(), getAdvice: vi.fn() }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch }));
vi.mock('@/lib/services/allocationAdviceService', () => ({ getAllocationAdvice: getAdvice }));

import { ConsulenteBook } from '@/components/allocation/consulente/ConsulenteBook';
import { ConsulenteStoredRun } from '@/components/allocation/consulente/ConsulenteStoredRun';
import { useConsulenteRevision } from '@/components/allocation/consulente/useConsulenteRevision';
import { useConsulenteSupervisor } from '@/components/allocation/consulente/useConsulenteSupervisor';

window.matchMedia = (query: string): MediaQueryList =>
  ({ matches: query.includes('1440'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as unknown as MediaQueryList;

const AT = new Date('2026-12-08T12:00:00');
const NOW = AT.getTime() + 60_000;

const PROPOSAL: AllocationAdviceProposal = {
  summary: 'Settanta e trenta.',
  classes: [{ assetClass: 'equity', targetPercentage: 70, rationale: '', subTargets: [] }, { assetClass: 'bonds', targetPercentage: 30, rationale: '', subTargets: [] }],
  assetRoles: [],
  goals: [],
  reviewByIso: '2027-12-08',
  reviewReason: 'Un anno.',
  risks: [],
};

const finding = (id: string, severity: SupervisorFinding['severity'], extra: Partial<SupervisorFinding> = {}): SupervisorFinding => ({
  id,
  what: `Il punto ${id} dei pinguini.`,
  why: `Pesa sul piano ${id}.`,
  verify: `Rifai il conto ${id}.`,
  severity,
  ...extra,
});
const stepDone = { status: 'ready' as const, error: null, model: 'm', startedAt: AT, finishedAt: AT };
const reading = (extra: Partial<AllocationAdviceSupervisor> = {}): AllocationAdviceSupervisor => ({
  status: 'ready', error: null, summary: 'Il report regge, con due riserve.', findings: [], model: 'fable-finto', startedAt: AT, finishedAt: AT,
  reportFinishedAt: AT, canCorrect: true, remedies: null, correction: null, recheck: null, ...extra,
});
const makeDocument = (extra: Partial<AllocationAdviceDocument> = {}): AllocationAdviceDocument => ({
  userId: 'u1',
  status: 'ready',
  answers: initialAnswers(null, null, []),
  stage: 'review',
  createdAt: AT,
  updatedAt: AT,
  startedAt: AT,
  strategy: null,
  instruments: null,
  report: { markdown: '## In una frase\nRegge.\n## Rischi e revisione\nFra un anno.', proposal: PROPOSAL, model: 'opus-finto', finishedAt: AT },
  error: null,
  applied: null,
  interview: null,
  revisions: [],
  supervisor: null,
  ...extra,
});

const NO_ROLES = { changes: [], unmatched: [] };

function Host({ document, run = { kind: 'idle' }, disabled = false, onLaunch = () => {}, onFinish = () => {}, onResume = null }: { document: AllocationAdviceDocument; run?: SupervisorRunView; disabled?: boolean; onLaunch?: () => void; onFinish?: () => void; onResume?: (() => void) | null }) {
  const [pageId, setPageId] = useState<string | null>(document.status === 'failed' ? 'applica' : 'supervisore');
  const revision = useConsulenteRevision('u1');
  const proposal = document.report?.proposal ?? null;
  const rows = proposal ? buildProposalRows(proposal, { equity: 60, bonds: 40 }) : [];
  return (
    <ConsulenteBook
      ownerId="u1"
      document={document}
      verdict={buildConsulenteVerdict(document, '2026-12-08')}
      proposal={proposal}
      rows={rows}
      roles={NO_ROLES}
      goalPlan={null}
      revision={revision}
      supervisor={{ model: buildSupervisorPage(document, NOW, run), stageStartedAt: run.kind === 'running' ? NOW : null, onLaunch, onFinish, disabled }}
      onResume={onResume}
      apply={{ document, proposal, rows, roles: NO_ROLES, goalPlan: null, goalsCount: 0, applySummary: 'Scrive i target.', keptTargets: null, applyTargets: true, setApplyTargets: () => {}, applyRoles: true, setApplyRoles: () => {}, applyGoals: true, setApplyGoals: () => {}, applyState: { phase: 'idle' }, planRow: null, planTick: null, planDone: null, planFailure: null, onCreatePlan: null, creatingPlan: false }}
      canApply
      onApply={() => {}}
      pageId={pageId}
      onPageChange={setPageId}
      onRedo={() => {}}
    />
  );
}

const wrapperOf = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
const renderBook = (props: Parameters<typeof Host>[0]) => render(<Host {...props} />, { wrapper: wrapperOf(new QueryClient({ defaultOptions: { queries: { retry: false } } })) });

const card = () => screen.getByRole('region', { name: /^Pagina \d+ di \d+/ });
const landed = (id: string) =>
  waitFor(() => {
    const scenes = card().querySelectorAll('[data-scene]');
    expect(scenes).toHaveLength(1);
    expect(scenes[0].getAttribute('data-scene')).toBe(id);
  });

beforeEach(() => {
  window.history.replaceState(null, '', '/dashboard/allocation/consulente');
  Element.prototype.scrollIntoView = vi.fn() as unknown as Element['scrollIntoView'];
  authenticatedFetch.mockReset();
  getAdvice.mockReset();
  getAdvice.mockResolvedValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the page «Il supervisore»', () => {
  it('a report nobody reread: the page after «Rischi e revisione», plain, with the button that asks the reading', async () => {
    const user = userEvent.setup();
    const onLaunch = vi.fn();
    renderBook({ document: makeDocument(), onLaunch });
    expect(card().getAttribute('aria-label')).toBe('Pagina 4 di 6 · Il supervisore');
    expect(card().hasAttribute('data-generated')).toBe(false);
    expect(card().querySelector('[data-supervisor]')?.getAttribute('data-supervisor')).toBe('absent');
    expect(card().textContent).toContain(SUPERVISOR_COPY.absent);
    // What the button will do is said before it is pressed.
    expect(card().textContent).toContain(SUPERVISOR_COPY.willCorrect);
    await user.click(within(card()).getByRole('button', { name: SUPERVISOR_COPY.launch }));
    expect(onLaunch).toHaveBeenCalledTimes(1);
  });

  // Mutation: the weight as a colour alone, or the points in the order written — the serious one would be read last.
  it('a reading: the summary, the points by weight with their word, why they weigh, what to verify; the card wears the accent', () => {
    const findings = [finding('P1', 'lieve'), finding('P2', 'grave'), finding('P3', 'medio')];
    renderBook({ document: makeDocument({ supervisor: reading({ findings, canCorrect: false }) }) });
    expect(card().hasAttribute('data-generated')).toBe(true);
    expect(card().textContent).toContain('Il report regge, con due riserve.');
    const list = within(card()).getByRole('list', { name: SUPERVISOR_COPY.findingsLabel });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-finding'))).toEqual(['P2', 'P3', 'P1']);
    expect(items[0].textContent).toContain('Grave');
    expect(items[0].textContent).toContain('Perché pesa: Pesa sul piano P2.');
    expect(items[0].textContent).toContain('Da verificare: Rifai il conto P2.');
    expect(items[2].textContent).toContain('Lieve');
    // A reading that landed and asks nothing offers no button of its own.
    expect(within(card()).queryByRole('button', { name: SUPERVISOR_COPY.launch })).toBeNull();
    expect(within(card()).queryByRole('button', { name: SUPERVISOR_COPY.relaunch })).toBeNull();
  });

  it('a reading with no point says so', () => {
    renderBook({ document: makeDocument({ supervisor: reading() }) });
    expect(card().textContent).toContain(SUPERVISOR_COPY.noFindings);
  });

  // Red with the sentence printed whenever the list is empty, and with the half's note dropped: the paper has no button to say it.
  it('half a reading with no point says what is missing, on the card and on paper, never that there is none', () => {
    const { container } = renderBook({ document: makeDocument({ supervisor: reading({ second: null }) }) });
    for (const page of [card(), container.querySelector('[data-book-print]') as HTMLElement]) {
      expect(page.textContent).toContain(SUPERVISOR_COPY.halfRead);
      expect(page.textContent).not.toContain(SUPERVISOR_COPY.noFindings);
    }
  });

  // Mutation: the outcome dropped from the row — the user could not tell a corrected point from an open one.
  it('after the correction: who asked it, the outcome beside each point, the second reading’s own points marked; a fixed point carries no button', () => {
    const findings = [
      finding('P1', 'grave', { outcome: 'fixed', outcomeNote: 'Ora le due rate sono sommate.' }),
      finding('P2', 'medio', { outcome: 'open', outcomeNote: 'Manca ancora la durata.' }),
      finding('P3', 'medio', { pass: 2 }),
    ];
    renderBook({ document: makeDocument({ supervisor: reading({ findings, correction: stepDone, recheck: stepDone }), revisions: [{ request: 'P1', at: AT, by: 'supervisor' }] }) });
    expect(card().textContent).toContain(SUPERVISOR_COPY.corrected(2));
    const row = (id: string) => card().querySelector(`[data-finding="${id}"]`) as HTMLElement;
    expect(row('P1').querySelector('[data-finding-outcome]')?.textContent).toBe('Corretto: Ora le due rate sono sommate.');
    expect(within(row('P1')).queryByRole('button')).toBeNull();
    expect(row('P2').querySelector('[data-finding-outcome]')?.textContent).toBe('Ancora aperto: Manca ancora la durata.');
    expect(within(row('P2')).getByRole('button', { name: SUPERVISOR_COPY.carry })).toBeTruthy();
    expect(row('P3').textContent).toContain(SUPERVISOR_COPY.secondPass);
    expect(row('P3').querySelector('[data-finding-outcome]')).toBeNull();
  });

  // Mutation: the button turning the page without the words, or replacing what the user was writing.
  it('a point’s button carries it into «Chiedi una modifica», under what the request already says', async () => {
    const user = userEvent.setup();
    const point = finding('P1', 'medio');
    renderBook({ document: makeDocument({ supervisor: reading({ findings: [point], canCorrect: false }) }) });
    await user.click(within(card()).getByRole('button', { name: SUPERVISOR_COPY.carry }));
    await landed('modifica');
    const textarea = () => within(card()).getByLabelText('Cosa vuoi cambiare') as HTMLTextAreaElement;
    expect(textarea().value).toBe(findingRequestText(point));
    await user.click(within(card()).getByRole('button', { name: 'Indietro' }));
    await landed('supervisore');
    await user.click(within(card()).getByRole('button', { name: SUPERVISOR_COPY.carry }));
    await landed('modifica');
    expect(textarea().value).toBe(`${findingRequestText(point)}\n${findingRequestText(point)}`);
  });

  it('a correction the reading asked and nobody ran is offered by its name, and asks the step alone', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const onLaunch = vi.fn();
    renderBook({ document: makeDocument({ supervisor: reading({ findings: [finding('P1', 'grave')] }) }), onFinish, onLaunch });
    expect(card().textContent).toContain(SUPERVISOR_COPY.finish.remedies.note);
    await user.click(within(card()).getByRole('button', { name: SUPERVISOR_COPY.finish.remedies.label }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onLaunch).not.toHaveBeenCalled();
  });

  it('while the chain runs: its rows with the one on, no button; the points already read stay', () => {
    renderBook({ document: makeDocument({ supervisor: reading({ findings: [finding('P1', 'grave')] }) }), run: { kind: 'running', stage: 'remedies', entered: ['supervisor', 'remedies'] } });
    const rows = Array.from(card().querySelectorAll('[data-supervisor-progress] li'));
    expect(rows.map((row) => row.getAttribute('data-state'))).toEqual(['done', 'active']);
    expect(rows[1].textContent).toContain('Verifico i punti del supervisore');
    expect(within(card()).queryByRole('button', { name: SUPERVISOR_COPY.finish.remedies.label })).toBeNull();
    expect(card().querySelector('[data-finding="P1"]')).not.toBeNull();
    // The point is being corrected right now: its words wait until the chain ends.
    expect((within(card()).getByRole('button', { name: SUPERVISOR_COPY.carry }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the button waits while the page is held (the demo, a revision or a write in flight)', () => {
    renderBook({ document: makeDocument(), disabled: true });
    expect((within(card()).getByRole('button', { name: SUPERVISOR_COPY.launch }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('after the user’s revision the judgement is said lapsed, and the button says it will only flag', () => {
    renderBook({ document: makeDocument({ revisions: [{ request: 'meno pinguini', at: AT }] }) });
    expect(card().textContent).toContain(SUPERVISOR_COPY.lapsed);
    expect(card().textContent).toContain(SUPERVISOR_COPY.flagsOnly.revised);
  });

  it('the print sheet holds a reading with no button, and nothing of a supervisor that read nothing', () => {
    const { container, unmount } = renderBook({ document: makeDocument({ supervisor: reading({ findings: [finding('P1', 'medio')], canCorrect: false }) }) });
    const sheet = () => container.querySelector('[data-book-print]') as HTMLElement;
    expect(Array.from(sheet().querySelectorAll('h2')).map((heading) => heading.textContent)).toContain('Il supervisore');
    expect(sheet().querySelector('[data-finding="P1"]')).not.toBeNull();
    expect(sheet().querySelector('button')).toBeNull();
    unmount();
    const empty = renderBook({ document: makeDocument() });
    expect(Array.from(empty.container.querySelectorAll('[data-book-print] h2')).map((heading) => heading.textContent)).not.toContain('Il supervisore');
  });

  it('a path that failed before its report has no supervisor’s page, and «Applica» offers to resume it', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    renderBook({ document: makeDocument({ status: 'failed', report: null, error: 'Il servizio AI non ha risposto.' }), onResume });
    expect(card().getAttribute('aria-label')).toBe('Pagina 2 di 2 · Applica');
    await user.click(within(card()).getByRole('button', { name: RUN_RESUME_COPY.resumeFailed }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});

describe('a path this page did not start', () => {
  const running = (extra: Partial<AllocationAdviceDocument> = {}) => makeDocument({ status: 'running', stage: 'instruments', report: null, diagnosis: { markdown: 'D', model: 'o', finishedAt: AT }, strategy: { markdown: 'S', proposal: PROPOSAL, model: 'o', finishedAt: AT }, ...extra });

  it('while it goes: the stage on, no button to resume', () => {
    render(<ConsulenteStoredRun document={running()} now={NOW} onResume={() => {}} onRedo={() => {}} />);
    expect(screen.getByText(RUN_RESUME_COPY.going)).toBeTruthy();
    const rows = within(screen.getByRole('list', { name: 'Le fasi' })).getAllByRole('listitem');
    expect(rows.filter((row) => row.getAttribute('data-state') === 'active')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: RUN_RESUME_COPY.resume })).toBeNull();
    expect(screen.getByRole('button', { name: RUN_RESUME_COPY.restart })).toBeTruthy();
  });

  // Mutation: the spinner kept on a stage that was cut — the page would wait for ever on a request that no longer exists.
  it('past what a request can last the stage is said cut — no row left turning — and «Riprendi da qui» asks it again from what the document holds', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    render(<ConsulenteStoredRun document={running()} now={AT.getTime() + STAGE_CUT_AFTER_MS + 1} onResume={onResume} onRedo={() => {}} />);
    const view = document.querySelector('[data-run-view]') as HTMLElement;
    expect(view.getAttribute('data-run-view')).toBe('cut');
    expect(view.textContent).toContain(RUN_RESUME_COPY.cutHeadline);
    expect(view.textContent).toContain(RUN_RESUME_COPY.cut('instruments'));
    const rows = within(screen.getByRole('list', { name: 'Le fasi' })).getAllByRole('listitem');
    expect(rows.map((row) => row.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'done', 'failed', 'pending', 'pending', 'pending', 'pending', 'pending']);
    await user.click(screen.getByRole('button', { name: RUN_RESUME_COPY.resume }));
    expect(onResume).toHaveBeenCalledWith('instruments');
  });

  // The page that chained the requests was reloaded after a stage landed: nothing runs, nothing failed.
  // Mutation: the view told by the clock alone — «ancora in corso» for 330 s, then that stage «non è arrivata in fondo».
  it('a stage that landed with no request after it: the path stopped BETWEEN two stages — said at once, resumed from the next, nothing marked failed', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const landed = running({ stage: 'explanation' });
    const soon = render(<ConsulenteStoredRun document={landed} now={AT.getTime() + 5_000} onResume={onResume} onRedo={() => {}} />);
    expect((document.querySelector('[data-run-view]') as HTMLElement).getAttribute('data-run-view')).toBe('going');
    soon.unmount();
    render(<ConsulenteStoredRun document={landed} now={AT.getTime() + STAGE_HANDOVER_MS + 1} onResume={onResume} onRedo={() => {}} />);
    const view = document.querySelector('[data-run-view]') as HTMLElement;
    expect(view.getAttribute('data-run-view')).toBe('between');
    expect(view.textContent).toContain(RUN_RESUME_COPY.cutHeadline);
    expect(view.textContent).toContain(RUN_RESUME_COPY.between('explanation'));
    const rows = within(screen.getByRole('list', { name: 'Le fasi' })).getAllByRole('listitem');
    expect(rows.map((row) => row.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'done', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
    await user.click(screen.getByRole('button', { name: RUN_RESUME_COPY.resume }));
    expect(onResume).toHaveBeenCalledWith('instruments');
  });

  it('resumes the second half of the search when the first is written', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const half = { markdown: 'M', candidates: null, model: 's', webSearchUsed: true, finishedAt: AT, halvesDone: 1 as const };
    render(<ConsulenteStoredRun document={running({ stage: 'instruments2', instruments: half })} now={AT.getTime() + STAGE_CUT_AFTER_MS + 1} onResume={onResume} onRedo={() => {}} />);
    await user.click(screen.getByRole('button', { name: RUN_RESUME_COPY.resume }));
    expect(onResume).toHaveBeenCalledWith('instruments2');
  });
});

describe('useConsulenteSupervisor', () => {
  const stagesSent = () => authenticatedFetch.mock.calls.map((call) => JSON.parse(call[1].body).stage as string);
  const sse = (...events: object[]) => new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  const planOn = (reportFinishedAt: Date) => ({ status: 'ready' as const, plan: null, error: null, model: 'o', startedAt: AT, finishedAt: AT, reportFinishedAt });
  const hook = () => renderHook(() => useConsulenteSupervisor('u1'), { wrapper: wrapperOf(new QueryClient({ defaultOptions: { queries: { retry: false } } })) });

  it('«launch» asks the reading, then what the document says is due, and ends idle', async () => {
    const LATER = new Date(AT.getTime() + 600_000);
    const point = finding('P1', 'grave');
    const base = makeDocument({ operatingPlan: planOn(AT) });
    const read = { ...base, supervisor: reading({ findings: [point] }) };
    const remedies = { ...stepDone, markdown: 'P1: regge.' };
    const decided = { ...base, supervisor: reading({ findings: [point], remedies }) };
    const corrected = { ...base, report: { ...base.report!, finishedAt: LATER }, revisions: [{ request: 'P1', at: LATER, by: 'supervisor' as const }], supervisor: reading({ findings: [point], reportFinishedAt: LATER, remedies, correction: stepDone }) };
    const reread = { ...corrected, supervisor: { ...corrected.supervisor, recheck: stepDone } };
    const planned = { ...reread, operatingPlan: planOn(LATER) };
    for (const document of [base, read, decided, corrected, reread, planned, planned]) getAdvice.mockResolvedValueOnce(document);
    authenticatedFetch.mockImplementation(() => Promise.resolve(sse({ type: 'done' })));
    const { result } = hook();
    act(() => result.current.launch());
    await waitFor(() => expect(result.current.state.kind).toBe('idle'));
    expect(stagesSent()).toEqual(['supervisor', 'remedies', 'correction', 'recheck', 'plan']);
  });

  it('«finish» never asks a new reading: only the step left unasked', async () => {
    const due = makeDocument({ operatingPlan: planOn(AT), supervisor: reading({ findings: [finding('P1', 'grave')], correction: stepDone }), revisions: [{ request: 'P1', at: AT, by: 'supervisor' }] });
    getAdvice.mockResolvedValueOnce(due).mockResolvedValue({ ...due, supervisor: { ...due.supervisor!, recheck: stepDone } });
    authenticatedFetch.mockImplementation(() => Promise.resolve(sse({ type: 'done' })));
    const { result } = hook();
    act(() => result.current.finish());
    await waitFor(() => expect(result.current.state.kind).toBe('idle'));
    expect(stagesSent()).toEqual(['recheck']);
  });

  // Mutation: the click's failure swallowed — a 429 writes nothing on the document, and the page would say nothing.
  it('a request that is refused leaves its sentence; a second click while one is in flight sends nothing', async () => {
    getAdvice.mockResolvedValue(makeDocument({ operatingPlan: planOn(AT) }));
    let release!: (response: Response) => void;
    authenticatedFetch.mockImplementationOnce(() => new Promise<Response>((resolve) => (release = resolve)));
    const { result } = hook();
    act(() => result.current.launch());
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(1));
    expect(result.current.state).toMatchObject({ kind: 'running', stage: 'supervisor', entered: ['supervisor'] });
    act(() => result.current.launch());
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    await act(async () => release(new Response(JSON.stringify({ error: 'Troppe richieste: riprova tra poco.' }), { status: 429 })));
    await waitFor(() => expect(result.current.state).toEqual({ kind: 'failed', error: 'Troppe richieste: riprova tra poco.' }));
  });
});
