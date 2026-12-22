/**
 * `ConsulenteRun` (components/allocation/consulente/ConsulenteRun.tsx, 2026-11-07): the active row with
 * its typical duration and its elapsed clock (hidden from the reader, the headline the ONE live
 * region), the failed stage with «Riprova», the finished run. Fake timers at a noon fixture.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { ConsulenteRun } from '@/components/allocation/consulente/ConsulenteRun';
import { initialAnswers } from '@/lib/utils/allocationAdviceDraft';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';

const answers = initialAnswers(null, null, []);
const noop = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00'));
});
afterEach(() => {
  vi.useRealTimers();
});

/** The card's rows — the rail above the card lists the same stages, hidden from the reader. */
const ROWS = 'ol[aria-label="Le fasi"]:not([aria-hidden]) li';
const statesOf = (container: HTMLElement) => Array.from(container.querySelectorAll(ROWS)).map((li) => li.getAttribute('data-state'));

describe('ConsulenteRun', () => {
  it('shows the active stage with what it usually takes and a clock the reader does not hear', () => {
    const { container } = render(<ConsulenteRun state={{ kind: 'running', answers, interview: null, stage: 'strategy', stageStartedAt: Date.now() - 61_000 }} onRetry={noop} onBack={noop} />);
    expect(container.querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(statesOf(container)).toEqual(['done', 'done', 'active', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
    // The strategy is its numbers, then their text: two rows, each named for what it does.
    expect(Array.from(container.querySelectorAll(ROWS))[3].textContent).toContain('Scrivo la proposta');
    const active = container.querySelector(`${ROWS}[data-state="active"]`) as HTMLElement;
    expect(active.textContent).toContain('Propongo la strategia');
    expect(active.textContent).toContain('di solito ~1 min');
    expect(active.className).toContain('var(--ai-accent)');
    const done = container.querySelector(`${ROWS}[data-state="done"]`) as HTMLElement;
    // The rows only some runs have are not listed until the run enters them: never a row left waiting.
    expect(container.querySelector('ol[aria-label="Le fasi"]:not([aria-hidden])')?.textContent).not.toContain('Verifico i punti del supervisore');
    expect(done.textContent).toContain('Leggo il portafoglio');
    expect(done.textContent).not.toContain('di solito');
    const clock = screen.getByText('1:01');
    expect(clock.getAttribute('aria-hidden')).toBe('true');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('1:02')).not.toBeNull();
  });

  it('marks the failed stage, keeps no clock and offers «Riprova» as an AI control', () => {
    const { container } = render(
      <ConsulenteRun state={{ kind: 'failed', answers, interview: null, error: 'Ricerca interrotta: ornitorinco.', retryable: true, resumeFrom: 'instruments' }} onRetry={noop} onBack={noop} />
    );
    expect(statesOf(container)).toEqual(['done', 'done', 'done', 'done', 'failed', 'pending', 'pending', 'pending', 'pending', 'pending']);
    expect(screen.getByRole('status').textContent).toBe('Il percorso non si è concluso.');
    expect(screen.getByText('Ricerca interrotta: ornitorinco.')).not.toBeNull();
    expect(container.querySelector('ol[aria-label="Le fasi"]:not([aria-hidden])')?.textContent).not.toMatch(/\d+:\d\d/);
    expect(screen.getByRole('button', { name: 'Riprova' }).className).toContain(AI_CONTROL_ACCENT_CLASS);
  });

  it('shows every stage done when the run has finished', () => {
    const { container } = render(<ConsulenteRun state={{ kind: 'done', answers, interview: null }} onRetry={noop} onBack={noop} />);
    expect(statesOf(container)).toEqual(Array(9).fill('done'));
    expect(screen.getByRole('status').textContent).toBe('La proposta è pronta.');
  });

  // 2026-12-08. Mutation: the conditional rows always listed, or dropped once the run has moved past them.
  it('lists the two halves of the correction and the second reading only once the run entered them, after the supervisor, and keeps them', () => {
    const labels = (container: HTMLElement) => Array.from(container.querySelectorAll(ROWS)).map((li) => li.querySelector('p')?.textContent?.replace(/, (fatto|in corso|non riuscito)$/, ''));
    const correcting = render(<ConsulenteRun state={{ kind: 'running', answers, interview: null, stage: 'remedies', stageStartedAt: Date.now(), conditional: ['remedies'] }} onRetry={noop} onBack={noop} />);
    expect(labels(correcting.container).slice(-3)).toEqual(['Il supervisore rilegge i conti', 'Verifico i punti del supervisore', 'Scrivo il piano operativo']);
    expect(statesOf(correcting.container).slice(-3)).toEqual(['done', 'active', 'pending']);
    expect(screen.getByRole('status').textContent).toBe('Verifico i punti del supervisore.');
    correcting.unmount();
    const planning = render(<ConsulenteRun state={{ kind: 'running', answers, interview: null, stage: 'plan', stageStartedAt: Date.now(), conditional: ['supervisor2', 'remedies', 'correction', 'recheck'] }} onRetry={noop} onBack={noop} />);
    expect(labels(planning.container).slice(-6)).toEqual(['Il supervisore rilegge i conti', 'Il supervisore rilegge le scelte', 'Verifico i punti del supervisore', 'Riscrivo il report corretto', 'Il supervisore rilegge il report corretto', 'Scrivo il piano operativo']);
    expect(statesOf(planning.container)).toEqual([...Array(12).fill('done'), 'active']);
  });

  // Mutation: the rows read from the stage alone — a reading that failed shows a check while the plan is written.
  it('a step of the tail that failed keeps its mark while the run goes on to the next', () => {
    const { container } = render(<ConsulenteRun state={{ kind: 'running', answers, interview: null, stage: 'plan', stageStartedAt: Date.now(), failed: ['supervisor'] }} onRetry={noop} onBack={noop} />);
    expect(statesOf(container)).toEqual([...Array(7).fill('done'), 'failed', 'active']);
  });
});
