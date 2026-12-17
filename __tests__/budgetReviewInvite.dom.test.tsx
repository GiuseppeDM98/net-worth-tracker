/**
 * The yearly review's invite on Cashflow › Budget (`components/cashflow/budget/BudgetReviewInvite.tsx`): the tile
 * names the closed year off the tab's axis, «Inizia la revisione» is a link to the Assistente's one-tap start, and
 * «Non ora» hides it for that owner and that year in this browser — at once, and on the next mount.
 *
 * Seen RED (2026-12-17) with `snoozed` initialised to false whatever the storage: the tile mounted with the key
 * already set rendered again.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetReviewInvite } from '@/components/cashflow/budget/BudgetReviewInvite';

const KEY = 'budget_review_snoozed_owner-1_2026';

afterEach(() => {
  localStorage.clear();
});

describe('BudgetReviewInvite', () => {
  it('names the closed year and links to the review', () => {
    render(<BudgetReviewInvite ownerId="owner-1" year={2026} />);
    const tile = screen.getByRole('region', { name: 'Revisione dei budget' });
    expect(tile.textContent).toContain('Revisione dei budget');
    expect(tile.textContent).toContain('anno 2026');
    expect(tile.textContent).toContain("Il 2026 è chiuso: l'Assistente rilegge le spese dell'anno");
    const link = screen.getByRole('link', { name: 'Inizia la revisione' });
    expect(link.getAttribute('href')).toBe('/dashboard/assistant?revisione=budget');
  });

  it('«Non ora» removes the tile and remembers it for this owner and year', async () => {
    const user = userEvent.setup();
    render(<BudgetReviewInvite ownerId="owner-1" year={2026} />);
    await user.click(screen.getByRole('button', { name: 'Non ora' }));
    expect(screen.queryByRole('region', { name: 'Revisione dei budget' })).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('true');
  });

  it('renders nothing when this browser already said «Non ora»', () => {
    localStorage.setItem(KEY, 'true');
    const { container } = render(<BudgetReviewInvite ownerId="owner-1" year={2026} />);
    expect(container.innerHTML).toBe('');
  });
});
