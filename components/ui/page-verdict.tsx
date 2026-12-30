import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { splitVerdict, type PageVerdictModel, type VerdictTone } from '@/lib/utils/narrative';
import { sectionPanelId } from '@/lib/utils/mobileSections';
import { NarrativeSegments, NarrativeText } from '@/components/ui/narrative-text';
import { VerdictSkeletonHeadline, VerdictSkeletonLines } from '@/components/ui/tile-grid-skeleton';
import type { TileCollapse } from '@/components/ui/tile';
import { HeadingText } from '@/components/ui/heading-text';

/**
 * A verdict not here yet: the wait (the skeleton's silhouette) or the read that failed (the
 * page's `ErrorNotice`, in the verdict's place). See `PageVerdictProps.pending`.
 */
export type PendingVerdict = { kind: 'loading' } | { kind: 'failed'; notice: ReactNode };

interface PageVerdictProps {
  verdict: PageVerdictModel;
  /** Accessible name of the section — what the verdict is about ("Verdetto del mese"). */
  ariaLabel: string;
  /**
   * The verdict is being read, or its read failed (2026-10-12; doc/guide/stati.md): the same `section`
   * renders the `axis` slot where the title will leave it — with `kind: 'loading'` between the
   * headline's line and the sentence's two (`VerdictSkeleton`'s), with `kind: 'failed'` before
   * the notice — so a period picker in the slot is the SAME element in every state and keeps the
   * focus of the gesture that asked for the new period (Tracciamento, Divisione). `verdict` is
   * not read while this is set; a page passes its last one or an empty model.
   */
  pending?: PendingVerdict;
  /**
   * The page's axis below `desktop:` (a period picker), right under the title: at 1440 the page
   * mounts a second instance of the same control where it stands today (`hidden desktop:block`
   * on the three Cashflow tabs, the same state prop), as `PageHeader` does with its `actions`.
   */
  axis?: ReactNode;
  /** `<VerdictStrip>`: the figures of the first screen, hidden from `desktop:` by the strip itself. */
  strip?: ReactNode;
  /**
   * A caption that qualifies the figures (the scheduled amount inside a total), rendered at every
   * width: after the strip below `desktop:`, under the paragraph at 1440. A page that wants it on
   * a phone only passes it with `sections.compact`.
   */
  scope?: ReactNode;
  /**
   * The verdict's «Il perché», the visit's state in the page's controller
   * (`useMobileSections().collapse(VERDICT_REST_SECTION)`). Without it the whole `sentence` is
   * printed and `leadLength`, `restLabel` and `bindingLine` are ignored: the Assistente at every width, a page
   * that cuts on a phone only from `tablet:` (`restOnPhoneOnly`), every page at 1440.
   */
  restCollapse?: TileCollapse;
  /**
   * The verdict is cut as `restCollapse` cuts it while closed, before anything can open it (the Panoramica's stage, rendered on
   * the server): «Il perché» is words in the button's own box, so the page's button takes its place and nothing moves.
   */
  restHeld?: boolean;
}

/** The trigger's box, the same whether it opens (the page) or cannot yet (`restHeld`). */
const REST_TRIGGER_CLASS = 'flex min-h-11 w-full items-center justify-between gap-3 text-left text-[13px] font-medium text-foreground desktop:hidden';

/**
 * The headline of a redesigned page (DESIGN.md → §5 Page Verdict): the verdict in one sentence,
 * the facts in the next. The tone only colours the headline's full stop — a whole coloured
 * headline would shout, and the figures in the sentence already carry their own sign colours.
 * Every page's narrative module (`overviewNarrative.ts`, `patrimonioNarrative.ts`) returns this
 * shape; no component writes copy.
 */
const TONE_DOT_CLASS: Record<VerdictTone, string> = {
  positive: 'text-positive',
  neutral: 'text-muted-foreground',
  warning: 'text-warning-foreground',
  negative: 'text-destructive',
};

const SENTENCE_CLASS = 'text-[14px] leading-[1.6] text-muted-foreground desktop:text-[15px]';

/**
 * The verdict, in ONE DOM in reading order on every width — no `order-*`, no `contents`
 * (DESIGN.md → The First-Screen Rule and Page Verdict): title → axis → first sentence → strip →
 * binding line → scope → «Il perché» → the rest. Below `desktop:` the first sentence stands alone and the rest
 * opens under the button (The Binding-Clause Rule, `splitVerdict`). At 1440 the controller hands
 * the page no `restCollapse` (`useMobileSections` answers `undefined` there, and from `tablet:` on a page
 * that cuts on a phone only), so the first branch below renders the whole sentence in one `<p>`; the `desktop:` classes of the split branch keep it right
 * for a caller that passes `restCollapse` at any width (the strip and the button hidden, the two
 * inline spans reading as the paragraph).
 *
 * The scope is the one slot rendered twice: below `desktop:` it follows the strip, at 1440 it
 * closes the paragraph — and no single position in the sequence is both, since between the
 * first sentence and the rest it would split the paragraph at 1440. A caption, never a control,
 * so the duplicate carries no id and no focus.
 *
 * `pending` keeps the tree's shape: the `section`, then the headline's place, then the axis slot,
 * then the body — the axis is child number two in every state, so React keeps its element.
 */
export function PageVerdict({ verdict, ariaLabel, axis, strip, scope, restCollapse, restHeld = false, pending }: PageVerdictProps) {
  const headline = verdict.headline.endsWith('.') ? verdict.headline.slice(0, -1) : verdict.headline;
  const split = restCollapse || restHeld ? splitVerdict(verdict) : null;
  const restOpen = restCollapse?.open ?? false;
  const hasRest = split !== null && split.rest.length > 0;
  const restTrigger = (
    <>
      <span>Il perché{split?.restLabel ? ` · ${split.restLabel}` : ''}</span>
      <ChevronDown
        className={cn('h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring', restOpen && 'rotate-180')}
        aria-hidden="true"
      />
    </>
  );

  if (pending) {
    return (
      <section aria-label={ariaLabel} className="flex max-w-[920px] flex-col gap-2" style={{ viewTransitionName: 'page-verdict' }}>
        {pending.kind === 'loading' ? <VerdictSkeletonHeadline /> : null}
        {axis && <div className="desktop:hidden">{axis}</div>}
        {pending.kind === 'loading' ? <VerdictSkeletonLines /> : pending.notice}
      </section>
    );
  }

  return (
    // `page-verdict` is the region a page scene morphs into the next page's verdict (globals.css →
    // Page scene); the loading skeleton reserves the same name so the morph has a target on landing.
    <section aria-label={ariaLabel} className="flex max-w-[920px] flex-col gap-2" style={{ viewTransitionName: 'page-verdict' }}>
      {/* `costume-heading`: a costume theme's heading face (globals.css → Theme costume); its figures stay mono. */}
      <h2 className="costume-heading text-[24px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground desktop:text-[30px]">
        <HeadingText text={headline} />
        <span className={TONE_DOT_CLASS[verdict.tone]} aria-hidden="true">
          .
        </span>
      </h2>
      {axis && <div className="desktop:hidden">{axis}</div>}
      {split === null ? (
        <>
          {/* One block, as in the cut below: the strip has its own margin, and the section's gap would add to it. */}
          <div>
            <NarrativeText segments={verdict.sentence} className={SENTENCE_CLASS} />
            {strip}
          </div>
          {scope && <div className="desktop:hidden">{scope}</div>}
          {scope && <div className="hidden desktop:block">{scope}</div>}
        </>
      ) : (
        // A fragment around one `div`, the shape of the branch above: a phone turned on its side goes from one to
        // the other, and the strip stays the SAME element with the focus on its cell.
        <>
          {/* A `div`, not a `p`: the strip and the button are blocks inside the paragraph's flow. */}
          <div className={SENTENCE_CLASS}>
            {split.lead.length > 0 && (
              <span>
                <NarrativeSegments segments={split.lead} />
              </span>
            )}
            {strip}
            {split.bindingLine && (
              // The binding clause in one line (The Binding-Clause Rule): outside «Il perché», open or
              // closed; never at 1440, where the paragraph is whole.
              <div data-verdict-binding="" className="my-1.5 desktop:hidden">
                <NarrativeText segments={split.bindingLine} className="text-[13px] leading-[1.45] text-muted-foreground" figureClassName="font-medium" />
              </div>
            )}
            {scope && <div className="desktop:hidden">{scope}</div>}
            {hasRest && restCollapse && (
              <button
                type="button"
                aria-expanded={restOpen}
                aria-controls={sectionPanelId(restCollapse.id)}
                onClick={() => restCollapse.onOpenChange(!restOpen)}
                className={cn(REST_TRIGGER_CLASS, 'active:bg-muted')}
              >
                {restTrigger}
              </button>
            )}
            {hasRest && !restCollapse && <div className={REST_TRIGGER_CLASS}>{restTrigger}</div>}
            {hasRest && (
              // Inline at 1440 (the paragraph of today); a block under the button on a phone, and
              // hidden there while closed — the text is in the DOM at every width.
              <span
                id={restCollapse ? sectionPanelId(restCollapse.id) : undefined}
                data-state={restOpen ? 'open' : 'closed'}
                className={restOpen ? 'max-desktop:mt-1 max-desktop:block' : 'max-desktop:hidden'}
              >
                <NarrativeSegments segments={split.rest} />
              </span>
            )}
            {scope && <div className="hidden desktop:block">{scope}</div>}
          </div>
        </>
      )}
    </section>
  );
}
