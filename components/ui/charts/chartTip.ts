/**
 * The dress of every chart tooltip — recharts' own (`contentStyle`), a custom one's shell, the hover tip of the
 * hand-written charts: the card, its border and its shadow, each read through the costume's token with the palette's
 * value as fallback (doc/guide/grafici.md § Il vestito). Padding, font size and width stay the site's. The Sankey's
 * two (Nivo: the node's and the flow's) wear the hover tip's.
 *
 * `background` is the shorthand, never `backgroundColor`: a costume may put an image there.
 */
export const CHART_TIP_DRESS = {
  background: 'var(--costume-tip-background, var(--card))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  boxShadow: 'var(--costume-tip-shadow, none)',
} as const;

/** A custom tooltip's shell built on an object: the same dress over a lifted shadow. */
export const CHART_TIP_SHELL_DRESS = {
  ...CHART_TIP_DRESS,
  boxShadow: 'var(--costume-tip-shadow, 0 4px 12px rgba(0,0,0,0.15))',
} as const;

/** A custom tooltip's shell built on classes: its radius stays the class's (`rounded-lg`, which a costume
 *  reaches through `--radius`), its shadow is `shadow-sm`'s. */
export const CHART_TIP_CARD_DRESS = {
  background: 'var(--costume-tip-background, var(--card))',
  border: 'var(--costume-tip-border, 1px solid var(--border))',
  boxShadow: 'var(--costume-tip-shadow, 0 1px 3px 0 #0000001a, 0 1px 2px -1px #0000001a)',
} as const;

export { CHART_TIP_HOVER_DRESS } from './chartHoverDress';
