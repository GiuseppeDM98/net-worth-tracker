/**
 * `RischioTile` of Rendimenti (components/performance/tiles/RischioTile.tsx): the block «Sui giorni»
 * sits after the five monthly rows, before the method note, and the note gains its line only with
 * the block; without the daily reading the tile is the monthly one, untouched. Figures invented.
 *
 * Seen red with (2026-11-30): the block rendered without the reading — an empty eyebrow under a rule,
 * caught only by the eyebrow count, since a null and an absent reading render alike —; the note's line
 * rendered without the block.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
// The method note's popover reads the costume scope from ColorThemeContext, whose module imports AuthContext.
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({ getUserPreferences: vi.fn(async () => ({})), setUserPreferences: vi.fn() }));

import { RischioTile } from '@/components/performance/tiles/RischioTile';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import type { DailyRiskReading } from '@/lib/utils/performanceNarrative';

const nbsp = (text: string | null) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');
const ids = (html: string) => html.replace(/_r_[0-9a-z]+_|[«:]r[0-9a-z]+[»:]/g, 'ID');

const MONTHLY = {
  reading: [{ text: 'Il rischio è pagato.' }],
  monthsMeasured: 12,
  riskFreeRate: 2,
  volatility: 8,
  sharpeRatio: 1.1,
  sortinoRatio: 1.5,
  drawdown: null,
};

const DAILY: DailyRiskReading = {
  eyebrow: 'Sui giorni · dal 3 giugno 2026',
  reading: [{ text: 'Sui giorni la volatilità è ' }, { text: '15,9%', mono: true }, { text: ' annua e il portafoglio non è mai sceso sotto un massimo.' }],
};

const DAILY_NOTE = /^Sui giorni: mosse degli strumenti della base posseduti il giorno prima/;

function openNote() {
  fireEvent.click(screen.getByRole('button', { name: 'Come si calcola: Rischio' }));
  return within(screen.getByRole('dialog'));
}

describe('RischioTile — the block «Sui giorni»', () => {
  it('with the daily reading, the eyebrow and the sentence after the rows, and the note\'s line', () => {
    const { container } = render(<RischioTile {...MONTHLY} daily={DAILY} />);
    const eyebrow = screen.getByText('Sui giorni · dal 3 giugno 2026');
    const lastRow = screen.getByText('Durata');
    // After the five rows in the reading order, and before the method note's trigger.
    expect(lastRow.compareDocumentPosition(eyebrow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'Come si calcola: Rischio' });
    expect(eyebrow.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(nbsp(container.textContent)).toContain('Sui giorni la volatilità è 15,9% annua e il portafoglio non è mai sceso sotto un massimo.');

    expect(openNote().getByText(DAILY_NOTE)).toBeTruthy();
  });

  it('without it, no block and no line — the monthly tile', () => {
    const { container } = render(<RischioTile {...MONTHLY} daily={null} />);
    expect(container.textContent).not.toContain('Sui giorni');
    // No sub-block at all, not even an empty one: the monthly tile has no sub-eyebrow.
    expect(container.querySelectorAll(`[class="${TILE_SUB_EYEBROW_CLASS}"]`)).toHaveLength(0);
    const without = render(<RischioTile {...MONTHLY} />);
    // The two renders differ only by their React ids.
    expect(ids(without.container.innerHTML)).toBe(ids(container.innerHTML));
    without.unmount();

    expect(openNote().queryByText(DAILY_NOTE)).toBeNull();
  });
});
