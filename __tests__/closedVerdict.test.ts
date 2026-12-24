/**
 * lib/utils/closedVerdict.ts — what a phone's closed verdict is (DESIGN.md → The Binding-Clause Rule): the page's
 * composer keeps the first sentence only while it says a figure the strip does not and fits 160 characters; the
 * checker names what a composed model breaks. Invented, round figures.
 *
 * Seen red on 2026-12-23: the 160-character case with `<` in place of `<=`; the «2026» case without the year
 * exclusion of `isFigureSegment`; the «short uncut sentence» case without the `hasRest` guard of `lead-without-figure`; the
 * «1,05%» case with the tail's lookahead dropped from `figureKey`.
 */
import { describe, expect, it } from 'vitest';
import {
  cutOnlyWhenLong,
  BINDING_LINE_MAX_CHARS,
  LEAD_MAX_CHARS,
  closedVerdictViolations,
  composeClosedVerdict,
  restLabelOf,
} from '@/lib/utils/closedVerdict';
import { narrativeToText, type Narrative, type PageVerdictModel } from '@/lib/utils/narrative';
import type { StripFigure } from '@/lib/utils/verdictStrip';

/** 70 characters, two figures. */
const LEAD: Narrative = [
  { text: 'In quel mese il patrimonio è salito di ' },
  { text: '+9840 €', mono: true, sign: 'positive' },
  { text: ', ossia il ' },
  { text: '+4,2%', mono: true, sign: 'positive' },
  { text: ' in più.' },
];
const REST: Narrative = [{ text: ' Il ' }, { text: '2026', mono: true }, { text: ' è finora il secondo anno migliore.' }];

const AMOUNT: StripFigure = { label: "Quest'anno", value: 9840, format: 'signed-currency', opens: 'anni' };
const PERCENT: StripFigure = { label: 'Da inizio anno', value: 4.2, format: 'signed-percent', opens: 'mesi' };
const ABSENT: StripFigure = { label: 'Risparmio', value: null, format: 'currency', opens: 'risparmio', reason: 'non misurato' };

function model(overrides: Partial<PageVerdictModel> = {}): PageVerdictModel {
  return {
    headline: 'Il tuo mese migliore è ottobre 2025.',
    tone: 'positive',
    sentence: [...LEAD, ...REST],
    leadLength: LEAD.length,
    restLabel: "l'anno in corso",
    ...overrides,
  };
}

/** A sentence of exactly `length` characters that carries «+4,2%» and ends on a full stop. */
function sentenceOf(length: number): Narrative {
  const figure = { text: '+4,2%', mono: true };
  return [{ text: 'a'.repeat(length - figure.text.length - 1) }, figure, { text: '.' }];
}

/** A lead of one figure alone. */
const leadWith = (text: string, extra: Partial<Narrative[number]> = {}): Narrative => [{ text: 'Vale ' }, { text, mono: true, ...extra }, { text: '.' }];

describe('restLabelOf', () => {
  it('should join what stands behind the tap as an Italian list, the absent parts dropped', () => {
    expect(restLabelOf([])).toBeNull();
    expect(restLabelOf([null, false, undefined, ''])).toBeNull();
    expect(restLabelOf(['il mese migliore', false])).toBe('il mese migliore');
    expect(restLabelOf(['il mese migliore', "l'ultimo anno"])).toBe("il mese migliore e l'ultimo anno");
    expect(restLabelOf(['la crescita', null, 'il mese migliore', "l'ultimo anno"])).toBe("la crescita, il mese migliore e l'ultimo anno");
  });
});

describe('composeClosedVerdict', () => {
  // Seen red on 2026-12-23 with the cells read as a set of figures.
  it('should let a cell stand for one figure of the lead, not for another subject\'s equal one', () => {
    const gap = (label: string): StripFigure => ({ label, value: 3.3, format: 'pp', opens: label });
    const lead: Narrative = [{ text: 'Le azioni pesano ' }, { text: '3,3 pp', mono: true }, { text: ' più e le obbligazioni ' }, { text: '3,3 pp', mono: true }, { text: ' meno.' }];
    const verdict = model({ sentence: [...lead, ...REST], leadLength: lead.length });
    expect(composeClosedVerdict(verdict, [gap('Azioni sopra')])).toBe(verdict);
    expect(composeClosedVerdict(verdict, [gap('Azioni sopra'), gap('Obbligazioni sotto')]).leadLength).toBe(0);
  });

  // Seen red on 2026-12-24 with `{ ...verdict, leadLength: 0 }` returned always.
  it('should name the button with the title-only label when the whole sentence goes behind it, and only then', () => {
    const verdict = model({ titleOnlyRestLabel: "il record e l'anno in corso" });
    const dropped = composeClosedVerdict(verdict, [AMOUNT, PERCENT]);
    expect(dropped.leadLength).toBe(0);
    expect(dropped.restLabel).toBe("il record e l'anno in corso");
    expect(composeClosedVerdict(model(), [AMOUNT, PERCENT]).restLabel).toBe("l'anno in corso");
    expect(composeClosedVerdict(verdict, [AMOUNT])).toBe(verdict);
    expect(verdict.restLabel).toBe("l'anno in corso");
  });

  // Seen red on 2026-12-24 with `staysWhole` ignored by the composer, then by the checker.
  it('should leave whole a sentence its builder keeps in view, and hold it to the length alone', () => {
    const line = model({ sentence: leadWith('+9840 €'), leadLength: undefined, restLabel: undefined, staysWhole: true });
    expect(composeClosedVerdict(line, [AMOUNT])).toBe(line);
    expect(closedVerdictViolations(line, [AMOUNT])).toEqual([]);
    expect(closedVerdictViolations(model({ sentence: sentenceOf(161), leadLength: undefined, restLabel: undefined, staysWhole: true }), [AMOUNT])).toEqual(['lead-too-long']);
  });

  it('should answer the same object when the lead says a figure the strip does not', () => {
    const verdict = model();
    expect(narrativeToText(LEAD)).toHaveLength(70);
    expect(composeClosedVerdict(verdict, [AMOUNT])).toBe(verdict);
  });

  it('should leave the title alone when the strip prints every figure of the lead, and change nothing else', () => {
    const verdict = model();
    expect(composeClosedVerdict(verdict, [AMOUNT, PERCENT])).toEqual({ ...verdict, leadLength: 0 });
  });

  it('should keep a lead of 160 characters and drop one of 161', () => {
    const fits = sentenceOf(LEAD_MAX_CHARS);
    const long = sentenceOf(LEAD_MAX_CHARS + 1);
    const kept = model({ sentence: [...fits, ...REST], leadLength: fits.length });
    expect(composeClosedVerdict(kept, [AMOUNT])).toBe(kept);
    expect(composeClosedVerdict(model({ sentence: [...long, ...REST], leadLength: long.length }), [AMOUNT]).leadLength).toBe(0);
  });

  it('should count the trimmed text: a lead of 160 characters and a trailing space stays', () => {
    const padded: Narrative = [...sentenceOf(LEAD_MAX_CHARS), { text: ' ' }];
    const verdict = model({ sentence: [...padded, ...REST], leadLength: padded.length });
    expect(composeClosedVerdict(verdict, [AMOUNT])).toBe(verdict);
  });

  it('should drop a lead whose only figure is a bare year', () => {
    const lead = leadWith('2026');
    expect(composeClosedVerdict(model({ sentence: [...lead, ...REST], leadLength: lead.length }), [AMOUNT]).leadLength).toBe(0);
  });

  it.each([
    ['3000 €', { ...AMOUNT, value: 3000, decimals: 2, format: 'currency' } as StripFigure],
    ['−120 €', { ...AMOUNT, value: 120 } as StripFigure],
    ['5000 €', { ...AMOUNT, value: 5000, format: 'approx-currency' } as StripFigure],
  ])('should read «%s» as the figure the strip already prints', (text, cell) => {
    const lead = leadWith(text);
    expect(composeClosedVerdict(model({ sentence: [...lead, ...REST], leadLength: lead.length }), [cell]).leadLength).toBe(0);
  });

  it('should not read «1,05%» as «15%»: only a zero-only decimal tail is dropped', () => {
    const lead = leadWith('1,05%');
    const verdict = model({ sentence: [...lead, ...REST], leadLength: lead.length });
    expect(composeClosedVerdict(verdict, [{ ...PERCENT, value: 15, decimals: 0 }])).toBe(verdict);
  });

  it('should answer the same object on a page with no strip, and for a title the builder already left alone', () => {
    const repeated = model({ sentence: [...leadWith('+9840 €'), ...REST], leadLength: 3 });
    const titleOnly = model({ leadLength: 0 });
    expect(composeClosedVerdict(repeated, [])).toBe(repeated);
    expect(composeClosedVerdict(titleOnly, [AMOUNT])).toBe(titleOnly);
  });

  it('should send an uncut long sentence behind the tap', () => {
    const verdict = model({ sentence: sentenceOf(200), leadLength: undefined });
    expect(composeClosedVerdict(verdict, [AMOUNT]).leadLength).toBe(0);
  });

  it('should never drop a lead that holds a binding clause while no line stands for it', () => {
    const lead = leadWith('+9840 €', { binding: true });
    const bare = model({ sentence: [...lead, ...REST], leadLength: lead.length });
    const lined = { ...bare, bindingLine: [{ text: 'Tasse già tolte.' }] };
    expect(composeClosedVerdict(bare, [AMOUNT])).toBe(bare);
    expect(composeClosedVerdict({ ...bare, bindingLine: [] }, [AMOUNT]).leadLength).toBe(lead.length);
    expect(composeClosedVerdict(lined, [AMOUNT]).leadLength).toBe(0);
    expect(composeClosedVerdict(lined, [PERCENT])).toBe(lined);
  });

  it('should keep a lead with a figure when every cell of the strip is absent', () => {
    const verdict = model();
    expect(composeClosedVerdict(verdict, [ABSENT])).toBe(verdict);
  });
});

describe('cutOnlyWhenLong', () => {
  it('should leave a paragraph of 160 characters whole and keep the cut of one of 161', () => {
    const lead = sentenceOf(100);
    const cutAt = (total: number) => model({ sentence: [...lead, ...sentenceOf(total - 100)], leadLength: lead.length, restLabel: 'il resto' });
    const whole = cutAt(LEAD_MAX_CHARS);
    expect(cutOnlyWhenLong(whole)).toEqual({ headline: whole.headline, tone: whole.tone, sentence: whole.sentence });
    const long = cutAt(LEAD_MAX_CHARS + 1);
    expect(cutOnlyWhenLong(long)).toBe(long);
  });
});

describe('closedVerdictViolations', () => {
  const BINDING_REST: Narrative = [{ text: ' Hai pagato ' }, { text: '300 €', mono: true, binding: true }, { text: ' di tasse.' }];
  const bound = (overrides: Partial<PageVerdictModel> = {}) => model({ sentence: [...LEAD, ...BINDING_REST], restLabel: 'le tasse', ...overrides });
  const line = (length: number): Narrative => [{ text: 'a'.repeat(length) }];

  it('should answer an empty list for a model that respects everything', () => {
    expect(closedVerdictViolations(model(), [AMOUNT])).toEqual([]);
    expect(closedVerdictViolations(model({ leadLength: 0 }), [AMOUNT, PERCENT])).toEqual([]);
    expect(closedVerdictViolations(bound({ bindingLine: [{ text: 'Tasse: ' }, { text: '300 €', mono: true }] }), [AMOUNT])).toEqual([]);
  });

  it('should accept a short uncut sentence with no figure on a page with no strip', () => {
    const verdict = model({ sentence: [{ text: 'Nessun obiettivo ha una scadenza.' }], leadLength: undefined, restLabel: undefined });
    expect(closedVerdictViolations(verdict, [])).toEqual([]);
  });

  it('should name a cut that a binding clause cancels', () => {
    expect(closedVerdictViolations(bound(), [AMOUNT])).toEqual(['cut-cancelled']);
  });

  it('should name a cut that is not on a full stop', () => {
    const lead: Narrative = [{ text: 'Vale ' }, { text: '+4,2%', mono: true }, { text: ';' }];
    expect(closedVerdictViolations(model({ sentence: [...lead, ...REST], leadLength: 3 }), [AMOUNT])).toEqual(['cut-off-boundary']);
  });

  it('should name a lead past 160 characters', () => {
    const at = (length: number) => closedVerdictViolations(model({ sentence: sentenceOf(length), leadLength: undefined }), []);
    expect(at(200)).toEqual(['lead-too-long']);
    expect(at(LEAD_MAX_CHARS)).toEqual([]);
  });

  it('should name a kept lead that says nothing the strip does not', () => {
    const lead = leadWith('+9840 €', { binding: true });
    const kept = composeClosedVerdict(model({ sentence: [...lead, ...REST], leadLength: lead.length }), [AMOUNT]);
    expect(closedVerdictViolations(kept, [AMOUNT])).toEqual(['lead-repeats-strip']);
  });

  it('should ask a figure of a cut lead, and a sentence of the title, on a page with no strip', () => {
    const words: Narrative = [{ text: 'Sei in rotta.' }];
    expect(closedVerdictViolations(model({ sentence: [...words, ...REST], leadLength: 1 }), [])).toEqual(['lead-without-figure']);
    expect(closedVerdictViolations(model({ leadLength: 0 }), [])).toEqual(['title-only-without-strip']);
  });

  it('should name a rest with no label', () => {
    expect(closedVerdictViolations(model({ restLabel: undefined }), [AMOUNT])).toEqual(['missing-rest-label']);
  });

  it('should name a binding line that is too long, holds three figures, or stands for no clause', () => {
    const figure = { text: '10 €', mono: true };
    expect(closedVerdictViolations(bound({ bindingLine: line(BINDING_LINE_MAX_CHARS + 1) }), [AMOUNT])).toEqual(['binding-line-too-long']);
    expect(closedVerdictViolations(bound({ bindingLine: line(BINDING_LINE_MAX_CHARS) }), [AMOUNT])).toEqual([]);
    expect(closedVerdictViolations(bound({ bindingLine: [figure, { text: ', ' }, figure, { text: ' e ' }, figure] }), [AMOUNT])).toEqual(['binding-line-figures']);
    expect(closedVerdictViolations(model({ bindingLine: line(20) }), [AMOUNT])).toEqual(['binding-line-orphan']);
  });
});
