'use client';

/**
 * The controller of a page's rows below `desktop:` (The Closed-Row Rule, since 2026-10-10;
 * doc/guide/motion.md, doc/guide/hall-of-fame.md § Composizione mobile): which tile is open, what
 * the browser remembers, which failed read stays open, and the one `TileCollapse` object each
 * `Tile` receives.
 *
 * What a page does: `const sections = useMobileSections({ route: 'hall-of-fame', sections: ROWS })`,
 * then `collapse={sections.collapse('hof-anni')}` on each row, `restCollapse={sections.collapse(
 * VERDICT_REST_SECTION)}` on the `PageVerdict`, `<PageRest sections={sections} />` after THE tile,
 * and `sections.reveal(id)` from a strip cell. At 1440 `collapse()` is `undefined` and every tile is
 * the tile of today.
 *
 * The verdict's «Il perché» is not a row of the memory (since 2026-12): it is this visit's state,
 * held here while the page (or the tab) stays mounted, so the next visit finds it closed.
 *
 * TWO RULES OF ENGINEERING, both for the React Compiler:
 *   - `collapse(id)` answers the SAME object until that row's `open`, `mounted` or `failed` changes
 *     (the verdict's rest too), or every tile re-renders on every tap. The cache is a state settled DURING render (AGENTS.md § React Compiler and the hooks rules,
 *     pattern 3), never a ref read in render (`react-hooks/refs`).
 *   - a gesture handler is born once per id and holds NO render value that can go stale: it reads
 *     the memory from the store at EVENT time and knows only the key and the defaults it was born
 *     with — both constants of a page (pass a module-level `defaultOpen`: a literal array would be
 *     a new identity every render, every handler reborn, every tile re-rendered). The ids it does
 *     not know are filtered when the memory is READ (`resolveOpenSections`), so a row added later
 *     (Patrimonio's per-loan rows) needs no handler to learn about it.
 */

import { useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import type { TileCollapse } from '@/components/ui/tile';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import {
  mobileSectionsKey,
  nextSectionsForAll,
  parseStoredSections,
  readStoredSections,
  resolveOpenSections,
  sectionPanelId,
  sectionTriggerId,
  subscribeStoredSections,
  VERDICT_REST_SECTION,
  writeStoredSections,
} from '@/lib/utils/mobileSections';
import { describeFailedSections } from '@/lib/utils/statesNarrative';

export interface SectionSpec {
  /** `<pagina>-<slug>`: `hof-anni`. The `section`'s id, the trigger's `<id>-trigger`, the panel's `<id>-panel`. */
  id: string;
  /** The tile's eyebrow — what the failed-reads announcement names. */
  eyebrow: string;
  /** The row's read failed: open on every visit until the reader closes it (never persisted). */
  failed?: boolean;
}

export interface MobileSections {
  /** Below `desktop:`. When false every method is inert and `collapse()` is `undefined`. */
  compact: boolean;
  /** The `TileCollapse` of a row, or of the verdict's rest (the visit's, never remembered); `undefined` at 1440, for an unknown id, and for a `restOnPhoneOnly` rest from 768. */
  collapse(id: string): TileCollapse | undefined;
  /**
   * Opens a row, scrolls it into view and puts the focus on its trigger — what a strip cell does.
   * Rows only: the verdict's rest has no `section` and no `-trigger` (its button carries no id),
   * so a cell that opens it calls `restCollapse.onOpenChange(true)` instead; THE tile is the
   * page's own `onOpen`.
   */
  reveal(id: string): void;
  /** Every row open (the verdict's rest not counted). */
  allOpen: boolean;
  /** «Apri tutte» / «Chiudi tutte»: every row, never the verdict's rest. */
  setAll(open: boolean): void;
  /** The one live sentence for the failed reads (`PageRest`); `null` at 1440 or with nothing failed. */
  announcement: string | null;
  /**
   * Every row's eyebrow by id — what a strip cell announces it opens («, apre Anni»). A page hands
   * it to `VerdictStrip` as `eyebrows`, spreading its own entry for a cell that opens THE tile or
   * no row at all (`{ ...sections.eyebrows, 'panoramica-patrimonio': "l'andamento da inizio anno",
   * perche: 'il perché' }` — the Panoramica adds both, since 2026-10-11).
   * Born here on 2026-10-10 (the retirement): the strip does not know the rows, so without this map
   * a cell fell back to its own label and said «apre Quest'anno».
   */
  eyebrows: Readonly<Record<string, string>>;
}

export interface UseMobileSectionsOptions {
  /** The segment under `/dashboard/` (`hall-of-fame`); the Panoramica uses `panoramica`. */
  route: string;
  /** The tab, where the page has them (`budget`). */
  tab?: string;
  /** The rows, in DOM order. THE tile is not among them: it never closes (The First-Screen Rule). */
  sections: readonly SectionSpec[];
  /** The rows open on a first visit; default none. */
  defaultOpen?: readonly string[];
  /** The id of the verdict's «Il perché»; `<prefisso>-perche` where two verdicts share a DOM. */
  restId?: string;
  /**
   * The verdict is cut below `tablet:` only: from 768 `collapse(restId)` is `undefined` and the
   * sentence is whole, two or three lines that «Il perché» would not shorten (owner, 2026-12-23: Budget,
   * Dividendi, Centri di Costo). The rows are closed on a tablet as everywhere.
   */
  restOnPhoneOnly?: boolean;
}

type SetIds = Dispatch<SetStateAction<ReadonlySet<string>>>;

/** One row's object and what its handler was born with — a different key, defaults or rest id means a new handler. */
interface CachedRow {
  collapse: TileCollapse;
  key: string;
  defaults: readonly string[];
  restId: string;
}

/** The query of Tailwind's `max-tablet:`, for a rest that only a phone cuts (`restOnPhoneOnly`). */
const PHONE_QUERY = '(width < 768px)';

const getServerSnapshot = () => null;
const NO_DEFAULTS: readonly string[] = [];

/** If the focus is inside the panel that is closing, it goes back to the row's trigger. */
function returnFocusFromPanel(id: string): void {
  const panel = document.getElementById(sectionPanelId(id));
  const active = document.activeElement;
  if (!panel || !active || !panel.contains(active)) return;
  document.getElementById(sectionTriggerId(id))?.focus({ preventScroll: true });
}

/**
 * The handler of one row, born once with the page's key and defaults. The memory it edits is
 * read from the store when the gesture happens — never from a render: the list it writes is what
 * the reader chose so far (the memory, or the defaults on a first visit) plus or minus this row.
 * A failed row's auto-open is not in that list, so closing it persists nothing about it.
 */
function createSectionHandler(id: string, key: string, defaults: readonly string[], restId: string, setVisited: SetIds, setDismissed: SetIds) {
  return (nextOpen: boolean): void => {
    if (!nextOpen) returnFocusFromPanel(id);
    // Opened once in this visit: mounted from now on, closed or not (The Closed-Row Rule).
    setVisited((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    // Closing a failed row dismisses its auto-open for this visit; opening it again undoes that.
    setDismissed((prev) => {
      if (nextOpen ? !prev.has(id) : prev.has(id)) return prev;
      const next = new Set(prev);
      if (nextOpen) next.delete(id);
      else next.add(id);
      return next;
    });
    const chosen = new Set(parseStoredSections(readStoredSections(key)) ?? defaults);
    // A device that remembered «Il perché» before 2026-12 forgets it at its first write.
    chosen.delete(restId);
    if (nextOpen) chosen.add(id);
    else chosen.delete(id);
    writeStoredSections(key, chosen);
  };
}

interface RebuildInput {
  known: readonly string[];
  open: ReadonlySet<string>;
  visited: ReadonlySet<string>;
  failed: ReadonlySet<string>;
  key: string;
  defaults: readonly string[];
  restId: string;
  setVisited: SetIds;
  setDismissed: SetIds;
}

/**
 * The cache of rows: the previous map when nothing changed, otherwise a new map that keeps every
 * `TileCollapse` whose `open`/`mounted`/`failed` are unchanged, and every handler born with the
 * same key, defaults and rest id.
 */
function rebuildRows(previous: ReadonlyMap<string, CachedRow>, input: RebuildInput): ReadonlyMap<string, CachedRow> {
  const { known, open, visited, failed, key, defaults, restId, setVisited, setDismissed } = input;
  let changed = previous.size !== known.length;
  const next = new Map<string, CachedRow>();
  for (const id of known) {
    const prev = previous.get(id);
    const isOpen = open.has(id);
    const isMounted = isOpen || visited.has(id);
    const hasFailed = failed.has(id);
    const sameBinding = prev !== undefined && prev.key === key && prev.defaults === defaults && prev.restId === restId;
    if (prev && sameBinding && prev.collapse.open === isOpen && prev.collapse.mounted === isMounted && prev.collapse.failed === hasFailed) {
      next.set(id, prev);
      continue;
    }
    changed = true;
    const onOpenChange = sameBinding ? prev.collapse.onOpenChange : createSectionHandler(id, key, defaults, restId, setVisited, setDismissed);
    next.set(id, { key, defaults, restId, collapse: { id, open: isOpen, mounted: isMounted, failed: hasFailed, onOpenChange } });
  }
  return changed ? next : previous;
}

export function useMobileSections({
  route,
  tab,
  sections,
  defaultOpen = NO_DEFAULTS,
  restId = VERDICT_REST_SECTION,
  restOnPhoneOnly = false,
}: UseMobileSectionsOptions): MobileSections {
  const compact = useCompactLayout();
  const phone = useMediaQuery(PHONE_QUERY);
  const key = mobileSectionsKey(route, tab);
  // The raw string is the snapshot (stable between reads); the parse is this render's.
  const raw = useSyncExternalStore(subscribeStoredSections, () => readStoredSections(key), getServerSnapshot);
  const stored = parseStoredSections(raw);

  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());

  const [restOpen, setRestOpen] = useState(false);

  const rowIds = sections.map((section) => section.id);
  const failedIds = sections.filter((section) => section.failed).map((section) => section.id);
  const failed = new Set(failedIds);
  const open = resolveOpenSections({ stored, known: rowIds, defaults: defaultOpen, failed: failedIds, dismissed });
  const openRows = rowIds.filter((id) => open.has(id));
  const eyebrows = Object.fromEntries(sections.map((section) => [section.id, section.eyebrow]));

  // Pattern (3) of AGENTS.md § React Compiler and the hooks rules: the cache settles during render, before any return.
  const [rowsCache, setRowsCache] = useState<ReadonlyMap<string, CachedRow>>(() => new Map());
  const current = rebuildRows(rowsCache, { known: rowIds, open, visited, failed, key, defaults: defaultOpen, restId, setVisited, setDismissed });
  if (current !== rowsCache) setRowsCache(current);

  // The verdict's rest: this visit's state, never the memory's. Pattern (3) again: ONE object until `open` changes,
  // and its handler is the state's own setter — born once, holding no render value.
  const [restRow, setRestRow] = useState<TileCollapse>(() => ({ id: restId, open: false, mounted: true, failed: false, onOpenChange: setRestOpen }));
  const rest: TileCollapse =
    restRow.id === restId && restRow.open === restOpen ? restRow : { id: restId, open: restOpen, mounted: true, failed: false, onOpenChange: setRestOpen };
  if (rest !== restRow) setRestRow(rest);

  const restCollapse = restOnPhoneOnly && !phone ? undefined : rest;
  const collapse = (id: string): TileCollapse | undefined => (!compact ? undefined : id === restId ? restCollapse : current.get(id)?.collapse);

  // `reveal` closes over nothing that changes on a tap (not `open`, not the cache): a page hands it
  // to its strip as `onOpen`, and a handler reborn on every tap would re-render the verdict and the
  // strip each time. What it needs of the moment it reads from the store. `setAll` may read this
  // render's open rows: `PageRest`, its only holder, re-renders on every tap anyway.
  const reveal = (id: string): void => {
    createSectionHandler(id, key, defaultOpen, restId, setVisited, setDismissed)(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // `scroll-mt-24` on the section keeps the row under the sticky navbar; the focus does not scroll again.
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    document.getElementById(sectionTriggerId(id))?.focus({ preventScroll: true });
  };

  const setAll = (nextOpen: boolean): void => {
    if (!nextOpen) rowIds.forEach(returnFocusFromPanel);
    // Opened once in this visit, a row keeps its content closed. «Apri tutte» opens them all; «Chiudi
    // tutte» must count the rows open at LOAD (the memory, a default, a failed read) as opened too,
    // or their content unmounts with no closing transition (seen on 2026-10-10, the retirement:
    // `visited` starts empty on every mount while `open` comes from the store).
    setVisited((prev) => new Set([...prev, ...(nextOpen ? rowIds : openRows)]));
    // «Chiudi tutte» dismisses every failed row for this visit; «Apri tutte» lets them all open again.
    setDismissed(nextOpen ? new Set() : new Set(failedIds));
    writeStoredSections(key, nextSectionsForAll(rowIds, nextOpen));
  };

  const allOpen = rowIds.every((id) => open.has(id));
  const announcement = compact ? describeFailedSections(sections.filter((section) => section.failed).map((section) => section.eyebrow)) : null;

  return { compact, collapse, reveal, allOpen, setAll, announcement, eyebrows };
}
