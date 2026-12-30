import type { DashboardOverviewCostDriver, DashboardOverviewPayload } from '@/types/dashboardOverview';
import { cachedFormatCurrencyEUR, formatPercentageIt as formatPercentage } from '@/lib/utils/formatters';
import { annualPortfolioCostTotal, describeCosts } from '@/lib/utils/overviewNarrative';
import { cn } from '@/lib/utils';
import type { TileCollapse } from '@/components/ui/tile';
import { OverviewTile, TILE_SUB_EYEBROW_CLASS } from './OverviewTile';

const MAX_DRIVERS = 3;

interface CostiTileProps {
  metrics: DashboardOverviewPayload['metrics'];
  flags: DashboardOverviewPayload['flags'];
  /** Held instruments by annual TER cost, largest first. */
  costDrivers: DashboardOverviewCostDriver[];
  /** The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow (`describeOverviewAsides`). */
  asideWhenClosed?: string;
  className?: string;
}

/**
 * "Quanto mi costa, e per cosa?" — weighted TER and the estimated annual cost (TER + stamp
 * duty) side by side, then the instruments the TER cost actually comes from.
 */
export function CostiTile({ metrics, flags, costDrivers, collapse, asideWhenClosed, className }: CostiTileProps) {
  const annualTotal = annualPortfolioCostTotal(metrics);
  const bothPresent = flags.hasTERTracking && flags.hasStampDuty;
  const drivers = costDrivers.slice(0, MAX_DRIVERS);

  return (
    <OverviewTile
      eyebrow="Costi"
      aside="stima annua"
      asideWhenClosed={asideWhenClosed}
      collapse={collapse}
      reading={describeCosts(annualTotal, metrics.totalValue)}
      className={className}
    >
      {/* Two halves while both figures fit, one under the other when they do not: a cost of four digits beside Obiettivi.
          `mt-auto` keeps them on one line when «Costo annuo» takes two. */}
      <div className="mt-4 flex flex-wrap gap-x-3 gap-y-4">
        {flags.hasTERTracking && (
          <div className="flex min-w-min flex-1 flex-col gap-1.5">
            <p className={TILE_SUB_EYEBROW_CLASS}>TER medio</p>
            <p className="mt-auto font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums text-foreground">
              {formatPercentage(metrics.portfolioTER)}
            </p>
          </div>
        )}
        <div className="flex min-w-min flex-1 flex-col gap-1.5">
          <p className={TILE_SUB_EYEBROW_CLASS}>Costo annuo</p>
          {/* Foreground, not amber: a cost is a fact, and the reading line already judges it
              («lo 0,25% del patrimonio»). A figure painted «caution» on every account, forever,
              says nothing (DESIGN.md → The Data Owns Color Rule). */}
          <p className="mt-auto font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums text-foreground">
            {cachedFormatCurrencyEUR(annualTotal, true)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {bothPresent ? (
          <>
            TER <span className="font-mono tabular-nums">{cachedFormatCurrencyEUR(metrics.annualPortfolioCost, true)}</span>
            {' · '}bollo <span className="font-mono tabular-nums">{cachedFormatCurrencyEUR(metrics.annualStampDuty, true)}</span>
          </>
        ) : flags.hasTERTracking ? (
          'costi di gestione stimati'
        ) : (
          'imposta di bollo stimata'
        )}
      </p>

      {/* Follows the figures (`mt-4`), not the tile's bottom (`mt-auto`): the drivers are part of
          the answer, not a footer link, and pinned they left ~110px of nothing between the TER
          line and «Pesano di più» whenever a taller tile shared the row (measured 2026-09-13). */}
      {drivers.length > 0 && (
        <div className="mt-4 flex flex-col border-t border-border pt-3.5">
          <p className={cn(TILE_SUB_EYEBROW_CLASS, 'mb-0.5')}>Pesano di più</p>
          <div className="flex flex-col divide-y divide-border">
            {drivers.map((driver) => (
              <div key={driver.id} className="flex items-center justify-between gap-3 py-[8px]">
                <span className="min-w-0 truncate text-[13px] text-foreground">{driver.name}</span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {formatPercentage(driver.totalExpenseRatio)}
                  </span>
                  <span className="w-[52px] text-right font-mono text-[13px] tabular-nums text-foreground">
                    {cachedFormatCurrencyEUR(driver.annualCost, true)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </OverviewTile>
  );
}
