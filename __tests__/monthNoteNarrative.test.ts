/**
 * The sentences of a month's jolts (lib/utils/monthNoteNarrative.ts), on the stories of
 * `fixtures/monthShockStories.ts`. The expected strings are the words the owner reads; it-IT writes a
 * no-break space before «€» and groups no four-digit figure, so each is compared with plain spaces.
 * Seen red with the month's total printed where its excess goes, and with the property's name in the feminine.
 */

import { describe, expect, it } from 'vitest';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { describeMarketFact, describeMarketFactSource, describeShockAlso, describeShockClause, describeShockDetail, describeShockHeadline, describeShockMonth } from '@/lib/utils/monthNoteNarrative';
import { buildStory, fund, household, story, type StoryName } from './fixtures/monthShockStories';

const plain = (text: string | null) => text?.replace(/[\u00a0\u202f]/g, ' ') ?? null;
const headlineOf = (name: StoryName) => plain(describeShockHeadline(detectMonthShocks(story(name))));
const detailOf = (name: StoryName) => plain(describeShockDetail(detectMonthShocks(story(name)).shocks[0]));

describe('the headline', () => {
  it('names the month and its largest jolt', () => {
    expect(describeShockMonth(2026, 1)).toBe('Gennaio 2026');
    expect(headlineOf('deed')).toBe('Dicembre 2026: spese per 12.500 €, 10.000 € più di un mese tipico (2500 €).');
    expect(headlineOf('market-fall')).toBe('Dicembre 2026: i mercati hanno tolto 9600 € agli investimenti (−8,0%).');
    expect(headlineOf('inheritance')).toBe('Dicembre 2026: entrate per 17.000 €, 14.000 € più di un mese tipico (3000 €).');
    expect(headlineOf('typed-balance')).toBe('Dicembre 2026: 16.000 € in più che i movimenti registrati non spiegano.');
    expect(headlineOf('zeroed-home')).toBe('Dicembre 2026: 130.000 € in meno che i movimenti registrati non spiegano.');
  });

  it('gives a property no gender, above and below the registered value', () => {
    expect(headlineOf('sale')).toBe('Dicembre 2026: vendita di Casa a 145.000 €, 15.000 € sopra il valore registrato (130.000 €).');
    expect(headlineOf('revaluation')).toBe('Dicembre 2026: il nuovo valore di Casa è 15.000 € sopra quello registrato (130.000 €).');
    const [below] = detectMonthShocks(story('sale-below')).shocks;
    expect(plain(describeShockClause(below))).toBe('vendita di Casa a 115.000 €, 15.000 € sotto il valore registrato (130.000 €)');
    const [lower] = detectMonthShocks(buildStory({ typed: { casa: -20000 } })).shocks;
    expect(plain(describeShockClause(lower))).toBe('il nuovo valore di Casa è 20.000 € sotto quello registrato (130.000 €)');
  });

  it('is null for a month with no jolt', () => {
    expect(headlineOf('ordinary')).toBeNull();
  });

  it('says a rise of the market as one', () => {
    const [rise] = detectMonthShocks(buildStory({ prices: { 'etf-mondo': 1.1, 'etf-europa': 1.1 } })).shocks;
    expect(plain(describeShockClause(rise))).toBe('i mercati hanno aggiunto 12.000 € agli investimenti (+10,0%)');
  });
});

describe('the second sentence', () => {
  it('says what the jolt is made of, or where to look', () => {
    expect(detailOf('market-fall')).toBe('Pesano di più: ETF Mondo (5760 €) e ETF Europa (3840 €).');
    expect(detailOf('deed')).toBe('Le voci più grandi: Notaio (4000 €), Agenzia (3500 €) e Banca (2500 €).');
    expect(detailOf('inheritance')).toBe('Le voci più grandi: Eredità (14.000 €).');
    expect(detailOf('sale')).toBeNull();
    expect(detailOf('typed-balance')).toBe('Guarda i saldi dei conti, i prestiti e il valore degli immobili.');
    const unexplained = (typed: Record<string, number>) =>
      describeShockDetail(detectMonthShocks(buildStory({ holdings: [...household(), fund('fondo', 'Fondo', 50000)], typed })).shocks[0]);
    expect(unexplained({ 'etf-mondo': 200 })).toBe('Guarda le quantità degli strumenti e le operazioni del registro.');
    expect(unexplained({ fondo: 20000 })).toBe('Guarda i versamenti registrati in Previdenza.');
  });

  it('is absent when the jolt names no part', () => {
    expect(describeShockDetail({ kind: 'spending', total: 12500, typical: 2500, amount: 10000, rows: [] })).toBeNull();
    expect(describeShockDetail({ kind: 'market', amount: -9600, base: 120000, share: -0.08, movers: [] })).toBeNull();
  });
});

describe('the other jolts of the month', () => {
  it('follow in one sentence, and say nothing when the largest is alone', () => {
    expect(plain(describeShockAlso(detectMonthShocks(story('two-jolts')).shocks))).toBe('Nello stesso mese: i mercati hanno tolto 9600 € agli investimenti (−8,0%).');
    expect(describeShockAlso(detectMonthShocks(story('deed')).shocks)).toBeNull();
    expect(describeShockAlso([])).toBeNull();
  });

  // The jolts told first: the house is at the end of the line.
  it('follow the house bought, which comes first', () => {
    const { shocks, purchases } = detectMonthShocks(story('purchase-with-costs'));
    expect(describeShockAlso(shocks, purchases)).toBe('Nello stesso mese: acquisto di Casa nuova.');
    expect(plain(describeShockAlso(detectMonthShocks(story('two-jolts')).shocks, purchases))).toBe('Nello stesso mese: acquisto di Casa nuova; i mercati hanno tolto 9600 € agli investimenti (−8,0%).');
  });
});

describe('the market sentence', () => {
  it('is a coincidence with its source, never a cause', () => {
    expect(describeMarketFact('le borse sono scese con i nuovi dazi americani')).toBe('È il mese in cui le borse sono scese con i nuovi dazi americani.');
    expect(describeMarketFactSource('cnbc.com')).toBe('Fonte: cnbc.com');
  });
});
