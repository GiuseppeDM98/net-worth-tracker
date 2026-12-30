/**
 * The words of an absence, and the one decision that keeps the three apart
 * (DESIGN.md → **The Absence-Has-Three-Names Rule**).
 *
 * A tile that cannot answer must say WHICH of three things happened — nothing is recorded ·
 * something is, and it is zero · the read failed — because the three ask the reader for three
 * different actions, and printing a zero for any of the other two is the one thing a tracker
 * must never do.
 *
 * What lives here is only what is CROSS-PAGE: the failed read (whose sentence is the same shape
 * on every surface) and the precedence between waiting and failing. The other two names are a
 * page's own words and stay in its `*Narrative.ts` — a shared module writing «Nessuno strumento
 * registrato» would be copy about Patrimonio living outside Patrimonio.
 *
 * Pure: no Firebase, no DOM, no `chartService`. Tested clause by clause.
 */

/** Which of the three absences a surface is in. Never widen this to a boolean. */
export type AbsenceKind = 'missing' | 'zero' | 'failed';

/** What a data-backed surface is doing right now. */
export type SurfaceState = 'loading' | 'failed' | 'ready';

export interface SurfaceStateInput {
  /** The query is in flight — a first fetch OR a retry. */
  loading: boolean;
  /** The query has settled on an error, or returned nothing where something was required. */
  failed: boolean;
}

/**
 * A wait is not a failure, and a failure is not a wait.
 *
 * The precedence matters: React Query re-enters `isLoading` while it retries, and a retry is an
 * attempt rather than a verdict — so `loading` wins. What this function exists to stop is the
 * opposite collapse, `loading || !data`, which renders the skeleton forever when the fetch has
 * failed (the Panoramica did exactly that until 2026-09-01).
 */
export function resolveSurfaceState({ loading, failed }: SurfaceStateInput): SurfaceState {
  if (loading) return 'loading';
  if (failed) return 'failed';
  return 'ready';
}

// ── A failed read ───────────────────────────────────────────────────────────

/** The eyebrow of a failure with no single subject — a whole page's one payload. */
export const READ_FAILURE_EYEBROW = 'Lettura fallita';

/** What a failed read left alone, when the surface names nothing more precise. */
const UNTOUCHED_DEFAULT = 'Nessun dato registrato è stato toccato.';

/** The way out, said only where no «Riprova» says it: that button rereads without a reload. */
const RELOAD_HINT = 'Ricarica la pagina per riprovare.';

/** The default second sentence of a failure with nothing to retry. */
export const READ_FAILURE_REASSURANCE = `${RELOAD_HINT} ${UNTOUCHED_DEFAULT}`;

/** The label of the action of a failure that can re-run its query. */
export const RETRY_LABEL = 'Riprova';

/** The action of a failure with nothing to retry: the installed app's window has no reload button. */
export const RELOAD_LABEL = 'Ricarica';

/** The same action while it runs. */
export const RETRYING_LABEL = 'Riprovo…';

/** Code that did not download — a chart's, or a whole «Dettaglio»'s: the figures around it were read. */
export const CHUNK_FAILURE_MESSAGE = {
  chart: 'Il grafico non si è scaricato.',
  section: 'Questa parte della pagina non si è scaricata.',
} as const;
export const CHUNK_FAILURE_HINT = 'Se «Riprova» non basta, ricarica la pagina.';

export interface ReadFailureInput {
  /**
   * What could not be read, as the tile's eyebrow names it («Classi», «Rendimento»). Absent on
   * a failure that takes the verdict's place, where the page itself is the subject.
   */
  subject?: string;
  /**
   * What is missing because of it, in one sentence. REQUIRED, and deliberately so: a generic
   * fallback would have to guess the Italian agreement of a subject it does not know, and a
   * sentence that claims nothing is worse than no sentence at all. The caller knows what it lost.
   */
  consequence: string;
  /**
   * What was NOT touched, when the surface can name it more precisely than the default. This is
   * the sentence that stops a reader reaching for a backup.
   */
  untouched?: string;
  /** Whether the surface can actually re-run the query; without it the notice offers «Ricarica». */
  canRetry?: boolean;
}

export interface ReadFailureNotice {
  eyebrow: string;
  message: string;
  reassurance: string;
  /** `null` when the surface has nothing to retry: `ErrorNotice` then offers the page's reload. */
  retryLabel: string | null;
}

/** The two sentences every failed read speaks, in the product's own words. */
export function describeReadFailure({
  subject,
  consequence,
  untouched,
  canRetry = false,
}: ReadFailureInput): ReadFailureNotice {
  return {
    eyebrow: subject ? `${subject} · lettura fallita` : READ_FAILURE_EYEBROW,
    message: consequence,
    reassurance: canRetry
      ? untouched || UNTOUCHED_DEFAULT
      : untouched
        ? `${RELOAD_HINT} ${untouched}`
        : READ_FAILURE_REASSURANCE,
    retryLabel: canRetry ? RETRY_LABEL : null,
  };
}

/**
 * The ONE announcement of a phone's failed reads (`PageRest`'s live region): below `desktop:` the
 * rows are closed and each `ErrorNotice` is silent (`live={false}`), so three failures are one
 * sentence instead of three alerts. «Una sezione non è stata letta: Benchmark.» · «2 sezioni non
 * sono state lette: Benchmark, Contributi.» · `null` when nothing failed — the node empties.
 */
export function describeFailedSections(eyebrows: readonly string[]): string | null {
  if (eyebrows.length === 0) return null;
  if (eyebrows.length === 1) return `Una sezione non è stata letta: ${eyebrows[0]}.`;
  return `${eyebrows.length} sezioni non sono state lette: ${eyebrows.join(', ')}.`;
}

const TIME_FORMAT = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
const DAY_FORMAT = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' });

/**
 * When the surface last held real figures — the footer of a failed read.
 *
 * `null` when there has never been a successful read: the clause disappears rather than
 * printing «mai» beside a failure, which reads as a second fault (the Narrative Honesty Rule).
 */
export function describeLastSuccessfulRead(at: Date | null, now: Date): string | null {
  if (!at) return null;

  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate();

  const when = sameDay ? 'oggi' : DAY_FORMAT.format(at);
  return `Ultima lettura riuscita: ${when} alle ${TIME_FORMAT.format(at)}`;
}

// ── The last known figures, while the fresh ones are in flight ──────────────

/** Italy's clock and calendar for the freshness reading, whatever the machine's zone. */
const ITALY_ZONE = 'Europe/Rome';
const ITALY_TIME_FORMAT = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: ITALY_ZONE });
const ITALY_DAY_FORMAT = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: ITALY_ZONE });
const ITALY_ISO_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: ITALY_ZONE });

/** The Italian calendar day as `YYYY-MM-DD` (`en-CA` prints ISO order). No Firebase import here. */
function italyIsoDay(date: Date): string {
  return ITALY_ISO_DAY_FORMAT.format(date);
}

/** The calendar day before an ISO day, in UTC arithmetic so a DST edge cannot skip a day. */
function previousIsoDay(isoDay: string): string {
  const [year, month, day] = isoDay.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

export interface FreshnessInput {
  /** When the oldest figure on screen was read; `null` when nothing on screen is old. */
  updatedAt: Date | null;
  /** The reread of that figure got no answer. */
  isUnanswered?: boolean;
  now: Date;
}

/**
 * The header's reading while the page shows the last KNOWN figures and rereads them
 * (the query cache survives a reload, so the page paints before the fresh read lands).
 *
 * «Aggiornato alle 18:42, sto rileggendo…» — the hour alone on the same Italian calendar day,
 * «ieri» the day before, the date further back. First person, like every other sentence the app
 * says about what it is doing. When the reread gets no answer the figures stay and the end changes: «…, il server non ha
 * risposto.» `null` when nothing is old: the clause disappears, it is never
 * padded with a placeholder (the Narrative Honesty Rule).
 */
export function describeFreshness({ updatedAt, isUnanswered = false, now }: FreshnessInput): string | null {
  if (!updatedAt) return null;

  const day = italyIsoDay(updatedAt);
  const today = italyIsoDay(now);
  const isRecent = day === today || day === previousIsoDay(today);
  // The header's line is one, and cut on a phone: with a date the longer end leaves no room for the hour.
  if (isUnanswered && !isRecent) return `Aggiornato il ${ITALY_DAY_FORMAT.format(updatedAt)}, il server non ha risposto.`;
  const when = day === today ? '' : isRecent ? ' ieri' : ` il ${ITALY_DAY_FORMAT.format(updatedAt)}`;
  return `Aggiornato${when} alle ${ITALY_TIME_FORMAT.format(updatedAt)}, ${isUnanswered ? 'il server non ha risposto.' : 'sto rileggendo…'}`;
}
