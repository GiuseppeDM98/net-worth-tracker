/**
 * The yearly review's invite in the Assistente's empty chat (`components/assistant/BudgetReviewInviteCard.tsx`):
 * the sentence and ONE button that sends — once per click, never by being drawn, never while an answer streams.
 *
 * Seen RED (2026-12-17) with `onStart` called on mount: the first case counted a call before any click.
 *
 * The gate (`components/assistant/BudgetReviewInviteGate.tsx`, loaded on demand by the empty chat since 2026-12-17):
 * the card only when the configuration holds an expense budget and the closed year is not reviewed, its button
 * starting the review of THAT year. Seen RED (2026-12-17) with `reviewedYear` left out of the gate's input (a
 * reviewed year still showed the card) and with the gate's `onStart` called without the year.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetReviewInviteCard } from '@/components/assistant/BudgetReviewInviteCard';
import { BudgetReviewInviteGate } from '@/components/assistant/BudgetReviewInviteGate';

const budgetConfig = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('@/lib/hooks/useBudgetConfigQuery', () => ({ useBudgetConfigQuery: () => ({ data: budgetConfig.data }) }));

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

describe('BudgetReviewInviteGate', () => {
  const EXPENSE = { id: 'b1', scope: 'category', categoryId: 'cat-food', kind: 'expense', period: 'monthly', amount: 400 };

  beforeEach(() => {
    budgetConfig.data = undefined;
  });

  it('draws the card on an expense budget not reviewed, and starts the closed year', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    budgetConfig.data = { userId: 'owner-a', items: [EXPENSE] };
    render(<BudgetReviewInviteGate ownerId="owner-a" todayIso="2027-01-15" onStart={onStart} />);
    await user.click(screen.getByRole('button', { name: 'Inizia la revisione' }));
    expect(onStart).toHaveBeenCalledWith(2026);
  });

  it('draws nothing while the configuration is read, nor once the closed year is reviewed', () => {
    const { container, rerender } = render(<BudgetReviewInviteGate ownerId="owner-a" todayIso="2027-01-15" onStart={vi.fn()} />);
    expect(container.innerHTML).toBe('');
    budgetConfig.data = { userId: 'owner-a', items: [EXPENSE], reviewedYear: 2026 };
    rerender(<BudgetReviewInviteGate ownerId="owner-a" todayIso="2027-01-16" onStart={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});
