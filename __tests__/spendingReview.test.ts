/**
 * The spending review of one closed month (lib/utils/spendingReview.ts): the month's total on the
 * Italian day, the typical month as a median from the first month that holds a row, a category's
 * history by its id, the two thresholds of «risen», what is new and what repeats, the cap on the rows
 * the model reads, the history's floor, and the gate on the model's cuts. Pure: no `vi.mock`; green in
 * `Europe/Rome` and `TZ=UTC`. Every fixture sits at Italian noon except the one beside midnight, which
 * is named by the Italian clock. Figures invented and round.
 *
 * Each rule was seen red by the session that wrote it (2026-11-29): the day read with
 * `toISOString()`; the mean for the median; the history keyed by the folded label; each threshold of
 * «risen» dropped alone; `>` for `>=` on the repeated rows and the no-subcategory test dropped; the
 * committed total summed on the shown rows; a typical month from one month; a clock without the floor;
 * no ceiling on a cut; nothing kept under three cuts; the instalments-only test dropped. What comes
 * back (owner, 2026-11-29) red again at the retirement with the cut's ceiling read without `refunded`.
 */

import { describe, expect, it } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';
import type { Expense } from '@/types/expenses';
import { queryClockOf } from '@/lib/utils/assistantExpenseQueries';
import {
  buildSpendingReview,
  describeCutsClosing,
  describeReviewVerdict,
  keepValidCuts,
  type SpendingCut,
} from '@/lib/utils/spendingReview';

const TODAY = '2026-11-15';
const CLOCK = queryClockOf(TODAY, undefined);
const eur = (value: number) => `${value} €`;

let seq = 0;
/** A spending row at Italian noon of `day`; `amount` is the magnitude, stored negative as the app stores it. */
function spend(day: string, category: string, amount: number, extra: Partial<Expense> = {}): Expense {
  seq += 1;
  return {
    id: `r-${String(seq).padStart(5, '0')}`,
    userId: 'u1',
    type: 'variable',
    categoryId: `cat-${category}`,
    categoryName: category,
    amount: -amount,
    currency: 'EUR',
    date: fromZonedTime(`${day}T12:00:00`, 'Europe/Rome'),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...extra,
  } as Expense;
}

/** The same category at `amount` in each month of `months` (YYYY-MM), on the 10th. */
function monthly(months: string[], category: string, amount: number, extra: Partial<Expense> = {}): Expense[] {
  return months.map((month) => spend(`${month}-10`, category, amount, extra));
}

const JUL_SEP = ['2026-07', '2026-08', '2026-09'];

describe('the month', () => {
  it('leaves out a transfer, an income row and a row at Italian midnight of the 1st of the next month', () => {
    const rows = [
      spend('2026-10-05', 'Spesa', 100),
      spend('2026-10-06', 'Ornitorinco', 9999, { type: 'transfer', amount: 9999 }),
      spend('2026-10-07', 'Stipendio', 2500, { type: 'income', amount: 2500 }),
      spend('2026-10-31', 'Spesa', 50, { date: fromZonedTime('2026-11-01T00:00:00', 'Europe/Rome') }),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    expect(review.total).toBe(100);
    expect(review.rows).toBe(1);
    expect(review.periodKey).toBe('2026-10');
    expect([review.fromIso, review.toIso]).toEqual(['2026-10-01', '2026-10-31']);
  });
});

describe('the history', () => {
  it('counts from the first month with a spending row, an empty month after it at zero, the typical month a median', () => {
    const months = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
    const rows = [
      // October 2025 holds only an income row: the first month of the history is November.
      spend('2025-10-10', 'Stipendio', 2500, { type: 'income', amount: 2500 }),
      ...months.filter((month) => month !== '2026-01').map((month) => spend(`${month}-10`, 'Spesa', 100)),
      spend('2026-01-10', 'Spesa', 1000),
      spend('2026-10-10', 'Spesa', 100),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    // November 2025 → September 2026, March 2026 at zero.
    expect(review.historyMonths).toBe(11);
    // Sorted: 0, nine at 100, 1000 → the median is 100 (the mean would be 172,73).
    expect(review.typicalTotal).toBe(100);
    expect(review.delta).toBe(0);
  });

  it('keeps the history of a category renamed in the month, matched by its id', () => {
    const rows = [
      ...monthly(JUL_SEP, 'Spesa', 90, { categoryId: 'cat-food' }),
      spend('2026-10-10', 'Alimentari', 120, { categoryId: 'cat-food' }),
    ];
    const [line] = buildSpendingReview(rows, 2026, 10, CLOCK).categories;
    expect(line.category).toBe('Alimentari');
    expect(line.typical).toBe(90);
    expect(line.isNew).toBe(false);
  });
});

describe('what rose', () => {
  const rows = [
    ...monthly(JUL_SEP, 'Ristoranti', 100),
    spend('2026-10-10', 'Ristoranti', 130),
    ...monthly(JUL_SEP, 'Vestiti', 200),
    spend('2026-10-10', 'Vestiti', 220),
    ...monthly(JUL_SEP, 'Libri', 85),
    spend('2026-10-10', 'Libri', 100.5),
  ];
  const review = buildSpendingReview(rows, 2026, 10, CLOCK);

  it('130 against an average of 100 has risen', () => {
    expect(review.risen.map((line) => line.category)).toContain('Ristoranti');
  });

  it('220 against 200 has not: 20 € but 10%, below the share', () => {
    expect(review.risen.map((line) => line.category)).not.toContain('Vestiti');
  });

  it('100,50 against 85 has not: 18% but 15,50 €, below the euro', () => {
    expect(review.risen.map((line) => line.category)).not.toContain('Libri');
  });
});

describe('what is new and what repeats', () => {
  it('a category absent from the history is new, one whose history rounds to 0,00 is not', () => {
    const rows = [
      ...monthly(JUL_SEP, 'Spesa', 100),
      spend('2026-08-10', 'Edicola', 0.001),
      spend('2026-10-10', 'Abbonamento', 15),
      spend('2026-10-11', 'Edicola', 3),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    const edicola = review.categories.find((line) => line.category === 'Edicola')!;
    expect(edicola.typical).toBe(0);
    expect(edicola.isNew).toBe(false);
    expect(review.newCategories).toEqual(['Abbonamento']);
  });

  it('four rows in one subcategory repeat, three do not, six with no subcategory do not', () => {
    const consegne = { categoryId: 'cat-cibo', categoryName: 'Cibo', subCategoryId: 'sub-consegne', subCategoryName: 'Consegne a domicilio' };
    const bar = { categoryId: 'cat-cibo', categoryName: 'Cibo', subCategoryId: 'sub-bar', subCategoryName: 'Bar' };
    const rows = [
      ...[1, 2, 3, 4].map((day) => spend(`2026-10-0${day}`, 'Cibo', 20, consegne)),
      ...[5, 6, 7].map((day) => spend(`2026-10-0${day}`, 'Cibo', 5, bar)),
      ...[11, 12, 13, 14, 15, 16].map((day) => spend(`2026-10-${day}`, 'Varie', 10)),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    expect(review.frequent).toEqual([{ label: 'Cibo › Consegne a domicilio', rows: 4, total: 80 }]);
  });
});

describe('the rows the model reads', () => {
  it('450 rows → the first 400 by date, 50 omitted, no committed total', () => {
    const rows = Array.from({ length: 450 }, (_, index) =>
      spend(`2026-10-${String(1 + Math.floor(index / 15)).padStart(2, '0')}`, 'Spesa', 1, { isRecurring: index % 2 === 0 }),
    );
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    expect(review.allRows).toHaveLength(400);
    expect(review.omittedRows).toBe(50);
    expect(review.allRows[0].date).toBe('2026-10-01');
    expect(review.allRows[399].date).toBe('2026-10-27');
    expect(review.committedTotal).toBeNull();
    expect(review.total).toBe(450);
  });

  it('20 rows with two of a series or a plan → their sum is the committed total', () => {
    const rows = [
      ...Array.from({ length: 18 }, (_, index) => spend(`2026-10-${String(index + 1).padStart(2, '0')}`, 'Spesa', 10)),
      spend('2026-10-20', 'Abbonamento', 15, { isRecurring: true }),
      spend('2026-10-21', 'Elettrodomestici', 40, { installmentParentId: 'plan-1' } as Partial<Expense>),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    expect(review.omittedRows).toBe(0);
    expect(review.committedTotal).toBe(55);
  });
});

describe('without enough history', () => {
  it('two months of history: no typical month, nothing new or risen, and the verdict says why', () => {
    const rows = [
      ...monthly(['2026-08', '2026-09'], 'Spesa', 100),
      spend('2026-10-10', 'Spesa', 300),
      spend('2026-10-11', 'Abbonamento', 15),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    expect(review.historyMonths).toBe(2);
    expect(review.typicalTotal).toBeNull();
    expect(review.delta).toBeNull();
    expect(review.newCategories).toEqual([]);
    expect(review.risen).toEqual([]);
    expect(describeReviewVerdict(review, 'ottobre 2026', eur)).toBe(
      'A ottobre 2026 hai speso 315 €. Servono almeno 3 mesi registrati per confrontarlo con il tuo mese tipico.',
    );
  });

  it('the three sentences with a typical month: more, less, the same', () => {
    const history = monthly(JUL_SEP, 'Spesa', 100);
    const more = buildSpendingReview([...history, spend('2026-10-10', 'Spesa', 150)], 2026, 10, CLOCK);
    const less = buildSpendingReview([...history, spend('2026-10-10', 'Spesa', 60)], 2026, 10, CLOCK);
    const same = buildSpendingReview([...history, spend('2026-10-10', 'Spesa', 100.5)], 2026, 10, CLOCK);
    expect(describeReviewVerdict(more, 'ottobre 2026', eur)).toBe('A ottobre 2026 hai speso 150 €: 50 € più del tuo mese tipico (100 €).');
    expect(describeReviewVerdict(less, 'ottobre 2026', eur)).toBe('A ottobre 2026 hai speso 60 €: 40 € meno del tuo mese tipico (100 €).');
    expect(describeReviewVerdict(same, 'ottobre 2026', eur)).toBe('A ottobre 2026 hai speso 100.5 €: come il tuo mese tipico.');
  });
});

describe('the history floor', () => {
  it('with a floor of 2026 the rows of 2025 are out, and the history counts from January', () => {
    const rows = [
      ...monthly(['2025-11', '2025-12'], 'Spesa', 1000),
      ...monthly(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'], 'Spesa', 100),
      spend('2026-10-10', 'Spesa', 100),
    ];
    const review = buildSpendingReview(rows, 2026, 10, queryClockOf(TODAY, 2026));
    expect(review.historyMonths).toBe(9);
    expect(review.typicalTotal).toBe(100);
    expect(review.categories[0].typical).toBe(100);
  });
});

function cut(category: string, monthlySaving: number, title = `Taglio ${category}`): SpendingCut {
  return { title, category, monthlySaving, why: 'perché', how: 'come' };
}

describe('the gate on the cuts', () => {
  const rows = [
    ...[1, 2, 3, 4, 5].map((day) => spend(`2026-10-0${day}`, 'Consegne a domicilio', 20)),
    spend('2026-10-06', 'Abbonamento', 15),
    spend('2026-10-07', 'Ristoranti', 60),
    spend('2026-10-08', 'Vestiti', 80),
    spend('2026-10-09', 'Libri', 30),
    spend('2026-10-10', 'Cinema', 25),
  ];
  const review = buildSpendingReview(rows, 2026, 10, CLOCK);

  it('drops an unknown category, a saving above the month, a zero saving and a repeated category', () => {
    const kept = keepValidCuts(
      [
        cut('Fenicottero', 10),
        cut('Abbonamento', 16),
        cut('Ristoranti', 0),
        cut('consegne a DOMICILIO', 40),
        cut('Consegne a domicilio', 20),
      ],
      review,
    );
    expect(kept.map((line) => [line.category, line.monthlySaving])).toEqual([['Consegne a domicilio', 40]]);
  });

  it('keeps at most five', () => {
    const kept = keepValidCuts(
      [cut('Consegne a domicilio', 40), cut('Abbonamento', 15), cut('Ristoranti', 30), cut('Vestiti', 40), cut('Libri', 10), cut('Cinema', 10)],
      review,
    );
    expect(kept).toHaveLength(5);
  });

  it('one valid cut of eight is one cut', () => {
    const kept = keepValidCuts(
      [cut('Fenicottero', 1), cut('Pangolino', 1), cut('Abbonamento', 99), cut('Libri', -5), cut('Cinema', 0), cut('Vestiti', 500), cut('Altro', 3), cut('Libri', 12)],
      review,
    );
    expect(kept).toEqual([cut('Libri', 12)]);
  });
});

describe('instalments are never a cut', () => {
  it('a category whose month is one «Mutuo 500 €» instalment is debt-only and its cut dropped; debt beside a fixed row is not', () => {
    const rows = [
      spend('2026-10-05', 'Mutuo', 500, { type: 'debt' }),
      spend('2026-10-06', 'Casa', 200, { type: 'debt' }),
      spend('2026-10-07', 'Casa', 80, { type: 'fixed' }),
    ];
    const review = buildSpendingReview(rows, 2026, 10, CLOCK);
    const byName = new Map(review.categories.map((line) => [line.category, line]));
    expect(byName.get('Mutuo')!.debtOnly).toBe(true);
    expect(byName.get('Casa')!.debtOnly).toBe(false);
    expect(keepValidCuts([cut('Mutuo', 100), cut('Casa', 50)], review).map((line) => line.category)).toEqual(['Casa']);
  });
});

// Owner, 2026-11-29 (phase F): a purchase made for someone else comes back — as a row «Fuori dal budget»
// or as an income row of the same subcategory — and what comes back is never a cut.
describe('what comes back is never a cut', () => {
  const income = (day: string, category: string, amount: number, subCategoryName: string) =>
    spend(day, category, -amount, { type: 'income', subCategoryId: `sub-${subCategoryName}`, subCategoryName });
  const forOthers = { subCategoryId: 'sub-altri', subCategoryName: 'Acquisto per altri' };
  const altroMonth = () => [
    spend('2026-10-05', 'Altro', 100, forOthers),
    spend('2026-10-06', 'Altro', 50, forOthers),
    spend('2026-10-07', 'Altro', 40, { excludeFromBudget: true }),
    spend('2026-10-08', 'Altro', 20, { subCategoryId: 'sub-varie', subCategoryName: 'Varie' }),
    income('2026-10-09', 'Stipendio', 2000, 'Salario'),
  ];

  it('the rows «Fuori dal budget» and the refunded subcategory, up to the refund, leave only the rest to cut', () => {
    const review = buildSpendingReview([...altroMonth(), income('2026-10-20', 'Rimborsi', 120, 'Acquisto per altri')], 2026, 10, CLOCK);
    const altro = review.categories.find((line) => line.category === 'Altro')!;
    expect(altro.month).toBe(210);
    expect(altro.refunded).toBe(160);
    expect(review.refunds).toEqual([{ label: 'Rimborsi › Acquisto per altri', subCategory: 'Acquisto per altri', total: 120 }]);
    expect(keepValidCuts([cut('Altro', 60)], review)).toEqual([]);
    expect(keepValidCuts([cut('Altro', 50)], review).map((line) => line.monthlySaving)).toEqual([50]);
  });

  it('a refund larger than the spending covers that subcategory only: the rest of the category stays the ceiling', () => {
    const review = buildSpendingReview([...altroMonth(), income('2026-10-20', 'Rimborsi', 1000, 'Acquisto per altri')], 2026, 10, CLOCK);
    const altro = review.categories.find((line) => line.category === 'Altro')!;
    expect(altro.refunded).toBe(190);
    expect(keepValidCuts([cut('Altro', 25)], review)).toEqual([]);
  });

  it('without a refund only the row «Fuori dal budget» comes back', () => {
    const review = buildSpendingReview(altroMonth(), 2026, 10, CLOCK);
    expect(review.categories.find((line) => line.category === 'Altro')!.refunded).toBe(40);
    expect(review.refunds).toEqual([]);
  });
});

// The line under the cuts (owner, 2026-12-07): the sum, its share of the month's spending, and what the
// month would have put aside — never a percentage of a saving that is not there.
describe('the closing line under the cuts', () => {
  const salary = (amount: number) => spend('2026-10-07', 'Stipendio', amount, { type: 'income', amount });
  const reviewOf = (spending: number, income: number | null) =>
    buildSpendingReview([spend('2026-10-05', 'Svago', spending), ...(income === null ? [] : [salary(income)])], 2026, 10, CLOCK);
  /** The two parts as the one sentence a reader meets. */
  const closingOf = (review: ReturnType<typeof reviewOf>, cuts: Parameters<typeof describeCutsClosing>[1]) => {
    const { total, effect } = describeCutsClosing(review, cuts, 'ottobre', eur);
    return effect === null ? total : `${total} ${effect}`;
  };

  it('a month that saved: the share of the spending, the euro, how much more, the rate before and after', () => {
    const review = reviewOf(2000, 3200);
    expect(review.income).toBe(3200);
    expect(closingOf(review, [cut('Svago', 100), cut('Svago', 80)])).toBe(
      'In tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre. '
      + 'Con questi tagli avresti messo da parte 1380 € invece di 1200 €, il 15% in più: '
      + 'il tasso di risparmio sarebbe salito dal 37,5% al 43,1%.',
    );
  });

  it('without income the line stops at the share of the spending', () => {
    expect(closingOf(reviewOf(2000, null), [cut('Svago', 180)])).toBe(
      'In tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre.',
    );
  });

  it('a month closed in deficit says where it would have closed, with no percentage of a saving', () => {
    expect(closingOf(reviewOf(2000, 1700), [cut('Svago', 180)])).toBe(
      'In tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre. '
      + 'Con questi tagli ottobre si sarebbe chiuso a −120 € invece di −300 €.',
    );
    expect(closingOf(reviewOf(2000, 1900), [cut('Svago', 180)])).toContain('si sarebbe chiuso a +80 € invece di −100 €.');
  });

  it('a month that saved less than one euro is read as one that saved nothing', () => {
    const line = closingOf(reviewOf(2000, 2000.4), [cut('Svago', 180)]);
    expect(line).toContain('si sarebbe chiuso a +180.4 € invece di +0.4 €.');
    expect(line).not.toContain('in più');
  });

  it('the articles follow the figures as printed: «l\'8%», «lo 0,4%», «dall\'8,0% all\'11,0%»', () => {
    // 160 of 2000 is 8%; 2000 spent of 2174 earned leaves 174, the 8,0%: with 65,14 more, the 11,0%.
    expect(closingOf(reviewOf(2000, 3200), [cut('Svago', 160)])).toContain(", l'8% delle spese di ottobre.");
    expect(closingOf(reviewOf(2000, 3200), [cut('Svago', 8)])).toContain(', lo 0,4% delle spese di ottobre.');
    expect(closingOf(reviewOf(2000, 2174), [cut('Svago', 65.14)])).toContain(
      "il tasso di risparmio sarebbe salito dall'8,0% all'11,0%.",
    );
  });

  it('comes in two parts — the figures, then the sentence — and without income there is no sentence', () => {
    expect(describeCutsClosing(reviewOf(2000, 1700), [cut('Svago', 180)], 'ottobre', eur)).toEqual({
      total: 'In tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre.',
      effect: 'Con questi tagli ottobre si sarebbe chiuso a −120 € invece di −300 €.',
    });
    expect(describeCutsClosing(reviewOf(2000, null), [cut('Svago', 180)], 'ottobre', eur).effect).toBeNull();
  });
});
