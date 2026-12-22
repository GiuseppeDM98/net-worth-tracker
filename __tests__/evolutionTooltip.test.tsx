/** The Evoluzione tooltip: the app's note after the user's, clamped, accented only while the model's. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import { render } from '@testing-library/react';
import { EvolutionTooltip } from '@/components/history/tiles/EvoluzioneTile';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { visibleMonthNotes } from '@/lib/utils/monthNoteView';
import type { EvolutionPoint } from '@/lib/utils/storicoSummary';
import { appNoteOf, monthNoteAt } from './fixtures/monthNotes';

const point = (extra: Partial<EvolutionPoint>): EvolutionPoint => ({ year: 2030, month: 1, date: '01/30', totalNetWorth: 1000, delta: null, ...extra });
const show = (p: EvolutionPoint) => render(<EvolutionTooltip active payload={[{ payload: p }]} />).container;

describe('EvolutionTooltip — the app’s note', () => {
  it('prints the user note, then the eyebrow, the headline and the body clamped to four lines', () => {
    const [view] = visibleMonthNotes([monthNoteAt(2030, 1)]);
    const box = show(point({ note: 'Il fenicottero.', monthNote: view }));
    const text = box.textContent ?? '';
    expect(text.indexOf('Il fenicottero.')).toBeLessThan(text.indexOf(view.eyebrow));
    expect(text.indexOf(view.eyebrow)).toBeLessThan(text.indexOf(view.headline));
    expect(box.querySelector('.line-clamp-4')?.textContent).toBe(view.body);
    expect([...box.querySelectorAll('span')].find((s) => s.textContent === view.eyebrow)?.className).toContain(AI_GENERATED_EYEBROW_CLASS);
  });

  it('gives an app note no accent and no body block', () => {
    const [view] = visibleMonthNotes([appNoteOf({})]);
    const box = show(point({ monthNote: view }));
    const eyebrow = [...box.querySelectorAll('span')].find((s) => s.textContent === "Rilevato dall'app");
    expect(eyebrow?.className).not.toContain(AI_GENERATED_EYEBROW_CLASS);
    expect(box.textContent).toContain(view.headline);
    expect(box.querySelector('.line-clamp-4')).toBeNull();
  });

  it('adds nothing to a month with no app note', () => {
    expect(show(point({ note: 'x' })).textContent).not.toContain('Rilevato');
  });
});
