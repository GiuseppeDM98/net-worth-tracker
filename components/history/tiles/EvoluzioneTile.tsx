'use client';

/**
 * EVOLUZIONE — the dominant tile of Storico: the value today, the three grouped chips (the
 * growth since the first snapshot, the wealth CAGR named as such, the last twelve months), then
 * the net-worth series as the element that stretches when the tile spans two rows, with the
 * notes as markers on the line and a tooltip that names the month, its change and its notes.
 *
 * Every figure comes from `storicoSummary.ts` (growth, pace, the per-month deltas); the words
 * from `storicoNarrative.ts`. The chart is Recharts (the app's rule for a plotted series with a
 * tooltip): ticks in `CHART_TICK_STYLE`, the three tooltip styles, `role="img"` on the chart.
 */

import { useId } from 'react';
import { useReducedMotion } from 'framer-motion';
import { MessageSquare, TrendingDown, TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import type { Narrative } from '@/lib/utils/narrative';
import type { EvolutionPoint, GrowthPace, GrowthSummary } from '@/lib/utils/storicoSummary';
import { formatPeriodMonth, type MonthNoteLegendEntry } from '@/lib/utils/storicoNarrative';
import { cachedFormatCurrencyEUR, formatSignedEuro, formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
import { formatPercentage } from '@/lib/services/chartService';
import { formatCurrencyTick, formatEuroTick } from '@/lib/utils/chartTicks';
import { signChipClass, signTextClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { LIFTED_FIGURE_CLASS, Tile, TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { OverviewAnimatedCurrency } from '@/components/dashboard/OverviewAnimatedCurrency';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';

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
  /** Demo mode: the note dialog would write into the shared demo snapshots. */
  disabled?: boolean;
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

// ─── Chart pieces (module-level: an inline component is a new type every render) ──

const MONTH_NOTE_RING = { alone: 5.5, aroundDot: 8, stroke: 1.5 } as const;

/** A note is a marker on the line: the user's a filled amber dot, the app's a hollow ring (the AI's accent while the words are the model's). A month without one draws nothing. */
export function EvolutionNoteMarker(props: { cx?: number; cy?: number; payload?: EvolutionPoint; layer?: 'ring' | 'note' }) {
  const { cx, cy, payload, layer } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const { note, monthNote } = payload;
  if (!note && !monthNote) return null;
  return (
    <g>
      {monthNote && layer !== 'note' && (
        <circle
          cx={cx}
          cy={cy}
          r={note ? MONTH_NOTE_RING.aroundDot : MONTH_NOTE_RING.alone}
          fill="var(--card)"
          stroke={monthNote.accented ? 'var(--ai-accent)' : 'var(--muted-foreground)'}
          strokeWidth={MONTH_NOTE_RING.stroke}
          data-month-note-ring={monthNote.periodKey}
        />
      )}
      {note && layer !== 'ring' && <circle cx={cx} cy={cy} r={4.5} fill="var(--warning-foreground)" stroke="var(--card)" strokeWidth={2} />}
    </g>
  );
}

// Two passes: every ring first, then every amber dot — months are a few pixels apart on a phone, and a
// ring drawn point by point covered the dot of the month before.
type NoteDotProps = { key?: React.Key | null; cx?: number; cy?: number; payload?: EvolutionPoint };
const renderRingDot = ({ key, ...rest }: NoteDotProps) => <EvolutionNoteMarker key={key ?? undefined} {...rest} layer="ring" />;
const renderUserDot = ({ key, ...rest }: NoteDotProps) => <EvolutionNoteMarker key={key ?? undefined} {...rest} layer="note" />;

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  padding: '8px 10px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  maxWidth: 260,
} as const;

interface EvolutionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: EvolutionPoint }>;
}

/** The month, its value, its change against the previous month and — when there are any — the user's note and the app's. */
export function EvolutionTooltip({ active, payload }: EvolutionTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div style={TOOLTIP_STYLE} className="flex flex-col gap-1 text-[11px]">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{formatPeriodMonth(point)}</span>
      <span className="font-mono text-[13px] font-semibold tabular-nums text-card-foreground">{cachedFormatCurrencyEUR(point.totalNetWorth)}</span>
      {point.delta !== null && (
        <span className="text-muted-foreground">
          sul mese prima <span className={cn('font-mono font-semibold tabular-nums', signTextClass(point.delta))}>{signed(point.delta)}</span>
        </span>
      )}
      {point.note && <span className="whitespace-pre-line border-t border-border pt-1 text-card-foreground">{point.note}</span>}
      {point.monthNote && (
        <span className="flex flex-col gap-1 border-t border-border pt-1">
          <span className={cn('font-mono text-[10px] font-semibold uppercase tracking-[0.08em]', point.monthNote.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground')}>
            {point.monthNote.eyebrow}
          </span>
          <span className="font-medium text-card-foreground">{point.monthNote.headline}</span>
          {point.monthNote.body && <span className="line-clamp-4 text-card-foreground">{point.monthNote.body}</span>}
        </span>
      )}
    </div>
  );
}

/** `MM/YY` → the year, for the axis. */
const yearOfTick = (date: string) => `20${date.slice(3)}`;

// ─── Tile ─────────────────────────────────────────────────────────────────────

export function EvoluzioneTile({ aside, reading, growth, pace, points, noteCount, monthNoteLegend = [], onAddNote, disabled = false, id, liftedFigures = [], className }: EvoluzioneTileProps) {
  const lifted = (block: EvoluzioneLiftedBlock) => liftedFigures.includes(block);
  // The twelve months' chip keeps its percentage when its euro is lifted; without a percentage (no
  // positive base a year back) the lifted euro was all it held, and it hides whole — an empty
  // coloured pill otherwise (2026-10-15, `__tests__/evoluzioneTileChips.test.ts`).
  const trailingChipLifted = lifted('trailing') && pace.trailingPct === null;
  // The chips' row hides whole when every chip in it is lifted, or it would leave its gap behind
  // (PatrimonioTile's rule).
  const chipsRowLifted = (growth.snapshotCount <= 1 || lifted('growth')) && (growth.cagr === null || lifted('cagr')) && (pace.trailingDelta === null || trailingChipLifted);
  const prefersReducedMotion = useReducedMotion();
  const gradientId = `evo-${useId().replace(/:/g, '')}`;

  // One tick per January; with fewer than two years of history Recharts picks its own.
  const januaryTicks = points.filter((p) => p.month === 1).map((p) => p.date);
  const ticks = januaryTicks.length >= 2 ? januaryTicks : undefined;
  const GrowthIcon = growth.delta >= 0 ? TrendingUp : TrendingDown;
  const hasChart = points.length >= 2;
  // Below ten thousand euro of span the ticks are written out («30.250 €»), easier to compare than «30,25k €».
  const values = points.map((p) => p.totalNetWorth);
  const isNarrowRange = values.length > 0 && Math.max(...values) - Math.min(...values) < 10000;
  const formatTick = (value: number) => (isNarrowRange ? formatEuroTick(value) : formatCurrencyTick(value));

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
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={points}
                  margin={{ top: 8, right: 20, left: 0, bottom: 0 }}
                  role="img"
                  aria-label={`Evoluzione del patrimonio da ${formatPeriodMonth(growth.first)} a ${formatPeriodMonth(growth.latest)}: da ${cachedFormatCurrencyEUR(growth.first.value, true)} a ${cachedFormatCurrencyEUR(growth.latest.value, true)}, ${growth.snapshotCount} rilevazioni.`}
                  accessibilityLayer={false}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" ticks={ticks} tickFormatter={ticks ? yearOfTick : undefined} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis tickFormatter={formatTick} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" domain={['auto', 'auto']} />
                  <Tooltip content={<EvolutionTooltip />} cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.25, strokeWidth: 1 }} />
                  <Area
                    type="monotone"
                    dataKey="totalNetWorth"
                    name="Patrimonio"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill={`url(#${gradientId})`}
                    dot={renderRingDot}
                    activeDot={{ r: 4, strokeWidth: 1.5, stroke: 'var(--foreground)', fill: 'var(--chart-1)' }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={600}
                    animationEasing="ease-out"
                  />
                  {/* The user's dots over every ring: the same series, nothing else drawn. */}
                  <Area
                    type="monotone"
                    dataKey="totalNetWorth"
                    stroke="none"
                    fill="none"
                    dot={renderUserDot}
                    activeDot={false}
                    tooltipType="none"
                    legendType="none"
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={600}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-3.5 text-[11px] leading-[1.45] text-muted-foreground', hasChart ? 'mt-3.5' : 'mt-auto pt-4')}>
        <span>
          Il primo snapshot è {formatPeriodMonth(growth.first)} (<span className="font-mono tabular-nums">{cachedFormatCurrencyEUR(growth.first.value, true)}</span>); ogni punto è la fotografia di fine mese.
        </span>
        <button
          type="button"
          onClick={(event) => onAddNote(event.currentTarget)}
          disabled={disabled}
          aria-label={disabled ? 'Aggiungi una nota — non disponibile in modalità demo' : undefined}
          className="inline-flex min-h-11 items-center gap-1 text-[11px] text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 desktop:min-h-8"
        >
          <MessageSquare className="h-3 w-3" aria-hidden="true" />
          <span className="font-mono tabular-nums">{noteCount}</span> {noteCount === 1 ? 'nota tua' : 'note tue'} · aggiungi una nota
        </button>
      </div>
    </Tile>
  );
}
