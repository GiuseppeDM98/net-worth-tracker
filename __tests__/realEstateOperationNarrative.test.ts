/**
 * Tests for lib/utils/realEstateOperationNarrative.ts — why a Compravendita screen cannot advance, and
 * the sentences of the summary. Figures are invented and round.
 */

import { describe, expect, it } from 'vitest';

import { emptyLifePolicy, initialAnswers, screensFor } from '@/lib/utils/realEstateOperationDraft';
import { buildRealEstatePlan } from '@/lib/utils/realEstateOperationPlan';
import {
  describeBalance,
  describeDone,
  describeFutureRun,
  describeMortgageEnd,
  describeMortgageInstalment,
  describePartialFailure,
  describePlanStep,
  describeSaleAdjustment,
  describeScreenBlock,
  describeWriteErrorCause,
  firstScreenRefusal,
  formatIsoDay,
  screenCopy,
  type PlanNames,
} from '@/lib/utils/realEstateOperationNarrative';
import type { RealEstateOperationAnswers } from '@/types/realEstateOperation';
import { ACCOUNT, asset, makeContext } from './fixtures/realEstateOperation';

const context = makeContext();
const answersWith = (patch: Partial<RealEstateOperationAnswers>): RealEstateOperationAnswers => ({ ...initialAnswers(context), ...patch });

// Mutation: «prima di riprovare: un nuovo «Conferma»…» beside a button that stays off, and «i 0 passi prima».
describe('a run stopped halfway', () => {
  it('counts what landed, never asks to press «Conferma» again, and keeps the answers only for who is on the page', () => {
    const stop = (done: number, total: number, isOnPage = true) => describePartialFailure({ done, total, failedStep: 'la casa', cause: 'Nessuna connessione.', isOnPage });
    expect(stop(0, 5)).toBe('Mi sono fermato al passo 1 di 5 («la casa»): quelli dopo non sono partiti. Nessuna connessione. Controlla in Patrimonio e nel Cashflow se questo passo ha lasciato qualcosa, poi completa da lì ciò che manca. «Conferma» resta spento, perché potrebbe registrare le stesse voci due volte. Le tue risposte restano qui finché non lasci la pagina.');
    expect(stop(1, 5)).toContain('(«la casa»): il passo prima è stato scritto, quelli dopo no. ');
    expect(stop(4, 5)).toContain('(«la casa»): i 4 passi prima sono stati scritti. ');
    expect(stop(0, 1)).toContain('al passo 1 di 1 («la casa»). ');
    const left = stop(2, 5, false);
    expect(left).toContain('i 2 passi prima sono stati scritti, quelli dopo no.');
    expect(left).not.toMatch(/Le tue risposte|resta spento/);
    expect(left).toContain('nel Cashflow del conto su cui stavi registrando');
  });
});

const flat = (text: string) => text.replace(/ /g, ' ');
// A house worth 20.000 already, a price of 200.000 and a mortgage of 190.000: 10.000 beyond what is left to pay.
const excessContext = makeContext({ assets: [ACCOUNT, asset({ id: 'deposit-house', name: 'Casa Airone', type: 'realestate', assetClass: 'realestate', quantity: 20000 })] });
const excessRogito: Partial<RealEstateOperationAnswers> = {
  event: 'rogito',
  propertyId: 'deposit-house',
  price: 200000,
  hasMortgage: true,
  accountId: 'acc',
  mortgage: { principal: 190000, ratePct: 3, years: 25, firstInstalmentIso: '2026-07-27', instalmentOverride: null },
  costCenter: { mode: 'none', name: '', existingId: '' },
};
const names: PlanNames = { assetName: (id) => ({ acc: 'Conto Fenicottero', house: 'Casa Gabbiano', loan: 'Mutuo Gabbiano' })[id] ?? id, propertyName: 'Casa Gabbiano', costCenterName: 'Vendita' };

describe('describeScreenBlock', () => {
  // Mutation: a house or a loan deleted elsewhere accepted — a second house, or a payoff that writes nothing.
  it('should refuse a house or a loan to pay off that is not there any more', () => {
    expect(describeScreenBlock('immobile', answersWith({ propertyId: 'gone', price: 100000 }), context)).toBe('La casa scelta non c’è più: scegline un’altra.');
    expect(describeScreenBlock('estinzione', answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 100000, payoffs: [{ loanId: 'gone', include: true, amount: 1000 }] }), context)).toBe(
      'Un prestito che volevi estinguere non risulta più su questa casa: premi «Ricomincia» e rifai il percorso.'
    );
  });

  // Mutation: «estinzione» listed only while a loan still carries a debt — the one mortgage gone, nothing refuses.
  it.each([
    ['gone', []],
    ['paid off', [asset({ id: 'loan', type: 'loan', assetClass: 'loan' as never, quantity: 0, financedAssetId: 'house' } as never)]],
    ['moved to another house', [asset({ id: 'loan', type: 'loan', assetClass: 'loan' as never, quantity: 60000, financedAssetId: 'other' } as never)]],
  ])('should refuse the only loan %s through the run’s own screens', (_case, loans) => {
    const alone = makeContext({ assets: [...context.assets.filter((held) => held.id !== 'loan' && held.financedAssetId !== 'house'), ...loans] });
    const answers = answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 130000, payoffs: [{ loanId: 'loan', include: true, amount: 60000 }] });
    expect(firstScreenRefusal(screensFor(answers, alone), answers, alone)).toBe('Un prestito che volevi estinguere non risulta più su questa casa: premi «Ricomincia» e rifai il percorso.');
  });

  it('should send to Patrimonio when no cash account is left', () => {
    expect(describeScreenBlock('caparra', answersWith({ accountId: 'gone' }), makeContext({ assets: [] }))).toBe('Non hai un conto di liquidità: creane uno in Patrimonio.');
  });

  // Mutation: any non-empty account id accepted — the house rises and no balance moves.
  it.each(['caparra', 'saldo'] as const)('should refuse on «%s» an account that is not among the cash accounts any more', (screen) => {
    const answers = answersWith({ accountId: 'gone', depositAmount: 1000, price: 100000, depositsReceived: 0, event: screen === 'saldo' ? 'rogito' : 'preliminare' });
    expect(describeScreenBlock(screen, answers, context)).toBe('Il conto scelto non c’è più: scegline un altro.');
    expect(describeScreenBlock(screen, { ...answers, accountId: '' }, context)).toBe('Scegli il conto.');
    expect(describeScreenBlock(screen, { ...answers, accountId: 'house' }, context)).toBe('Il conto scelto non c’è più: scegline un altro.');
  });

  it('should accept an event today, before or ahead (owner, 2026-12-04), and refuse only a day that is none', () => {
    expect(describeScreenBlock('operazione', answersWith({ eventDateIso: '2026-06-16' }), context)).toBeNull();
    expect(describeScreenBlock('operazione', answersWith({ eventDateIso: '2027-01-20' }), context)).toBeNull();
    expect(describeScreenBlock('operazione', answersWith({ eventDateIso: '2026-06-15' }), context)).toBeNull();
    expect(describeScreenBlock('operazione', answersWith({ eventDateIso: '' }), context)).toBe('Scegli la data dell’evento.');
  });

  it('should ask a new property for a name and a price, quotas for 100%', () => {
    expect(describeScreenBlock('immobile', answersWith({}), context)).toBe('Dai un nome alla casa.');
    expect(describeScreenBlock('immobile', answersWith({ propertyName: 'Casa Nuova' }), context)).toBe('Scrivi il prezzo pattuito.');
    expect(describeScreenBlock('immobile', answersWith({ propertyName: 'Casa Nuova', price: 100000, ownership: { mode: 'shares', shares: [{ memberId: 'a', percent: 60 }, { memberId: 'b', percent: 30 }] } }), context)).toBe('Le quote sommano a 90%: devono fare 100%.');
  });

  it('should refuse a deposit received above the house’s value', () => {
    expect(flat(describeScreenBlock('caparra', answersWith({ kind: 'sale', propertyId: 'house', depositAmount: 140000 }), context) ?? '')).toBe('La caparra supera il valore della casa (130.000,00 €).');
  });

  it('should refuse a mortgage above the price, and a term over thirty years', () => {
    const rogito = { event: 'rogito' as const, propertyName: 'Casa Nuova', price: 100000, hasMortgage: true };
    expect(flat(describeScreenBlock('mutuo', answersWith({ ...rogito, mortgage: { principal: 120000, ratePct: 3, years: 20, firstInstalmentIso: '2026-07-15', instalmentOverride: null } }), context) ?? '')).toBe(
      'Il mutuo supera il prezzo della casa (100.000,00 €).'
    );
    // 190.000 on a price of 200.000 with 20.000 already in the house: beyond the residual, below the price.
    expect(describeScreenBlock('mutuo', answersWith({ ...excessRogito }), excessContext)).toBeNull();
    expect(describeScreenBlock('mutuo', answersWith({ ...rogito, mortgage: { principal: 80000, ratePct: 3, years: 31, firstInstalmentIso: '2026-07-15', instalmentOverride: null } }), context)).toBe('Scrivi la durata in anni, al massimo 30.');
  });

  it('should ask who a life policy insures among the household, and nothing without one', () => {
    const policy = { ...emptyLifePolicy(initialAnswers(context)), amount: 30, months: 12 };
    const polizze = answersWith({ event: 'rogito', homeInsurance: { mode: 'none', amount: null, firstIso: '2026-07-15', months: null, category: null }, lifePolicies: [policy] });
    expect(describeScreenBlock('polizze', polizze, context)).toBe('Scegli chi assicura la polizza vita 1.');
    expect(describeScreenBlock('polizze', { ...polizze, lifePolicies: [{ ...policy, insuredMemberId: 'm-airone' }] }, context)).not.toBe('Scegli chi assicura la polizza vita 1.');
    expect(describeScreenBlock('polizze', polizze, makeContext({ familyMembers: [] }))).not.toBe('Scegli chi assicura la polizza vita 1.');
    // «Entrambi» answers it on a policy tied to the house only (owner, 2026-12-04).
    const everyone = { ...policy, insuredMemberId: '__everyone__' };
    expect(describeScreenBlock('polizze', { ...polizze, lifePolicies: [{ ...everyone, linkedToProperty: true }] }, context)).not.toBe('Scegli chi assicura la polizza vita 1.');
    expect(describeScreenBlock('polizze', { ...polizze, lifePolicies: [{ ...everyone, linkedToProperty: false }] }, context)).toBe('Scegli chi assicura la polizza vita 1.');
  });

  it('should ask a typed cost for its category', () => {
    const answers = answersWith({ costs: { agency: { amount: 3000, category: null } } });
    expect(describeScreenBlock('costi', answers, context)).toBe('Scegli la categoria di «Agenzia».');
  });
});

describe('the sentences', () => {
  it('should say the instalment and where it comes from', () => {
    const answers = answersWith({ mortgage: { principal: 100000, ratePct: 3, years: 25, firstInstalmentIso: '2026-07-27', instalmentOverride: null } });
    expect(flat(describeMortgageInstalment(answers) ?? '')).toBe('300 rate da 474,21 € (piano alla francese), dalla prima del 27 luglio 2026.');
  });

  it('should say an end-of-month series from the last day of its first month', () => {
    // A first date typed inside February is written on the 28th, and the sentence says the day written.
    const answers = answersWith({ mortgage: { principal: 100000, ratePct: 3, years: 25, firstInstalmentIso: '2027-02-10', endOfMonth: true, instalmentOverride: null } });
    expect(flat(describeMortgageInstalment(answers) ?? '')).toBe('300 rate da 474,21 € (piano alla francese), dalla prima del 28 febbraio 2027, l’ultimo giorno di ogni mese.');
    // 300 months from febbraio 2027 end in gennaio 2052.
    expect(describeMortgageEnd({ ...answers, hasMortgage: true })).toBe('gennaio 2052');
  });

  it('should say nothing about the future for an event today or before', () => {
    const plan = buildRealEstatePlan(answersWith(excessRogito), excessContext);
    expect(describeFutureRun(plan, '2026-06-15', '2026-06-15')).toBeNull();
    expect(describeFutureRun(plan, '2026-06-01', '2026-06-15')).toBeNull();
  });

  it('should declare, for an event ahead, what waits in calendar, what lands that day and what «Conferma» writes at once', () => {
    // The mortgage beyond the residual: the loan's debt, the house's rise and the excess are no rows, and wait too.
    const purchase = buildRealEstatePlan(answersWith({ ...excessRogito, eventDateIso: '2026-12-10' }), excessContext);
    expect(flat(describeFutureRun(purchase, '2026-12-10', '2026-06-15') ?? '')).toBe(
      'L’evento è il 10 dicembre 2026: il patrimonio non si muove prima. Trasferimenti e spese restano «In calendario» e muovono i conti quel giorno. Lo stesso giorno: il mutuo prende il suo debito e la casa sale di quanto versa al venditore; i 10.000,00 € che avanzano dal mutuo entrano sul conto. Subito, alla conferma: il mutuo nasce a zero.'
    );
    // A preliminare on a new house: only the house is written now.
    const preliminare = buildRealEstatePlan(answersWith({ propertyName: 'Casa Nuova', price: 100000, depositAmount: 5000, eventDateIso: '2026-12-10', costCenter: { mode: 'none', name: '', existingId: '' } }), context);
    expect(describeFutureRun(preliminare, '2026-12-10', '2026-06-15')).toContain('Subito, alla conferma: la casa entra in Patrimonio a zero.');
    // A sale's deposit: a transfer and nothing else, so nothing is written at once.
    const saleDeposit = buildRealEstatePlan(answersWith({ kind: 'sale', propertyId: 'house', price: 150000, depositAmount: 5000, eventDateIso: '2026-12-10', costCenter: { mode: 'none', name: '', existingId: '' } }), context);
    expect(describeFutureRun(saleDeposit, '2026-12-10', '2026-06-15')).toBe('L’evento è il 10 dicembre 2026: il patrimonio non si muove prima. Trasferimenti e spese restano «In calendario» e muovono i conti quel giorno.');
  });

  it('should close a run dated ahead on the day its rows are in calendar for', () => {
    const answers = answersWith({ event: 'rogito', eventDateIso: '2026-12-10' });
    expect(describeDone(answers, 'Casa Nuova', 7, '2026-06-15')).toBe('Rogito d’acquisto registrato: Casa Nuova, 7 scritture. Trasferimenti e spese sono in calendario per il 10 dicembre 2026.');
    expect(describeDone({ ...answers, eventDateIso: '2026-06-15' }, 'Casa Nuova', 7, '2026-06-15')).toBe('Rogito d’acquisto registrato: Casa Nuova, 7 scritture.');
  });

  it('should say the balance of a purchase and of a sale', () => {
    expect(flat(describeBalance(answersWith({ event: 'rogito', propertyId: 'house', price: 280000, hasMortgage: true, mortgage: { principal: 100000, ratePct: 3, years: 25, firstInstalmentIso: '2026-07-27', instalmentOverride: null } }), context, 'Conto Fenicottero'))).toBe(
      'Dal conto escono 50.000,00 €: il prezzo meno 130.000,00 € già nella casa e 100.000,00 € di mutuo.'
    );
    expect(flat(describeBalance(answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 150000, depositsReceived: 15000 }), context, 'Conto Fenicottero'))).toBe(
      'Sul conto entrano 135.000,00 €: il prezzo meno le caparre già ricevute.'
    );
  });

  it('should say that nothing leaves the account and where the excess lands', () => {
    expect(flat(describeBalance(answersWith(excessRogito), excessContext, 'Conto Fenicottero'))).toBe(
      'Dal conto non esce nulla: il mutuo copre quanto resta del prezzo e avanzano 10.000,00 €, che la banca accredita su Conto Fenicottero.'
    );
  });

  it('should ask where the excess lands, and keep today\'s questions otherwise', () => {
    const purchase = answersWith(excessRogito);
    expect(screenCopy('saldo', purchase, 10000).question).toBe('Su quale conto la banca accredita quanto avanza del mutuo?');
    expect(screenCopy('saldo', purchase, 10000).help).toBe('Il mutuo supera quanto resta del prezzo: la banca versa al venditore il resto e accredita su questo conto quello che avanza.');
    expect(screenCopy('saldo', purchase, 0).question).toBe('Da quale conto paghi il resto del prezzo?');
    expect(screenCopy('saldo', purchase).question).toBe('Da quale conto paghi il resto del prezzo?');
    expect(screenCopy('saldo', answersWith({ kind: 'sale', event: 'rogito' }), 10000).question).toBe('Su quale conto ricevi il resto del prezzo?');
  });

  it('should name the first refusal among the run\'s screens', () => {
    const screens = ['saldo', 'mutuo', 'riepilogo'] as const;
    const tooMuch = { ...excessRogito, mortgage: { ...excessRogito.mortgage!, principal: 210000 } };
    expect(flat(firstScreenRefusal(screens, answersWith(tooMuch), excessContext) ?? '')).toBe('Il mutuo supera il prezzo della casa (200.000,00 €).');
    expect(firstScreenRefusal(screens, answersWith(excessRogito), excessContext)).toBeNull();
  });

  it('should say the disbursement of a mortgage beyond the residual in the summary', () => {
    const steps = buildRealEstatePlan(answersWith(excessRogito), excessContext).steps;
    const line = flat(describePlanStep(steps.find((step) => step.kind === 'disburseMortgage')!, { ...names, propertyName: 'Casa Airone' }));
    expect(line).toBe('Il mutuo paga al venditore 180.000,00 €, che diventano valore di Casa Airone; i 10.000,00 € che avanzano entrano su Conto Fenicottero. Nessuna entrata: è debito, non reddito.');
  });

  it('should say the revaluation up and down', () => {
    expect(flat(describeSaleAdjustment(answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 150000, depositsReceived: 0 }), context, 'Casa Gabbiano'))).toBe(
      'Casa Gabbiano è registrata a 130.000,00 € e la vendi per 150.000,00 €: prima della vendita il suo valore sale di 20.000,00 €.'
    );
    expect(flat(describeSaleAdjustment(answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 120000, depositsReceived: 0 }), context, 'Casa Gabbiano'))).toContain('scende di 10.000,00 €');
  });

  it('should list a sale rogito in sentences the reader can check', () => {
    const answers = answersWith({
      kind: 'sale',
      event: 'rogito',
      eventDateIso: '2026-06-15',
      propertyId: 'house',
      price: 150000,
      depositsReceived: 15000,
      payoffs: [{ loanId: 'loan', amount: 60000, include: true }],
      stopSeriesIds: ['series-mortgage'],
      costCenter: { mode: 'none', name: '', existingId: '' },
    });
    const lines = buildRealEstatePlan(answers, context).steps.map((step) => flat(describePlanStep(step, names)));
    expect(lines).toEqual([
      'Rivaluta Casa Gabbiano di 5000,00 €, al prezzo di vendita.',
      'Estingue Mutuo Gabbiano con 60.000,00 € del prezzo: il debito va a zero e il valore di Casa Gabbiano scende dello stesso importo. Nessuna spesa: è patrimonio che cambia forma.',
      'Trasferimento di 75.000,00 € da Casa Gabbiano a Conto Fenicottero, il 15 giugno 2026 (saldo al rogito).',
      'Ferma la serie «Mutuo» da 500,00 €: cancella le 3 voci dopo il rogito.',
    ]);
  });

  it('should name a policy loan it creates by its own name (owner, 2026-10-21 tour: «di il prestito»)', () => {
    const answers = answersWith({
      event: 'rogito',
      propertyName: 'Casa Nuova',
      price: 100000,
      hasMortgage: false,
      lifePolicies: [{ insuredMemberId: 'm-cormorano', mode: 'financed', amount: 1200, firstIso: '2026-07-15', months: null, loan: { principal: null, ratePct: 0, years: 1, firstInstalmentIso: '2026-07-15', instalmentOverride: null }, linkedToProperty: false }],
      costCenter: { mode: 'none', name: '', existingId: '' },
    });
    const lines = buildRealEstatePlan(answers, context).steps.map((step) => flat(describePlanStep(step, { ...names, propertyName: 'Casa Nuova' })));
    expect(lines.find((line) => line.startsWith('Serie di 12'))).toContain('che riducono il debito di Prestito polizza vita Cormorano');
  });

  it('should print a calendar day in words', () => {
    expect(formatIsoDay('2026-01-05')).toBe('5 gennaio 2026');
  });
});

// Mutation: the sentence handed through whole — «Riprova.» beside a «Conferma» that stays off.
describe('describeWriteErrorCause — why a write failed, where trying again would write twice', () => {
  it('keeps the cause and drops the invitation', () => {
    expect(describeWriteErrorCause({ code: 'unauthenticated' })).toBe('La sessione è scaduta.');
    expect(describeWriteErrorCause({ code: 'unavailable' })).toBe('Nessuna connessione.');
    expect(describeWriteErrorCause({ code: 'aborted' })).toBe('Un’altra modifica è arrivata prima.');
    expect(describeWriteErrorCause({ code: 'permission-denied' })).toBe('Non hai i permessi per scrivere su questo account.');
    expect(describeWriteErrorCause(new Error('Failed to create expense'))).toBe('Non è stato possibile completare l’operazione.');
  });
});
