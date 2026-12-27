/**
 * Storico — layout a 390px.
 *
 * PERCHÉ ESISTE: la pagina non aveva una spec, e la critique del 2026-09-20 ha misurato a 390 tre
 * cose che solo un telefono vede: «Seleziona tutti» era un quadrato di 16×16 senza altra area
 * utile, i tre bottoni di esportazione stavano tra il pollice e la prima cifra, e nessuno aveva mai
 * misurato `main` con il Dettaglio aperto (cinque grafici Recharts in più).
 *
 * REGRESSION GUARD per l'overflow (misurato 0 anche prima: la spec lo tiene tale), vista rossa sulle
 * altre due rompendole una alla volta.
 *
 * `main` è il contenitore di scroll orizzontale, non il documento (AGENTS → Tailwind Breakpoints).
 * La tabella `sr-only` delle barre del Driver è esclusa dalla misura: è ritagliata a 1px, ma i
 * rettangoli delle sue celle sporgono geometricamente e non dipingono nulla.
 *
 * Dal 2026-10-14 le tessere sotto Evoluzione sono righe chiuse a 390: la misura apre
 * tutte le righe («Apri tutte») oltre al Dettaglio, e «Seleziona tutti» si legge dentro Valore aperta.
 */

import { test, expect } from '@playwright/test';
import { atRest } from './atRest';
import { plantMonthNote } from './storicoMonthNote';

test('Storico non scorre in orizzontale a 390px, Dettaglio aperto', async ({ page }) => {
  await page.goto('/dashboard/history', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto sullo storico' })).toBeVisible({ timeout: 60_000 });

  await page.getByRole('button', { name: 'Apri tutte' }).click();
  await expect(page.locator('#storico-valore-trigger')).toHaveAttribute('aria-expanded', 'true');
  const trigger = page.getByRole('button', { name: /^Dettaglio/ });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(page.getByRole('region', { name: 'Variazione anno su anno' })).toBeVisible();
  // Charts settle late: an early measure reads intermediate widths.
  await atRest(page);

  const measurement = await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('nessun <main> nella shell della dashboard');
    const limit = main.getBoundingClientRect().left + main.clientWidth + 1;
    const offenders = Array.from(main.querySelectorAll<HTMLElement>('*'))
      .filter((el) => el.offsetWidth > 0 && !el.closest('.sr-only') && el.getBoundingClientRect().right > limit)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(el.getBoundingClientRect().right - limit)}px`);
    return { scrollWidth: main.scrollWidth, clientWidth: main.clientWidth, offenders };
  });
  expect(measurement.offenders).toEqual([]);
  expect(measurement.scrollWidth).toBe(measurement.clientWidth);
});

test('a 390px «Seleziona tutti» ha 44px di area e le esportazioni vengono DOPO il contenuto', async ({ page }) => {
  await page.goto('/dashboard/history', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Verdetto sullo storico' })).toBeVisible({ timeout: 60_000 });

  await page.locator('#storico-valore-trigger').click();
  const selectAll = page.getByRole('checkbox', { name: 'Seleziona tutti gli strumenti del mese' }).filter({ visible: true });
  await selectAll.scrollIntoViewIfNeeded();
  // The label is the target: what a finger hits is the box of the element that forwards the tap.
  const target = await selectAll.evaluate((el) => {
    const box = (el.closest('label') ?? el).getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  });
  expect(target.height).toBeGreaterThanOrEqual(44);
  expect(target.width).toBeGreaterThanOrEqual(44);

  // One rect per element, read in ONE evaluate: the exports sit below the last tile of the grid.
  const order = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const top = (el: Element | null | undefined) => (el ? el.getBoundingClientRect().top + main.scrollTop : null);
    const exportButton = Array.from(main.querySelectorAll('button')).find((b) => b.offsetWidth > 0 && (b.textContent ?? '').includes('Esporta CSV'));
    return { exportTop: top(exportButton), lastTileTop: top(document.querySelector('section[aria-label="Valore per strumento"]')) };
  });
  expect(order.exportTop).not.toBeNull();
  expect(order.exportTop!).toBeGreaterThan(order.lastTileTop!);
});

test.describe('the app note on a month, at 390px', () => {
  let planted: Awaited<ReturnType<typeof plantMonthNote>>;
  test.beforeAll(async () => {
    planted = await plantMonthNote({ withUserNote: true });
  });
  test.afterAll(async () => {
    await planted.remove();
  });

  test('both legend entries stay on the sub-eyebrow’s line and the row opens a drawer', async ({ page }) => {
    await page.goto('/dashboard/history', { waitUntil: 'load' });
    const evoluzione = page.getByRole('region', { name: 'Evoluzione del patrimonio' });
    await expect(evoluzione.getByText("nota dell'AI")).toBeVisible({ timeout: 60_000 });
    await expect(evoluzione.getByText('con nota')).toBeVisible();
    // The curve is on demand: the legend can be there before it, and the read below does not retry.
    await expect(evoluzione.locator('circle[data-month-note-ring]').first()).toBeAttached({ timeout: 30_000 });
    await atRest(page);

    // Every ring is painted first, then the user's dots: a ring of the next month must not cover a dot.
    const marks = await evoluzione.locator('circle[data-month-note-ring], circle[fill="var(--warning-foreground)"]').evaluateAll((circles) => circles.map((c) => (c.hasAttribute('data-month-note-ring') ? 'ring' : 'dot')));
    expect(marks).toContain('dot');
    expect(marks.lastIndexOf('ring')).toBeLessThan(marks.indexOf('dot'));

    const line = await evoluzione.evaluate((tile) => {
      const eyebrow = Array.from(tile.querySelectorAll('p')).find((p) => p.textContent?.startsWith('Andamento'))!;
      const row = eyebrow.parentElement!;
      const box = eyebrow.getBoundingClientRect();
      const entries = Array.from(row.querySelectorAll(':scope > span > span')).map((s) => s.getBoundingClientRect());
      return {
        entries: entries.length,
        inside: entries.every((e) => e.top >= box.top - 2 && e.top < box.bottom),
        rowHeight: row.getBoundingClientRect().height,
        entryHeight: entries[0].height,
        overflow: document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth,
      };
    });
    expect(line.entries).toBe(2);
    expect(line.inside, 'the legend sits on the sub-eyebrow’s line').toBe(true);
    expect(line.rowHeight).toBeLessThan(line.entryHeight * 2);
    expect(line.overflow).toBe(0);

    await page.getByRole('button', { name: /^Dettaglio/ }).click();
    const row = page.getByRole('button', { name: /^Nota dell'AI su / });
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await expect(page.locator('[data-vaul-drawer]')).toContainText('Storico ·');
  });
});
