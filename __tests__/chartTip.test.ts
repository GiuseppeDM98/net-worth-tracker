/**
 * One dress for every chart tooltip, `components/ui/charts/chartTip.ts` (doc/guide/grafici.md § Il vestito, 2027-01-01):
 * until that day thirteen files kept a copy of the card, its border and its shadow, eight more wrote them as classes, and a
 * costume reached the corner alone. The four objects hold what the palettes drew before; no chart writes its own again.
 * The Sankey's two (Nivo: the node's and the flow's) wear the hover tip's, since the same day (owner).
 *
 * Seen red that day with a local copy back in `RollingLineChart.tsx`, with `bg-card` back on `FanTooltip`'s shell, with
 * the import dropped from `chart-hover.tsx`, with a fallback's shadow changed, with the goal's corner dropped, with the
 * node's classes back in the Sankey and with its flow's container written by hand.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHART_TIP_CARD_DRESS, CHART_TIP_DRESS, CHART_TIP_HOVER_DRESS, CHART_TIP_SHELL_DRESS } from '@/components/ui/charts/chartTip';

const ROOT = resolve(__dirname, '..');
const source = (file: string) => readFileSync(resolve(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const components = readdirSync(resolve(ROOT, 'components'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replace(/\\/g, '/'));

/** The charts that print a tooltip: whoever takes `Tooltip` from the door to recharts. */
const TOOLTIP_CHARTS = components.filter((file) => /import \{[^}]*\bTooltip\b[^}]*\} from '@\/components\/ui\/charts\/recharts'/.test(source(file)));
const importsDress = (file: string) => /import \{[^}]*\bCHART_TIP_[^}]*\} from '@\/components\/ui\/charts\/(?:chartTip|chartHoverDress)'/.test(source(file));

describe('the four dresses', () => {
  it('hold the palette’s card, border and shadow behind the costume’s tokens', () => {
    const border = 'var(--costume-tip-border, 1px solid var(--border))';
    expect(CHART_TIP_DRESS).toEqual({
      background: 'var(--costume-tip-background, var(--card))',
      border,
      borderRadius: 'var(--costume-control-frame-radius, 8px)',
      boxShadow: 'var(--costume-tip-shadow, none)',
    });
    expect(CHART_TIP_SHELL_DRESS).toEqual({ ...CHART_TIP_DRESS, boxShadow: 'var(--costume-tip-shadow, 0 4px 12px rgba(0,0,0,0.15))' });
    // No radius: the shell's `rounded-lg` follows `--radius`.
    expect(CHART_TIP_CARD_DRESS).toEqual({
      background: 'var(--costume-tip-background, var(--card))',
      border,
      boxShadow: 'var(--costume-tip-shadow, 0 1px 3px 0 #0000001a, 0 1px 2px -1px #0000001a)',
    });
    expect(CHART_TIP_HOVER_DRESS).toEqual({
      background: 'var(--costume-tip-background, var(--popover))',
      border,
      borderRadius: 'calc(var(--radius) - 2px)',
      boxShadow: 'var(--costume-tip-shadow, 0 4px 6px -1px #0000001a, 0 2px 4px -2px #0000001a)',
    });
  });
});

describe('every chart’s tooltip wears one of them', () => {
  it('finds the charts that print one', () => {
    expect(TOOLTIP_CHARTS.length).toBeGreaterThanOrEqual(20);
  });

  it.each([...TOOLTIP_CHARTS, 'components/ui/chart-hover.tsx'])('%s imports the dress', (file) => {
    expect(importsDress(file)).toBe(true);
  });

  it.each(TOOLTIP_CHARTS)('%s keeps no copy of its own', (file) => {
    const text = source(file);
    expect(text).not.toMatch(/backgroundColor: 'var\(--(?:card|popover|background)\)'/);
    expect(text).not.toMatch(/border: '1px solid var\(--border\)'/);
    // A literal corner or shadow is out of the costume's reach.
    expect(text).not.toMatch(/borderRadius: (?:'\d+px'|\d)/);
    expect(text).not.toMatch(/boxShadow: '(?!var\(--costume-tip-shadow,)/);
  });

  // Two cards differ from the others in the palettes too: the spread alone would flatten them.
  it.each([
    { file: 'components/goals/GoalProjectionChart.tsx', own: ["background: 'var(--costume-tip-background, var(--popover))'", "borderRadius: 'var(--costume-control-frame-radius, 10px)'"] },
    { file: 'components/performance/UnderwaterDrawdownChart.tsx', own: ["background: 'var(--costume-tip-background, var(--background))'", "boxShadow: 'var(--costume-tip-shadow, 0 10px 15px -3px #0000001a, 0 4px 6px -4px #0000001a)'"] },
  ])('$file keeps its own two values after the spread', ({ file, own }) => {
    const [, after] = source(file).split(/\.\.\.CHART_TIP_[A-Z_]*DRESS,/);
    for (const declaration of own) expect(after).toContain(declaration);
  });

  it('dresses the Sankey’s two tooltips alike: the node’s shell and the container Nivo draws the flow’s in', () => {
    const text = source('components/cashflow/CashflowSankeyChart.tsx');
    expect(importsDress('components/cashflow/CashflowSankeyChart.tsx')).toBe(true);
    expect(text).toMatch(/container: \{ \.\.\.CHART_TIP_HOVER_DRESS,/);
    const shell = /nodeTooltip=\{[\s\S]*?<div([^>]*)>/.exec(text)?.[1] ?? '';
    expect(shell).toContain('style={CHART_TIP_HOVER_DRESS}');
    expect(shell).not.toMatch(/\bbg-(?:card|background|popover)\b|\bborder\b|\bshadow|\brounded/);
  });

  it('leaves no card and border written by hand anywhere else under components/', () => {
    const copies = components.filter((file) => /backgroundColor: 'var\(--(?:card|popover)\)'|border: '1px solid var\(--border\)'/.test(source(file)));
    expect(copies).toEqual([]);
  });

  it('paints no shell with classes: the card, the border and the shadow are the dress’s', () => {
    const shells = TOOLTIP_CHARTS.flatMap((file) =>
      [...source(file).matchAll(/function \w*Tooltip\([\s\S]*?\n}\n/g)].map(([body]) => ({ file, shell: /return \(\s*<div([^>]*)>/.exec(body)?.[1] ?? '' })),
    );
    expect(shells).toHaveLength(13);
    for (const { file, shell } of shells) {
      expect(shell, file).toMatch(/style=\{[A-Z_]+\}/);
      expect(shell, file).not.toMatch(/\bbg-(?:card|background|popover)\b|\bborder\b|\bshadow/);
    }
  });
});
