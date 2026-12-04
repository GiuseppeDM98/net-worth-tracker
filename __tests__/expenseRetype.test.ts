/**
 * Re-typing rows in block (lib/utils/expenseRetype.ts, owner 2026-12-04): every row does what the
 * expense form would do to it. Invented figures.
 */
import { describe, it, expect } from 'vitest';
import { describeExpensesRetype, planExpensesRetype, REMOVED, type RetypeRow } from '@/lib/utils/expenseRetype';

const NOW = new Date(2026, 5, 15, 12);
const PAST = new Date(2026, 4, 10, 12);
const FUTURE = new Date(2026, 8, 10, 12);

const row = (over: Partial<RetypeRow>): RetypeRow => ({ id: 'r1', type: 'fixed', amount: -100, date: PAST, ...over });

describe('planExpensesRetype', () => {
  it('should turn the sign of the amount and move the account by twice it when spending becomes income', () => {
    const plan = planExpensesRetype([row({ linkedCashAssetId: 'conto' }), row({ id: 'r2', amount: -50, linkedCashAssetId: 'conto' })], 'income', NOW);

    expect(plan.changed).toBe(2);
    expect(plan.updates.get('r1')).toEqual({ type: 'income', amount: 100 });
    expect(plan.accounts).toEqual([{ assetId: 'conto', delta: 300 }]);
  });

  it('should move no account between two spending types', () => {
    const plan = planExpensesRetype([row({ linkedCashAssetId: 'conto' })], 'variable', NOW);

    expect(plan.updates.get('r1')).toEqual({ type: 'variable' });
    expect(plan.accounts).toEqual([]);
  });

  it('should give the principal back to the loan and remove the link when an instalment stops being a debt', () => {
    const instalment = { type: 'debt' as const, amount: -500, debtAssetId: 'mutuo', debtPrincipalRepaid: 400, debtInterestPaid: 100, isDebtPayoff: false };
    const plan = planExpensesRetype([row(instalment), row({ ...instalment, id: 'r2', debtPrincipalRepaid: 410.5 })], 'fixed', NOW);

    expect(plan.loans).toEqual(new Map([['mutuo', 810.5]]));
    expect(plan.updates.get('r1')).toEqual({
      type: 'fixed',
      debtAssetId: REMOVED,
      debtPrincipalRepaid: REMOVED,
      debtInterestPaid: REMOVED,
      isDebtPayoff: REMOVED,
    });
  });

  it('should move nothing for a row still waiting for its date, which keeps waiting only if it has an account', () => {
    const plan = planExpensesRetype(
      [
        row({ type: 'debt', date: FUTURE, debtAssetId: 'mutuo', balancePending: true }),
        row({ id: 'r2', type: 'debt', date: FUTURE, debtAssetId: 'mutuo', linkedCashAssetId: 'conto', balancePending: true }),
      ],
      'income',
      NOW,
    );

    expect(plan.accounts).toEqual([]);
    expect(plan.loans.size).toBe(0);
    expect(plan.updates.get('r1')).toMatchObject({ balancePending: false });
    expect(plan.updates.get('r2')).not.toHaveProperty('balancePending');
  });

  it('should drop from an income what only a spending row carries: the budget flag and the recurrence', () => {
    const plan = planExpensesRetype([row({ excludeFromBudget: true, isRecurring: true, recurringDay: 5, recurringFrequency: 'monthly' })], 'income', NOW);

    expect(plan.updates.get('r1')).toEqual({
      type: 'income',
      amount: 100,
      excludeFromBudget: REMOVED,
      isRecurring: false,
      recurringDay: REMOVED,
      recurringFrequency: REMOVED,
    });
  });

  it('should leave alone a row already on the new type, so a save repeated never turns it twice', () => {
    const plan = planExpensesRetype([row({ type: 'income', amount: 100, linkedCashAssetId: 'conto' })], 'income', NOW);

    expect(plan).toMatchObject({ changed: 0, accounts: [] });
    expect(plan.updates.size).toBe(0);
  });
});

describe('describeExpensesRetype', () => {
  const names: Record<string, string> = { conto: 'Conto Prova', altro: 'Conto Due', mutuo: 'Mutuo Prova' };
  const say = (plan: Parameters<typeof describeExpensesRetype>[0]) => describeExpensesRetype(plan, (id) => names[id]).replace(/ /g, ' ');

  it('should name the rows, each account with its sign and each loan', () => {
    expect(
      say({ changed: 12, accounts: [{ assetId: 'conto', delta: 1200 }, { assetId: 'altro', delta: -80.5 }], loans: new Map([['mutuo', 400]]) }),
    ).toBe(
      '12 movimenti cambiano tipo. Saldi che si muovono al salvataggio: Conto Prova +1200,00 € e Conto Due −80,50 €. Debito che torna da pagare, perché il collegamento al finanziamento si toglie: Mutuo Prova +400,00 €.',
    );
  });

  it('should say that nothing moves, and leave out an account that no longer exists', () => {
    expect(say({ changed: 1, accounts: [{ assetId: 'sparito', delta: 10 }], loans: new Map() })).toBe(
      '1 movimento cambia tipo. Nessun conto e nessun debito si muove.',
    );
    expect(say({ changed: 0, accounts: [], loans: new Map() })).toBe('Nessun movimento da cambiare: si aggiorna solo la categoria.');
  });
});
