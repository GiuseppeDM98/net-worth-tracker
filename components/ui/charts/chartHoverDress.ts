/** The hover tip's dress, in a module of its own and re-exported by `chartTip.ts`: `ChartHoverTip` is in the first load of the
 *  pages with a hand-written chart, recharts' tooltips only in the plots fetched on demand (perf:budget).
 *  It sits on the popover; its radius is `rounded-md`'s, which follows `--radius` (a costume reaches it there), its shadow `shadow-md`'s. */
export const CHART_TIP_HOVER_DRESS = {
  background: 'var(--costume-tip-background, var(--popover))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  borderRadius: 'calc(var(--radius) - 2px)',
  boxShadow: 'var(--costume-tip-shadow, 0 4px 6px -1px #0000001a, 0 2px 4px -2px #0000001a)',
} as const;
