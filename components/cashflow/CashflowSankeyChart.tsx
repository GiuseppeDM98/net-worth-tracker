/**
 * Cashflow Sankey Diagram — the FLOW view of the period, as a plot only.
 *
 * Since the Analisi redesign (2026-08-25) this component draws ONE view it is handed: the
 * Flusso tile owns the navigation state (the subcategory toggle, the single type drill) and
 * builds the `SankeyView` with the pure builders in lib/utils/cashflowSankey.ts, so the tile's
 * eyebrow, aside and reading can describe exactly what is drawn. Node clicks leave through
 * `onNodeClick` with the node's DESCRIPTOR — the index says what a node is, the handler never
 * infers it from the id's shape.
 *
 * Colours reach it as hex (react-spring cannot interpolate oklch — doc/guide/grafici.md § Recharts), the labels'
 * too: the active theme's slots and text, resolved by useCssColorTokens in the tile. The two tooltips are HTML: they
 * wear the charts' shared dress (chartTip.ts), a costume's included.
 *
 * Drawn from 640px only: below it the Flusso is a share bar and rows (FlowShareMobile), so there is
 * one layout — labels outside, gradients on — and no reduced phone variant.
 *
 * Used by: components/cashflow/analisi/tiles/FlussoTile.tsx
 */
'use client';

import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { ResponsiveSankey } from '@nivo/sankey';
import type { SankeyNode, SankeyNodeDescriptor, SankeyView } from '@/lib/utils/cashflowSankey';
import { CHART_TIP_HOVER_DRESS } from '@/components/ui/charts/chartTip';
import { formatCurrencyForSankey, formatPercentage } from '@/lib/services/chartService';
import { chartReveal, fadeVariants } from '@/lib/utils/motionVariants';

interface CashflowSankeyChartProps {
  view: SankeyView;
  /** Keyed on identity so switching views remounts the reveal animation. */
  viewKey: string;
  /** The plot's height, from the view's widest column (`resolveSankeyHeight`) — never a fixed 500. */
  height: number;
  /** Inside a type's own view a type node is a no-op — the tooltip must not promise a drill. */
  drilled: boolean;
  /** The svg's accessible name: what is drawn, in the tile's words. */
  ariaLabel: string;
  /** The labels' colour, the theme's text as hex: one for all of them, a label is read, not coloured. */
  labelColor: string;
  onNodeClick: (descriptor: SankeyNodeDescriptor) => void;
  /**
   * 'input' keeps the builder's node order inside each column (the 50/30/20 view: a role's
   * categories stay together instead of interleaving by value); 'auto' is d3-sankey's own.
   */
  nodeSort?: 'auto' | 'input';
}

// The spacing is the floor under an 11px label: with 10px two tiny nodes' labels touched.
const CHART_CONFIG = {
  margin: { top: 40, right: 160, bottom: 40, left: 160 },
  nodeThickness: 20,
  nodeSpacing: 14,
  nodeBorderWidth: 2,
  enableLinkGradient: true,
  labelPosition: 'outside' as const,
  labelOffset: 12,
};

/**
 * Nivo paints the labels in its own `sans-serif` unless told: they inherit the tile's face.
 * Most of them lie on a flow: a 3px edge of the card's own colour under the ink keeps every letter on its ground —
 * without it the dark Retro Arcade read at 2,1:1 (2027-01-01).
 * The container dresses the flow's tooltip, which is Nivo's own, as the node's below.
 */
const NIVO_THEME = {
  labels: { text: { fontFamily: 'inherit', paintOrder: 'stroke', stroke: 'var(--card)', strokeWidth: 3, strokeLinejoin: 'round' } },
  tooltip: {
    container: { ...CHART_TIP_HOVER_DRESS, color: 'var(--popover-foreground)', fontSize: '14px', padding: '8px 12px' },
  },
} as const;

export function CashflowSankeyChart({ view, viewKey, height, drilled, ariaLabel, labelColor, onNodeClick, nodeSort = 'auto' }: CashflowSankeyChartProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const prefersReducedMotion = useReducedMotion();

  // Nivo receives the graph only — never the descriptor index, which is ours.
  const chartData = useMemo(() => ({ nodes: view.nodes, links: view.links }), [view]);

  // Total for the tooltip shares: in the budget view only the income links (which all end at
  // the Budget node) are summed; in a drill-down every link leaves the same root.
  const totalAmount = useMemo(() => {
    const budgetNodeId = view.nodes.find((node) => view.index.get(node.id)?.kind === 'budget')?.id;
    return view.links.reduce((sum, link) => (drilled || link.target === budgetNodeId ? sum + link.value : sum), 0);
  }, [view, drilled]);

  if (view.nodes.length === 0 || view.links.length === 0) {
    return <p className="py-8 text-center text-[13px] text-muted-foreground">Nessun flusso nel periodo.</p>;
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        variants={prefersReducedMotion ? fadeVariants : chartReveal}
        initial="hidden"
        animate="visible"
        exit="exit"
        style={{ height }}
      >
        <ResponsiveSankey
          data={chartData}
          margin={CHART_CONFIG.margin}
          // `left`: a node sits at its depth from the sources, so a category without a
          // subcategory layer stays in the categories' column and the savings node beside
          // the types — `justify` pushed every leaf to the last column, 54 nodes deep.
          align="start"
          sort={nodeSort}
          role="img"
          ariaLabel={ariaLabel}
          colors={{ datum: 'nodeColor' }}
          valueFormat={(value) => formatCurrencyForSankey(value)}
          animate={!prefersReducedMotion}
          motionConfig="gentle"
          nodeOpacity={1}
          nodeHoverOpacity={0.84}
          nodeThickness={CHART_CONFIG.nodeThickness}
          nodeSpacing={CHART_CONFIG.nodeSpacing}
          nodeBorderWidth={CHART_CONFIG.nodeBorderWidth}
          nodeBorderColor={{ from: 'color', modifiers: [['darker', 0.8]] }}
          nodeBorderRadius={3}
          // Nivo multiplies a flow with the ground under it, and on a dark card every flow went black (owner, 2027-01-01).
          linkBlendMode={isDark ? 'normal' : 'multiply'}
          linkOpacity={isDark ? 0.4 : 0.42}
          linkHoverOpacity={isDark ? 0.6 : 0.62}
          linkContract={3}
          enableLinkGradient={CHART_CONFIG.enableLinkGradient}
          // No `|| node.id` fallback: ids are namespaced, and a missing label would put
          // "cat:fixed:aB3xK9" on screen. SankeyNode.label is required precisely so that
          // cannot happen; the cast is Nivo's accessor type omitting `label`.
          label={(node) => (node as unknown as SankeyNode).label}
          labelPosition={CHART_CONFIG.labelPosition}
          labelPadding={CHART_CONFIG.labelOffset}
          labelOrientation="horizontal"
          labelTextColor={labelColor}
          // Links reach this callback too; only node data carries an id.
          onClick={(data) => {
            if (!('id' in data)) return;
            const descriptor = view.index.get(data.id);
            if (descriptor) onNodeClick(descriptor);
          }}
          nodeTooltip={({ node }) => {
            const kind = view.index.get(node.id)?.kind;
            return (
              <div className="px-3 py-2 text-sm text-popover-foreground" style={CHART_TIP_HOVER_DRESS}>
                <strong>{node.label}</strong>
                <br />
                <span className="font-mono tabular-nums">{formatCurrencyForSankey(node.value || 0)}</span>
                <br />
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {formatPercentage(totalAmount > 0 ? ((node.value || 0) / totalAmount) * 100 : 0, 1)}
                </span>
                {(kind === 'category' || kind === 'subCategory') && (
                  <>
                    <br />
                    <span className="text-xs italic text-muted-foreground">Click per aprire la scheda</span>
                  </>
                )}
                {!drilled && (kind === 'expenseType' || kind === 'spendingRole') && (
                  <>
                    <br />
                    <span className="text-xs italic text-muted-foreground">
                      {kind === 'spendingRole' ? 'Click per il dettaglio per ruolo' : 'Click per il dettaglio per tipologia'}
                    </span>
                  </>
                )}
              </div>
            );
          }}
          theme={NIVO_THEME}
        />
      </motion.div>
    </AnimatePresence>
  );
}
