'use client';

/**
 * PATRIMONIO › ANDAMENTO (2026-11-29) — «come è andato ogni strumento, mese per mese?»
 *
 * The page's second tab, loaded on demand (its chunk and recharts stay out of Posizioni's first
 * load). It reads what the page already read — the assets, the snapshots' query, the ledger, the
 * Δ the page computes once — and makes no read of its own.
 *
 *   ≥ desktop: verdict with the period as its axis — a year, or «Storico», every month with a snapshot
 *              (owner, 2026-11-29; `?anno=` in the URL) · «Strumenti · {anno}» (12): the measure pill, the
 *              matrix, the legend (and, in euro, the method note) · «Andamento» (12): the selected row's line.
 *   below it:  verdict · year · a strip of two cells · THE tile, always open, its rows opening in
 *              place (`AndamentoRows`). No other tile and no «Il resto della pagina»: the only
 *              sections the strip opens are THE tile and the verdict's «Il perché».
 *
 * The matrix is built in the component body from stable props (React Compiler on, no manual memo).
 */
import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { AssetPerformanceData } from '@/lib/utils/assetPerformanceDeltas';
import { buildInstrumentMatrix, listMatrixYears, sameMonth, summarizeMatrix, type AndamentoMeasure, type AndamentoPeriod } from '@/lib/utils/andamentoMatrix';
import { buildAndamentoVerdict, selectAndamentoStrip } from '@/lib/utils/andamentoNarrative';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { useMobileSections, type SectionSpec } from '@/lib/hooks/useMobileSections';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { cn } from '@/lib/utils';
import { PageVerdict } from '@/components/ui/page-verdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { Tile, TILE_CELL_CLASS } from '@/components/ui/tile';
import { TileMethodNote } from '@/components/ui/tile-method-note';
import { SegmentedPill } from '@/components/ui/segmented-pill';
import { ErrorNotice } from '@/components/ui/error-notice';
import { EmptyState } from '@/components/ui/empty-state';
import { HeatmapLegend, type HeatmapEmptyLabel } from '@/components/ui/heatmap-scale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AndamentoTabSkeleton } from '@/components/assets/AndamentoTabSkeleton';
import { AndamentoMatrix } from '@/components/assets/AndamentoMatrix';
import { AndamentoRows } from '@/components/assets/AndamentoRows';
import { AndamentoLine } from '@/components/assets/AndamentoLine';

export interface AndamentoTabProps {
  assets: Asset[];
  /** The page's `useSnapshots` query, whole: the tab reads its data, its pending and its error. */
  snapshotsQuery: UseQueryResult<MonthlySnapshot[]>;
  /** The ledger's rows, or null when the ledger was not read (its query disabled, pending or failed). */
  trades: AssetTransaction[] | null;
  /** `computeAssetPerformanceDeltas` as the page computes it once: the «Da sempre» column. */
  performance: Record<string, AssetPerformanceData>;
  today: { year: number; month: number };
}

/** THE tile's id: the strip's «Saliti» cell opens it. */
export const ANDAMENTO_TILE_ID = 'andamento-strumenti';

const NO_ROWS: readonly SectionSpec[] = [];
const EMPTY_SNAPSHOTS: MonthlySnapshot[] = [];
const MEASURE_STORAGE_KEY = 'patrimonio.andamento.misura';
const MEASURE_OPTIONS = [
  { value: 'price', label: 'Prezzo %' },
  { value: 'value', label: 'Valore €' },
] as const;
const LEGEND_EMPTY_LABELS: readonly HeatmapEmptyLabel[] = [{ label: 'nessun dato' }, { label: 'senza prezzo', outline: true }];
const VALUE_LEGEND_EMPTY_LABELS: readonly HeatmapEmptyLabel[] = [{ label: 'nessun dato' }];
/** The URL's `?anno=`: a year, or the whole history. */
const PERIOD_PARAM = 'anno';
const HISTORY_VALUE = 'storico';

function readPeriodParam(param: string | null): AndamentoPeriod | null {
  if (param === HISTORY_VALUE) return 'all';
  const year = Number(param);
  return param && Number.isInteger(year) ? year : null;
}
const STRIP_EYEBROWS = { [ANDAMENTO_TILE_ID]: 'gli strumenti', [VERDICT_REST_SECTION]: 'il perché' };

function readStoredMeasure(): AndamentoMeasure {
  if (typeof window === 'undefined') return 'price';
  try {
    return window.localStorage.getItem(MEASURE_STORAGE_KEY) === 'value' ? 'value' : 'price';
  } catch {
    return 'price';
  }
}

function writeStoredMeasure(measure: AndamentoMeasure): void {
  try {
    window.localStorage.setItem(MEASURE_STORAGE_KEY, measure);
  } catch {
    // A browser that refuses storage keeps the choice for the visit only.
  }
}

/** Scroll THE tile into view and give it the focus — what the «Saliti» cell does (it never closes). */
function revealTile(): void {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tile = document.getElementById(ANDAMENTO_TILE_ID);
  tile?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  tile?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
}

export function AndamentoTab({ assets, snapshotsQuery, trades, performance, today }: AndamentoTabProps) {
  const compact = useCompactLayout();
  const sections = useMobileSections({ route: 'assets', tab: 'andamento', sections: NO_ROWS });
  const restCollapse = sections.collapse(VERDICT_REST_SECTION);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [chosenPeriod, setChosenPeriod] = useState<AndamentoPeriod | null>(() => readPeriodParam(searchParams.get(PERIOD_PARAM)));
  const [measure, setMeasure] = useState<AndamentoMeasure>(readStoredMeasure);
  const [chosenRowId, setChosenRowId] = useState<string | null>(null);

  const snapshots = snapshotsQuery.data ?? EMPTY_SNAPSHOTS;
  const years = listMatrixYears(snapshots);
  // The current year when it has a snapshot, else the newest; a year chosen and no longer listed falls back.
  const defaultYear = years.includes(today.year) ? today.year : (years[0] ?? today.year);
  const period: AndamentoPeriod = chosenPeriod === 'all' || (chosenPeriod !== null && years.includes(chosenPeriod)) ? chosenPeriod : defaultYear;
  const history = period === 'all';
  const isCurrentYear = period === today.year;
  const periodName = history ? 'storico' : String(period);
  const matrix = buildInstrumentMatrix({ year: period, assets, snapshots, trades, today });
  const summary = summarizeMatrix(matrix);
  // The selection follows the year: a row no longer listed gives way to the first one with a price.
  const defaultRow = matrix.rows.find((row) => row.priced) ?? matrix.rows[0] ?? null;
  const selectedRow = matrix.rows.find((row) => row.id === chosenRowId) ?? defaultRow;
  const lastMonth = matrix.months.length > 0 ? matrix.months[matrix.months.length - 1] : null;
  const focusMonth = matrix.months.find((key) => sameMonth(key, today)) ?? lastMonth;

  const changePeriod = (value: string) => {
    setChosenPeriod(readPeriodParam(value));
    router.replace(`${pathname}?tab=andamento&${PERIOD_PARAM}=${value}`, { scroll: false });
  };

  const changeMeasure = (next: AndamentoMeasure) => {
    setMeasure(next);
    writeStoredMeasure(next);
  };
  const handleStripOpen = (section: string) => {
    if (section === VERDICT_REST_SECTION) {
      restCollapse?.onOpenChange(true);
      return;
    }
    revealTile();
  };

  if (snapshotsQuery.isLoading) return <AndamentoTabSkeleton />;

  if (snapshotsQuery.isError) {
    return (
      <div className="mt-4">
        <ErrorNotice
          className="max-w-[920px]"
          onRetry={() => void snapshotsQuery.refetch()}
          notice={describeReadFailure({
            subject: 'Andamento',
            consequence: "Gli snapshot mensili non sono stati letti: senza di essi l'andamento degli strumenti non è calcolabile.",
            canRetry: true,
          })}
        />
      </div>
    );
  }

  // Nothing recorded: no verdict and no strip (The Absence-Has-Three-Names Rule).
  if (snapshots.length === 0 || matrix.rows.length === 0) {
    return (
      <div className="mt-4 grid grid-cols-1 gap-3 desktop:grid-cols-12">
        <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
          <Tile id={ANDAMENTO_TILE_ID} eyebrow={snapshots.length === 0 ? 'Strumenti' : `Strumenti · ${periodName}`}>
            <EmptyState
              className="mt-2"
              message={
                snapshots.length === 0
                  ? "Ancora nessuno snapshot: l'andamento nasce dal secondo mese."
                  : `Nessuno strumento ${history ? 'nello storico' : `nel ${period}`}: l'andamento segue gli strumenti, non i conti.`
              }
            />
          </Tile>
        </div>
      </div>
    );
  }

  const verdict = buildAndamentoVerdict(summary, matrix.rows.length, history ? { from: matrix.months[0] } : period, isCurrentYear);
  const strip = selectAndamentoStrip(summary, ANDAMENTO_TILE_ID);
  const yearAxis = (
    <Select value={history ? HISTORY_VALUE : String(period)} onValueChange={changePeriod}>
      <SelectTrigger aria-label="Anno" className="h-11 w-[112px] font-mono tabular-nums data-[size=default]:h-11 desktop:h-9 desktop:data-[size=default]:h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={HISTORY_VALUE}>Storico</SelectItem>
        {years.map((option) => (
          <SelectItem key={option} value={String(option)} className="font-mono tabular-nums">
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="mt-4 flex flex-col gap-3">
      {/* The verdict and the page's one axis: beside it from desktop, under its title below — two
          instances of the same control, the same state (DESIGN.md → Page Verdict). */}
      <div className="flex flex-col gap-3 pt-1 desktop:flex-row desktop:items-start desktop:justify-between desktop:gap-6">
        <PageVerdict
          verdict={verdict}
          ariaLabel="Verdetto sull'andamento degli strumenti"
          axis={yearAxis}
          strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={STRIP_EYEBROWS} />}
          restCollapse={restCollapse}
        />
        <div className="hidden desktop:block">{yearAxis}</div>
      </div>

      <div className="grid grid-cols-1 gap-3 desktop:grid-cols-12">
        <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
          <Tile id={ANDAMENTO_TILE_ID} eyebrow={`Strumenti · ${periodName}`}>
            <SegmentedPill
              options={MEASURE_OPTIONS}
              value={measure}
              onChange={changeMeasure}
              layoutId="andamento-misura"
              ariaLabel="Misura"
              semantics="radio"
              optionClassName="min-h-11 desktop:min-h-0"
              className="mt-2 w-fit"
            />
            {compact ? (
              <AndamentoRows matrix={matrix} measure={measure} focusMonth={focusMonth} />
            ) : (
              <AndamentoMatrix
                matrix={matrix}
                measure={measure}
                isCurrentYear={isCurrentYear}
                performance={performance}
                selectedId={selectedRow?.id ?? null}
                onSelect={setChosenRowId}
              />
            )}
            <HeatmapLegend className="mt-4" emptyLabels={measure === 'price' ? LEGEND_EMPTY_LABELS : VALUE_LEGEND_EMPTY_LABELS} />
            {measure === 'value' && (
              <TileMethodNote
                className="mt-3"
                subject="Valore €"
                summary={
                  trades === null
                    ? 'Operazioni non lette: la variazione comprende acquisti e vendite, e i mesi con operazioni non sono segnati.'
                    : 'Al netto di acquisti e vendite: quanto ha reso la posizione in euro. I mesi con operazioni hanno un punto.'
                }
              >
                <span>
                  Ogni cella è il valore a fine mese meno quello del mese prima, tolti gli acquisti e aggiunte le vendite del mese al
                  prezzo dell&apos;operazione (le commissioni sono una spesa a parte). Il colore è quella cifra sul capitale al lavoro
                  nel mese: il valore del mese prima più gli acquisti.
                </span>
                <span>
                  {history
                    ? '«Da sempre» parte dal primo snapshot.'
                    : "Lo YTD parte da dicembre dell'anno prima o, senza quello snapshot, dal primo mese dell'anno."}
                </span>
              </TileMethodNote>
            )}
          </Tile>
        </div>

        {!compact && selectedRow && (
          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
            <Tile eyebrow="Andamento" ariaLabel={`Andamento di ${selectedRow.label}`}>
              <p className="mt-2 text-[15px] font-medium text-foreground">{selectedRow.label}</p>
              <div className="mt-3">
                <AndamentoLine label={selectedRow.label} measure={measure} cells={selectedRow.cells} priced={selectedRow.priced} history={history} />
              </div>
            </Tile>
          </div>
        )}
      </div>
    </div>
  );
}
