'use client';

/**
 * EVOLUZIONE — the dominant tile of Storico: the value today, the three grouped chips (the
 * growth since the first snapshot, the wealth CAGR named as such, the last twelve months), then
 * the net-worth series as the element that stretches when the tile spans two rows, with the
 * notes as markers on the line and a tooltip that names the month, its change and its notes.
 *
 * Every figure comes from `storicoSummary.ts` (growth, pace, the per-month deltas); the words
 * from `storicoNarrative.ts`. The curve is `EvoluzionePlot`, on demand: this file holds its box.
 */

import { MessageSquare, TrendingDown, TrendingUp } from 'lucide-react';
import { MONTH_NAMES } from '@/lib/constants/months';
import type { Narrative } from '@/lib/utils/narrative';
import type { EvolutionPoint, GrowthPace, GrowthSummary } from '@/lib/utils/storicoSummary';
import { formatPeriodMonth, type MonthNoteLegendEntry } from '@/lib/utils/storicoNarrative';
import { cachedFormatCurrencyEUR, formatSignedEuro, formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
import { formatPercentage } from '@/lib/services/chartService';
import { signChipClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';
import { LEAD_FOOTER_CLASS } from '@/lib/utils/tabletComposition';
import { LIFTED_FIGURE_CLASS, Tile, TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { OverviewAnimatedCurrency } from '@/components/dashboard/OverviewAnimatedCurrency';
import { PlotPlaceholder } from '@/components/ui/lazy-component';
import { LazyEvoluzionePlot } from '@/components/history/lazyHistoryPlots';

interface EvoluzioneTileProps {
  aside: string;
  reading: Narrative | null;
  growth: GrowthSummary;
  pace: GrowthPace;
  /** Chronological, with each month's change (`withMonthDeltas`). */
  points: EvolutionPoint[];
  noteCount: number;
  /** The legend's entries for the app's rings, one per ink (`describeMonthNoteLegend`); empty draws none. */
  monthNoteLegend?: readonly MonthNoteLegendEntry[];
  onAddNote: (opener: HTMLElement) => void;
  /** The latest point is of the month still running: the footer says it is not a month's end yet. */
  isLatestRunning?: boolean;
  /** Demo mode: the note dialog would write into the shared demo snapshots. */
  disabled?: boolean;
  /** The page's reads are not here yet: the note's button is off and its own words say why (owner, 2026-12-29). */
  isWaiting?: boolean;
  /** The section's id: THE tile of the phone composition (`storico-evoluzione`), open at every width. */
  id?: string;
  /**
   * The blocks a phone's verdict already prints, hidden below `desktop:` (The Lifted-Figure Rule;
   * since 2026-10-14): `'growth'` and `'cagr'` — the first two chips, hidden only while the first
   * sentence, which restates them, is in view —, `'trailing'` — the euro of the third chip, the strip's «Ultimi 12 mesi»; its
   * percentage stays (only the repeated figure hides). Default none.
   */
  liftedFigures?: readonly EvoluzioneLiftedBlock[];
  className?: string;
}

/** The blocks of Evoluzione a phone's verdict or strip repeats. */
export type EvoluzioneLiftedBlock = 'growth' | 'cagr' | 'trailing';

const EVOLUZIONE_LIFTED_BLOCKS: readonly string[] = ['growth', 'cagr', 'trailing'];

/** Narrows the `string[]` of `liftedBlocks(strip, section)` to this tile's blocks at the call site. */
export function isEvoluzioneLiftedBlock(block: string): block is EvoluzioneLiftedBlock {
  return EVOLUZIONE_LIFTED_BLOCKS.includes(block);
}

// ─── Chips ────────────────────────────────────────────────────────────────────

/**
 * A chip and its caption, as wide as the CHIP (`w-min` against the chip's `nowrap`): a caption
 * longer than its figure wraps under it instead of pushing the next chip away — at 1440 it opened
 * an uneven gap, on a phone it forced one chip per line.
 */
function Chip({ value, caption, className, children }: { value: number | null; caption: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('flex w-min min-w-0 flex-col gap-1.5', className)}>
      <span
        className={cn(
          'inline-flex w-fit max-w-full items-center gap-1.5 whitespace-nowrap rounded-[var(--costume-control-chip-radius,9px)] px-[11px] py-[6px] font-mono text-[12px] font-semibold leading-none tracking-[-0.01em] tabular-nums',
          value === null ? 'bg-muted text-foreground' : signChipClass(value),
        )}
      >
        {children}
      </span>
      <span className="text-[11px] leading-[1.35] text-muted-foreground">{caption}</span>
    </div>
  );
}

function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;
}

function signedPct(value: number): string {
  return `${value >= 0 ? '+' : '−'}${formatPercentage(Math.abs(value), 1)}`;
}

// ─── Tile ─────────────────────────────────────────────────────────────────────

export function EvoluzioneTile({ aside, reading, growth, pace, points, noteCount, monthNoteLegend = [], isLatestRunning = false, onAddNote, disabled = false, isWaiting = false, id, liftedFigures = [], className }: EvoluzioneTileProps) {
  const lifted = (block: EvoluzioneLiftedBlock) => liftedFigures.includes(block);
  // The twelve months' chip keeps its percentage when its euro is lifted; without a percentage (no
  // positive base a year back) the lifted euro was all it held, and it hides whole — an empty
  // coloured pill otherwise (2026-10-15, `__tests__/evoluzioneTileChips.test.ts`).
  const trailingChipLifted = lifted('trailing') && pace.trailingPct === null;
  // The chips' row hides whole when every chip in it is lifted, or it would leave its gap behind
  // (PatrimonioTile's rule).
  const chipsRowLifted = (growth.snapshotCount <= 1 || lifted('growth')) && (growth.cagr === null || lifted('cagr')) && (pace.trailingDelta === null || trailingChipLifted);
  const GrowthIcon = growth.delta >= 0 ? TrendingUp : TrendingDown;
  const hasChart = points.length >= 2;

  return (
    <Tile id={id} eyebrow="Evoluzione" aside={aside} reading={reading} className={className} ariaLabel="Evoluzione del patrimonio">
      <OverviewAnimatedCurrency
        value={growth.latest.value}
        animateOnMount={true}
        className="mt-2.5 block font-mono text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums desktop:text-[36px]"
      />

      {/* The three chips, one grouped row that wraps (The Grouped Chip Rule) — on a phone too: stacked one
          per line they held the curve under the fold. */}
      <div className={cn('mt-4 flex flex-row flex-wrap items-start gap-x-2.5 gap-y-2.5', chipsRowLifted && LIFTED_FIGURE_CLASS)}>
        {growth.snapshotCount > 1 && (
          <Chip value={growth.delta} caption="dal primo snapshot" className={lifted('growth') ? LIFTED_FIGURE_CLASS : undefined}>
            <GrowthIcon className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
            {signed(growth.delta)}
            {growth.growthPct !== null && ` (${signedPct(growth.growthPct)})`}
          </Chip>
        )}
        {growth.cagr !== null && (
          <Chip value={growth.cagr} caption="versamenti inclusi, non un rendimento" className={lifted('cagr') ? LIFTED_FIGURE_CLASS : undefined}>
            {/* One string: a flex container drops the leading space of a separate text node. */}
            {`${signedPct(growth.cagr)} l'anno`}
          </Chip>
        )}
        {pace.trailingDelta !== null && (
          // The euro is the strip's «Ultimi 12 mesi» cell: ONE formatter with it, a printed zero
          // unsigned and uncoloured (the printed-zero rule, AGENTS.md § Layout and Color Tokens; at
          // every width since 2026-10-14, the percentage beside it since 2026-10-15 — it read
          // «0 € (+0,0%)»); lifted on a phone, where the percentage stays alone.
          <Chip value={printedSign(pace.trailingDelta, 0) === 0 ? null : pace.trailingDelta} caption="ultimi 12 mesi" className={trailingChipLifted ? LIFTED_FIGURE_CLASS : undefined}>
            <span className={lifted('trailing') ? LIFTED_FIGURE_CLASS : undefined}>
              {formatSignedEuro(pace.trailingDelta, true)}
              {pace.trailingPct !== null && ' ('}
            </span>
            {pace.trailingPct !== null && formatSignedPercentIt(pace.trailingPct, 1)}
            {pace.trailingPct !== null && <span className={lifted('trailing') ? LIFTED_FIGURE_CLASS : undefined}>)</span>}
          </Chip>
        )}
      </div>

      {hasChart && (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <p className={TILE_SUB_EYEBROW_CLASS}>
              Andamento · <span className="font-mono tabular-nums">{growth.snapshotCount}</span> rilevazioni
            </p>
            {(noteCount > 0 || monthNoteLegend.length > 0) && (
              <span className="flex items-center gap-3 text-[10px] text-muted-foreground" aria-hidden="true">
                {noteCount > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: 'var(--warning-foreground)' }} />
                    con nota
                  </span>
                )}
                {monthNoteLegend.map((entry) => (
                  <span key={entry.label} className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full border-[1.5px] bg-card" style={{ borderColor: entry.accented ? 'var(--ai-accent)' : 'var(--muted-foreground)' }} />
                    {entry.label}
                  </span>
                ))}
              </span>
            )}
          </div>
          {/* The chart is the element that stretches: the container is absolute inside a flex-1 box,
              so the SVG's 100% height resolves against the row and never against its own ratio. */}
          {/* Below `desktop:` the curve yields to 120px — the curve shortens, never the reading (The First-Screen Rule). */}
          <div className="relative mt-2 flex-1 max-desktop:min-h-[120px] desktop:min-h-[220px]">
            <div className="absolute inset-0">
              <LazyEvoluzionePlot fallback={<PlotPlaceholder />} points={points} growth={growth} />
            </div>
          </div>
        </>
      )}

      {/* The note's button under the sentence on a phone and in landscape, beside it elsewhere: with the width deciding
          (`flex-wrap`), the longer words of the wait sent it to a row of its own and back when the reads landed. */}
      <div className={cn('flex flex-col items-start gap-x-3 gap-y-1 tablet:flex-row tablet:items-baseline tablet:justify-between border-t border-border pt-3.5 text-[11px] leading-[1.45] text-muted-foreground', LEAD_FOOTER_CLASS, hasChart ? 'mt-3.5' : 'mt-auto pt-4')}>
        <span>
          Il primo snapshot è {formatPeriodMonth(growth.first)} (<span className="font-mono tabular-nums">{cachedFormatCurrencyEUR(growth.first.value, true)}</span>); ogni punto è la fotografia di fine mese{isLatestRunning && `, ${MONTH_NAMES[growth.latest.month - 1].toLowerCase()} è ancora in corso`}.
        </span>
        <button
          type="button"
          onClick={(event) => onAddNote(event.currentTarget)}
          disabled={disabled || isWaiting}
          aria-label={disabled ? 'Aggiungi una nota — non disponibile in modalità demo' : undefined}
          className="inline-flex shrink-0 min-h-11 items-center gap-1 text-[11px] text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 desktop:min-h-8"
        >
          <MessageSquare className="h-3 w-3" aria-hidden="true" />
          <span className="font-mono tabular-nums">{noteCount}</span> {noteCount === 1 ? 'nota tua' : 'note tue'} · {isWaiting && !disabled ? 'potrai aggiungerne una a dati caricati' : 'aggiungi una nota'}
        </button>
      </div>
    </Tile>
  );
}
