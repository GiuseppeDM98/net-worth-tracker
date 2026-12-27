'use client';

/**
 * The plot of Analisi's «Andamento risparmio» (inside the «Dettaglio» disclosure): the monthly
 * savings rate against the 20% target. A module of its own so the disclosure, closed by default,
 * loads it — and recharts with it — only when it is opened (2026-09-30).
 *
 * connectNulls={false} leaves a gap at a month that is not a rate (no income, or a deficit beyond the
 * floor) — "no data" rather than "zero savings" — and a dashed segment bridges it, from the month
 * before to the month after (`buildSavingsRateBridges`; owner, 2026-11-23: the bare gap read as a
 * broken line); the tooltip of the month says which of the two it is. The YAxis scales to the data AND
 * to the 20% line, and is not forced to zero: the objective is always drawn, at the price of a flatter curve (owner, 2026-12-24; doc/guide/grafici.md § Recharts).
 */

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceArea, ResponsiveContainer } from '@/components/ui/charts/recharts';
import { formatPercentage } from '@/lib/services/chartService';
import { formatTickNumber } from '@/lib/utils/chartTicks';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { SAVINGS_RATE_FLOOR } from '@/lib/utils/savingsRate';
import { buildSavingsRateBridges } from '@/lib/utils/analisiSummary';

// 20% is the commonly cited minimum savings target for Italian households.
// Above this line = "on track"; below = "needs attention" (red zone).
const SAVINGS_TARGET = 20;

/** What a month without a rate is, in the chart's description and in its tooltip. */
const gapLabel = ({ overspent, incomeBelowZero }: { overspent: boolean; incomeBelowZero: boolean }) =>
  incomeBelowZero ? 'entrate sotto zero' : overspent ? 'spese oltre le entrate' : 'nessuna entrata';

export function SavingsRateLineChart({
  data,
  colors,
  height,
}: {
  data: Array<{ label: string; rate: number | null; overspent: boolean; incomeBelowZero: boolean }>;
  colors: string[];
  height: number;
}) {
  const stroke = colors[0] ?? '#6366f1';
  const bridges = buildSavingsRateBridges(data);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart
        data={data}
        margin={{ top: 4, right: 28, left: 0, bottom: 0 }}
        role="img"
        accessibilityLayer={false}
        aria-label={`Tasso di risparmio per mese, obiettivo ${SAVINGS_TARGET}%. ${data.map((point) => `${point.label}: ${point.rate === null ? gapLabel(point) : formatPercentage(point.rate, 1)}`).join('; ')}`}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />

        {/* Axis ticks are figures: the Mono Mandate reaches them only through `tick` (doc/guide/grafici.md § Recharts). */}
        <XAxis dataKey="label" tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" />
        <YAxis
          width="auto"
          tickFormatter={(v: number) => `${formatTickNumber(v)}%`}
          tick={CHART_TICK_STYLE}
          axisLine={false}
          tickLine={false}
          // The floor of the savings rate (`SAVINGS_RATE_FLOOR`): a point is never below it, though
          // Recharts may round the axis itself a little lower («−105%»).
          domain={[(min: number) => Math.max(Math.floor(min), SAVINGS_RATE_FLOOR), 'auto']}
        />

        {/* CSS vars for tooltip — never hardcoded hex (doc/guide/grafici.md § Recharts — tooltip style props) */}
        <Tooltip
          formatter={(value) => [formatPercentage(Number(value), 1), 'Tasso di risparmio']}
          // A month without a rate has no item to format (recharts drops a null value): its label says why.
          labelFormatter={(label) => {
            const point = data.find((entry) => entry.label === label);
            return point && point.rate === null ? `${label} · ${gapLabel(point)}` : label;
          }}
          contentStyle={{
            backgroundColor: 'var(--card)',
            border: '1px solid var(--border)',
            color: 'var(--card-foreground)',
            fontSize: 12,
            borderRadius: 'var(--costume-control-frame-radius, 8px)',
          }}
          labelStyle={{ fontWeight: 600, color: 'var(--card-foreground)' }}
        />

        {/* Red tint below target, clipped to the plot: with Recharts' default an area with one end outside
            the axis is dropped whole, and its low end almost always is (2026-12-24). That end
            is below any axis: the tint reaches the bottom of the plot. */}
        <ReferenceArea y1={SAVINGS_RATE_FLOOR * 2} y2={SAVINGS_TARGET} ifOverflow="hidden" fill="var(--destructive)" fillOpacity={0.06} />

        {/* Dashed green reference line at 20% target */}
        <ReferenceLine
          y={SAVINGS_TARGET}
          ifOverflow="extendDomain"
          stroke="var(--positive)"
          strokeDasharray="4 4"
          strokeWidth={1.5}
          label={{
            value: `${SAVINGS_TARGET}% obiettivo`,
            position: 'insideTopRight',
            fontSize: 10,
            fill: 'var(--positive)',
          }}
        />

        {/* A gap is bridged, never drawn as a rate: dashed, in the line's own colour, under it. */}
        {bridges.map(({ from, to }) => (
          <ReferenceLine
            key={`${from.label}-${to.label}`}
            segment={[
              { x: from.label, y: from.rate },
              { x: to.label, y: to.rate },
            ]}
            stroke={stroke}
            strokeWidth={2}
            strokeDasharray="2 5"
            strokeOpacity={0.7}
            strokeLinecap="round"
            className="savings-bridge"
          />
        ))}

        <Line
          type="monotone"
          dataKey="rate"
          stroke={stroke}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, strokeWidth: 0 }}
          // Gap at months with null income rather than connecting to zero
          connectNulls={false}
          animationDuration={800}
          animationEasing="ease-out"
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
