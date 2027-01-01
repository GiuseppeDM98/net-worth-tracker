/**
 * Analisi's flow under every theme (DESIGN.md → The Costume Rule, doc/guide/cashflow-analisi.md): the Sankey paints with
 * the theme's slots — «Spese Necessarie» in `--chart-1`, as the ring beside it, «Budget» in `--chart-7` — in a costume
 * since 2026-11-23 and in a palette since 2027-01-01 (owner; until then the palettes drew one set of hexes). Its labels
 * wear the card's text and the tile's face over an edge of the card's colour, and its two tooltips one dress.
 *
 * The FILENAME picks the project: `…analisi.spec.ts` runs on the Analisi fixture account, whose period holds
 * expenses. The theme is written on THAT account's preferences and put back (`e2e/themeEgeo.ts`).
 *
 * The token you author is not the token the browser returns: the slot is read as a probe's computed colour in the
 * page and converted here with `colorToHex`, the function `ChartColorsProvider` hands Nivo's hexes with. Nivo
 * serialises a node's fill as it likes, so every fill goes through the same function before the comparison.
 *
 * Seen red with the fallback palette passed whatever the theme, with the drill keeping the pressed node's colour, with
 * the labels' face dropped, with the node's tooltip back on classes and with the flow's container written by hand.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { colorToHex } from '../lib/utils/cssColorToHex';
import { MODE_STORAGE_KEY, restoreColorThemeOf, setAccountColorTheme, startWith } from './themeEgeo';
import { tokenColorIn } from './themeCostume';
import { atRest } from './atRest';

const UID = 'test-user-analisi';
/** What the fixed type was painted with in every palette theme until 2027-01-01, the fallback since. */
const FIXED_FALLBACK = '#3b82f6';

test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.afterAll(() => restoreColorThemeOf(UID));

/** Opens «Dettaglio» and waits for the type flow: the Flusso is the first tile of the closed, lazy «Dettaglio». */
async function openFlow(page: Page): Promise<Locator> {
  await page.goto('/dashboard/analisi');
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 30_000 });
  const trigger = page.getByRole('button', { name: 'Dettaglio', exact: true });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const chart = page.getByRole('region', { name: 'Flusso', exact: true }).getByRole('img');
  await expect(chart.locator('text').filter({ hasText: /^Spese Necessarie$/ })).toHaveCount(1, { timeout: 30_000 });
  // The nodes' colours are animated in.
  await atRest(page);
  return chart;
}

/** The fill of every node, as hex. */
async function fillsOf(chart: Locator): Promise<string[]> {
  const fills = await chart.locator('rect').evaluateAll((rects) => rects.map((rect) => rect.getAttribute('fill') ?? ''));
  return fills.filter(Boolean).map((fill) => (colorToHex(fill) ?? fill).toLowerCase());
}

const tokenHex = async (page: Page, token: string) => colorToHex(await tokenColorIn(page, '#page-main', token))!.toLowerCase();

/** The middle of the node a label names: the narrow rect level with it and nearest to it. */
async function nodeCentre(chart: Locator, label: string): Promise<{ x: number; y: number }> {
  await chart.scrollIntoViewIfNeeded();
  return chart.evaluate((svg, label) => {
    const text = [...svg.querySelectorAll('text')].find((node) => node.textContent === label)!.getBoundingClientRect();
    const level = text.top + text.height / 2;
    const [nearest] = [...svg.querySelectorAll('rect')]
      .map((rect) => rect.getBoundingClientRect())
      .filter((box) => box.width < 40)
      .map((box) => ({ box, far: Math.min(Math.abs(box.right - text.left), Math.abs(box.left - text.right)) + 4 * Math.abs(box.top + box.height / 2 - level) }))
      .sort((a, b) => a.far - b.far);
    return { x: nearest.box.left + nearest.box.width / 2, y: nearest.box.top + nearest.box.height / 2 };
  }, label);
}

for (const { theme, mode } of [
  { theme: 'default', mode: 'light' },
  { theme: 'midnight-bloom', mode: 'dark' },
  { theme: 'egeo', mode: 'light' },
] as const) {
  test(`${theme} · ${mode}: the flow paints with the theme’s slots, its labels with the theme’s text in the tile’s face`, async ({ page }) => {
    await setAccountColorTheme(theme, UID);
    await startWith(page, theme, mode);
    const chart = await openFlow(page);
    const fills = await fillsOf(chart);
    expect(fills).toContain(await tokenHex(page, '--chart-1'));
    expect(fills).toContain(await tokenHex(page, '--chart-7'));
    expect(fills).not.toContain(FIXED_FALLBACK);
    const label = await chart.locator('text').first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { fill: style.fill, edge: style.stroke, width: style.strokeWidth, order: style.paintOrder, face: style.fontFamily, tile: getComputedStyle(node.closest('[data-tile]')!).fontFamily };
    });
    expect(colorToHex(label.fill)).toBe(await tokenHex(page, '--card-foreground'));
    expect(label.edge).toBe(await tokenColorIn(page, '#page-main', '--card'));
    expect(label.width).toBe('3px');
    expect(label.order).toMatch(/^stroke/);
    expect(label.face).toBe(label.tile);
    // A flow is multiplied with a light ground only: on a dark one it went black.
    expect(await chart.locator('path').first().evaluate((path) => [getComputedStyle(path).mixBlendMode, Number(getComputedStyle(path).fillOpacity).toFixed(2)])).toEqual(
      mode === 'dark' ? ['normal', '0.40'] : ['multiply', '0.42'],
    );
  });
}

test('egeo: a costume’s bar outline and line filter reach no node and no flow', async ({ page }) => {
  await setAccountColorTheme('egeo', UID);
  await startWith(page, 'egeo', 'light');
  const chart = await openFlow(page);
  const marks = () =>
    chart.evaluate((svg) => ({
      borders: [...svg.querySelectorAll('rect[stroke]')].map((rect) => getComputedStyle(rect).stroke),
      filters: [...new Set([...svg.querySelectorAll('path')].map((path) => getComputedStyle(path).filter))],
    }));
  const before = await marks();
  expect(before.borders.length).toBeGreaterThan(3);
  expect(before.filters).toEqual(['none']);
  await page.addStyleTag({
    content: '[data-costume-scope] { --costume-chart-bar-stroke: rgb(255, 0, 0) !important; --costume-chart-bar-stroke-width: 4 !important; --costume-chart-line-filter: blur(3px) !important; }',
  });
  expect(await marks()).toEqual(before);
});

test('egeo: the node’s tooltip and the flow’s wear one dress, inside the costume’s scope', async ({ page }) => {
  await setAccountColorTheme('egeo', UID);
  await startWith(page, 'egeo', 'light');
  const chart = await openFlow(page);
  await page.addStyleTag({
    content: '[data-costume-scope] { --costume-tip-background: rgb(1, 2, 3) !important; --costume-tip-border: 2px solid rgb(4, 5, 6) !important; --costume-tip-shadow: none !important; }',
  });
  const dressOf = (text: RegExp) =>
    page.getByRole('region', { name: 'Flusso', exact: true }).locator('div').filter({ hasText: text }).last().evaluate((tip) => {
      const shell = tip.closest<HTMLElement>('[style*="--costume-tip-background"]');
      const style = shell && getComputedStyle(shell);
      return style && { background: style.backgroundColor, border: style.borderTopColor, width: style.borderTopWidth, shadow: style.boxShadow, radius: style.borderTopLeftRadius };
    });
  const node = await nodeCentre(chart, 'Spese Necessarie');
  await page.mouse.move(node.x - 3, node.y);
  await page.mouse.move(node.x, node.y);
  const nodeTip = /Click per il dettaglio per tipologia/;
  await expect(page.getByText(nodeTip)).toBeVisible();
  const ofNode = await dressOf(nodeTip);
  expect(ofNode).toEqual({ background: 'rgb(1, 2, 3)', border: 'rgb(4, 5, 6)', width: '2px', shadow: 'none', radius: expect.stringMatching(/^\d+px$/) });

  const flow = (await chart.locator('path').first().boundingBox())!;
  await page.mouse.move(flow.x + flow.width / 2 - 3, flow.y + flow.height / 2);
  await page.mouse.move(flow.x + flow.width / 2, flow.y + flow.height / 2);
  await expect(page.getByText(nodeTip)).toHaveCount(0);
  await expect.poll(() => dressOf(/^Stipendio > Budget/)).toEqual(ofNode);
});

test('default: a drill open while the mode flips takes the new mode’s slot', async ({ page }) => {
  await setAccountColorTheme('default', UID);
  await startWith(page, 'default', 'light');
  await page.addInitScript((key) => localStorage.setItem(key, 'system'), MODE_STORAGE_KEY);
  await page.emulateMedia({ colorScheme: 'light' });
  const chart = await openFlow(page);
  const node = await nodeCentre(chart, 'Spese Necessarie');
  await page.mouse.click(node.x, node.y);
  await expect(page.getByRole('region', { name: 'Flusso', exact: true }).getByRole('button', { name: 'Indietro', exact: true })).toBeVisible();
  const light = await tokenHex(page, '--chart-1');
  await expect.poll(() => fillsOf(chart)).toContain(light);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => tokenHex(page, '--chart-1')).not.toBe(light);
  const dark = await tokenHex(page, '--chart-1');
  await expect(page.getByRole('region', { name: 'Flusso', exact: true }).getByRole('button', { name: 'Indietro', exact: true })).toBeVisible();
  await expect.poll(() => fillsOf(chart)).toContain(dark);
  expect(await fillsOf(chart)).not.toContain(light);
});
