'use client';

/**
 * «Dettaglio», below the grid behind a disclosure: the four chapters the old page carried in
 * full — the year-over-year variation, savings and market month by month over the whole
 * history, the labor-vs-investments recap (when the labor categories are configured) and the
 * notes — at the tile's cadence. Closed by default: the verdict and the five tiles already
 * answer the page's question; this is the reference material.
 *
 * Nothing is fetched here: the rows come from chartService and growthDrivers through the page, the words from
 * `storicoNarrative.ts`, so no figure can disagree with the grid.
 */

import { useMemo, useState, type RefObject } from 'react';
import Link from 'next/link';
import { ChevronDown, MessageSquare, Settings } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import type { Narrative } from '@/lib/utils/narrative';
import type { PeriodMonth } from '@/lib/utils/storicoSummary';
import { buildLaborOtherRows, describeLabor, describeLaborTaxes, describeLaborWindow, describeMonthlyDrivers, describeMonthNoteRow, describeNotes, describeOtherIncome, describeYearlyVariation, DIVIDENDS_OUTSIDE_CASHFLOW, DRIVER_MONTHLY_NO_BAR_NOTE, formatPeriodMonth, OTHER_ROW_CAPTIONS, type LaborMetricsInput, type MonthlyDriverRow, type YearlyVariationRow } from '@/lib/utils/storicoNarrative';
import { NarrativeText } from '@/components/ui/narrative-text';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { formatPercentage, type prepareMonthlyLaborMetricsData } from '@/lib/services/chartService';
import { formatCurrencyTick, formatTickNumber } from '@/lib/utils/chartTicks';
import { signTextClass } from '@/lib/utils/metricColors';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tile, TILE_CELL_CLASS, TILE_EYEBROW_CLASS, TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { describeMonthNotesEyebrow, type MonthNoteView } from '@/lib/utils/monthNoteView';
import { TileMethodNote } from '@/components/ui/tile-method-note';
import { SeriesLegend } from '@/components/ui/series-legend';
import { AsideToggle } from '@/components/ui/aside-toggle';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import LaborMetricsChart from '@/components/dashboard/LaborMetricsChart';

export interface StoricoNote extends PeriodMonth {
  note: string;
}

/**
 * The «Lavoro e investimenti» figures: the cumulative recap over every Driver year («Dal 2025»),
 * one recap per year for the Select, the monthly series under the rows, and whether the settings
 * carry a dividend category (without it the receipts never reach the cashflow and stay in «Mercato»).
 */
export interface LaborTileData {
  all: LaborMetricsInput;
  /** Newest first, as the Driver lists its years. */
  years: Array<{ year: number; metrics: LaborMetricsInput }>;
  chartData: ReturnType<typeof prepareMonthlyLaborMetricsData>;
  hasDividendCategory: boolean;
}

interface StoricoDettaglioProps {
  currentYear: number;
  /** The cashflow floor: the monthly rows start there, and the tile says so. */
  startYear: number;
  yearlyVariation: YearlyVariationRow[];
  /** Every month with a previous-month baseline, chronological. */
  monthlyDrivers: MonthlyDriverRow[];
  /** The years a month row exists for, newest first. */
  driverYears: number[];
  labor: LaborTileData | null;
  /** Newest first. */
  notes: StoricoNote[];
  snapshotCount: number;
  onAddNote: (opener: HTMLElement) => void;
  /** Demo mode: the note dialog would write into the shared demo snapshots. */
  disabled?: boolean;
  /** The app's notes on the months that jolted, newest first; empty draws no block. */
  monthNotes: readonly MonthNoteView[];
  /** Their read failed with nothing to show: one line says so. */
  monthNotesFailed: boolean;
  onRetryMonthNotes: () => void;
  onOpenMonthNote: (view: MonthNoteView, trigger: HTMLElement | null) => void;
  /** How many of them are rings on the curve (a month with no snapshot has a row and no ring). */
  ringedNoteCount: number;
  /** «Aggiungi una nota»: where the focus goes after a note is removed. */
  notesAddRef?: RefObject<HTMLButtonElement | null>;
}

const TOOLTIP_CONTENT_STYLE = { backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--costume-control-frame-radius, 8px)', color: 'var(--card-foreground)', fontSize: 12 } as const;
const TOOLTIP_LABEL_STYLE = { color: 'var(--card-foreground)', fontWeight: 600 } as const;
const TOOLTIP_ITEM_STYLE = { color: 'var(--card-foreground)' } as const;
const CURSOR_FILL = { fill: 'var(--foreground)', fillOpacity: 0.06 } as const;

type YoyUnit = 'eur' | 'pct';
const YOY_UNITS: ReadonlyArray<{ value: YoyUnit; label: string }> = [
  { value: 'eur', label: '€' },
  { value: 'pct', label: '%' },
];

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;

// ─── Variazione anno su anno ──────────────────────────────────────────────────

function YearlyVariationTile({ rows, currentYear }: { rows: YearlyVariationRow[]; currentYear: number }) {
  const [unit, setUnit] = useState<YoyUnit>('eur');
  const chartColors = useChartColors();
  const prefersReducedMotion = useReducedMotion();
  const reading = useMemo(() => describeYearlyVariation(rows, currentYear), [rows, currentYear]);
  const format = (value: number) => (unit === 'pct' ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatPercentage(Math.abs(value), 1)}` : signed(value));

  return (
    <Tile eyebrow="Variazione anno su anno" aside={<AsideToggle options={YOY_UNITS} value={unit} onChange={setUnit} ariaLabel="Unità della variazione" />} reading={reading}>
      {rows.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.45] text-muted-foreground">Nessuno storico disponibile.</p>
      ) : (
        <div className="mt-3 h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={{ top: 4, right: 20, left: 0, bottom: 0 }}
              role="img"
              aria-label={`Variazione del patrimonio per anno. ${rows.map((r) => `${r.year}: ${signed(r.variation)}`).join('; ')}.`}
              accessibilityLayer={false}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="year" tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => (unit === 'pct' ? `${formatTickNumber(v)}%` : formatCurrencyTick(v))} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" />
              <Tooltip
                formatter={(value) => (typeof value === 'number' ? format(value) : '—')}
                labelFormatter={(year) => `Anno ${year}`}
                contentStyle={TOOLTIP_CONTENT_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={CURSOR_FILL}
              />
              <Bar dataKey={unit === 'pct' ? 'variationPercentage' : 'variation'} name="Variazione" fill={chartColors[0] ?? 'var(--chart-1)'} isAnimationActive={!prefersReducedMotion} animationDuration={600} animationEasing="ease-out">
                {rows.map((row) => (
                  // A running year is drawn softer: real, but not comparable with the closed ones.
                  <Cell key={row.year} fill={row.variation >= 0 ? (chartColors[0] ?? 'var(--chart-1)') : 'var(--destructive)'} fillOpacity={Number(row.year) === currentYear ? 0.55 : 1} stroke={Number(row.year) === currentYear ? 'var(--foreground)' : undefined} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <TileMethodNote subject="Variazione anno su anno" summary="L'anno in corso è disegnato più chiaro: non è confrontabile con quelli chiusi.">
        <span>Ogni anno è misurato da dicembre dell&apos;anno prima al suo ultimo snapshot; il primo anno, dal primo snapshot.</span>
      </TileMethodNote>
    </Tile>
  );
}

// ─── Risparmio e mercato per mese ─────────────────────────────────────────────

type MonthlyDriverDatum = MonthlyDriverRow & { period: string; taxBar: number };

/**
 * Every part of the hovered month — the three drawn as bars and the ones that are not (mortgage,
 * pension contributions, the parts of «altre»: owner, 2026-09-19, «riga + tooltip, niente barra»). A
 * module-level component, cloned by Recharts with its props (an inline arrow would remount it).
 */
export function DriverMonthTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: MonthlyDriverDatum }> }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  const parts: Array<{ label: string; value: number }> = [
    { label: 'Risparmio', value: row.netSavings },
    { label: 'Mercato', value: row.market },
    { label: 'Tasse sulle vendite', value: -row.taxes },
    { label: 'Mutuo rimborsato', value: row.debtRepaid },
    { label: 'Versamenti al fondo pensione', value: row.pensionContributions },
    { label: 'Valore degli immobili', value: row.otherProperties },
    { label: 'Fondo pensione non tracciato', value: row.otherPension },
    { label: 'Quantità fuori dal registro', value: row.otherHoldings },
    { label: 'Saldi dei conti', value: row.otherAccounts },
  ].filter((part, i) => i < 2 || Math.abs(Math.round(part.value)) >= 1);
  return (
    <div style={TOOLTIP_CONTENT_STYLE} className="px-2.5 py-2">
      <p style={TOOLTIP_LABEL_STYLE} className="m-0 mb-1">{formatPeriodMonth(row)}</p>
      {parts.map((part) => (
        <p key={part.label} style={TOOLTIP_ITEM_STYLE} className="m-0 flex justify-between gap-4">
          <span>{part.label}</span>
          <span className="font-mono tabular-nums">{signed(part.value)}</span>
        </p>
      ))}
    </div>
  );
}

function MonthlyDriversTile({ rows, years, startYear }: { rows: MonthlyDriverRow[]; years: number[]; startYear: number }) {
  const [year, setYear] = useState<'all' | number>('all');
  const chartColors = useChartColors();
  const prefersReducedMotion = useReducedMotion();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const shown = useMemo(() => (year === 'all' ? rows : rows.filter((r) => r.year === year)), [rows, year]);
  const data = useMemo<MonthlyDriverDatum[]>(() => shown.map((r) => ({ ...r, period: `${MONTH_NAMES_SHORT[r.month - 1].toLowerCase()} ${String(r.year).slice(2)}`, taxBar: -r.taxes })), [shown]);
  const hasTaxes = data.some((r) => r.taxes > 0);
  const reading = useMemo(() => describeMonthlyDrivers(shown), [shown]);

  const aside =
    years.length > 0 ? (
      <Select value={String(year)} onValueChange={(v) => setYear(v === 'all' ? 'all' : Number(v))}>
        <SelectTrigger size="sm" className="gap-1.5 px-2.5 text-[11px] font-medium text-foreground data-[size=sm]:h-11 desktop:data-[size=sm]:h-8" aria-label="Anno">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Dal {startYear}</SelectItem>
          {years.map((y) => (
            <SelectItem key={y} value={String(y)}>
              {y}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : undefined;

  return (
    <Tile eyebrow="Risparmio e mercato per mese" aside={aside} reading={reading}>
      {data.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.45] text-muted-foreground">Nessun mese con lo snapshot del mese prima: la scomposizione parte dal secondo snapshot consecutivo.</p>
      ) : (
        <div className="mt-3 h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 4, right: 20, left: 0, bottom: 0 }}
              role="img"
              aria-label={`Risparmio, mercato e tasse sulle vendite per mese. ${data.map((r) => `${formatPeriodMonth(r)}: risparmio ${signed(r.netSavings)}, mercato ${signed(r.market)}${r.taxes > 0 ? `, tasse ${signed(-r.taxes)}` : ''}`).join('; ')}.`}
              accessibilityLayer={false}
              barGap={2}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="period" tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={isMobile ? 40 : 24} />
              <YAxis tickFormatter={(v: number) => formatCurrencyTick(v)} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" />
              <Tooltip content={<DriverMonthTooltip />} cursor={CURSOR_FILL} />
              <Bar dataKey="netSavings" name="Risparmio" fill={chartColors[1] ?? 'var(--chart-2)'} isAnimationActive={!prefersReducedMotion} animationDuration={600} animationEasing="ease-out" />
              <Bar dataKey="market" name="Mercato" fill={chartColors[0] ?? 'var(--chart-1)'} isAnimationActive={!prefersReducedMotion} animationDuration={600} animationEasing="ease-out">
                {data.map((row) => (
                  <Cell key={`${row.year}-${row.month}`} fill={row.market >= 0 ? (chartColors[0] ?? 'var(--chart-1)') : 'var(--destructive)'} />
                ))}
              </Bar>
              {hasTaxes && <Bar dataKey="taxBar" name="Tasse sulle vendite" fill={chartColors[3] ?? 'var(--chart-4)'} isAnimationActive={!prefersReducedMotion} animationDuration={600} animationEasing="ease-out" />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {data.length > 0 && (
        <SeriesLegend
          className="mt-2"
          items={[
            { label: 'Risparmio', colors: ['var(--chart-2)'] },
            { label: 'Mercato (rosso se in perdita)', colors: ['var(--chart-1)', 'var(--destructive)'] },
            ...(hasTaxes ? [{ label: 'Tasse sulle vendite', colors: ['var(--chart-4)'] }] : []),
          ]}
        />
      )}
      <TileMethodNote subject="Risparmio e mercato per mese" summary={`La scomposizione del Driver, mese per mese, dal ${startYear}.`}>
        <span>Il {startYear} è l&apos;anno da cui il cashflow è completo: prima non ci sono entrate e spese da cui misurare il risparmio.</span>
        <span>{DRIVER_MONTHLY_NO_BAR_NOTE}</span>
      </TileMethodNote>
    </Tile>
  );
}

// ─── Lavoro e investimenti ────────────────────────────────────────────────────

/** A figure under a euro is neither a gain nor a loss: no sign, no colour (the sign is decided on the PRINTED value). */
const isPrintedZero = (value: number) => Math.abs(Math.round(value)) < 1;
const signedOrZero = (value: number) => (isPrintedZero(value) ? cachedFormatCurrencyEUR(0, true) : signed(value));
/** A figure inside an 11px caption keeps the Mono Mandate. */
const Mono = ({ value }: { value: number }) => <span className="font-mono tabular-nums">{cachedFormatCurrencyEUR(Math.abs(value), true)}</span>;

/**
 * `flow`: money moved, neither a gain nor a loss (savings, another income, a mortgage repaid, a
 * contribution, the other changes) — signed, never coloured. `gain`: the market, coloured by its
 * sign. `loss`: the sale tax. `total`: the growth the rows add up to. The Driver's ledger prints
 * its rows by the same rule (`DriverLedgerKind`): until 2026-09-20 every row here took the sign
 * colour, so a mortgage instalment read as a gain beside a Driver that left it uncoloured.
 */
type LaborRowTone = 'flow' | 'gain' | 'loss' | 'total';

function laborValueClass(tone: LaborRowTone, value: number): string {
  if (isPrintedZero(value) || tone === 'flow') return 'text-foreground';
  return tone === 'loss' ? 'text-destructive' : signTextClass(value);
}

/**
 * One cause of the growth, or the total they add up to (bold, the closing row of a Ranked Rows
 * with Residual list — DESIGN.md).
 */
function LaborRow({ label, caption, value, tone = 'flow' }: { label: string; caption: React.ReactNode; value: number; tone?: LaborRowTone }) {
  return (
    <div className="flex items-center justify-between gap-3 py-[9px]">
      <span className="min-w-0">
        <span className={cn('block text-[13px] text-foreground', tone === 'total' && 'font-semibold')}>{label}</span>
        <span className="block text-[11px] text-muted-foreground">{caption}</span>
      </span>
      <span className={cn('shrink-0 font-mono text-[15px] tabular-nums', tone === 'total' ? 'font-bold' : 'font-semibold', laborValueClass(tone, value))}>{signedOrZero(value)}</span>
    </div>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * «Lavoro e investimenti»: the causes that add up to the growth of the same window — what was
 * saved from work, what the other income categories brought in, then the Driver's own parts
 * (market, sale taxes, mortgage, pension contributions, other changes; a part printed as zero
 * has no row) — closed by the total, so nothing is left to the eye to attribute and the page
 * never prints two «mercato» (owner, 2026-09-19). The window is the Driver's (baseline → last
 * snapshot), selectable per year like the tile beside it; the tax on today's LATENT gains is a
 * footer on the cumulative recap only, since an estimate on today's gains belongs to no year.
 */
function LaborTile({ labor, startYear }: { labor: LaborTileData | null; startYear: number }) {
  const [year, setYear] = useState<'all' | number>('all');
  const isMobile = useMediaQuery('(max-width: 767px)');
  const metrics = useMemo(() => {
    if (!labor) return null;
    if (year === 'all') return labor.all;
    return labor.years.find((entry) => entry.year === year)?.metrics ?? labor.all;
  }, [labor, year]);
  const chartData = useMemo(() => (!labor ? [] : year === 'all' ? labor.chartData : labor.chartData.filter((row) => row.year === year)), [labor, year]);
  const reading = useMemo(() => (metrics ? describeLabor(metrics) : null), [metrics]);
  const taxes = useMemo(() => (metrics && year === 'all' ? describeLaborTaxes(metrics) : null), [metrics, year]);

  if (!labor || !metrics) {
    return (
      <Tile eyebrow="Lavoro e investimenti" reading={null}>
        <p className="mt-3 text-[13px] leading-[1.45] text-muted-foreground">
          Configura le categorie «reddito da lavoro» nelle Impostazioni per leggere quanto hai guadagnato lavorando, quanto ne hai messo da parte e quanto ha aggiunto il mercato.
        </p>
        <p className="mt-auto border-t border-border pt-3.5 text-[11px]">
          <Link href="/dashboard/settings" className="inline-flex items-center gap-1.5 text-foreground underline-offset-2 hover:underline">
            <Settings className="h-3 w-3" aria-hidden="true" />
            Vai alle Impostazioni
          </Link>
        </p>
      </Tile>
    );
  }

  // The rows add up to the closing one on the PRINTED figures, like the Driver's ledger: the euro of
  // rounding goes to the remainder, «Saldi dei conti».
  const otherRows = buildLaborOtherRows(metrics);

  const aside =
    labor.years.length > 0 ? (
      <Select value={String(year)} onValueChange={(v) => setYear(v === 'all' ? 'all' : Number(v))}>
        <SelectTrigger size="sm" className="gap-1.5 px-2.5 text-[11px] font-medium text-foreground data-[size=sm]:h-11 desktop:data-[size=sm]:h-8" aria-label="Anno del recap lavoro e investimenti">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Dal {startYear}</SelectItem>
          {labor.years.map((entry) => (
            <SelectItem key={entry.year} value={String(entry.year)}>
              {entry.year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : undefined;

  return (
    <Tile eyebrow="Lavoro e investimenti" aside={aside} reading={reading}>
      <div className="mt-3 flex flex-col divide-y divide-border">
        <LaborRow
          label="Risparmiato da lavoro"
          caption={
            <>
              reddito da lavoro <Mono value={metrics.totalLaborIncome} /> meno tutte le spese <Mono value={metrics.totalExpensesSum} />
            </>
          }
          value={metrics.totalSavedFromWork}
        />
        <LaborRow label="Altre entrate" caption={describeOtherIncome(metrics.otherIncomeByCategory)} value={metrics.otherIncome} />
        <LaborRow label="Mercato" caption="la variazione di prezzo di ogni strumento, come nel Driver" value={metrics.totalInvestmentGrowthGross} tone="gain" />
        {!isPrintedZero(metrics.saleTaxes) && <LaborRow label="Tasse sulle vendite" caption="stimate sulle plusvalenze realizzate" value={-metrics.saleTaxes} tone="loss" />}
        {!isPrintedZero(metrics.debtRepaid) && <LaborRow label="Mutuo rimborsato" caption="la quota capitale delle rate, che resta nel patrimonio" value={metrics.debtRepaid} />}
        {!isPrintedZero(metrics.pensionContributions) && <LaborRow label="Versamenti al fondo pensione" caption="TFR, datore e volontari registrati in Previdenza" value={metrics.pensionContributions} />}
        {otherRows.map((row) => (
          <LaborRow key={row.key} label={row.label} caption={OTHER_ROW_CAPTIONS[row.key]} value={row.value} />
        ))}
        <LaborRow label="Crescita del patrimonio" caption={lowerFirst(describeLaborWindow(metrics))} value={metrics.netWorthGrowth} tone="total" />
      </div>
      {chartData.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <LaborMetricsChart data={chartData} isMobile={isMobile} />
        </div>
      )}
      {/* One footer: the two conditional notes, then the method — the wrapper owns the rule and the push. */}
      <div className="mt-auto flex flex-col gap-1 border-t border-border pt-3.5 text-[11px] leading-[1.45] text-muted-foreground">
        {taxes && <NarrativeText segments={taxes} figureClassName="font-medium" />}
        {!labor.hasDividendCategory && <p className="m-0">{DIVIDENDS_OUTSIDE_CASHFLOW}</p>}
        <TileMethodNote subject="Lavoro e investimenti" summary="Le voci sommano alla crescita della stessa finestra." className="mt-0 border-t-0 pt-0">
          <span>La finestra è quella del Driver, chiusa sull&apos;ultimo snapshot: le righe ancora in calendario non contano.</span>
          <span>Il colore del segno va solo a ciò che è un guadagno o una perdita: il mercato e le tasse. Risparmio, altre entrate, mutuo e versamenti sono flussi.</span>
        </TileMethodNote>
      </div>
    </Tile>
  );
}

// ─── Note ─────────────────────────────────────────────────────────────────────

type NotesTileProps = Pick<StoricoDettaglioProps, 'notes' | 'snapshotCount' | 'onAddNote' | 'monthNotes' | 'monthNotesFailed' | 'onRetryMonthNotes' | 'onOpenMonthNote' | 'notesAddRef' | 'ringedNoteCount'> & { disabled: boolean };

function NotesTile({ notes, snapshotCount, onAddNote, disabled, monthNotes, monthNotesFailed, onRetryMonthNotes, onOpenMonthNote, notesAddRef, ringedNoteCount }: NotesTileProps) {
  const reading: Narrative = describeNotes(notes.length, snapshotCount, notes[0] ?? null, monthNotes.length, ringedNoteCount === monthNotes.length);
  return (
    <Tile
      eyebrow="Note"
      aside={
        <button
          ref={notesAddRef}
          type="button"
          onClick={(event) => onAddNote(event.currentTarget)}
          disabled={disabled}
          aria-label={disabled ? 'Aggiungi una nota — non disponibile in modalità demo' : undefined}
          className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-3 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 desktop:h-8 desktop:px-2.5"
        >
          <MessageSquare className="h-3 w-3" aria-hidden="true" />
          Aggiungi una nota
        </button>
      }
      reading={reading}
    >
      {notes.length > 0 && (
        <div className="mt-3 flex flex-col divide-y divide-border border-t border-border">
          {notes.map((n) => (
            <div key={`${n.year}-${n.month}`} className="py-2.5">
              <p className="font-mono text-[11px] tabular-nums text-muted-foreground">{formatPeriodMonth(n)}</p>
              <p className="mt-1 whitespace-pre-line text-[13px] leading-[1.45] text-foreground">{n.note}</p>
            </div>
          ))}
        </div>
      )}
      {monthNotesFailed ? (
        <p role="status" className="mt-4 text-[13px] text-muted-foreground">
          Le note dell{"'"}app sui mesi movimentati non si sono caricate.{' '}
          <button type="button" onClick={onRetryMonthNotes} className="underline underline-offset-2 hover:text-foreground">
            Riprova
          </button>
        </p>
      ) : (
        monthNotes.length > 0 && (
          <>
            <h4 className={cn(TILE_SUB_EYEBROW_CLASS, 'mt-4')}>{describeMonthNotesEyebrow(monthNotes.length)}</h4>
            <ul className="mt-1.5 flex flex-col divide-y divide-border border-t border-border" aria-label="Mesi annotati dall'app">
              {monthNotes.map((view) => (
                <li key={view.periodKey}>
                  <button
                    type="button"
                    onClick={(event) => onOpenMonthNote(view, event.currentTarget)}
                    aria-label={describeMonthNoteRow(view)}
                    className="flex min-h-[44px] w-full flex-col items-start gap-1 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className={cn('font-mono text-[11px] tabular-nums', view.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground')}>
                      {view.period.toLowerCase()} · {view.eyebrow}
                    </span>
                    <span className="text-[13px] leading-[1.45] text-foreground">{view.headline}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )
      )}
      <p className="mt-auto border-t border-border pt-3.5 text-[11px] leading-[1.45] text-muted-foreground">
        Le note sono i punti ambrati sul grafico Evoluzione: un evento che spiega un salto, scritto nel mese in cui è successo.
        {ringedNoteCount > 0 && " Gli anelli sono i mesi che l'app ha annotato da sola."}
      </p>
    </Tile>
  );
}

// ─── The disclosure ───────────────────────────────────────────────────────────

export function StoricoDettaglio({ currentYear, startYear, yearlyVariation, monthlyDrivers, driverYears, labor, notes, snapshotCount, onAddNote, disabled = false, monthNotes, monthNotesFailed, onRetryMonthNotes, onOpenMonthNote, notesAddRef, ringedNoteCount }: StoricoDettaglioProps) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {/* No `aria-label`: the name is the visible text, contents included — a label of one word hid from a
          screen reader the list a sighted reader uses to decide whether to open it (WCAG 2.5.3). */}
      <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm border-t border-border/40 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={TILE_EYEBROW_CLASS}>Dettaglio</span>
          {/* A flex item drops a leading space on screen, but the accessible name keeps it: without it a screen reader said «DettaglioVariazione». */}
          <span className="sr-only">: </span>
          <span className="text-[13px] text-muted-foreground">Variazione anno su anno · Risparmio e mercato per mese · Lavoro e investimenti · Note</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1">
        <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 desktop:grid-cols-12">
          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-6')}>
            <YearlyVariationTile rows={yearlyVariation} currentYear={currentYear} />
          </div>
          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-6')}>
            <MonthlyDriversTile rows={monthlyDrivers} years={driverYears} startYear={startYear} />
          </div>
          <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-7')}>
            <LaborTile labor={labor} startYear={startYear} />
          </div>
          <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-5')}>
            <NotesTile
              notes={notes}
              snapshotCount={snapshotCount}
              onAddNote={onAddNote}
              disabled={disabled}
              monthNotes={monthNotes}
              monthNotesFailed={monthNotesFailed}
              onRetryMonthNotes={onRetryMonthNotes}
              onOpenMonthNote={onOpenMonthNote}
              ringedNoteCount={ringedNoteCount}
              notesAddRef={notesAddRef}
            />
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
