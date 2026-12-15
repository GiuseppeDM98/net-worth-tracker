/**
 * The Panoramica's «Primi passi» tile (components/dashboard/overview/PrimiPassiTile.tsx, 2026-12): the three
 * steps with their state in words, the action that opens the path and follows the progress, «Nascondi».
 *
 * Mutation that turned it red: the action's label hard-coded to «Comincia» (the mixed account read
 * «Comincia» with a step done).
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// The row's id comes from overviewSummary.ts, whose chain reaches Firebase: mocked away as in overviewSummary.test.ts.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { PrimiPassiTile } from '@/components/dashboard/overview/PrimiPassiTile';
import { resolvePrimiPassi, type PrimiPassi, type PrimiPassiFlags } from '@/lib/utils/primiPassi';
import { PRIMI_PASSI_ROUTE } from '@/lib/utils/primiPassiNarrative';

function passiOf(flags: Partial<PrimiPassiFlags>): PrimiPassi {
  const passi = resolvePrimiPassi({ assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false, ...flags });
  if (!passi) throw new Error('the flags are complete');
  return passi;
}

/** An instrument held, no expense, no snapshot: one step done, one to do, one waiting. */
const MIXED = passiOf({ assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 });
const UNTOUCHED = passiOf({});

describe('PrimiPassiTile', () => {
  it('lists the three steps, each with its label and its state in words', () => {
    render(<PrimiPassiTile passi={MIXED} onHide={() => {}} hiding={false} />);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Il primo strumentoFatto',
      'La prima voce del CashflowDa fare',
      'Il primo snapshotDa fare',
    ]);
  });

  it('opens the path, its label following the progress', () => {
    const { rerender } = render(<PrimiPassiTile passi={UNTOUCHED} onHide={() => {}} hiding={false} />);
    expect(screen.getByRole('link', { name: 'Comincia' }).getAttribute('href')).toBe(PRIMI_PASSI_ROUTE);
    rerender(<PrimiPassiTile passi={MIXED} onHide={() => {}} hiding={false} />);
    expect(screen.getByRole('link', { name: 'Continua' }).getAttribute('href')).toBe(PRIMI_PASSI_ROUTE);
  });

  it('calls onHide from «Nascondi», disabled while the choice is being written', async () => {
    const onHide = vi.fn();
    const { rerender } = render(<PrimiPassiTile passi={MIXED} onHide={onHide} hiding={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Nascondi' }));
    expect(onHide).toHaveBeenCalledTimes(1);
    rerender(<PrimiPassiTile passi={MIXED} onHide={onHide} hiding />);
    expect((screen.getByRole('button', { name: 'Nascondi' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reads what is missing above the steps', () => {
    render(<PrimiPassiTile passi={MIXED} onHide={() => {}} hiding={false} />);
    expect(screen.getByText('Mancano la prima voce del Cashflow e il primo snapshot.')).toBeTruthy();
  });
});
