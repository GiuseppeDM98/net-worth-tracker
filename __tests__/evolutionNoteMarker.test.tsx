/** The Evoluzione marker: the app's hollow ring, the user's amber dot, the two together. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import { render } from '@testing-library/react';
import { EvolutionNoteMarker } from '@/components/history/tiles/EvoluzioneTile';
import type { EvolutionPoint } from '@/lib/utils/storicoSummary';
import type { MonthNoteView } from '@/lib/utils/monthNoteView';

const view = (accented: boolean) => ({ periodKey: '2030-01', accented }) as MonthNoteView;
const point = (extra: Partial<EvolutionPoint>): EvolutionPoint => ({ year: 2030, month: 1, date: '01/30', totalNetWorth: 1000, delta: null, ...extra });

function circles(payload: EvolutionPoint) {
  const { container } = render(
    <svg>
      <EvolutionNoteMarker cx={10} cy={20} payload={payload} />
    </svg>,
  );
  return [...container.querySelectorAll('circle')].map((c) => ({ r: c.getAttribute('r'), fill: c.getAttribute('fill'), stroke: c.getAttribute('stroke') }));
}

describe('EvolutionNoteMarker', () => {
  it('draws a hollow ring for an app note alone, in the accent while the words are the model’s', () => {
    expect(circles(point({ monthNote: view(true) }))).toEqual([{ r: '5.5', fill: 'var(--card)', stroke: 'var(--ai-accent)' }]);
    expect(circles(point({ monthNote: view(false) }))).toEqual([{ r: '5.5', fill: 'var(--card)', stroke: 'var(--muted-foreground)' }]);
  });

  it('paints the amber dot on top of a wider ring', () => {
    expect(circles(point({ note: 'x', monthNote: view(true) }))).toEqual([
      { r: '8', fill: 'var(--card)', stroke: 'var(--ai-accent)' },
      { r: '4.5', fill: 'var(--warning-foreground)', stroke: 'var(--card)' },
    ]);
  });

  it('keeps a 1.5px stroke on the ring, and draws one layer at a time', () => {
    const both = point({ note: 'x', monthNote: view(true) });
    const radii = (layer: 'ring' | 'note') =>
      [...render(<svg><EvolutionNoteMarker cx={1} cy={1} payload={both} layer={layer} /></svg>).container.querySelectorAll('circle')].map((c) => [c.getAttribute('r'), c.getAttribute('stroke-width')]);
    expect(radii('ring')).toEqual([['8', '1.5']]);
    expect(radii('note')).toEqual([['4.5', '2']]);
  });

  it('draws the dot alone for a user note, and nothing without a note', () => {
    expect(circles(point({ note: 'x' }))).toEqual([{ r: '4.5', fill: 'var(--warning-foreground)', stroke: 'var(--card)' }]);
    expect(circles(point({}))).toEqual([]);
  });
});
