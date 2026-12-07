'use client';

import type { ReactNode } from 'react';
import type { Narrative } from '@/lib/utils/narrative';
import type { DrawdownStory } from '@/lib/utils/performanceSummary';
import { describeRiskFreeBasis, type DailyRiskReading } from '@/lib/utils/performanceNarrative';
import type { RiskFreeSource } from '@/lib/utils/riskFreeRate';
import { RiskFreeTrend, type RiskFreeTrendPoint } from '@/components/performance/RiskFreeTrend';
import { formatNumber, formatPercentage } from '@/lib/services/chartService';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { cn } from '@/lib/utils';
import { Tile, TILE_SUB_EYEBROW_CLASS, type TileCollapse } from '@/components/ui/tile';
import { NarrativeText } from '@/components/ui/narrative-text';
import { TileMethodNote } from '@/components/ui/tile-method-note';

interface RischioTileProps {
  /** The row of the phone composition (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow, in words (`PERFORMANCE_CLOSED_ASIDES`). */
  asideWhenClosed?: string;
  reading: Narrative;
  /** Months of return in the window and the risk-free rate the ratios use — the aside. */
  monthsMeasured: number;
  riskFreeRate: number;
  /** Where that rate came from (`PerformanceMetrics.riskFreeSource`); absent = a fixed value. */
  riskFreeSource?: RiskFreeSource;
  /** Months of the period past the BTP's last published one (`riskFreeCarriedMonths`). */
  riskFreeCarriedMonths?: number;
  /** The BTP over the measured months, for «Come si calcola»; empty off the BTP. */
  riskFreeTrend?: ReadonlyArray<RiskFreeTrendPoint>;
  volatility: number | null;
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  drawdown: DrawdownStory | null;
  /** The block «Sui giorni» on the daily archive; absent or null while it is not read, and the tile is the monthly one. */
  daily?: DailyRiskReading | null;
  className?: string;
}

function monthShort(m: { year: number; month: number }): string {
  return `${MONTH_NAMES_SHORT[m.month - 1].toLowerCase()} ${String(m.year).slice(-2)}`;
}

function ratio(value: number): string {
  return formatNumber(value, 2).replace('-', '−');
}

function Row({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-[9px]">
      <span className="min-w-0 text-[13px] text-foreground">
        {label}
        {sub && <span className="ml-1.5 text-[11px] text-muted-foreground">{sub}</span>}
      </span>
      {children}
    </div>
  );
}

function Value({ value, className }: { value: string | null; className?: string }) {
  return <span className={cn('shrink-0 font-mono text-[13px] font-semibold tabular-nums', value === null ? 'text-muted-foreground' : className)}>{value ?? '—'}</span>;
}

/**
 * «Quanto rischio?» — volatility, Sharpe, Sortino and the deepest drawdown with its months, as
 * flat rows. Below three measured months the ratios are `—` and the reading says why: a
 * deviation on two points is noise, not a statistic (doc/guide/rendimenti.md § Rendimenti — the measurement window).
 *
 * Sharpe and Sortino are printed in the neutral ink (2026-09-20): a ratio is not a gain. With the
 * sign colour a Sharpe of 0,20 was green under a reading that said the risk is poorly paid — the
 * judgement belongs to the reading, which knows the thresholds. Max drawdown IS a loss and stays red.
 */
export function RischioTile({
  collapse,
  asideWhenClosed,
  reading,
  monthsMeasured,
  riskFreeRate,
  riskFreeSource,
  riskFreeCarriedMonths,
  riskFreeTrend,
  volatility,
  sharpeRatio,
  sortinoRatio,
  drawdown,
  daily,
  className,
}: RischioTileProps) {
  const riskFree = describeRiskFreeBasis(riskFreeSource, riskFreeCarriedMonths);
  const duration = drawdown
    ? drawdown.recovery
      ? `${monthShort(drawdown.peak)} – ${monthShort(drawdown.recovery)}`
      : `da ${monthShort(drawdown.peak)}`
    : undefined;

  return (
    <Tile
      eyebrow="Rischio"
      collapse={collapse}
      asideWhenClosed={asideWhenClosed}
      aside={
        <span>
          <span className="font-mono tabular-nums">{monthsMeasured}</span> {monthsMeasured === 1 ? 'mese' : 'mesi'} · {riskFree.asideLabel}{' '}
          <span className="font-mono tabular-nums">{formatPercentage(riskFreeRate, riskFree.asideDecimals)}</span>
          {riskFree.asideNote && ` · ${riskFree.asideNote}`}
        </span>
      }
      reading={reading}
      className={className}
    >
      <div className="mt-3 flex flex-col divide-y divide-border">
        <Row label="Volatilità" sub="annua">
          <Value value={volatility === null ? null : formatPercentage(volatility, 1)} className="text-foreground" />
        </Row>
        <Row label="Sharpe">
          <Value value={sharpeRatio === null ? null : ratio(sharpeRatio)} className="text-foreground" />
        </Row>
        <Row label="Sortino">
          <Value value={sortinoRatio === null ? null : ratio(sortinoRatio)} className="text-foreground" />
        </Row>
        <Row label="Max drawdown" sub={drawdown ? monthShort(drawdown.trough) : undefined}>
          <Value value={drawdown ? `−${formatPercentage(Math.abs(drawdown.value), 1)}` : null} className="text-destructive" />
        </Row>
        <Row label="Durata" sub={duration}>
          <Value value={drawdown ? `${drawdown.durationMonths} ${drawdown.durationMonths === 1 ? 'mese' : 'mesi'}` : null} className="text-foreground" />
        </Row>
      </div>
      {daily && (
        <div className="mt-3 border-t border-border pt-3">
          <p className={TILE_SUB_EYEBROW_CLASS}>{daily.eyebrow}</p>
          <NarrativeText segments={daily.reading} className="mt-1.5 text-[13px] leading-[1.45] text-foreground" />
        </div>
      )}
      <TileMethodNote subject="Rischio" summary="Misurato sui rendimenti mensili.">
        <span className="block">Volatilità = deviazione standard dei rendimenti mensili × √12, senza filtri sugli estremi.</span>
        <span className="block">Volatilità, Sharpe e Sortino chiedono almeno 3 mesi misurati: sotto, la riga resta vuota.</span>
        <span className="block">{riskFree.method}</span>
        {riskFreeTrend && riskFreeTrend.length > 0 && <RiskFreeTrend months={riskFreeTrend} />}
        {riskFree.carried && <span className="block">{riskFree.carried}</span>}
        <span className="block">Il drawdown è misurato sull&apos;indice TWR: un versamento non lo sposta.</span>
        {daily && (
          <span className="block">
            Sui giorni: mosse degli strumenti della base posseduti il giorno prima, fine settimana esclusi, annualizzate su 252 sedute; segue il periodo scelto fin dove arriva l&apos;archivio.
          </span>
        )}
      </TileMethodNote>
    </Tile>
  );
}
