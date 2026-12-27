'use client';

/**
 * COMPOSIZIONE — «di cosa è fatto il patrimonio, e come cambia il mix?»: the 100%-stacked area
 * of shares on one axis of choice (Asset class | Liquidità, the toggle as the aside), the
 * breakdown list that IS the legend (swatch, value, share, drift in points), the footer.
 *
 * This is the Storico chapter of 2026-08 brought to the tile's cadence: an eyebrow, a reading
 * line from `describeComposition`, then the figures. The maths is untouched and lives in
 * `lib/utils/historyComposition.ts` — the stack is pre-normalised (no `stackOffset`), the
 * residual is a named band, the Previdenza carve-out is measured or estimated per month.
 * This file only renders; the area is `ComposizionePlot`, on demand, in the box held here.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Tile, TILE_FOOTER_ACTION_CLASS, type TileCollapse } from '@/components/ui/tile';
import { AsideToggle } from '@/components/ui/aside-toggle';
import { PlotPlaceholder } from '@/components/ui/lazy-component';
import { LazyComposizionePlot } from '@/components/history/lazyHistoryPlots';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { formatCurrency, formatPercentage } from '@/lib/services/chartService';
import type { AssetClassHistoryPoint } from '@/lib/services/chartService';
import { describeComposition } from '@/lib/utils/storicoNarrative';
import {
  buildChartAriaLabel,
  formatPeriodLabel,
  resolveBandColor,
  resolveCompositionSeries,
  PENSION_BAND_KEY,
  RESIDUAL_BAND_KEY,
  type CompositionBreakdownEntry,
  type CompositionCut,
  type CompositionSeries,
  type LiquidityHistoryPoint,
} from '@/lib/utils/historyComposition';

/** The toggle's options, typed to the domain rather than to its own labels. */
const COMPOSITION_CUTS: ReadonlyArray<{ value: CompositionCut; label: string }> = [
  { value: 'assetClass', label: 'Asset class' },
  { value: 'liquidity', label: 'Liquidità' },
];

/** Italian separators: every other number in the row is `Intl('it-IT')`. */
const PP_FORMATTER = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Drift in percentage points — NOT in the sign tokens: a class gaining share is neither a gain
 * nor a loss, and colouring it would assert a judgement only Allocazione (with its targets) can make.
 */
function DriftAnnotation({ deltaPp }: { deltaPp: number | null }) {
  if (deltaPp === null) return <span className="w-[72px] shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground/60">–</span>;
  const sign = deltaPp > 0 ? '+' : deltaPp < 0 ? '−' : '';
  return (
    <span className="w-[72px] shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
      {sign}
      {PP_FORMATTER.format(Math.abs(deltaPp))} pp
    </span>
  );
}

/**
 * One breakdown row, in two layouts: under a 480px legend identity and share on top, euro and drift
 * beneath — the WORDS stay identical to desktop, only the arrangement changes. By the LEGEND's width
 * (a container query, since 2026-10-16): in the 360px index of a tablet in landscape the tile is a
 * phone's width at a 1024px viewport (2026-10-16).
 */
function BreakdownRow({ entry, chartColors }: { entry: CompositionBreakdownEntry; chartColors: string[] }) {
  const swatch = (
    <span
      className="h-2 w-2 shrink-0 rounded-[2px]"
      style={{ background: resolveBandColor({ key: entry.key, label: entry.label, colorIndex: entry.colorIndex }, chartColors) }}
    />
  );
  return (
    <div className="py-2">
      <div className="@[480px]:hidden">
        <div className="flex items-center gap-2.5">
          {swatch}
          <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{entry.label}</span>
          <span className="shrink-0 font-mono text-[13px] tabular-nums text-foreground">{formatPercentage(entry.sharePct, 1)}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between pl-[18px]">
          <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{formatCurrency(entry.valueEur)}</span>
          <DriftAnnotation deltaPp={entry.deltaPp} />
        </div>
      </div>
      <div className="hidden items-center gap-2.5 @[480px]:flex">
        {swatch}
        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{entry.label}</span>
        <span className="shrink-0 font-mono text-[13px] tabular-nums text-foreground">{formatCurrency(entry.valueEur)}</span>
        <span className="w-16 shrink-0 text-right font-mono text-[13px] tabular-nums text-muted-foreground">{formatPercentage(entry.sharePct, 1)}</span>
        <DriftAnnotation deltaPp={entry.deltaPp} />
      </div>
    </div>
  );
}

interface ComposizioneTileProps {
  assetClassHistory: AssetClassHistoryPoint[];
  liquidityHistory: LiquidityHistoryPoint[];
  /** True when the user holds at least one `pensionFund` asset — gates the method note. */
  hasPensionFunds: boolean;
  /** The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow, in words (The Closed-Row Rule). */
  asideWhenClosed?: string;
  className?: string;
}

export function ComposizioneTile({ assetClassHistory, liquidityHistory, hasPensionFunds, collapse, asideWhenClosed, className }: ComposizioneTileProps) {
  const [cut, setCut] = useState<CompositionCut>('assetClass');
  const chartColors = useChartColors();
  const isMobile = useMediaQuery('(max-width: 767px)');

  const series: CompositionSeries = useMemo(() => resolveCompositionSeries(cut, { assetClassHistory, liquidityHistory }), [cut, assetClassHistory, liquidityHistory]);

  const hasData = series.rows.length > 0;
  const showsPensionBand = hasPensionFunds && series.bands.some((band) => band.key === PENSION_BAND_KEY);
  const showsResidualBand = series.bands.some((band) => band.key === RESIDUAL_BAND_KEY);

  // Where the exact Previdenza carve-out begins: naming the month beats a blanket "estimate".
  const firstMeasuredPension = useMemo(() => {
    const point = assetClassHistory.find((row) => row.pensionSource === 'measured');
    return point ? formatPeriodLabel(point.month, point.year) : null;
  }, [assetClassHistory]);
  const hasEstimatedPension = useMemo(() => assetClassHistory.some((row) => row.pensionSource === 'estimated'), [assetClassHistory]);

  const reading = useMemo(() => describeComposition(series, cut), [series, cut]);
  const aside = (
    <div className="flex items-center gap-2">
      <AsideToggle options={COMPOSITION_CUTS} value={cut} onChange={setCut} ariaLabel="Taglio della composizione" />
      {showsPensionBand && (
        <Popover>
          <PopoverTrigger
            aria-label="Come viene calcolata la banda Previdenza"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring desktop:h-8 desktop:w-8"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent className="w-80 text-sm">
            <p className="font-semibold text-foreground">Previdenza</p>
            <p className="mt-1.5 text-muted-foreground">
              Il fondo pensione compare come banda a sé e viene scorporato dalle classi in cui era stato ripartito. Il suo valore mensile è sempre un dato salvato, mai una stima: quello che può variare è quanto viene tolto ad Azioni e Obbligazioni.
            </p>
            {firstMeasuredPension && (
              <p className="mt-2 text-muted-foreground">
                Da <strong className="text-foreground">{firstMeasuredPension}</strong> lo scorporo è <strong className="text-foreground">misurato</strong>: ogni rilevamento salva la composizione del fondo in quel momento, quindi ribilanciarlo oggi non cambia il passato.
              </p>
            )}
            {hasEstimatedPension && (
              <p className="mt-2 text-muted-foreground">
                Sui mesi precedenti la composizione storica non era ancora salvata: lì lo scorporo applica la composizione <strong className="text-foreground">attuale</strong> del fondo, ed è una stima.
              </p>
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );

  return (
    <Tile eyebrow="Composizione" aside={aside} collapse={collapse} asideWhenClosed={asideWhenClosed} reading={reading} className={className} ariaLabel="Composizione del patrimonio">
      {!hasData ? (
        <p className="mt-3 text-[13px] leading-[1.45] text-muted-foreground">
          Nessuno storico disponibile: la composizione compare dal primo rilevamento.
        </p>
      ) : (
        <>
          <div className="mt-3 h-[200px] desktop:h-[240px]">
            <LazyComposizionePlot fallback={<PlotPlaceholder />} cut={cut} series={series} chartColors={chartColors} isMobile={isMobile} ariaLabel={buildChartAriaLabel(cut, series)} />
          </div>

          {/* The legend, carrying the numbers the chart cannot. Same words at every breakpoint. */}
          <div className="@container mt-3 divide-y divide-border border-t border-border">
            {series.breakdown.map((entry) => (
              <BreakdownRow key={entry.key} entry={entry} chartColors={chartColors} />
            ))}
          </div>
        </>
      )}

      <p className="mt-auto border-t border-border pt-3.5 text-[11px] leading-[1.45] text-muted-foreground">
        {hasData && (
          <>
            Valori e quote di {series.latestPeriodLabel?.toLowerCase()}; l&apos;ultima colonna è la variazione della quota in un anno, in punti.
            {showsResidualBand && (
              <>
                {' '}
                <span className="font-medium text-foreground">Non attribuito</span> è la parte che gli snapshot non ripartiscono in questo taglio.
              </>
            )}{' '}
          </>
        )}
        {/* The footer action's target (32px on a pointer, 44px on touch) and `inline-flex`: as a bare inline
            link it wrapped over two 13px fragments on a phone, and the centre of its box was not clickable. */}
        <Link href="/dashboard/allocation" className={cn(TILE_FOOTER_ACTION_CLASS, 'whitespace-nowrap')}>
          Vai all&apos;Allocazione
        </Link>
      </p>
    </Tile>
  );
}
