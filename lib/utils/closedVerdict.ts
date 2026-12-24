/**
 * What a phone's CLOSED verdict is (DESIGN.md → The Binding-Clause Rule, amended 2026-12): the
 * headline, and its first sentence only when that sentence carries a figure the strip does not
 * print and fits `LEAD_MAX_CHARS`. `composeClosedVerdict` applies it on the PAGE — the one place
 * that holds both the builder's model and the strip; `closedVerdictViolations` is what each
 * builder's test asserts empty. Pure and SDK-free.
 */
import { narrativeToText, splitVerdict, type Narrative, type NarrativeSegment, type PageVerdictModel } from '@/lib/utils/narrative';
import { formatStripFigure, type StripFigure } from '@/lib/utils/verdictStrip';

/** The longest first sentence a phone keeps under the title (owner, 2026-12-05). */
export const LEAD_MAX_CHARS = 160;
/** The binding line under the strip: its length and how many figures it may hold (owner, 2026-12-05). */
export const BINDING_LINE_MAX_CHARS = 90;
export const BINDING_LINE_MAX_FIGURES = 2;

/** A figure's identity: no sign, no «~», no spaces, no zero-only decimals («3000,00 €» = «3000 €»). */
export function figureKey(text: string): string {
  return text
    .replace(/^[~+−-]+/, '')
    .replace(/\s+/g, '')
    .replace(/,0+(?=\D|$)/, '');
}

/** A `mono` segment that holds a number — a bare year is a date, not a figure. */
export function isFigureSegment(segment: NarrativeSegment): boolean {
  return segment.mono === true && /\d/.test(segment.text) && !/^(19|20)\d{2}$/.test(segment.text.trim());
}

/** How many cells print each figure. */
function stripKeys(strip: readonly StripFigure[]): Map<string, number> {
  const keys = new Map<string, number>();
  for (const figure of strip) {
    const segment = formatStripFigure(figure);
    if (segment) keys.set(figureKey(segment.text), (keys.get(figureKey(segment.text)) ?? 0) + 1);
  }
  return keys;
}

/**
 * Whether the lead says a figure no cell prints. Equal figures count as one, whatever they measure,
 * but a cell stands for ONE occurrence (owner, 2026-12-23): «le azioni 3,3 pp più e le obbligazioni
 * 3,3 pp meno» beside a cell that prints the first keeps its second.
 */
function carriesNewFigure(lead: Narrative, strip: readonly StripFigure[]): boolean {
  const unread = stripKeys(strip);
  return lead.filter(isFigureSegment).some((segment) => {
    const key = figureKey(segment.text);
    const cells = unread.get(key) ?? 0;
    unread.set(key, cells - 1);
    return cells <= 0;
  });
}

/** How many characters a sentence prints: what `LEAD_MAX_CHARS` is compared with. */
export function plainLength(narrative: Narrative): number {
  return narrativeToText(narrative).trim().length;
}

/**
 * The model a phone draws, from the builder's and the page's strip. Never lengthens a lead and
 * never undoes a builder's cut: it only turns a lead into «title only». The SAME object comes
 * back when nothing changes, so a page that composes in render re-renders nothing.
 */
export function composeClosedVerdict(verdict: PageVerdictModel, strip: readonly StripFigure[]): PageVerdictModel {
  if (strip.length === 0 || verdict.staysWhole) return verdict;

  const lead = verdict.leadLength === undefined ? verdict.sentence : verdict.sentence.slice(0, verdict.leadLength);
  if (lead.length === 0) return verdict;
  // A binding clause in view is never sent behind the tap without its line.
  if (lead.some((segment) => segment.binding) && !verdict.bindingLine?.length) return verdict;
  if (plainLength(lead) <= LEAD_MAX_CHARS && carriesNewFigure(lead, strip)) return verdict;

  return verdict.titleOnlyRestLabel
    ? { ...verdict, leadLength: 0, restLabel: verdict.titleOnlyRestLabel }
    : { ...verdict, leadLength: 0 };
}

/** «a», «a e b», «a, b e c» — the label of «Il perché» from what stands behind it; `null` with nothing. */
export function restLabelOf(parts: readonly (string | null | false | undefined)[]): string | null {
  const named = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  if (named.length === 0) return null;
  if (named.length === 1) return named[0];
  return `${named.slice(0, -1).join(', ')} e ${named[named.length - 1]}`;
}

/**
 * The cut of a page with no strip — and Storico's, which has one, without a last year (owner, 2026-12-24) —, dropped while the
 * whole paragraph fits `LEAD_MAX_CHARS`: there «Il perché» takes 44px to hide a line or two (owner, 2026-12-23).
 * Called by the builder, on the model it has already cut.
 */
export function cutOnlyWhenLong(verdict: PageVerdictModel): PageVerdictModel {
  if (verdict.leadLength === undefined || plainLength(verdict.sentence) > LEAD_MAX_CHARS) return verdict;
  return { headline: verdict.headline, tone: verdict.tone, sentence: verdict.sentence };
}

export type ClosedVerdictViolation =
  | 'cut-cancelled'
  | 'cut-off-boundary'
  | 'lead-too-long'
  | 'lead-repeats-strip'
  | 'lead-without-figure'
  | 'title-only-without-strip'
  | 'missing-rest-label'
  | 'binding-line-too-long'
  | 'binding-line-figures'
  | 'binding-line-orphan';

/**
 * What a COMPOSED model breaks (pass `composeClosedVerdict(verdict, strip)`), for a page with
 * data; an empty state is not passed (The First-Screen Rule keeps it whole).
 */
export function closedVerdictViolations(model: PageVerdictModel, strip: readonly StripFigure[]): ClosedVerdictViolation[] {
  const found: ClosedVerdictViolation[] = [];
  const line = model.bindingLine?.length ? model.bindingLine : null;

  const behindTheCut = model.leadLength === undefined ? [] : model.sentence.slice(model.leadLength);
  if (behindTheCut.some((segment) => segment.binding) && !line) found.push('cut-cancelled');

  const split = splitVerdict(model);
  const hasLead = split.lead.length > 0;
  const hasRest = split.rest.length > 0;
  const leadText = narrativeToText(split.lead).trim();

  if (hasLead && hasRest && !/[.!?…]$/.test(leadText)) found.push('cut-off-boundary');
  if (leadText.length > LEAD_MAX_CHARS) found.push('lead-too-long');
  if (strip.length > 0 && hasLead && !model.staysWhole && !carriesNewFigure(split.lead, strip)) found.push('lead-repeats-strip');
  if (strip.length === 0 && hasLead && hasRest && !split.lead.some(isFigureSegment)) found.push('lead-without-figure');
  if (strip.length === 0 && !hasLead && hasRest) found.push('title-only-without-strip');
  if (hasRest && !split.restLabel) found.push('missing-rest-label');

  if (line) {
    if (plainLength(line) > BINDING_LINE_MAX_CHARS) found.push('binding-line-too-long');
    if (line.filter(isFigureSegment).length > BINDING_LINE_MAX_FIGURES) found.push('binding-line-figures');
    if (!model.sentence.some((segment) => segment.binding)) found.push('binding-line-orphan');
  }
  return found;
}
