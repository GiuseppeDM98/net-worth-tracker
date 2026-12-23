/**
 * `IncassoNettoTile` (components/dividends/tiles/IncassoNettoTile.tsx): the line under the change is the
 * verdict's own phrase, preposition included. Seen red on 2026-12-23 with a «su » of the tile's own before it
 * («su i 12 mesi prima»). Figures invented and round.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// The narrative's percentage formatter (chartService) pulls the Firebase chain; mock it away.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import { IncassoNettoTile } from '@/components/dividends/tiles/IncassoNettoTile';
import { describeComparisonPhrase } from '@/lib/utils/dividendiNarrative';

const NOW = new Date(2026, 7, 23, 12);

describe('IncassoNettoTile', () => {
  it.each([
    ['rolling12', 'sui 12 mesi prima'],
    ['year', 'su gen–ago 2025'],
    ['month', 'su luglio'],
  ] as const)('names the %s comparison as the verdict does', (period, phrase) => {
    render(
      <IncassoNettoTile
        eyebrow="Incasso netto"
        reading={null}
        net={600}
        count={2}
        comparison={{ current: 600, previous: 500, deltaPct: 0.2 }}
        comparisonPhrase={describeComparisonPhrase(period, NOW)}
        months={[]}
        highlightKey={null}
        windowLabel={[]}
        upcoming={[]}
        upcomingNet={0}
        now={NOW}
      />,
    );
    expect(screen.getByText(phrase, { exact: true })).toBeTruthy();
  });
});
