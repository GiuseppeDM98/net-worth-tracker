/**
 * What a surface prints of a stored month note (lib/utils/monthNoteView.ts). Invented figures.
 * Seen red (2026-12-21) with: the body joined without the market sentence; the source kept whenever there is a fact;
 * the app's note accented; the oldest month first; an absent flag read as off, the variable not read; the removal's fields kept by its undo.
 * Seen red (2026-12-23) with: the `try` removed (each of the four broken notes); the removal checked after the build (the removed one).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyMonthNoteEdit, applyMonthNoteRemoval, describeMonthNoteName, describeMonthNotesEyebrow, isMonthNotesShown, monthNoteEditSeed, monthNoteViewOf, toMonthNoteView, visibleMonthNotes,
} from '@/lib/utils/monthNoteView';
import { FACT, FACT_SENTENCE, WRITTEN, appNoteOf, monthNoteOf } from './fixtures/monthNotes';

const plain = (text: string | null | undefined) => text?.replace(/\u00a0/g, ' ');
const NOW = new Date('2027-01-05T10:00:00Z');

describe('a note the model wrote', () => {
  it('prints the code lines, the text with the market sentence, and its source', () => {
    const note = monthNoteOf();
    const view = toMonthNoteView(note)!;
    expect({ ...view, headline: plain(view.headline), detail: plain(view.detail) }).toEqual({
      periodKey: '2026-12', year: 2026, month: 12, period: 'Dicembre 2026', origin: 'ai',
      eyebrow: "Scritta dall'AI", accented: true,
      headline: 'Dicembre 2026: i mercati hanno tolto 9600 € agli investimenti (−8,0%).',
      detail: 'Pesano di più: ETF Mondo (5760 €) e ETF Europa (3840 €).',
      also: null,
      body: `${WRITTEN} ${FACT_SENTENCE}`,
      source: { label: 'Fonte: ansa.it', url: FACT.sourceUrl },
    });
    expect(monthNoteEditSeed(note)).toBe(view.body);
  });

  it('names the house bought in the same month', () => {
    expect(toMonthNoteView(monthNoteOf('purchase-with-costs'))!.also).toMatch(/^Nello stesso mese: acquisto di Casa nuova/);
  });

  it('has no source without a market fact', () => {
    expect(toMonthNoteView(monthNoteOf('market-fall', { marketFact: null }))).toMatchObject({ body: WRITTEN, source: null });
  });

  it('rewritten, is the user text with no accent; the source follows its sentence', () => {
    const kept = monthNoteOf('market-fall', { editedText: `Ho comprato. ${FACT_SENTENCE}` });
    expect(toMonthNoteView(kept)).toMatchObject({ body: kept.editedText, eyebrow: "Scritta dall'AI, testo cambiato", accented: false, origin: 'ai', source: { label: 'Fonte: ansa.it' } });
    expect(monthNoteEditSeed(kept)).toBe(kept.editedText);
    expect(toMonthNoteView(monthNoteOf('market-fall', { editedText: 'Ho comprato.' }))).toMatchObject({ body: 'Ho comprato.', source: null });
  });
});

describe("the app's own note", () => {
  it('has the code lines alone, never accented', () => {
    const note = appNoteOf();
    expect(toMonthNoteView(note)).toMatchObject({ eyebrow: "Rilevato dall'app", accented: false, origin: 'app', body: null, source: null });
    expect(monthNoteEditSeed(note)).toBe('');
  });

  it('takes a text of the user under it', () => {
    expect(toMonthNoteView(appNoteOf({ editedText: 'Il notaio.' }))).toMatchObject({ eyebrow: "Rilevato dall'app, con una nota", accented: false, body: 'Il notaio.' });
  });
});

describe('the list', () => {
  const december = monthNoteOf();
  const january = monthNoteOf('market-fall', { year: 2027, month: 1 });
  const march = monthNoteOf('market-fall', { year: 2026, month: 3 });
  const removed = monthNoteOf('market-fall', { year: 2026, month: 5, removedAt: NOW, removedBy: 'u1' });
  const silent = monthNoteOf('ordinary', { year: 2026, month: 6 });

  it('drops a removed note and one with no jolt, newest month first', () => {
    expect(toMonthNoteView(removed)).toBeNull();
    const views = visibleMonthNotes([march, january, silent, removed, december]);
    expect(views.map((view) => view.periodKey)).toEqual(['2027-01', '2026-12', '2026-03']);
    expect(monthNoteViewOf(views, 2026, 12)?.periodKey).toBe('2026-12');
    expect(monthNoteViewOf(views, 2026, 5)).toBeNull();
  });

  it('takes an edit, a removal and its undo on that month alone', () => {
    const notes = [march, december];
    expect(applyMonthNoteEdit(notes, '2026-12', '  Mio.  ', 'u2', NOW)).toEqual([march, { ...december, editedText: 'Mio.', editedAt: NOW, editedBy: 'u2' }]);
    const without = applyMonthNoteRemoval(notes, '2026-12', true, 'u2', NOW);
    expect(without).toEqual([march, { ...december, removedAt: NOW, removedBy: 'u2' }]);
    expect(applyMonthNoteRemoval(without, '2026-12', false, 'u2', NOW)).toStrictEqual(notes);
  });
});

describe('a note stored without a field the code takes for granted', () => {
  const good = monthNoteOf('market-fall', { year: 2026, month: 3 });
  /** A copy of a stored note, broken by hand: the type forbids what Firestore can hold. */
  const broken = (name: Parameters<typeof monthNoteOf>[0], breakIt: (facts: Record<string, unknown>, primary: Record<string, unknown>) => void) => {
    const note = structuredClone(monthNoteOf(name));
    const facts = note.facts as unknown as Record<string, unknown>;
    breakIt(facts, (facts.shocks as Record<string, unknown>[])[0]);
    return note;
  };
  const withoutFacts = () => {
    const note = structuredClone(monthNoteOf());
    delete (note as Partial<typeof note>).facts;
    return note;
  };

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['facts', withoutFacts],
    ['shocks', () => broken('market-fall', (facts) => delete facts.shocks)],
    ['movers', () => broken('market-fall', (_facts, primary) => delete primary.movers)],
    ['rows', () => broken('deed', (_facts, primary) => delete primary.rows)],
  ])('without «%s» it is skipped alone, and the console names its month only', (_field, note) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(visibleMonthNotes([note(), good]).map((view) => view.periodKey)).toEqual(['2026-03']);
    expect(warn.mock.calls).toEqual([['[month-notes] unreadable note skipped: 2026-12']]);
  });

  it('removed too, it says nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(toMonthNoteView({ ...withoutFacts(), removedAt: NOW, removedBy: 'u1' })).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('where and how the notes are named', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('exist outside the demo and with the AI on; an absent flag is on', () => {
    expect(isMonthNotesShown(true, 'true')).toBe(false);
    expect(isMonthNotesShown(false, 'false')).toBe(false);
    expect(isMonthNotesShown(false, 'true')).toBe(true);
    expect(isMonthNotesShown(false, undefined)).toBe(true);
    vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false');
    expect(isMonthNotesShown(false)).toBe(false);
  });

  it('are named after who wrote them first', () => {
    const nameOf = (note: Parameters<typeof toMonthNoteView>[0]) => describeMonthNoteName(toMonthNoteView(note)!);
    expect(nameOf(monthNoteOf())).toBe("Nota dell'AI su dicembre 2026");
    expect(nameOf(monthNoteOf('market-fall', { editedText: 'Mio.' }))).toBe("Nota dell'AI su dicembre 2026");
    expect(nameOf(appNoteOf())).toBe("Nota dell'app su dicembre 2026");
    expect(describeMonthNotesEyebrow(3)).toBe('Mesi movimentati · 3');
  });
});
