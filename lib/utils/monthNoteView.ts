/**
 * A stored month note as a surface prints it. The code's lines are rendered here, at read time, from
 * the note's facts; the body is the model's text or the user's rewrite. Pure.
 */
import type { MonthNote } from '@/types/monthNote';
import { monthPeriodKey } from '@/lib/utils/emailSchedule';
import {
  describeMarketFact, describeMarketFactSource, describeShockAlso, describeShockDetail, describeShockHeadline, describeShockMonth,
} from '@/lib/utils/monthNoteNarrative';

export const MONTH_NOTE_EDIT_MAX_CHARS = 600;

export interface MonthNoteView {
  periodKey: string;
  year: number;
  month: number;
  /** «Dicembre 2026». */
  period: string;
  /** Who wrote the note first: it names the note for good, whoever rewrote it since. */
  origin: MonthNote['origin'];
  eyebrow: string;
  /** The AI's accent: a model's untouched text only (DESIGN.md → The AI-Accent Rule). */
  accented: boolean;
  headline: string;
  detail: string | null;
  also: string | null;
  /** The model's text with the market sentence, or the user's rewrite; null for an untouched `'app'` note. */
  body: string | null;
  /** «Fonte: cnbc.com» while the body carries the market sentence. */
  source: { label: string; url: string } | null;
}

/** True where the notes exist at all: never in demo, never with the AI switched off. */
export function isMonthNotesShown(isDemo: boolean, flag: string | undefined = process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED): boolean {
  return !isDemo && flag !== 'false';
}

function eyebrowOf(note: MonthNote): string {
  const edited = note.editedText !== undefined;
  // The same words for every member: the rewrite may be another member's (decision 126).
  if (note.origin === 'ai') return edited ? "Scritta dall'AI, testo cambiato" : "Scritta dall'AI";
  return edited ? "Rilevato dall'app, con una nota" : "Rilevato dall'app";
}

/** The untouched body: the model's sentences, then the code-placed market sentence. */
function writtenBodyOf(note: MonthNote): string | null {
  const parts = [note.text, note.marketFact ? describeMarketFact(note.marketFact.text) : null].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' ') : null;
}

/** The text «Modifica» opens with. */
export function monthNoteEditSeed(note: MonthNote): string {
  return note.editedText ?? writtenBodyOf(note) ?? '';
}

/**
 * Null for a removed note, for one whose facts hold no jolt, and for one that cannot be rendered: a document stored
 * without a list or an object the code reads into (`facts`, `shocks`, `movers`, `rows`) costs its own month, never the
 * page's other notes. It is no check of the fields: a missing amount does not throw. The warning names the month alone —
 * the note's content is the user's.
 */
export function toMonthNoteView(note: MonthNote): MonthNoteView | null {
  if (note.removedAt) return null;
  try {
    return buildMonthNoteView(note);
  } catch {
    console.warn(`[month-notes] unreadable note skipped: ${note.year}-${note.month}`);
    return null;
  }
}

function buildMonthNoteView(note: MonthNote): MonthNoteView | null {
  const headline = describeShockHeadline(note.facts);
  if (!headline) return null;
  const [primary] = note.facts.shocks;
  const body = note.editedText ?? writtenBodyOf(note);
  const fact = note.marketFact;
  return {
    periodKey: monthPeriodKey(note.year, note.month),
    year: note.year,
    month: note.month,
    period: describeShockMonth(note.year, note.month),
    origin: note.origin,
    eyebrow: eyebrowOf(note),
    accented: note.origin === 'ai' && note.editedText === undefined,
    headline,
    detail: describeShockDetail(primary),
    also: describeShockAlso(note.facts.shocks, note.facts.purchases),
    body,
    // The source follows its sentence: a rewrite that drops the market sentence drops the source with it.
    source: fact && body?.includes(describeMarketFact(fact.text)) ? { label: describeMarketFactSource(fact.sourceDomain), url: fact.sourceUrl } : null,
  };
}

/** Every visible note, newest month first. */
export function visibleMonthNotes(notes: readonly MonthNote[]): MonthNoteView[] {
  return notes
    .map(toMonthNoteView)
    .filter((view): view is MonthNoteView => view !== null)
    .sort((a, b) => b.year - a.year || b.month - a.month);
}

/** The view of one month, or null. */
export function monthNoteViewOf(views: readonly MonthNoteView[], year: number, month: number): MonthNoteView | null {
  return views.find((view) => view.year === year && view.month === month) ?? null;
}

/** A note's accessible name on a surface: «Nota dell'AI su novembre 2024» for a note the model wrote, rewritten or not, «Nota dell'app su …» for the app's. */
export function describeMonthNoteName(view: Pick<MonthNoteView, 'origin' | 'period'>): string {
  return `Nota ${view.origin === 'ai' ? "dell'AI" : "dell'app"} su ${view.period.toLowerCase()}`;
}

/** The sub-eyebrow over a list of annotated months: «Mesi movimentati · 3». */
export function describeMonthNotesEyebrow(count: number): string {
  return `Mesi movimentati · ${count}`;
}

const samePeriod = (note: MonthNote, periodKey: string) => monthPeriodKey(note.year, note.month) === periodKey;

/** The cached list after a saved edit. */
export function applyMonthNoteEdit(notes: readonly MonthNote[], periodKey: string, text: string, uid: string, now: Date): MonthNote[] {
  return notes.map((note) => (samePeriod(note, periodKey) ? { ...note, editedText: text.trim(), editedAt: now, editedBy: uid } : note));
}

/** The cached list after a removal (`removed: true`) or its undo. */
export function applyMonthNoteRemoval(notes: readonly MonthNote[], periodKey: string, removed: boolean, uid: string, now: Date): MonthNote[] {
  return notes.map((note) => {
    if (!samePeriod(note, periodKey)) return note;
    if (removed) return { ...note, removedAt: now, removedBy: uid };
    const kept: MonthNote = { ...note };
    delete kept.removedAt;
    delete kept.removedBy;
    return kept;
  });
}
