'use client';

/**
 * «Dettaglio», below the grid behind a disclosure: everything the old page listed as fifteen
 * metrics and five charts, at the tile's cadence — the return metrics beside the TWR (ROI, CAGR,
 * IRR), the drawdown in months, the yields on cost and on price, the two rolling charts, the
 * underwater chart and the method. Closed by default: the verdict and the six tiles already
 * carry the answer; this is the reference material for whoever wants to go deeper.
 *
 * It reads the same `metrics` and derived series the tiles read — nothing is fetched here, so
 * opening it costs no round trip and no figure can disagree with the grid.
 */

import { useState, type ReactNode } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import type { PerformanceMetrics, UnderwaterDrawdownData } from '@/types/performance';
import type { Narrative } from '@/lib/utils/narrative';
import type { DrawdownStory } from '@/lib/utils/performanceSummary';
import type { ReturnAttribution } from '@/lib/utils/performanceAttribution';
import { describeAttributionCoverage, describeDrawdownDetail, describeReturnMetrics, describeYields, type WindowEnd } from '@/lib/utils/performanceNarrative';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { formatNumber, formatPercentage } from '@/lib/services/chartService';
import { getMetricValueColor, signTextClass } from '@/lib/utils/metricColors';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tile, TILE_CELL_CLASS, TILE_EYEBROW_CLASS, TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { TileMethodNote } from '@/components/ui/tile-method-note';
import { SeriesLegend } from '@/components/ui/series-legend';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartFailure } from '@/components/ui/chunk-failure';
import { lazyComponent, usePreloadWhenIdle } from '@/components/ui/lazy-component';
// TYPES only from the lazy module: a value import would put it — and recharts — back in this graph.
import type { RollingCagrPoint, RollingSharpePoint } from '@/components/performance/RollingLineChart';

export type { RollingCagrPoint, RollingSharpePoint };

/** Every plot of the Dettaglio is this tall; its placeholder too, so the chart lands in place. */
const DETTAGLIO_CHART_HEIGHT = 220;

/**
 * The Dettaglio's three plots are the only recharts on Rendimenti (the tiles are hand-written
 * SVG), and the Dettaglio opens closed: they are not in the page's initial JavaScript
 * (2026-09-30). Module level, never in a render (AGENTS.md § Dynamic Imports); preloaded once the
 * page is idle, so an opening finds them in memory and draws them at once (`lazyComponent`, no
 * Suspense); until then each placeholder is its plot's own height, so nothing moves when it lands.
 */
const RollingLineChart = lazyComponent(() => import('@/components/performance/RollingLineChart').then((m) => m.RollingLineChart), ChartFailure);
const UnderwaterDrawdownChart = lazyComponent(() => import('@/components/performance/UnderwaterDrawdownChart').then((m) => m.UnderwaterDrawdownChart), ChartFailure);
const DETTAGLIO_LAZY_CHARTS = [RollingLineChart, UnderwaterDrawdownChart];
const chartPlaceholder = <Skeleton className="w-full" style={{ height: DETTAGLIO_CHART_HEIGHT }} />;

interface PerformanceDettaglioProps {
  metrics: PerformanceMetrics;
  periodAside: string;
  drawdown: DrawdownStory | null;
  rollingCagr: RollingCagrPoint[];
  rollingSharpe: RollingSharpePoint[];
  underwater: UnderwaterDrawdownData[];
  /** Every instrument's contribution to the period's market gain; null before the base is resolved. */
  attribution: ReturnAttribution | null;
  /** The month the window closes on: an open drawdown runs to «oggi» only when that is the latest snapshot. */
  windowEnd: WindowEnd;
}

/** «+16.569 €» / «−877 €» / «0 €» — the tile's euro figure, typographic minus. */
function signedEuro(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;
}

/** A figure that prints as zero carries no sign colour (the rule of every Storico effect). */
function euroClass(value: number): string {
  return Math.abs(Math.round(value)) < 1 ? 'text-foreground' : signTextClass(value);
}

const ATTRIBUTION_CELL_CLASS = 'py-[9px] pl-3 text-right font-mono text-[13px] tabular-nums';
const ATTRIBUTION_HEAD_CLASS = cn(TILE_SUB_EYEBROW_CLASS, 'py-2 pl-3 text-right font-semibold');
// `@[560px]` is the container width from which Prezzo and Dividendi are columns of their own; below
// it they fold under the instrument's name. Class names written out in full: Tailwind reads them as text.
const FOLDED_COLUMN_CLASS = 'hidden @[560px]:table-cell';

/**
 * The full attribution table: every instrument, its months, the price effect and the dividends
 * apart, then the residual and the market's own figure as the two closing rows — a table inside a
 * tile (DESIGN.md → Table inside a Tile).
 *
 * It fits its container by construction (2026-09-20, Storico's «Valore per strumento» idiom): with
 * `min-w-[560px]` the five columns were 586px in a 356px scroller on a phone, 270px hidden with no
 * cue. Below 560px of CONTAINER the two addends fold into a caption under the name — and only where
 * there is a dividend, since without one the price effect IS the total — while Mesi and Totale stay:
 * the column that must add up to «Mercato» is always on screen. The name wraps, never truncates.
 */
function AttributionTable({ attribution }: { attribution: ReturnAttribution }) {
  return (
    <div className="@container -mx-5 mt-3 overflow-x-auto px-5">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'py-2 text-left font-semibold')}>Strumento</th>
            <th scope="col" className={ATTRIBUTION_HEAD_CLASS}>Mesi</th>
            <th scope="col" className={cn(ATTRIBUTION_HEAD_CLASS, FOLDED_COLUMN_CLASS)}>Prezzo</th>
            <th scope="col" className={cn(ATTRIBUTION_HEAD_CLASS, FOLDED_COLUMN_CLASS)}>Dividendi</th>
            <th scope="col" className={ATTRIBUTION_HEAD_CLASS}>Totale</th>
          </tr>
        </thead>
        <tbody>
          {attribution.rows.map((row) => (
            <tr key={row.assetId} className="border-b border-border">
              <th scope="row" className="py-[9px] text-left text-[13px] font-normal text-foreground">
                <span className="line-clamp-2 break-words leading-[1.35]">{row.name}</span>
                {row.isPensionFund && <span className="block text-[11px] text-muted-foreground">fondo pensione, al netto dei versamenti</span>}
                {row.dividends !== 0 && (
                  <span className="block font-mono text-[11px] tabular-nums text-muted-foreground @[560px]:hidden">
                    prezzo {signedEuro(row.marketEffect)} · dividendi {signedEuro(row.dividends)}
                  </span>
                )}
              </th>
              <td className={cn(ATTRIBUTION_CELL_CLASS, 'text-muted-foreground')}>{row.monthsAttributed}</td>
              <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS, euroClass(row.marketEffect))}>{signedEuro(row.marketEffect)}</td>
              <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS, row.dividends ? 'text-foreground' : 'text-muted-foreground')}>{row.dividends ? signedEuro(row.dividends) : '—'}</td>
              <td className={cn(ATTRIBUTION_CELL_CLASS, 'font-semibold', euroClass(row.total))}>{signedEuro(row.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-b border-border">
            <th scope="row" className="py-[9px] text-left text-[13px] font-normal text-muted-foreground">Non attribuito</th>
            <td className={ATTRIBUTION_CELL_CLASS} />
            <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS)} />
            <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS)} />
            <td className={cn(ATTRIBUTION_CELL_CLASS, 'text-muted-foreground')}>{signedEuro(attribution.unattributed)}</td>
          </tr>
          <tr>
            <th scope="row" className="py-[9px] text-left text-[13px] font-semibold text-foreground">Mercato</th>
            <td className={cn(ATTRIBUTION_CELL_CLASS, 'text-muted-foreground')}>{attribution.coverage.attributedMonths}</td>
            <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS)} />
            <td className={cn(ATTRIBUTION_CELL_CLASS, FOLDED_COLUMN_CLASS)} />
            <td className={cn(ATTRIBUTION_CELL_CLASS, 'font-bold', euroClass(attribution.gain))}>{signedEuro(attribution.gain)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ─── Rows ─────────────────────────────────────────────────────────────────────

/**
 * The «?» beside a metric. The glyph is 14px as before; the TARGET is 44px (32px from `desktop:`),
 * folded back by negative margins so neither the row nor the label's spacing grows — it was a 20px
 * target at 2,3:1 (`text-muted-foreground/60`, critique of 2026-09-20). The full muted ink clears 4,5:1.
 */
function Help({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="-my-3 -ml-2 -mr-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring desktop:-my-1.5 desktop:-ml-0.5 desktop:-mr-1.5 desktop:h-8 desktop:w-8"
          aria-label={`Mostra definizione: ${label}`}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="max-w-[320px] text-[13px] leading-relaxed">
        {children}
      </PopoverContent>
    </Popover>
  );
}

function Row({ label, sub, help, value, valueClass }: { label: string; sub?: string; help?: ReactNode; value: string | null; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-[9px]">
      <span className="min-w-0 text-[13px] text-foreground">
        <span className="inline-flex items-center">
          {label}
          {help && <Help label={label}>{help}</Help>}
        </span>
        {sub && <span className="block text-[11px] text-muted-foreground">{sub}</span>}
      </span>
      <span className={cn('shrink-0 font-mono text-[13px] font-semibold tabular-nums', value === null ? 'text-muted-foreground' : valueClass)}>{value ?? '—'}</span>
    </div>
  );
}

function signedPercent(value: number, decimals = 2): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatPercentage(Math.abs(value), decimals)}`;
}

function months(value: number): string {
  return `${value} ${value === 1 ? 'mese' : 'mesi'}`;
}

const MONTH_LONG = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const monthYear = (m: { year: number; month: number }) => `${MONTH_LONG[m.month - 1]} ${m.year}`;

// ─── Charts ───────────────────────────────────────────────────────────────────

function RollingTile({
  eyebrow,
  aside,
  reading,
  data,
  primaryKey,
  averageKey,
  primaryName,
  formatValue,
  colorIndex,
  ariaLabel,
}: {
  eyebrow: string;
  aside: string;
  reading: Narrative;
  data: Array<RollingCagrPoint | RollingSharpePoint>;
  primaryKey: 'cagr' | 'sharpeRatio';
  averageKey: 'cagrMA' | 'sharpeRatioMA';
  primaryName: string;
  formatValue: (value: number) => string;
  colorIndex: number;
  ariaLabel: string;
}) {
  const chartColors = useChartColors();
  const primaryColor = chartColors[colorIndex] ?? `var(--chart-${colorIndex + 1})`;
  const averageColor = chartColors[1] ?? 'var(--chart-2)';
  return (
    <Tile eyebrow={eyebrow} aside={aside} reading={reading}>
      {data.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.45] text-muted-foreground">Servono almeno 13 snapshot mensili per il primo punto rolling.</p>
      ) : (
        <div className="mt-3" style={{ height: DETTAGLIO_CHART_HEIGHT }}>
          <RollingLineChart
            data={data}
            primaryKey={primaryKey}
            averageKey={averageKey}
            primaryName={primaryName}
            formatValue={formatValue}
            primaryColor={primaryColor}
            averageColor={averageColor}
            ariaLabel={ariaLabel}
            height={DETTAGLIO_CHART_HEIGHT}
            fallback={chartPlaceholder}
          />
        </div>
      )}
      {/* `SeriesLegend`, never Recharts' `<Legend>`: that one set each 11px label in its series colour — 2,74:1
          («Sharpe 12M») and 3,64:1 in light, 2,62:1 («CAGR 12M») in dark, measured 2026-09-20. */}
      {data.length > 0 && (
        <SeriesLegend
          className="mt-2"
          items={[
            { label: primaryName, colors: [primaryColor] },
            { label: 'Media mobile 3M (tratteggiata)', colors: [averageColor] },
          ]}
        />
      )}
      <TileMethodNote subject={eyebrow} summary="Ogni punto misura i 12 mesi che finiscono lì.">
        <span className="block">Ogni punto è la misura sui 12 mesi che finiscono in quel mese: il primo punto chiede 13 snapshot mensili.</span>
        <span className="block">La linea tratteggiata è la media mobile a 3 mesi della stessa misura.</span>
      </TileMethodNote>
    </Tile>
  );
}

/** «Il CAGR a 12 mesi oscilla tra 5,1% e 7,9%; ultimo punto 7,3%.» — built here from the series, no pure module needed for a range. */
function describeRolling(values: number[], format: (v: number) => string, name: string): Narrative {
  if (values.length === 0) return [{ text: `Nessun punto rolling: servono 13 snapshot mensili per ${name}.` }];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const last = values[values.length - 1];
  return [
    { text: `${name} a 12 mesi ${values.length === 1 ? 'vale' : 'oscilla tra'} ` },
    ...(values.length === 1 ? [] : [{ text: format(min), mono: true }, { text: ' e ' }, { text: format(max), mono: true }, { text: '; ultimo punto ' }]),
    { text: format(last), mono: true, sign: last > 0 ? ('positive' as const) : last < 0 ? ('negative' as const) : undefined },
    { text: '.' },
  ];
}

// ─── The disclosure ───────────────────────────────────────────────────────────

export function PerformanceDettaglio({ metrics, periodAside, drawdown, rollingCagr, rollingSharpe, underwater, attribution, windowEnd }: PerformanceDettaglioProps) {
  const [open, setOpen] = useState(false);
  usePreloadWhenIdle(DETTAGLIO_LAZY_CHARTS);

  const yields = describeYields({ yocNet: metrics.yocNet, currentYieldNet: metrics.currentYieldNet });
  const hasYields = yields !== null;
  const underwaterMonths = underwater.filter((p) => p.drawdown < 0).length;
  // An unrecovered drawdown runs to the window's end, and that is «oggi» only when the window closes on the
  // latest snapshot: a custom range ended in 2024 printed «agosto 2024 – oggi» (2026-09-20).
  const openDrawdownEnd = windowEnd.endsAtLatest ? 'oggi' : `${monthYear(windowEnd.endMonth)}, fine periodo`;

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {/* No `aria-label`, as on Storico: «Dettaglio» alone overrode the visible description, the list a sighted
          reader uses to decide whether to open it (WCAG 2.5.3). The name is the visible text, contents included. */}
      <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm border-t border-border/40 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={TILE_EYEBROW_CLASS}>Dettaglio</span>
          {/* A flex item drops a leading space on screen, but the accessible name keeps it: without it a screen reader says «DettaglioTutte». */}
          <span className="sr-only">: </span>
          <span className="text-[13px] text-muted-foreground">Tutte le metriche, il contributo di ogni strumento, i grafici rolling, il drawdown nel tempo e il metodo</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1">
        <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 desktop:grid-cols-12">
          <div className={cn(TILE_CELL_CLASS, hasYields ? 'desktop:col-span-4' : 'desktop:col-span-6')}>
            <Tile eyebrow="Metriche di rendimento" aside={periodAside} reading={describeReturnMetrics(metrics)}>
              <div className="mt-3 flex flex-col divide-y divide-border">
                <Row
                  label="ROI totale"
                  sub="sul capitale iniziale"
                  value={metrics.roi === null ? null : signedPercent(metrics.roi)}
                  valueClass={getMetricValueColor(metrics.roi, 'percentage')}
                  help="Guadagno o perdita del periodo sul capitale del primo mese: (valore finale − valore iniziale − contributi netti) / valore iniziale. I versamenti vengono TOLTI dal guadagno, perché non sono rendimento, ma non entrano nel denominatore: con versamenti importanti il numero cresce con la lunghezza della finestra e non è confrontabile fra periodi, né è il rendimento del periodo (quello è il TWR cumulato nella tessera Rendimento)."
                />
                <Row
                  label="CAGR"
                  sub="i versamenti contano dall'inizio"
                  value={metrics.cagr === null ? null : signedPercent(metrics.cagr)}
                  valueClass={getMetricValueColor(metrics.cagr, 'percentage')}
                  help="Crescita media annua composta: (valore finale / (valore iniziale + contributi netti))^(1/anni) − 1. I versamenti vengono AGGIUNTI al denominatore, una correzione diversa da quella del ROI: i due numeri non si convertono l'uno nell'altro."
                />
                <Row
                  label="Money-Weighted (IRR)"
                  sub="il tuo timing"
                  value={metrics.moneyWeightedReturn === null ? null : signedPercent(metrics.moneyWeightedReturn)}
                  valueClass={getMetricValueColor(metrics.moneyWeightedReturn, 'percentage')}
                  help="Il rendimento dell'investitore, che tiene conto di QUANDO hai versato o prelevato: investire prima di una crescita lo alza, prima di un calo lo abbassa. Null quando nessun tasso spiega il flusso, non quando il calcolo rinuncia."
                />
                <Row label="Durata" sub={`dal ${metrics.startDate.toLocaleDateString('it-IT')} al ${metrics.endDate.toLocaleDateString('it-IT')}`} value={months(metrics.numberOfMonths)} valueClass="text-foreground" />
              </div>
            </Tile>
          </div>

          <div className={cn(TILE_CELL_CLASS, hasYields ? 'desktop:col-span-4' : 'desktop:col-span-6')}>
            <Tile eyebrow="Drawdown" aside={periodAside} reading={describeDrawdownDetail(drawdown)}>
              <div className="mt-3 flex flex-col divide-y divide-border">
                <Row
                  label="Max drawdown"
                  sub={drawdown ? `valle: ${monthYear(drawdown.trough)}` : undefined}
                  value={drawdown ? `−${formatPercentage(Math.abs(drawdown.value), 2)}` : null}
                  valueClass="text-destructive"
                  help="La peggiore perdita da un massimo a una valle nel periodo, sull'indice che concatena gli stessi rendimenti mensili della heatmap: un versamento sposta il patrimonio, non questa percentuale. Il massimo è quello RAGGIUNTO nel periodo, non un massimo storico."
                />
                <Row
                  label="Durata drawdown"
                  sub={drawdown ? `${monthYear(drawdown.peak)} – ${drawdown.recovery ? monthYear(drawdown.recovery) : openDrawdownEnd}` : undefined}
                  value={drawdown ? months(drawdown.durationMonths) : null}
                  valueClass="text-foreground"
                  help="Mesi dal picco al pieno recupero (o all'ultimo mese del periodo, se il recupero non è ancora arrivato). Misura la resilienza: durate brevi = rapido recupero."
                />
                <Row
                  label="Tempo di recupero"
                  sub={drawdown?.recovery ? `${monthYear(drawdown.trough)} – ${monthYear(drawdown.recovery)}` : drawdown ? 'non ancora' : undefined}
                  value={drawdown?.monthsToRecover === null || drawdown?.monthsToRecover === undefined ? null : months(drawdown.monthsToRecover)}
                  valueClass="text-foreground"
                  help="Mesi dalla valle al pieno recupero: solo la fase di risalita, a differenza della durata che parte dal picco."
                />
                <Row
                  label="Sotto il massimo"
                  sub="mesi del periodo"
                  value={underwater.length > 0 ? `${underwaterMonths} su ${underwater.length}` : null}
                  valueClass="text-foreground"
                />
              </div>
            </Tile>
          </div>

          {hasYields && (
            <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-4')}>
              <Tile eyebrow="Proventi finanziari" aside="solo asset in portafoglio" reading={yields}>
                <div className="mt-3 flex flex-col divide-y divide-border">
                  <Row
                    label="YOC netto"
                    sub={`cost basis ${cachedFormatCurrencyEUR(metrics.yocCostBasis, true)} · ${metrics.yocAssetCount} asset`}
                    value={metrics.yocNet === null ? null : formatPercentage(metrics.yocNet, 2)}
                    valueClass="text-foreground"
                    help="Dividendi netti annualizzati sul costo medio di acquisto degli asset che possiedi oggi. I dividendi degli asset venduti restano nello storico ma non entrano qui."
                  />
                  <Row
                    label="YOC lordo"
                    sub={`dividendi ${cachedFormatCurrencyEUR(metrics.yocDividendsGross, true)}`}
                    value={metrics.yocGross === null ? null : formatPercentage(metrics.yocGross, 2)}
                    valueClass="text-foreground"
                    help="Dividendi lordi annualizzati sul costo medio di acquisto. YOC sopra il rendimento corrente = il prezzo è cresciuto più dei dividendi."
                  />
                  <Row
                    label="Rendimento corrente lordo"
                    sub={`valore ${cachedFormatCurrencyEUR(metrics.currentYieldPortfolioValue, true)}`}
                    value={metrics.currentYield === null ? null : formatPercentage(metrics.currentYield, 2)}
                    valueClass="text-foreground"
                    help="Dividendi lordi annualizzati sul valore di mercato di oggi: quanto renderebbe il portafoglio comprato ai prezzi correnti."
                  />
                  <Row
                    label="Rendimento corrente netto"
                    value={metrics.currentYieldNet === null ? null : formatPercentage(metrics.currentYieldNet, 2)}
                    valueClass="text-foreground"
                    help="Dividendi netti (dopo le ritenute) annualizzati sul valore di mercato di oggi: la misura più realistica del reddito passivo."
                  />
                </div>
              </Tile>
            </div>
          )}

          {attribution && (
            <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-12')}>
              <Tile eyebrow="Contributo per strumento" aside={periodAside} reading={describeAttributionCoverage(attribution)}>
                {attribution.rows.length > 0 && <AttributionTable attribution={attribution} />}
                <TileMethodNote subject="Contributo per strumento" summary="Le righe più «Non attribuito» danno il guadagno di mercato.">
                  <span className="block">Prezzo = effetto prezzo sulla quantità detenuta a inizio mese, in euro, sommato sui mesi con il dettaglio per strumento.</span>
                  <span className="block">Un fondo pensione vale la sua variazione al netto dei versamenti; un immobile è al lordo del debito.</span>
                  <span className="block">Dividendi = incassati nel periodo, dal registro dividendi.</span>
                  <span className="block">La somma delle righe più «Non attribuito» è il guadagno di mercato che il TWR misura sugli stessi mesi.</span>
                </TileMethodNote>
              </Tile>
            </div>
          )}

          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-6')}>
            <RollingTile
              eyebrow="CAGR rolling 12 mesi"
              aside="nel periodo"
              reading={describeRolling(rollingCagr.map((p) => p.cagr).filter((v): v is number => v !== null), (v) => signedPercent(v, 1), 'Il CAGR')}
              data={rollingCagr}
              primaryKey="cagr"
              averageKey="cagrMA"
              primaryName="CAGR 12M"
              formatValue={(v) => formatPercentage(v, 1)}
              colorIndex={0}
              ariaLabel="CAGR rolling a 12 mesi con la sua media mobile a 3 mesi"
            />
          </div>
          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-6')}>
            <RollingTile
              eyebrow="Sharpe rolling 12 mesi"
              aside="nel periodo"
              reading={describeRolling(rollingSharpe.map((p) => p.sharpeRatio).filter((v): v is number => v !== null), (v) => formatNumber(v, 2).replace('-', '−'), 'Lo Sharpe')}
              data={rollingSharpe}
              primaryKey="sharpeRatio"
              averageKey="sharpeRatioMA"
              primaryName="Sharpe 12M"
              formatValue={(v) => formatNumber(v, 2).replace('-', '−')}
              colorIndex={2}
              ariaLabel="Sharpe rolling a 12 mesi con la sua media mobile a 3 mesi"
            />
          </div>

          <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-12')}>
            <Tile
              eyebrow="Sotto il massimo (underwater)"
              aside={periodAside}
              reading={[
                { text: 'Sotto il massimo del periodo per ' },
                { text: `${underwaterMonths} ${underwaterMonths === 1 ? 'mese' : 'mesi'}`, mono: true },
                { text: ` su ${underwater.length}` },
                ...(drawdown
                  ? [{ text: '; il punto più basso ' }, { text: `−${formatPercentage(Math.abs(drawdown.value), 1)}`, mono: true, sign: 'negative' as const }, { text: ` a ${monthYear(drawdown.trough)}.` }]
                  : [{ text: '.' }]),
              ]}
            >
              <div className="mt-3">
                {/* The empty reading is decided here, not in the lazy chart, so an empty series loads no chunk and
                    its short line never replaces a 220px placeholder. */}
                {underwater.length === 0 ? (
                  <p className="py-8 text-center text-muted-foreground">Dati insufficienti per visualizzare il grafico underwater</p>
                ) : (
                  <UnderwaterDrawdownChart data={underwater} height={DETTAGLIO_CHART_HEIGHT} fallback={chartPlaceholder} />
                )}
              </div>
              <TileMethodNote subject="Sotto il massimo (underwater)" summary="Ogni punto è la distanza dell&apos;indice TWR dal suo massimo.">
                <span className="block">È la stessa serie della heatmap, concatenata: il massimo è quello raggiunto nel periodo, non un massimo storico.</span>
                <span className="block">Un versamento sposta il patrimonio, non la distanza dal massimo.</span>
              </TileMethodNote>
            </Tile>
          </div>

          <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-12')}>
            <Tile eyebrow="Note metodologiche" aside="finestre e formule" reading={[{ text: 'Come sono misurati i numeri di questa pagina: finestre, snapshot, rendimenti, rischio, contributi e proventi.' }]}>
              <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 text-[12px] leading-[1.5] text-muted-foreground tablet:grid-cols-2 desktop:grid-cols-3">
                <div>
                  <p className="mb-1 font-semibold text-foreground">Periodi e snapshot</p>
                  Gli snapshot sono fotografie di fine mese. Il primo snapshot del periodo è la valutazione di partenza, non un mese
                  misurato: la finestra si apre il 1° del mese dopo. YTD dal 1° gennaio, 1/3/5 anni a mesi interi, Storico dal primo
                  snapshot. Una finestra più corta del suo nome è nominata dai mesi che misura.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">TWR, ROI, CAGR, IRR</p>
                  Il TWR concatena i rendimenti mensili al netto dei flussi ed è annualizzato; sotto i 6 mesi la pagina mostra il rendimento
                  del periodo. Il ROI toglie i versamenti dal guadagno e divide per il capitale iniziale, il CAGR li aggiunge al capitale
                  iniziale: rispondono a domande diverse e non si convertono, e nessuno dei due è il rendimento del periodo. L&apos;IRR è il
                  tasso che spiega il tuo flusso di versamenti e prelievi.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">Rischio</p>
                  Volatilità = deviazione standard dei rendimenti mensili × √12, senza filtri, con un pavimento di 3 mesi. Sharpe e Sortino
                  usano il TWR annualizzato meno il tasso privo di rischio del periodo — il BTP a 10 anni medio di quei mesi, o il valore fisso
                  scelto nelle Impostazioni; il Sortino conta solo i mesi negativi. Il
                  drawdown è misurato sull&apos;indice TWR, quindi non dipende da quanto capitale è entrato.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">Contributi e capitale</p>
                  I contributi netti sono entrate meno uscite registrate in Cashflow, trasferimenti esclusi; i dividendi sono rendimento, non
                  contributo. Il capitale investito conta acquisti meno vendite dal registro operazioni. «Capitale immesso» è il valore a
                  inizio periodo più il capitale entrato da allora: i contributi netti, oppure — quando la base è una parte del patrimonio —
                  i flussi misurati al suo confine (registro operazioni e variazioni di quantità). La distanza dal patrimonio è il mercato.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">Contributo per strumento</p>
                  Per ogni mese con il dettaglio per strumento, effetto prezzo = quantità a inizio mese × variazione del valore unitario in
                  euro; le somme per strumento sono esatte e additive, e la differenza dal guadagno di mercato del TWR è dichiarata come
                  «Non attribuito». Un fondo pensione entra nella base dal mese in cui i versamenti sono tracciati: il suo ingresso è un
                  flusso, i versamenti successivi anche, e la sua variazione al netto dei versamenti è rendimento.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">Heatmap e underwater</p>
                  Ogni mese vale (patrimonio fine mese − cashflow del mese) / patrimonio inizio mese − 1: si sottrae solo il cashflow di quel
                  mese. L&apos;underwater concatena esattamente questi mesi e misura la distanza dal massimo raggiunto: stessa serie, due letture.
                </div>
                <div>
                  <p className="mb-1 font-semibold text-foreground">Benchmark e proventi</p>
                  I portafogli modello sono ETF in USD con ribilanciamento annuale, convertiti in EUR ai cambi di fine mese e annualizzati sugli
                  stessi mesi del tuo portafoglio, ciascuno fino al suo ultimo mese disponibile. YOC e rendimento corrente contano solo gli
                  asset posseduti oggi: dividendi annualizzati sul costo medio o sul valore di mercato.
                </div>
              </div>
            </Tile>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
