/**
 * The Panoramica's Cashflow tile (the WHOLE month, calendar included): the caption under
 * «Risparmio» prints the savings rate only when it is a rate (owner, 2026-11-12) — «—» with no
 * income or a deficit beyond the floor, the coverage unchanged — and a negative rate with the
 * typographic minus; the reading says «Speso più di quanto è entrato.» for any deficit.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { render } from '@testing-library/react';
import { CashflowTile } from '@/components/dashboard/overview/CashflowTile';
import { monthCoverageRatio, monthSavingsRate } from '@/lib/utils/overviewSummary';
import type { DashboardOverviewExpenseStats } from '@/types/dashboardOverview';

function statsOf(income: number, expenses: number): DashboardOverviewExpenseStats {
  return {
    currentMonth: { income, expenses, net: income - expenses, expensesScheduled: 0, incomeScheduled: 0 },
    previousMonth: { income: 2000, expenses: 1500, net: 500 },
    delta: { income: 0, expenses: 0, net: 0 },
    topExpenseCategories: [],
    topIncomeCategories: [],
  } as DashboardOverviewExpenseStats;
}

function renderTile(income: number, expenses: number, previousMonth = { income: 2000, expenses: 1500, net: 500 }) {
  const stats = { ...statsOf(income, expenses), previousMonth };
  const { container } = render(
    <CashflowTile
      expenseStats={stats}
      month={8}
      dayOfMonth={10}
      daysInMonth={31}
      savingsRate={monthSavingsRate(stats)}
      coverageRatio={monthCoverageRatio(stats)}
    />,
  );
  const text = (container.textContent ?? '').replace(/\s+/g, ' ');
  const caption = [...container.querySelectorAll('p.text-\\[11px\\]')].find((p) => /×|—|%/.test(p.textContent ?? '') && !/vs|come/.test(p.textContent ?? ''));
  return { text, caption: (caption?.textContent ?? '').replace(/\s+/g, ' ').trim() };
}

describe('CashflowTile — the savings caption and the reading', () => {
  it('prints «—» with the coverage at zero without income (①)', () => {
    expect(renderTile(0, 500).caption).toBe('— · 0,00×');
  });

  it('prints «—» below the floor and still says the month spent more than it earned (②, K3)', () => {
    const tile = renderTile(3, 500);
    expect(tile.caption).toBe('— · 0,01×');
    expect(tile.text).toContain('Speso più di quanto è entrato.');
  });

  it('prints a true −30% with the typographic minus (③)', () => {
    const tile = renderTile(2000, 2600);
    expect(tile.caption).toBe('−30,0% · 0,77×');
    expect(tile.text).toContain('Speso più di quanto è entrato.');
  });
});

// The service answers a change of 0 when the previous month had nothing to measure against.
// Seen red (2027-01-02) without the guard: «come a luglio» twice, over a July with no row at all.
describe('CashflowTile — the change on the previous month', () => {
  const EMPTY = { income: 0, expenses: 0, net: 0 };

  it('says nothing of a previous month that was empty', () => {
    expect(renderTile(2500, 1120, EMPTY).text).not.toContain('come a luglio');
  });

  it('says nothing of an income that was below zero', () => {
    // The spending, equal to its own, keeps the words.
    expect(renderTile(2500, 1120, { income: -500, expenses: 1120, net: -1620 }).text.match(/come a luglio/g)).toHaveLength(1);
  });

  it('keeps «come a luglio» for a month truly equal, an empty one against an empty one included', () => {
    expect(renderTile(2000, 1500).text.match(/come a luglio/g)).toHaveLength(2);
    expect(renderTile(0, 0, EMPTY).text.match(/come a luglio/g)).toHaveLength(2);
  });

  it('judges the two figures apart', () => {
    expect(renderTile(2000, 1120, { income: 2000, expenses: 0, net: 2000 }).text.match(/come a luglio/g)).toHaveLength(1);
  });
});
