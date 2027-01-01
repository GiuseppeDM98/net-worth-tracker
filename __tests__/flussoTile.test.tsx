/**
 * «Flusso» (components/cashflow/analisi/tiles/FlussoTile.tsx, 2027-01-01): the Sankey is painted with the ACTIVE theme, a
 * drill included — the tile keeps what was pressed, not its colour. The plot is replaced by its nodes as buttons: what is
 * tested is the view the tile hands over.
 *
 * Seen red with the pressed node's colour kept in the drill's state (type and role), and with the fallback palette
 * passed whatever the theme.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Expense } from '@/types/expenses';
import type { SankeyView } from '@/lib/utils/cashflowSankey';
import type { SpendingRoleSource } from '@/lib/utils/spendingRoles';
import { summarizeSpendingRoles } from '@/lib/utils/spendingRoles';
import { summarizeFlow } from '@/lib/utils/analisiSummary';
import { FlussoTile } from '@/components/cashflow/analisi/tiles/FlussoTile';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
const theme = vi.hoisted(() => ({ hexOf: (token: string) => token }));
vi.mock('@/lib/hooks/useCssColorTokens', () => ({
  useCssColorTokens: (tokens: Record<string, string>) => Object.fromEntries(Object.entries(tokens).map(([key, token]) => [key, theme.hexOf(token)])),
}));
vi.mock('@/components/cashflow/CashflowSankeyChart', () => ({
  CashflowSankeyChart: ({ view, labelColor, onNodeClick }: { view: SankeyView; labelColor: string; onNodeClick: (descriptor: unknown) => void }) => (
    <div data-testid="plot" data-label-color={labelColor}>
      {view.nodes.map((node) => (
        <button key={node.id} type="button" data-color={node.nodeColor} onClick={() => onNodeClick(view.index.get(node.id))}>
          {node.label}
        </button>
      ))}
    </div>
  ),
}));

const TOKENS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-7', '--chart-8', '--chart-9', '--card-foreground', '--role-need', '--role-want', '--role-saving', '--role-unclassified', '--role-deficit'];
/** An invented theme: one hex per token, told apart from another theme's by its first byte. */
const themeOf = (byte: string) => (token: string) => `#${byte}00${(TOKENS.indexOf(token) + 16).toString(16)}`;

const row = (id: string, type: Expense['type'], amount: number): Expense =>
  ({ id, userId: 'u', type, amount, currency: 'EUR', categoryId: id, categoryName: `Voce ${id}`, date: new Date(2026, 2, 10, 12), createdAt: new Date(2026, 2, 10, 12), updatedAt: new Date(2026, 2, 10, 12) }) as Expense;
const ROWS = [row('paga', 'income', 3000), row('casa', 'fixed', -900), row('svago', 'variable', -400), row('mutuo', 'debt', -300)];
const ROLES: SpendingRoleSource[] = [{ id: 'casa', name: 'Voce casa', type: 'fixed', spendingRole: 'need', subCategories: [] } as unknown as SpendingRoleSource];

const tile = (roles: boolean) => (
  <FlussoTile
    expenses={ROWS}
    isMobile={false}
    reading={null}
    flow={summarizeFlow(ROWS)}
    spendingRoles={roles ? { categories: ROLES, summary: summarizeSpendingRoles(ROWS, ROLES), reading: null } : null}
    scheduled={{ expenses: 0, income: 0 } as never}
    scheduledHorizon={null}
    onEntityClick={() => {}}
  />
);
const colourOf = (name: string) => screen.getByRole('button', { name }).getAttribute('data-color');

describe('FlussoTile paints the active theme', () => {
  it.each([
    { view: 'the type flow', roles: false, node: 'Spese Necessarie', token: '--chart-1', child: 'Voce casa' },
    { view: 'the role flow', roles: true, node: 'Necessità', token: '--role-need', child: 'Voce casa' },
  ])('$view, and its drill when the theme changes while it is open', async ({ roles, node, token, child }) => {
    theme.hexOf = themeOf('aa');
    const { rerender } = render(tile(roles));
    await screen.findByTestId('plot');
    expect(colourOf(node)).toBe(themeOf('aa')(token));
    expect(colourOf('Budget')).toBe(themeOf('aa')('--chart-7'));
    expect(screen.getByTestId('plot').dataset.labelColor).toBe(themeOf('aa')('--card-foreground'));

    fireEvent.click(screen.getByRole('button', { name: node }));
    expect(screen.queryByRole('button', { name: 'Budget' })).toBeNull();
    expect(colourOf(child)).toBe(themeOf('aa')(token));

    theme.hexOf = themeOf('bb');
    rerender(tile(roles));
    expect(screen.getByRole('button', { name: 'Indietro' })).toBeTruthy();
    expect(colourOf(child)).toBe(themeOf('bb')(token));
    expect(screen.getByTestId('plot').dataset.labelColor).toBe(themeOf('bb')('--card-foreground'));
  });
});
