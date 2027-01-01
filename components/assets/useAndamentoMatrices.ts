'use client';

/**
 * What Andamento's cells show: the two matrices and, under each month's figure, its days (owner, 2026-11-30; on every
 * period since 2027-01-01) — a square per archive day, from the same daily series the line draws.
 *
 * Memoized by hand, against the repo's habit: the React Compiler keeps none of the three inside the tab (hooks run
 * between them and their last use), so every selection rebuilt them, and with three years of days a click on a row
 * redrew 20.000 squares (0,3 s, measured). Stable here, the cells skip their render.
 */

import { useMemo } from 'react';
import type { Asset, MonthlySnapshot } from '@/types/assets';
import type { PensionContribution } from '@/types/pension';
import { classDailyLine, dayChanges, instrumentDailyLine, mixedLine, tradesByDay } from '@/lib/utils/andamentoDaily';
import { buildClassMatrix, buildInstrumentMatrix, type AndamentoMeasure, type AndamentoPeriod, type AndamentoRow, type AndamentoTrade, type ClassRow } from '@/lib/utils/andamentoMatrix';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import { cellStrips, stripSource, type CellStrips, type StripSource } from '@/components/assets/andamentoCells';
import type { DailyArchive } from '@/components/assets/useAndamentoArchive';

const NO_STRIPS: { instruments?: StripSource; classes?: StripSource } = {};

function instrumentStrips(rows: readonly AndamentoRow[], points: readonly DailyPoint[], measure: AndamentoMeasure, trades: readonly AndamentoTrade[] | null, isPeriod: boolean, level: boolean): StripSource {
  const archiveDays = points.map((point) => point.iso);
  const byRow = new Map<string, CellStrips>();
  for (const row of rows) {
    const unit = row.priced ? measure : 'value';
    const days = tradesByDay(trades, row.id);
    const daily = instrumentDailyLine(points, row.id, unit);
    // On a past year and «Storico» the line breaks where the row was not held, and its squares with it.
    const series = isPeriod ? mixedLine([], daily, archiveDays).points : daily;
    byRow.set(row.id, cellStrips(dayChanges(series, unit, new Set(days.keys())), { unit }));
  }
  return stripSource(byRow, level);
}

function classStrips(rows: readonly ClassRow[], points: readonly DailyPoint[], measure: 'weight' | 'value', isPeriod: boolean, level: boolean): StripSource {
  const archiveDays = points.map((point) => point.iso);
  const byClass = new Map<string, CellStrips>();
  for (const row of rows) {
    const daily = classDailyLine(points, row.cls, measure);
    byClass.set(row.cls, cellStrips(dayChanges(isPeriod ? mixedLine([], daily, archiveDays).points : daily, measure), { unit: measure, neutral: true }));
  }
  return stripSource(byClass, level);
}

export function useAndamentoMatrices({
  period,
  assets,
  snapshots,
  trades,
  today,
  pensionContributions,
  archive,
  isClasses,
  measure,
  classMeasure,
  compact,
}: {
  period: AndamentoPeriod;
  assets: readonly Asset[];
  snapshots: readonly MonthlySnapshot[];
  trades: readonly AndamentoTrade[] | null;
  today: { year: number; month: number };
  pensionContributions: readonly PensionContribution[] | undefined;
  archive: DailyArchive;
  isClasses: boolean;
  measure: AndamentoMeasure;
  classMeasure: 'weight' | 'value';
  compact: boolean;
}) {
  const { year, month } = today;
  const matrix = useMemo(
    () => buildInstrumentMatrix({ year: period, assets, snapshots, trades, today: { year, month }, pensionContributions }),
    [period, assets, snapshots, trades, year, month, pensionContributions],
  );
  const classMatrix = useMemo(() => buildClassMatrix({ period, snapshots, today: { year, month }, trades, assets }), [period, snapshots, year, month, trades, assets]);

  const { points, reach } = archive;
  const isUsable = archive.enabled && !archive.isPending && !archive.isError && points.length > 0;
  // Only the view on screen, and nothing while the archive is read, when it failed, or when it holds no day.
  const strips = useMemo(() => {
    if (!isUsable) return NO_STRIPS;
    const isPeriod = reach === 'period';
    const level = isPeriod && !compact;
    return isClasses ? { classes: classStrips(classMatrix.rows, points, classMeasure, isPeriod, level) } : { instruments: instrumentStrips(matrix.rows, points, measure, trades, isPeriod, level) };
  }, [isUsable, reach, compact, isClasses, classMatrix, points, classMeasure, matrix, measure, trades]);
  return { matrix, classMatrix, strips };
}
