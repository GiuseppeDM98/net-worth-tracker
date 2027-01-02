/**
 * What a costume's piece on the Panoramica reads (DESIGN.md → The Costume Rule; doc/guide/temi.md § Il costume): the
 * gate every piece shares and the figures of the bar. A module of its own, its imports types and one small rule: a costume's
 * chunk is fetched on every page by whoever wears it, and must not carry the Panoramica's summary and its verdict.
 */
import { roundToCents } from '@/lib/utils/cents';
import type { OverviewMonthWords } from '@/lib/utils/overviewDay';
import type { StripFigure } from '@/lib/utils/verdictStrip';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

const asLabel = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** A cell of the resource bar: a strip figure that opens nothing. */
export type ResourceFigure = Omit<StripFigure, 'opens' | 'lifts'>;

/** Whether a costume's piece has something to draw: an asset, and a total above zero (Sintesi prints no rows below it). */
export function hasCostumePiece(overview: DashboardOverviewPayload): boolean {
  return overview.flags.assetCount > 0 && overview.metrics.totalValue > 0;
}

/** Why a cell that prints the year's percentage alone has none: no snapshot to count from, or one at or below zero. */
export function describeMissingYearPct(yearly: { value: number } | null, totalValue: number): string {
  if (!yearly) return "nessuno snapshot da cui contare l'anno";
  return roundToCents(totalValue - yearly.value) < 0 ? "l'anno parte da sotto zero" : "l'anno parte da 0 €";
}

/**
 * The four figures a costume theme with a resource bar prints under the Panoramica's header at
 * ≥ 1440 (DESIGN.md → The Costume Rule). Each repeats a tile's figure with the tile's rounding
 * (The Lifted-Figure Rule): the hero's and Sintesi's cents, the Cashflow tile's «Risparmio», the
 * year's chip. No asset, or a total at or below zero (Sintesi prints no rows there) → no bar.
 */
export function selectResourceBar(overview: DashboardOverviewPayload, words: OverviewMonthWords): ResourceFigure[] {
  if (!hasCostumePiece(overview)) return [];
  const month = overview.expenseStats?.currentMonth;
  const yearly = overview.variations.yearly;
  return [
    { label: 'Patrimonio', value: overview.metrics.totalValue, format: 'currency', decimals: 2 },
    { label: 'Liquidità', value: overview.metrics.cashNetWorth, format: 'currency', decimals: 2 },
    {
      label: 'Risparmio',
      value: month ? month.net : null,
      format: 'currency',
      ...(month ? {} : { reason: 'nessun movimento nel mese' }),
    },
    {
      label: asLabel(words.inYear),
      value: yearly?.percentage ?? null,
      format: 'signed-percent',
      decimals: 2,
      ...(typeof yearly?.percentage === 'number' ? {} : { reason: describeMissingYearPct(yearly, overview.metrics.totalValue) }),
    },
  ];
}
