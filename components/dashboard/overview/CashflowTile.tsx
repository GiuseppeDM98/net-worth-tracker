import type { DashboardOverviewExpenseStats } from '@/types/dashboardOverview';
import type { Narrative } from '@/lib/utils/narrative';
import { cachedFormatCurrencyEUR, formatEuroMinus, withTypographicMinus, formatPercentageIt as formatPercentage } from '@/lib/utils/formatters';
import { isIncomeBelowZero, readSavings } from '@/lib/utils/savingsRate';
import {
  atPreviousMonth,
  describeCashflow,
  describeScheduledCaption,
  describeScheduledNetCaption,
  projectCashflowMonthEnd,
} from '@/lib/utils/overviewNarrative';
import { MONTH_NAMES } from '@/lib/constants/months';
import { cn } from '@/lib/utils';
import { NarrativeText } from '@/components/ui/narrative-text';
import type { TileCollapse } from '@/components/ui/tile';
import { OverviewTile, TILE_SUB_EYEBROW_CLASS } from './OverviewTile';

interface CashflowTileProps {
  expenseStats: DashboardOverviewExpenseStats;
  /** Current Italy month (1-12) and its day, for the header and the reading. */
  month: number;
  dayOfMonth: number;
  daysInMonth: number;
  /** Current-month savings rate in percent; null when it is not a rate (`monthSavingsRate`). */
  savingsRate: number | null;
  /** income / expenses; null when there are no expenses. */
  coverageRatio: number | null;
  /** The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow (`describeOverviewAsides`). */
  asideWhenClosed?: string;
  className?: string;
}

/** The calendar under one figure, in the figure's own column: 11px, the amount in mono. */
function ScheduledCaption({ caption }: { caption: Narrative | null }) {
  if (!caption) return null;
  return <NarrativeText segments={caption} figureClassName="" className="text-[11px] leading-[1.35] text-muted-foreground" />;
}

/**
 * Colour of a month-over-month delta: a rise in income is good, a rise in spending is not —
 * `positiveGood` flips the reading for the Spese KPI.
 */
function deltaClass(delta: number, positiveGood: boolean): string {
  if (delta === 0) return 'text-muted-foreground';
  return (delta > 0) === positiveGood ? 'text-positive' : 'text-destructive';
}

interface DeltaLineProps {
  /** The percentage change, 0 also when the previous month had nothing to measure it against. */
  delta: number;
  amount: number;
  previousAmount: number;
  positiveGood: boolean;
  month: number;
}

/** The change on the previous month; nothing when that month, at zero or below, measures no change: «come a dicembre» would be false. */
function DeltaLine({ delta, amount, previousAmount, positiveGood, month }: DeltaLineProps) {
  if (previousAmount <= 0 && amount !== previousAmount) return null;
  const previousMonth = MONTH_NAMES[(month + 10) % 12].toLowerCase();
  if (delta === 0) return <p className="text-[11px] text-muted-foreground">come {atPreviousMonth(month)}</p>;
  return (
    <p className="text-[11px] text-muted-foreground">
      <span className={cn('font-mono tabular-nums', deltaClass(delta, positiveGood))}>
        {delta > 0 ? '↑' : '↓'} {formatPercentage(Math.abs(delta), 1)}
      </span>{' '}
      vs {previousMonth}
    </p>
  );
}

/**
 * "Come sta andando il mese?" — the three cashflow figures, then where spending lands at the
 * current pace next to last month's figure. The top categories deliberately live ONLY in the
 * "Spese per categoria" tile: the same three rows in two tiles read as a layout mistake.
 */
export function CashflowTile({
  expenseStats,
  month,
  dayOfMonth,
  daysInMonth,
  savingsRate,
  coverageRatio,
  collapse,
  asideWhenClosed,
  className,
}: CashflowTileProps) {
  const { income, expenses, net, expensesScheduled = 0, incomeScheduled = 0 } = expenseStats.currentMonth;
  // The same rule as Tracciamento: pace what is booked to date, add what is already scheduled.
  const projectedExpenses = projectCashflowMonthEnd(expenseStats.currentMonth, dayOfMonth, daysInMonth);
  const previousExpenses = expenseStats.previousMonth.expenses;

  return (
    <OverviewTile
      eyebrow={`Cashflow · ${MONTH_NAMES[month - 1].toLowerCase()}`}
      aside={
        <span className="font-mono tabular-nums">
          giorno {dayOfMonth} di {daysInMonth}
        </span>
      }
      asideWhenClosed={asideWhenClosed}
      collapse={collapse}
      reading={describeCashflow(readSavings(income, expenses), expenseStats.delta.expenses, month)}
      className={className}
    >
      {/* The three figures are the WHOLE month, calendar included; what is still in the calendar is
          declared under each figure that contains it, at every width (The Scheduled-Is-Not-Spent
          Rule, DESIGN.md → The Binding-Clause Rule). */}
      <div className="mt-4 grid grid-cols-3 gap-3.5 pb-3.5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={TILE_SUB_EYEBROW_CLASS}>Entrate</p>
          <p className={cn('font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums', income > 0 ? 'text-positive' : isIncomeBelowZero(income) ? 'text-destructive' : 'text-muted-foreground')}>
            {formatEuroMinus(income)}
          </p>
          <ScheduledCaption caption={describeScheduledCaption(incomeScheduled, daysInMonth)} />
          <DeltaLine delta={expenseStats.delta.income} amount={income} previousAmount={expenseStats.previousMonth.income} positiveGood={true} month={month} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={TILE_SUB_EYEBROW_CLASS}>Spese</p>
          <p className={cn('font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums', expenses > 0 ? 'text-destructive' : 'text-muted-foreground')}>
            {cachedFormatCurrencyEUR(expenses, true)}
          </p>
          <ScheduledCaption caption={describeScheduledCaption(expensesScheduled, daysInMonth)} />
          <DeltaLine delta={expenseStats.delta.expenses} amount={expenses} previousAmount={previousExpenses} positiveGood={false} month={month} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={TILE_SUB_EYEBROW_CLASS}>Risparmio</p>
          {/* A net that prints as zero takes no «−» (AGENTS.md § Layout and Color Tokens;
              `formatEuroMinus` since 2026-10-12). */}
          <p className="font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums text-foreground">{formatEuroMinus(net)}</p>
          <ScheduledCaption caption={describeScheduledNetCaption(expensesScheduled, incomeScheduled, daysInMonth)} />
          <p className="text-[11px] text-muted-foreground">
            {savingsRate !== null ? (
              <span className="font-mono tabular-nums text-foreground">{withTypographicMinus(savingsRate, formatPercentage(Math.abs(savingsRate), 1))}</span>
            ) : (
              <span>—</span>
            )}
            {coverageRatio !== null && (
              <>
                {' '}
                · <span className="font-mono tabular-nums">{coverageRatio.toFixed(2).replace('.', ',')}×</span>
              </>
            )}
          </p>
        </div>
      </div>

      {projectedExpenses !== null && (
        <div className="mt-auto flex flex-col border-t border-border pt-3.5">
          <p className={cn(TILE_SUB_EYEBROW_CLASS, 'mb-0.5')}>Spese a fine mese</p>
          <div className="flex flex-col divide-y divide-border">
            <div className="flex items-center justify-between gap-3 py-[8px]">
              <span className="text-[13px] text-muted-foreground">Al ritmo attuale</span>
              <span
                className={cn(
                  'font-mono text-[13px] tabular-nums',
                  previousExpenses > 0 ? deltaClass(projectedExpenses - previousExpenses, false) : 'text-foreground',
                )}
              >
                ~{cachedFormatCurrencyEUR(projectedExpenses, true)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-[8px]">
              <span className="text-[13px] text-muted-foreground">{atPreviousMonth(month, true)}</span>
              <span className="font-mono text-[13px] tabular-nums text-foreground">
                {previousExpenses > 0 ? cachedFormatCurrencyEUR(previousExpenses, true) : '–'}
              </span>
            </div>
          </div>
        </div>
      )}
    </OverviewTile>
  );
}
