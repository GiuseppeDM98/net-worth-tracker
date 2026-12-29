'use client';

/**
 * PATRIMONIO › ANDAMENTO (2026-11-29) — «come è andato ogni strumento, mese per mese?» — and, since
 * 2026-11-30, «come si sono spostate le classi?» and the daily line.
 *
 * The page's second tab, loaded on demand (its chunk and recharts stay out of Posizioni's first
 * load). It reads what the page already read — the assets, the snapshots' query, the ledger, the
 * Δ the page computes once — plus two reads of its own: the daily archive of the current year, and the
 * pension funds' contributions, which a fund's months are net of (owner, 2026-11-30).
 *
 *   ≥ desktop: verdict with the period as its axis — a year, or «Storico», every month with a snapshot
 *              (owner, 2026-11-29; `?anno=` in the URL) and the view «Strumenti» | «Classi» beside it ·
 *              «Strumenti · {anno}» or «Classi · {anno}» (12): the measure pill, the matrix, the legend ·
 *              «Andamento» (12): the selected row's line, daily on the current year once the archive
 *              holds enough days.
 *   below it:  verdict · year · the view · a strip of two cells · THE tile, always open, its rows opening in
 *              place. No other tile and no «Il resto della pagina»: the only sections the strip opens
 *              are THE tile and the verdict's «Il perché».
 *
 * The matrices are built in the component body from stable props (React Compiler on, no manual memo).
 */
import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { AssetPerformanceData } from '@/lib/utils/assetPerformanceDeltas';
import {
  buildClassMatrix,
  buildInstrumentMatrix,
  listMatrixYears,
  sameMonth,
  summarizeMatrix,
  type AndamentoMeasure,
  type AndamentoPeriod,
  type AndamentoRow,
  type ClassRow,
} from '@/lib/utils/andamentoMatrix';
import { buildAndamentoVerdict, buildClassVerdict, selectAndamentoStrip, selectClassStrip } from '@/lib/utils/andamentoNarrative';
import { classDailyLine, dayChanges, dayOfYear, instrumentDailyLine, tradesByDay, type DayStep, type LineGrain, type LineUnit } from '@/lib/utils/andamentoDaily';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { useDailySnapshots } from '@/lib/hooks/useDailySnapshots';
import { usePensionContributions } from '@/lib/hooks/usePensionContributions';
import { useMobileSections, type SectionSpec } from '@/lib/hooks/useMobileSections';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { splitVerdict } from '@/lib/utils/narrative';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { cn } from '@/lib/utils';
import { PageVerdict } from '@/components/ui/page-verdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { Tile, TILE_CELL_CLASS } from '@/components/ui/tile';
import { TileMethodNote } from '@/components/ui/tile-method-note';
import { LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SegmentedPill } from '@/components/ui/segmented-pill';
import { ErrorNotice } from '@/components/ui/error-notice';
import { EmptyState } from '@/components/ui/empty-state';
import { HeatmapLegend, type HeatmapEmptyLabel } from '@/components/ui/heatmap-scale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AndamentoTabSkeleton } from '@/components/assets/AndamentoTabSkeleton';
import { AndamentoMatrix } from '@/components/assets/AndamentoMatrix';
import type { StripSource } from '@/components/assets/andamentoCells';
import { AndamentoRows } from '@/components/assets/AndamentoRows';
import { AndamentoClassMatrix, type ClassMeasure } from '@/components/assets/AndamentoClassMatrix';
import { AndamentoClassRows } from '@/components/assets/AndamentoClassRows';
import { AndamentoLine } from '@/components/assets/AndamentoLine';
import { buildClassLine, buildInstrumentLine, type DailyArchive } from '@/components/assets/andamentoLineModel';

export interface AndamentoTabProps {
  assets: Asset[];
  /** The page's `useSnapshots` query, whole: the tab reads its data, its pending and its error. */
  snapshotsQuery: UseQueryResult<MonthlySnapshot[]>;
  /** The ledger's rows, or null when the ledger was not read (its query disabled, pending or failed). */
  trades: AssetTransaction[] | null;
  /** `computeAssetPerformanceDeltas` as the page computes it once: the «Da sempre» column. */
  performance: Record<string, AssetPerformanceData>;
  today: { year: number; month: number };
  /** The OWNER's id (`useActiveAccount().ownerId`), never the viewer's: a co-owner reads the owner's archive. */
  ownerId: string | undefined;
}

/** THE tile's id: the strip's first cell opens it. */
export const ANDAMENTO_TILE_ID = 'andamento-strumenti';

type AndamentoView = 'instruments' | 'classes';

const NO_ROWS: readonly SectionSpec[] = [];
const EMPTY_SNAPSHOTS: MonthlySnapshot[] = [];
const NO_POINTS: never[] = [];
const MEASURE_STORAGE_KEY = 'patrimonio.andamento.misura';
const VIEW_STORAGE_KEY = 'patrimonio.andamento.vista';
const CLASS_MEASURE_STORAGE_KEY = 'patrimonio.andamento.misuraClassi';
/** «Raggruppa per classe» of the instrument view: its own choice, not Posizioni's (owner, 2026-11-30). */
const GROUP_STORAGE_KEY = 'patrimonio.andamento.raggruppa';
/** The line's grain, daily or monthly: the reader's choice, remembered (owner, 2026-11-30). */
const GRAIN_STORAGE_KEY = 'patrimonio.andamento.grana';
/** The daily window below `desktop:`: the last 90 days; at `desktop:` the year so far, never less, so January never falls back to months (owner, 2026-11-23). */
const COMPACT_DAILY_DAYS = 90;
const MEASURE_OPTIONS = [
  { value: 'price', label: 'Prezzo %' },
  { value: 'value', label: 'Valore €' },
] as const;
const VIEW_OPTIONS = [
  { value: 'instruments', label: 'Strumenti' },
  { value: 'classes', label: 'Classi' },
] as const;
const CLASS_MEASURE_OPTIONS = [
  { value: 'weight', label: 'Peso (punti)' },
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
/** Where the focus goes when a cell opens «Il perché» and the verdict has none. */
const ANDAMENTO_VERDICT_ID = 'and-verdetto';
const STRIP_EYEBROWS = { [ANDAMENTO_TILE_ID]: 'gli strumenti', [VERDICT_REST_SECTION]: 'il perché' };
const CLASS_STRIP_EYEBROWS = { [ANDAMENTO_TILE_ID]: 'le classi', [VERDICT_REST_SECTION]: 'il perché' };

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const stored = window.localStorage.getItem(key);
    return allowed.find((option) => option === stored) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A browser that refuses storage keeps the choice for the visit only.
  }
}

/** Scroll THE tile into view and give it the focus — what the strip's first cell does (it never closes). */
function revealTile(): void {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tile = document.getElementById(ANDAMENTO_TILE_ID);
  tile?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  tile?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
}

export function AndamentoTab({ assets, snapshotsQuery, trades, performance, today, ownerId }: AndamentoTabProps) {
  const compact = useCompactLayout();
  const sections = useMobileSections({ route: 'assets', tab: 'andamento', sections: NO_ROWS });
  const restCollapse = sections.collapse(VERDICT_REST_SECTION);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [chosenPeriod, setChosenPeriod] = useState<AndamentoPeriod | null>(() => readPeriodParam(searchParams.get(PERIOD_PARAM)));
  const [measure, setMeasure] = useState<AndamentoMeasure>(() => readStored(MEASURE_STORAGE_KEY, ['price', 'value'], 'price'));
  const [view, setView] = useState<AndamentoView>(() => readStored(VIEW_STORAGE_KEY, ['instruments', 'classes'], 'instruments'));
  const [classMeasure, setClassMeasure] = useState<ClassMeasure>(() => readStored(CLASS_MEASURE_STORAGE_KEY, ['weight', 'value'], 'weight'));
  // Each view keeps its own selection.
  const [lineGrain, setLineGrain] = useState<LineGrain>(() => readStored(GRAIN_STORAGE_KEY, ['daily', 'monthly'], 'daily'));
  const [grouped, setGrouped] = useState<boolean>(() => readStored(GROUP_STORAGE_KEY, ['on', 'off'], 'off') === 'on');
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  const [chosenRowId, setChosenRowId] = useState<string | null>(null);
  const [chosenClass, setChosenClass] = useState<string | null>(null);

  const snapshots = snapshotsQuery.data ?? EMPTY_SNAPSHOTS;
  const years = listMatrixYears(snapshots);
  // The current year when it has a snapshot, else the newest; a year chosen and no longer listed falls back.
  const defaultYear = years.includes(today.year) ? today.year : (years[0] ?? today.year);
  const period: AndamentoPeriod = chosenPeriod === 'all' || (chosenPeriod !== null && years.includes(chosenPeriod)) ? chosenPeriod : defaultYear;
  const history = period === 'all';
  const isCurrentYear = period === today.year;
  const periodName = history ? 'storico' : String(period);
  const isClasses = view === 'classes';

  // The pension funds' contributions: one read, only when a fund is held; pending or failed, a fund stays a plain value row.
  const hasPensionFund = assets.some((asset) => asset.type === 'pensionFund');
  const contributionsQuery = usePensionContributions(ownerId, undefined, { enabled: hasPensionFund });
  const matrix = buildInstrumentMatrix({ year: period, assets, snapshots, trades, today, pensionContributions: contributionsQuery.data });
  const classMatrix = buildClassMatrix({ period, snapshots, today, trades, assets });
  const summary = summarizeMatrix(matrix);

  // The daily archive: read only with the tab open and only on the current year — the hook reads nothing without an owner.
  const todayIso = getItalyDateIso();
  const days = compact ? COMPACT_DAILY_DAYS : Math.max(dayOfYear(todayIso), COMPACT_DAILY_DAYS);
  // Not while the snapshots load (the tab may be mounted then): with no years yet, a past year in the URL reads as the current one.
  const dailyEnabled = !snapshotsQuery.isLoading && isCurrentYear && Boolean(ownerId);
  const dailyQuery = useDailySnapshots(dailyEnabled ? ownerId : undefined, days);
  const archive: DailyArchive = {
    enabled: dailyEnabled,
    points: dailyQuery.data ?? NO_POINTS,
    isPending: dailyEnabled && dailyQuery.isPending,
    isError: dailyEnabled && dailyQuery.isError,
  };
  const lineContext = { period, todayIso, archive, grain: lineGrain };
  const grainSwitch = {
    value: lineGrain,
    onChange: (next: LineGrain) => {
      setLineGrain(next);
      writeStored(GRAIN_STORAGE_KEY, next);
    },
  };
  // The days of each cell (owner, 2026-11-30): a square per archive day, from the same daily series the line draws.
  const archiveUsable = archive.enabled && !archive.isPending && !archive.isError && archive.points.length > 0;
  const instrumentStrips = (): StripSource | undefined => {
    if (!archiveUsable) return undefined;
    const byRow = new Map<string, { unit: LineUnit; months: Map<string, DayStep[]> }>();
    for (const row of matrix.rows) {
      const unit: 'price' | 'value' = row.priced ? measure : 'value';
      const days = tradesByDay(trades, row.id);
      byRow.set(row.id, { unit, months: dayChanges(instrumentDailyLine(archive.points, row.id, unit), unit, new Set(days.keys())) });
    }
    return (rowKey, year, month) => {
      const entry = byRow.get(rowKey);
      const steps = entry?.months.get(`${year}-${String(month).padStart(2, '0')}`);
      return entry && steps ? { steps, unit: entry.unit } : undefined;
    };
  };
  const classStrips = (): StripSource | undefined => {
    if (!archiveUsable) return undefined;
    const byClass = new Map<string, Map<string, DayStep[]>>();
    for (const row of classMatrix.rows) byClass.set(row.cls, dayChanges(classDailyLine(archive.points, row.cls, classMeasure), classMeasure));
    return (cls, year, month) => {
      const steps = byClass.get(cls)?.get(`${year}-${String(month).padStart(2, '0')}`);
      return steps ? { steps, unit: classMeasure, neutral: true } : undefined;
    };
  };
  const instrumentLineFor = (row: AndamentoRow) => buildInstrumentLine(row, measure, { ...lineContext, trades });
  const classLineFor = (row: ClassRow) => buildClassLine(row, classMeasure, lineContext);
  // A failed daily read does NOT fail the tab: the line is the monthly one, the caption says so, and a notice says why.
  const dailyNotice = archive.isError ? (
    <ErrorNotice
      className="max-w-[920px]"
      live={false}
      notice={describeReadFailure({
        subject: 'Archivio giornaliero',
        consequence: 'I valori giorno per giorno non sono stati letti: la linea mostra i mesi.',
      })}
    />
  ) : null;

  // The selection follows the period: a row no longer listed gives way to the first one.
  const defaultRow = matrix.rows.find((row) => row.priced) ?? matrix.rows[0] ?? null;
  const selectedRow = matrix.rows.find((row) => row.id === chosenRowId) ?? defaultRow;
  const selectedClass = classMatrix.rows.find((row) => row.cls === chosenClass) ?? classMatrix.rows[0] ?? null;
  const focusOf = (months: readonly { year: number; month: number }[]) => months.find((key) => sameMonth(key, today)) ?? (months.length > 0 ? months[months.length - 1] : null);

  const changePeriod = (value: string) => {
    setChosenPeriod(readPeriodParam(value));
    router.replace(`${pathname}?tab=andamento&${PERIOD_PARAM}=${value}`, { scroll: false });
  };
  const changeMeasure = (next: AndamentoMeasure) => {
    setMeasure(next);
    writeStored(MEASURE_STORAGE_KEY, next);
  };
  const toggleGrouped = () => {
    writeStored(GROUP_STORAGE_KEY, grouped ? 'off' : 'on');
    setGrouped(!grouped);
    // Turning it on shows every group open, as Posizioni does.
    setCollapsedGroups(new Set());
  };
  const toggleGroup = (key: string) => {
    const next = new Set(collapsedGroups);
    if (!next.delete(key)) next.add(key);
    setCollapsedGroups(next);
  };
  const changeView = (next: AndamentoView) => {
    setView(next);
    writeStored(VIEW_STORAGE_KEY, next);
  };
  const changeClassMeasure = (next: ClassMeasure) => {
    setClassMeasure(next);
    writeStored(CLASS_MEASURE_STORAGE_KEY, next);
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

  const viewPill = (
    <SegmentedPill
      options={VIEW_OPTIONS}
      value={view}
      onChange={changeView}
      layoutId="andamento-vista"
      ariaLabel="Vista"
      semantics="radio"
      optionClassName="min-h-11 desktop:min-h-0"
      className="w-fit"
    />
  );

  // Nothing recorded: no verdict and no strip (The Absence-Has-Three-Names Rule). With snapshots, the view stays switchable.
  const nothingToRead = snapshots.length === 0 || (isClasses ? classMatrix.rows.length === 0 : matrix.rows.length === 0);
  if (nothingToRead) {
    const eyebrow = snapshots.length === 0 ? 'Strumenti' : `${isClasses ? 'Classi' : 'Strumenti'} · ${periodName}`;
    const message =
      snapshots.length === 0
        ? "Ancora nessuno snapshot: l'andamento nasce dal secondo mese."
        : isClasses
          ? `Nessuna classe ${history ? 'nello storico' : `nel ${period}`}: gli snapshot di questo periodo non riportano le classi.`
          : `Nessuno strumento ${history ? 'nello storico' : `nel ${period}`}: l'andamento segue gli strumenti, non i conti.`;
    return (
      <div className="mt-4 grid grid-cols-1 gap-3 desktop:grid-cols-12">
        <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
          <Tile id={ANDAMENTO_TILE_ID} eyebrow={eyebrow}>
            {snapshots.length > 0 && <div className="mt-2">{viewPill}</div>}
            <EmptyState className="mt-2" message={message} />
          </Tile>
        </div>
      </div>
    );
  }

  const verdict = isClasses
    ? buildClassVerdict(classMatrix, isCurrentYear)
    : buildAndamentoVerdict(summary, matrix.rows.length, history ? { from: matrix.months[0] } : period, isCurrentYear);
  const strip = isClasses ? selectClassStrip(classMatrix, ANDAMENTO_TILE_ID) : selectAndamentoStrip(summary, ANDAMENTO_TILE_ID);
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const hasRest = splitVerdict(closedVerdict).rest.length > 0;
  const handleStripOpen = (section: string) => {
    if (section === VERDICT_REST_SECTION) {
      if (restCollapse && hasRest) restCollapse.onOpenChange(true);
      else document.getElementById(ANDAMENTO_VERDICT_ID)?.focus({ preventScroll: true });
      return;
    }
    revealTile();
  };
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

  const selectedLine = isClasses ? (selectedClass ? classLineFor(selectedClass) : null) : selectedRow ? instrumentLineFor(selectedRow) : null;
  const selectedLabel = isClasses ? selectedClass?.label : selectedRow?.label;

  return (
    <div className="mt-4 flex flex-col gap-3">
      {/* The verdict and the page's axes: beside it from desktop, under its title below — two
          instances of the year control, the same state (DESIGN.md → Page Verdict). The view is ONE instance,
          where the width says: beside the year, or under the verdict. */}
      <div className="flex flex-col gap-3 pt-1 desktop:flex-row desktop:items-start desktop:justify-between desktop:gap-6">
        <div id={ANDAMENTO_VERDICT_ID} tabIndex={-1} className="outline-none">
          <PageVerdict
            verdict={closedVerdict}
            ariaLabel={isClasses ? "Verdetto sull'andamento delle classi" : "Verdetto sull'andamento degli strumenti"}
            axis={yearAxis}
            strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={isClasses ? CLASS_STRIP_EYEBROWS : STRIP_EYEBROWS} />}
            restCollapse={restCollapse}
          />
        </div>
        <div className="hidden items-center gap-3 desktop:flex">
          {!compact && viewPill}
          {yearAxis}
        </div>
      </div>
      {compact && viewPill}

      <div className="grid grid-cols-1 gap-3 desktop:grid-cols-12">
        <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
          <Tile id={ANDAMENTO_TILE_ID} eyebrow={`${isClasses ? 'Classi' : 'Strumenti'} · ${periodName}`}>
            {isClasses ? (
              <>
                <SegmentedPill
                  options={CLASS_MEASURE_OPTIONS}
                  value={classMeasure}
                  onChange={changeClassMeasure}
                  layoutId="andamento-misura-classi"
                  ariaLabel="Misura delle classi"
                  semantics="radio"
                  optionClassName="min-h-11 desktop:min-h-0"
                  className="mt-2 w-fit"
                />
                {compact ? (
                  <AndamentoClassRows matrix={classMatrix} measure={classMeasure} focusMonth={focusOf(classMatrix.months)} lineFor={classLineFor} todayIso={todayIso} lineNotice={dailyNotice} strips={classStrips()} grainSwitch={grainSwitch} />
                ) : (
                  <AndamentoClassMatrix matrix={classMatrix} measure={classMeasure} selectedCls={selectedClass?.cls ?? null} onSelect={setChosenClass} strips={classStrips()} />
                )}
                <TileMethodNote
                  className="mt-4"
                  subject="Classi"
                  summary="Un peso che sale non è un giudizio: dice come si è spostato il patrimonio."
                >
                  <span>
                    I punti sono percentuali del patrimonio netto: un debito abbassa la sua classe. I fondi pensione stanno dentro le loro classi, come
                    nello snapshot, diversamente da Storico, che li mette da parte.
                  </span>
                  <span>
                    {history
                      ? '«Da sempre» parte dal primo snapshot con le classi.'
                      : "Il YTD parte da dicembre dell'anno prima o, senza quello snapshot, dal primo mese dell'anno."}
                  </span>
                </TileMethodNote>
              </>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <SegmentedPill
                    options={MEASURE_OPTIONS}
                    value={measure}
                    onChange={changeMeasure}
                    layoutId="andamento-misura"
                    ariaLabel="Misura"
                    semantics="radio"
                    optionClassName="min-h-11 desktop:min-h-0"
                    className="w-fit"
                  />
                  <Button type="button" variant={grouped ? 'default' : 'outline'} size="sm" className="h-11 px-2.5 text-[11px] desktop:h-8" onClick={toggleGrouped} aria-pressed={grouped}>
                    <LayoutGrid className="h-3 w-3" aria-hidden="true" />
                    Raggruppa per classe
                  </Button>
                </div>
                {compact ? (
                  <AndamentoRows matrix={matrix} measure={measure} focusMonth={focusOf(matrix.months)} lineFor={instrumentLineFor} todayIso={todayIso} lineNotice={dailyNotice} grouped={grouped} collapsedGroups={collapsedGroups} onToggleGroup={toggleGroup} strips={instrumentStrips()} grainSwitch={grainSwitch} />
                ) : (
                  <AndamentoMatrix
                    matrix={matrix}
                    measure={measure}
                    isCurrentYear={isCurrentYear}
                    performance={performance}
                    selectedId={selectedRow?.id ?? null}
                    onSelect={setChosenRowId}
                    grouped={grouped}
                    collapsedGroups={collapsedGroups}
                    onToggleGroup={toggleGroup}
                    strips={instrumentStrips()}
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
                      Un fondo pensione è letto al netto dei suoi versamenti, come in Previdenza: la cella è il guadagno di mercato. Un mese
                      mosso soltanto dai versamenti dice «valore non aggiornato».
                    </span>
                    <span>
                      La quota capitale di una rata sposta risparmio dal conto alla casa: non è un rendimento, e si legge sulla riga del mutuo.
                    </span>
                    <span>
                      {history
                        ? '«Da sempre» parte dal primo snapshot.'
                        : "Lo YTD parte da dicembre dell'anno prima o, senza quello snapshot, dal primo mese dell'anno."}
                    </span>
                  </TileMethodNote>
                )}
              </>
            )}
          </Tile>
        </div>

        {!compact && selectedLine && selectedLabel && (
          <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-12')}>
            <Tile eyebrow="Andamento" ariaLabel={`Andamento di ${selectedLabel}`}>
              <p className="mt-2 text-[15px] font-medium text-foreground">{selectedLabel}</p>
              {dailyNotice && <div className="mt-3">{dailyNotice}</div>}
              <div className="mt-3">
                <AndamentoLine
                  label={selectedLabel}
                  title={selectedLine.title}
                  points={selectedLine.points}
                  grain={selectedLine.grain}
                  caption={selectedLine.caption}
                  unit={selectedLine.unit}
                  note={selectedLine.note}
                  grainSwitch={selectedLine.switchable ? { ...grainSwitch, layoutId: 'andamento-grana' } : undefined}
                />
              </div>
            </Tile>
          </div>
        )}
      </div>
    </div>
  );
}
