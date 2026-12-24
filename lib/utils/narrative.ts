/**
 * The shape every rule-generated sentence takes: a list of segments where prose stays prose
 * and figures are flagged `mono` (set in Geist Mono) and optionally signed (coloured as a gain
 * or a loss). Page modules (`overviewNarrative.ts`, the next `*Narrative.ts`) build these;
 * `components/ui/narrative-text.tsx` renders them. Kept SDK-free so a server can build one.
 */

export interface NarrativeSegment {
  text: string;
  /** Set the segment in the numeric face (Geist Mono). */
  mono?: boolean;
  /** Colour the segment as a gain or a loss; absent = inherit. */
  sign?: 'positive' | 'negative';
  /**
   * A clause that changes the meaning of a figure already printed (the tax on a sale, the base
   * a return was measured on, a scheduled amount inside a total): it never goes behind a tap on
   * a phone, so a `binding` segment past the verdict's cut cancels the cut unless the model carries
   * its `bindingLine` (DESIGN.md → The Binding-Clause Rule).
   */
  binding?: boolean;
}

export type Narrative = NarrativeSegment[];

/** The tone of a page verdict — colours only the headline's full stop (DESIGN.md → Page Verdict). */
export type VerdictTone = 'positive' | 'neutral' | 'warning' | 'negative';

/** What every page's `build*Verdict` returns and `PageVerdict` renders. */
export interface PageVerdictModel {
  headline: string;
  tone: VerdictTone;
  sentence: Narrative;
  /**
   * How many segments of `sentence` make its FIRST sentence — what a phone shows under the title,
   * the rest going behind «Il perché». `0` = title only; absent = no cut. A builder sets it only
   * on a sentence boundary («; il» becomes «. Il», at 1440 too). On a page with a strip the page
   * may lower it to `0` (`composeClosedVerdict`, lib/utils/closedVerdict.ts): the first sentence
   * stays only when it carries a figure the strip does not print and fits 160 characters.
   */
  leadLength?: number;
  /**
   * What the rest is about, for the button that opens it: «Il perché · l'anno e il mese in corso».
   * Set it whenever a rest can exist — also with no `leadLength`, when the page has a strip.
   */
  restLabel?: string;
  /**
   * The label of «Il perché» when the page's strip sends the WHOLE sentence behind it
   * (`composeClosedVerdict`); absent, `restLabel` names it. Read by the composer only.
   */
  titleOnlyRestLabel?: string;
  /**
   * The sentence is one line (two at most on a phone) and stays in view beside a strip, even when it says no new figure: «Il perché»
   * would take more room than the line it hides (owner, 2026-12-24). Read by the composer and its checker.
   */
  staysWhole?: boolean;
  /**
   * The binding clause in one line — at most 90 characters and two figures, written by the
   * builder, never by a model: drawn under the strip, where the verdict is cut, while the `binding`
   * segments it stands for wait behind «Il perché» (The Binding-Clause Rule). The email, the PDF
   * and the Assistente never read it: their sentence is whole.
   */
  bindingLine?: Narrative;
}

export interface SplitVerdict {
  /** The first sentence (or the whole paragraph when there is no cut). */
  lead: Narrative;
  /** What goes behind «Il perché»; empty when there is nothing to hide. */
  rest: Narrative;
  /** The button's label; `null` when `rest` is empty — no button, no «Il perché». */
  restLabel: string | null;
  /** The model's binding line, when a `binding` segment is in `rest`; `null` otherwise. */
  bindingLine: Narrative | null;
}

/**
 * Where the phone cuts a verdict (The Binding-Clause Rule).
 *
 * Without a `leadLength` nothing is cut. With one, the lead is the first `leadLength` segments
 * and the rest follows. A `binding` segment past the cut — a clause that changes the meaning of a
 * printed figure — is never hidden alone: the model's `bindingLine` stands for it under the strip
 * and is handed back, or, without one, the cut is cancelled and the whole paragraph is the lead.
 * `leadLength: 0` is a real value (title only), never a missing one: the check is on
 * `undefined`, never on falsiness.
 */
export function splitVerdict(model: PageVerdictModel): SplitVerdict {
  const whole: SplitVerdict = { lead: model.sentence, rest: [], restLabel: null, bindingLine: null };
  if (model.leadLength === undefined) return whole;

  const lead = model.sentence.slice(0, model.leadLength);
  const rest = model.sentence.slice(model.leadLength);
  if (rest.length === 0) return whole;

  const line = model.bindingLine?.length ? model.bindingLine : null;
  const bindingBehind = rest.some((segment) => segment.binding);
  // A clause that changes a printed figure is never behind a tap ALONE: its line stands for it
  // under the strip, or the cut is cancelled.
  if (bindingBehind && !line) return whole;

  return { lead, rest, restLabel: model.restLabel ?? null, bindingLine: bindingBehind ? line : null };
}

/** Plain-text rendering, for tests and accessible names. */
export function narrativeToText(narrative: Narrative): string {
  return narrative.map((segment) => segment.text).join('');
}
