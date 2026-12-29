/**
 * The Liquidità tile's count (2026-12-28): a personal loan is a row beside the accounts, «debito», and no
 * account — the aside says «2 conti e 1 prestito», the words of the verdict and of the closed row. Until
 * then every row was counted as an account. Invented figures.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { Asset } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { LiquiditaTile } from '@/components/assets/tiles/LiquiditaTile';
import { summarizeCashAccounts } from '@/lib/utils/patrimonioSummary';

const account = (id: string, quantity: number, overrides: Partial<Asset> = {}): Asset =>
  ({ id, userId: 'u1', ticker: '', name: `Conto ${id}`, type: 'cash', assetClass: 'cash', currency: 'EUR', quantity, currentPrice: 1, lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0), ...overrides }) as Asset;
const loan = (id: string, quantity: number) => account(id, quantity, { name: `Prestito ${id}`, type: 'loan' });

function textOf(assets: Asset[]): string {
  const { container } = render(
    <LiquiditaTile summary={summarizeCashAccounts(assets, 50000)} accountsById={new Map(assets.map((a) => [a.id, a]))} onSelect={() => {}} onAdd={() => {}} isDemo={false} />,
  );
  return container.textContent ?? '';
}

afterEach(cleanup);

describe('LiquiditaTile', () => {
  it('counts a personal loan apart from the accounts', () => {
    const text = textOf([account('Tapiro', 8000), account('Nibbio', 2000), loan('Fenicottero', 5000)]);
    expect(text).toContain('2 conti e 1 prestito');
    expect(text).not.toContain('3 conti');
    expect(text).toContain('Prestito Fenicottero');
  });

  it('says the accounts alone with no loan, or with one repaid', () => {
    expect(textOf([account('Tapiro', 8000), account('Nibbio', 2000)])).toMatch(/2 conti(?! e)/);
    cleanup();
    const repaid = textOf([account('Tapiro', 8000), loan('Fenicottero', 0)]);
    expect(repaid).toMatch(/1 conto(?! e)/);
    expect(repaid).toContain('del patrimonio è su Conto Tapiro.');
  });

  it('names an account, never a loan, as where the money sits, and says nothing with loans alone', () => {
    expect(textOf([account('Carta', -9000), loan('Fenicottero', 5000)])).toContain('su Conto Carta.');
    cleanup();
    const alone = textOf([loan('Fenicottero', 5000)]);
    expect(alone).toContain('1 prestito');
    expect(alone).not.toContain('del patrimonio è');
    expect(alone).not.toContain('Sui conti');
    expect(alone).toContain('Prestiti');
  });
});
