import type { ReactNode } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Narrative } from '@/lib/utils/narrative';
import { sectionPanelId, sectionTriggerId } from '@/lib/utils/mobileSections';
import { HeadingText } from '@/components/ui/heading-text';
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NarrativeSegments, NarrativeText } from '@/components/ui/narrative-text';
import { useRowAnswer } from '@/components/ui/row-answers';
import { CLOSED_ANSWER_CLASS, ASIDE_YIELDS_TO_ANSWER_CLASS } from '@/lib/utils/tabletComposition';
import { AI_GENERATED_EYEBROW_CLASS, AI_GENERATED_SURFACE_CLASS } from '@/lib/constants/aiAccent';

/**
 * A row of the small-screen composition, as `useMobileSections().collapse(id)` hands it to a
 * tile (The Closed-Row Rule, since 2026-10-10; doc/guide/motion.md). The same object until the
 * row changes.
 */
export interface TileCollapse {
  /** The `section`'s id; the trigger is `<id>-trigger`, the panel `<id>-panel`. */
  id: string;
  open: boolean;
  /** Open now, or opened once in this visit: the content is in the DOM and stays. */
  mounted: boolean;
  /** The read behind the tile failed: red eyebrow, open on every visit until dismissed. */
  failed: boolean;
  onOpenChange(open: boolean): void;
}

interface TileBaseProps {
  /** The tile's question, as the small uppercase label. */
  eyebrow: string;
  /** Short context on the right of the eyebrow (a period, a count, a scope). */
  aside?: ReactNode;
  /**
   * What a CLOSED row says beside its eyebrow, in words — «per mese», «3 note» — never an amount
   * nor a count of figures (The Closed-Row Rule). Ignored without `collapse`.
   */
  asideWhenClosed?: string;
  /** The one-line reading under the eyebrow: the answer in words, before the numbers. */
  reading?: Narrative | null;
  /** Optional accessible label for the section; defaults to the eyebrow. */
  ariaLabel?: string;
  /**
   * What the model wrote (DESIGN.md → The AI-Accent Rule, 2026-11-07): the 1px accent border at rest,
   * the glow on hover, the eyebrow in the accent — the words unchanged, so the accessible name is.
   * Never on a tile that only ASKS the model («Applica», «Chiedi una modifica»).
   */
  generated?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * A tile is either the open tile of every width (an optional anchor `id`) or a row of the phone
 * composition, whose `section` takes `collapse.id`: passing both ids is a type error.
 */
type TileProps = TileBaseProps &
  ({ collapse: TileCollapse; id?: never } | { collapse?: undefined; id?: string });

/**
 * A text action inside a tile's 11px footer («Aggiungi conto», «Mostra tutte», a link to the
 * page that owns the depth): the words stay 11px, the TARGET does not — 32px on a pointer (the
 * dense-list floor), 44px on touch — through vertical padding folded back by a negative margin,
 * so the footer's rhythm is unchanged (measured 75×17 and 60×17 on 2026-09-14).
 */
export const TILE_FOOTER_ACTION_CLASS =
  'inline-flex min-h-8 -my-2 items-center text-foreground underline-offset-2 hover:underline [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:-my-3.5';

/**
 * The eyebrow every tile, every hero and the compact page header share. `tile-eyebrow` is the costume's
 * hook (its heading face, globals.css → Theme costume); the colour is a costume token with today's ink as
 * its fallback, a utility, so a caller's colour (`text-destructive`, the AI accent) still wins through `cn()`.
 */
export const TILE_EYEBROW_CLASS =
  'tile-eyebrow text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--costume-eyebrow-color,var(--muted-foreground))]';

/** A smaller eyebrow for labels INSIDE a tile (a KPI name, a list title). */
export const TILE_SUB_EYEBROW_CLASS =
  'text-[9px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

/**
 * Grid-cell wrapper for a tile: the tile stretches to the row height so `mt-auto` footers
 * align across a row. Pair with the desktop span (`desktop:col-span-N`). Never an `order-*`: the
 * DOM order is the reading order on every width (DESIGN.md → The First-Screen Rule).
 */
export const TILE_CELL_CLASS = 'flex min-w-0 [&>section]:flex-1';

/**
 * The cell of a ROW of the composition: below `desktop:` it does not stretch, or at 768 a closed
 * row beside an open one would be pulled to the open one's height and read as an empty card
 * (2026-10-10). At 1440 it is `TILE_CELL_CLASS`.
 */
export const TILE_ROW_CELL_CLASS = `${TILE_CELL_CLASS} max-desktop:self-start`;

/**
 * A column of tiles inside the 12-column grid, from `desktop:`; below it the wrapper is `contents` and
 * its tiles are items of the grid again, in the DOM's order. Two such columns (or a column beside a
 * single cell) END ON ONE LINE (owner, 2026-11-23): the last cell of each takes TILE_COLUMN_END_CLASS,
 * so the shorter column's last tile grows — rows at the top, the one-line footer on the bottom edge.
 */
export const TILE_COLUMN_CLASS = 'contents desktop:flex desktop:flex-col desktop:gap-3';
export const TILE_COLUMN_END_CLASS = 'desktop:flex-1';

/**
 * The block of a tile that the verdict's strip already prints, hidden wherever the strip is drawn —
 * below `desktop:`, the tablet included since 2026-10-16 (The Lifted-Figure Rule:
 * on a tablet the tile was whole beside the strip and the same figures read twice): a key from `liftedBlocks(strip, section)` takes this class. The
 * convention for a page tile that lifts (first used by the Panoramica): the tile takes
 * `liftedFigures?: readonly K[]` with `K` the union of its block names, and its module exports
 * `isXLiftedBlock(b: string): b is K`, the guard that narrows the `string[]` of `liftedBlocks`
 * at the call site. Only the repeated figure hides; the rest of the block stays (2026-10-10).
 */
export const LIFTED_FIGURE_CLASS = 'max-desktop:hidden';

/** The card every tile and every error notice is made of. */
export const TILE_SURFACE_CLASS = 'flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-sm';

/**
 * A closed row's answer, in the landscape index only (`CLOSED_ANSWER_CLASS`): the words shrink and end
 * in «…» when a name the reader typed is long, the figure never does (owner, 2026-10-16) — at most half
 * the row, so the eyebrow keeps its words.
 */
function RowAnswerText({ segments }: { segments: Narrative }) {
  return (
    <span className={cn(CLOSED_ANSWER_CLASS, 'max-w-[176px] items-baseline')}>
      {segments.map((segment, i) => {
        // Each segment is a flex item, where a space at its edge would collapse: the answers are written
        // as words and a figure with no space between, and the gap is drawn here — except after an
        // elision, which binds to the figure («all'11%», «l'8%»).
        const gap = i > 0 && !/['’]\s*$/.test(segments[i - 1].text) ? 'ml-[0.3em]' : undefined;
        // The drawn gap is no space to a screen reader, which would read «Auto Narvalo29%»: a hidden one.
        const spoken = gap && <span className="sr-only"> </span>;
        return segment.mono ? (
          <span key={i} className={cn('shrink-0', gap)}>
            {spoken}
            <NarrativeSegments segments={[{ ...segment, text: segment.text.trim() }]} figureClassName="font-medium" />
          </span>
        ) : (
          <span key={i} className={cn('min-w-0 truncate', gap)}>
            {spoken}
            {segment.text.trim()}
          </span>
        );
      })}
    </span>
  );
}

/** The curve of every row's opening: the 400/35 spring over 300 ms (`--ease-spring`, globals.css). */
const ROW_MOTION_CLASS = 'motion-safe:duration-300 motion-safe:ease-spring';

/**
 * Eyebrow and aside share a row's width, each shrinking to its longest word and no further: neither runs
 * over the other, neither is squeezed into a column. A name the reader typed may be one word the row has
 * no width for («Fondo_Pensione_…»): that one breaks inside.
 */
const rowTextClass = (text: string) => (/\S{19}/.test(text) ? 'min-w-24 wrap-anywhere' : 'min-w-min');

interface TileRowShellProps {
  collapse: TileCollapse;
  /** The trigger's label, already styled — the eyebrow, or an error notice's red eyebrow with its icon. */
  eyebrow: ReactNode;
  ariaLabel: string;
  asideWhenClosed?: string;
  /**
   * The words beside the eyebrow while OPEN — a text aside stays in the trigger row at every state
   * (seen on 2026-10-10: moved into the panel it was clipped under the trigger and jumped on every
   * tap). A control cannot sit inside the button: it goes in the panel, first row.
   */
  asideWhenOpen?: string;
  /** `alert` on an error notice that is the page's live node; absent = a region named by `ariaLabel`. */
  role?: 'alert';
  /** The row's surface wears the AI accent (`Tile`'s `generated`). */
  generated?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * The shape of a closed-or-open row, shared by `Tile` and `ErrorNotice` so the census and the
 * specs read ONE contract (`scripts/mobileCensus.mjs`, `isClosedRow`): `section.rounded-2xl[id]`
 * → `h3 > button[aria-expanded][aria-controls=<id>-panel]`, then the panel.
 *
 * Radix's `Collapsible` gives the trigger its toggle and `data-state`; its `CollapsibleContent` is
 * NOT used — it unmounts the children when closed and offers no closing transition — so the panel
 * is a `grid-rows-[0fr] → [1fr]` of our own, `inert` while closed, with no `role` (the `section`
 * is already the landmark; a `region` per panel would double them, up to sixteen on the
 * Panoramica). `aria-controls` is written on the button AFTER Radix's spread, which would
 * otherwise name its own `contentId`.
 */
export function TileRowShell({ collapse, eyebrow, ariaLabel, asideWhenClosed, asideWhenOpen, role, generated, className, children }: TileRowShellProps) {
  const { id, open } = collapse;
  const asideText = open ? asideWhenOpen : asideWhenClosed;
  // The landscape index's answer (`RowAnswers`, components/ui/row-answers.tsx): closed rows only, and
  // never on a failed read, whose red eyebrow is the whole message.
  const pageAnswer = useRowAnswer(id);
  const answer = open || collapse.failed ? null : pageAnswer;
  return (
    <Collapsible open={open} onOpenChange={collapse.onOpenChange} asChild>
      <section id={id} role={role} aria-label={ariaLabel} data-tile="" data-generated={generated ? '' : undefined} className={cn(TILE_SURFACE_CLASS, 'scroll-mt-24', generated && AI_GENERATED_SURFACE_CLASS, className)}>
        <h3 className="m-0">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              id={sectionTriggerId(id)}
              aria-expanded={open}
              aria-controls={sectionPanelId(id)}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[var(--costume-tile-radius,var(--radius-2xl))] px-5 py-2 text-left active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {eyebrow}
              <span className="flex min-w-min items-center justify-end gap-2">
                {asideText && <span className={cn('text-right text-[10px] text-muted-foreground', rowTextClass(asideText), answer && ASIDE_YIELDS_TO_ANSWER_CLASS)}>{asideText}</span>}
                {answer && <RowAnswerText segments={answer} />}
                <ChevronDown
                  className={cn('h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform', ROW_MOTION_CLASS, open && 'rotate-180')}
                  aria-hidden="true"
                />
              </span>
            </button>
          </CollapsibleTrigger>
        </h3>
        <div
          id={sectionPanelId(id)}
          data-state={open ? 'open' : 'closed'}
          inert={!open}
          className={cn('grid motion-safe:transition-[grid-template-rows]', ROW_MOTION_CLASS, open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
        >
          {/* The panel is there, the content is not until the first opening (The Closed-Row Rule):
              a never-opened row has an EMPTY panel. `min-h-0` with `overflow-hidden`: the child of a
              `0fr` track does not shrink below its min-content without it. The padding sits on the
              GRANDCHILD, or it stays visible at 0fr. */}
          {collapse.mounted && (
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col px-5 pb-5">{children}</div>
            </div>
          )}
        </div>
      </section>
    </Collapsible>
  );
}

/**
 * One tile of a redesigned page (DESIGN.md → §5 Tile). Every tile answers ONE question: the
 * eyebrow names it, the reading answers it in a sentence, the body shows the numbers. The
 * shell is the app's card (bg-card, 1px border, 16px radius, the Lift shadow) written as a
 * naked `section` so the tile controls its own flex column — `mt-auto` footers rely on it.
 *
 * With `collapse` (below `desktop:`, from `useMobileSections`) the tile is a ROW (The Closed-Row
 * Rule): the eyebrow becomes the trigger, `asideWhenClosed` stands beside it while closed and a
 * text `aside` while open (a control aside opens the panel instead), and the reading and the
 * children mount on the first opening and stay (`TileRowShell`). Without it, the tile of every
 * width — nothing changes at 1440.
 */
export function Tile(props: TileProps) {
  const { eyebrow, aside, asideWhenClosed, reading, ariaLabel, generated, className, children, collapse } = props;

  if (collapse) {
    // A text aside keeps its place beside the eyebrow, open or closed; a control (NoteTile's
    // «Aggiungi») cannot nest in the trigger and opens the panel instead.
    const asideText = typeof aside === 'string' ? aside : undefined;
    const asideControl = asideText === undefined ? aside : undefined;
    // The red of a failed read wins over the accent of a generated row.
    const label = (
      <span className={cn(TILE_EYEBROW_CLASS, 'flex items-center gap-1.5', rowTextClass(eyebrow), generated && !collapse.failed && AI_GENERATED_EYEBROW_CLASS, collapse.failed && 'text-destructive')}>
        {collapse.failed && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
        <span className="min-w-0"><HeadingText text={eyebrow} /></span>
        {collapse.failed && <span className="sr-only">, lettura fallita</span>}
      </span>
    );
    return (
      <TileRowShell
        collapse={collapse}
        eyebrow={label}
        ariaLabel={ariaLabel ?? eyebrow}
        asideWhenClosed={asideWhenClosed}
        asideWhenOpen={asideText}
        generated={generated}
        className={className}
      >
        {asideControl && <div className="mb-1 flex justify-end text-[10px] text-muted-foreground">{asideControl}</div>}
        {reading && <NarrativeText segments={reading} className="text-[13px] leading-[1.45] text-foreground" />}
        {children}
      </TileRowShell>
    );
  }

  return (
    <section id={props.id} aria-label={ariaLabel ?? eyebrow} data-tile="" data-generated={generated ? '' : undefined} className={cn(TILE_SURFACE_CLASS, 'p-5', generated && AI_GENERATED_SURFACE_CLASS, className)}>
      {/* The head wraps: an aside that carries controls (a pill, a select, two actions) drops under the
          eyebrow on a phone instead of pushing the tile past the viewport. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1.5">
        {/* A heading, not a paragraph: a page of nine tiles listed two headings (the title and the
            verdict) to a screen reader, which navigates a long page by them. `h3` under the verdict's
            `h2`; the class carries every metric, so nothing changes on screen. */}
        <h3 className={cn(TILE_EYEBROW_CLASS, generated && AI_GENERATED_EYEBROW_CLASS)}><HeadingText text={eyebrow} /></h3>
        {aside && <div className="min-w-0 max-w-full shrink-0 text-[10px] text-muted-foreground">{aside}</div>}
      </div>
      {reading && (
        <NarrativeText segments={reading} className="mt-2 text-[13px] leading-[1.45] text-foreground" />
      )}
      {children}
    </section>
  );
}
