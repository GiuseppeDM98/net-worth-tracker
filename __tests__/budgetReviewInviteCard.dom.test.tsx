/**
 * The yearly review's invite in the Assistente's empty chat (`components/assistant/BudgetReviewInviteCard.tsx`):
 * the sentence and ONE button that sends — once per click, never by being drawn, never while an answer streams.
 *
 * Seen RED (2026-12-17) with `onStart` called on mount: the first case counted a call before any click.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetReviewInviteCard } from '@/components/assistant/BudgetReviewInviteCard';

describe('BudgetReviewInviteCard', () => {
  it('says the year and sends once per click', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<BudgetReviewInviteCard year={2026} onStart={onStart} />);
    const card = screen.getByRole('group', { name: 'Revisione dei budget' });
    expect(card.textContent).toContain("Il 2026 è chiuso: l'Assistente rilegge le spese dell'anno");
    expect(onStart).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Inizia la revisione' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('is disabled while an answer streams', () => {
    render(<BudgetReviewInviteCard year={2026} onStart={vi.fn()} disabled />);
    expect((screen.getByRole('button', { name: 'Inizia la revisione' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
