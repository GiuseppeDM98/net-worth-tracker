/**
 * The strip under a phone's verdict, measured cell by cell (2026-12-23; DESIGN.md → Page Verdict): shared by
 * `verdict-strip.mobile.spec.ts`, `verdict-strip.tablet.spec.ts`, `overview.mobile.spec.ts` and the Hall of Fame composition spec. Every
 * box is read in ONE evaluate (one frame) and polled: two `boundingBox()` calls land in different frames while
 * the page above still settles (doc/guide/e2e-suite.md).
 *
 * A helper, not a spec: no project collects it.
 */
import { expect, type Page } from '@playwright/test';

interface CellFit {
  label: string;
  top: number;
  /** The cell's own width, which decides the figure's size. */
  width: number;
  /** How far what the cell prints runs past its box, in px (0 = inside). */
  past: number;
  /** The figure's computed size in px; `null` for a cell that prints its reason. */
  fontSize: number | null;
}

/** The two phones the strip is composed for: the reference one and the narrowest the app declares. */
export const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 780 },
] as const;

async function readCells(page: Page): Promise<CellFit[]> {
  return page
    .getByRole('list', { name: 'Le cifre del verdetto' })
    .filter({ visible: true })
    .first()
    .evaluate((list) =>
      [...list.querySelectorAll('li')].map((cell) => {
        const box = cell.getBoundingClientRect();
        const figure = cell.querySelector<HTMLElement>('button > .tabular-nums');
        const printed = [...cell.querySelectorAll<HTMLElement>('button > span:not(.sr-only)')].map((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect().right;
        });
        return {
          label: cell.querySelector('button > span')?.textContent ?? '',
          top: Math.round(box.top),
          width: box.width,
          past: Math.max(0, cell.scrollWidth - cell.clientWidth, Math.floor(Math.max(...printed) - box.right)),
          fontSize: figure ? parseFloat(getComputedStyle(figure).fontSize) : null,
        };
      }),
    );
}

/** Below `tablet:`: nothing leaves its cell, a figure is 18px, 16px where the cell is under 100px. */
export async function expectStripFits(page: Page, surface: string): Promise<CellFit[]> {
  let cells: CellFit[] = [];
  await expect(async () => {
    cells = await readCells(page);
    expect(cells.length, `${surface}: the strip has cells`).toBeGreaterThan(0);
    for (const cell of cells) {
      expect(cell.past, `${surface} › ${cell.label}: px past its cell (${cell.width.toFixed(0)}px wide)`).toBe(0);
      if (cell.fontSize !== null) expect(cell.fontSize, `${surface} › ${cell.label}: ${cell.width.toFixed(1)}px wide`).toBe(cell.width < 100 ? 16 : 18);
    }
  }).toPass({ timeout: 15_000 });
  return cells;
}

/** From `tablet:`: one row, every figure at 22px — the drawing of before. */
export async function expectStripOnOneRow(page: Page, surface: string): Promise<void> {
  await expect(async () => {
    const cells = await readCells(page);
    expect(cells.length, `${surface}: the strip has cells`).toBeGreaterThan(0);
    expect(new Set(cells.map((cell) => cell.top)).size, `${surface}: one row`).toBe(1);
    for (const cell of cells) {
      expect(cell.past, `${surface} › ${cell.label}: px past its cell`).toBe(0);
      if (cell.fontSize !== null) expect(cell.fontSize, `${surface} › ${cell.label}`).toBe(22);
    }
  }).toPass({ timeout: 15_000 });
}

/** Four surfaces of the base account that print a strip, each opened up to its verdict. */
export const STRIP_SURFACES: ReadonlyArray<{ name: string; open: (page: Page) => Promise<void> }> = [
  { name: 'Panoramica', open: (page) => land(page, '/dashboard', 'Verdetto del mese') },
  { name: 'Patrimonio', open: (page) => land(page, '/dashboard/assets', /^Verdetto/) },
  { name: 'Previdenza', open: (page) => land(page, '/dashboard/pension', /^Verdetto/) },
  {
    name: 'Monte Carlo',
    open: async (page) => {
      await page.goto('/dashboard/fire-simulations', { waitUntil: 'load' });
      await page.getByRole('tab', { name: 'Monte Carlo' }).click();
      await expect(page.getByRole('tabpanel', { name: 'Monte Carlo' }).getByRole('list', { name: 'Le cifre del verdetto' })).toBeVisible({ timeout: 45_000 });
    },
  },
];

async function land(page: Page, path: string, verdict: string | RegExp): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('region', { name: verdict }).first().getByRole('list', { name: 'Le cifre del verdetto' })).toBeVisible({ timeout: 45_000 });
}
