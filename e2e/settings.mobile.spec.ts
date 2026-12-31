/**
 * Impostazioni a 390px, con il tocco — quello che la critique del 2026-09-22 ha misurato sul telefono.
 *
 *  1. «Salva» usciva dallo schermo: il navbar compatto di `PageHeader` era `sticky` dentro un
 *     contenitore alto quanto lui, quindi non restava mai fermo (misurato a −817px dopo lo scroll).
 *     Il difetto era del PRIMITIVO, su ogni pagina: la prima prova lo dimostra qui, dove la pagina è
 *     più lunga (Preferenze, ~4 schermi).
 *  2. Il chip «modifiche non salvate» era `hidden sm:inline-flex`: sotto 640px non esisteva. Ora la
 *     barra in fondo dice quali tab e sta sopra la pillola di navigazione, mai sotto.
 *  3. «Ripristina default» era un pulsante senza nome (l'etichetta visibile era `hidden sm:inline`).
 *
 * Nessun test SCRIVE: le modifiche si annullano con «Annulla modifiche».
 *
 * REGRESSION GUARD, visti rossi rompendo una cosa alla volta (2026-09-22): lo `sticky` tolto dal
 * contenitore di `PageHeader`; lo `sticky` tolto dalla barra; l'`aria-label` tolto da «Ripristina
 * default». Il `bottom-4` della barra NON è ciò che la tiene sopra la pillola: lo fa il padding
 * inferiore di `<main>` in verticale (88px), da cui l'offset sticky si misura.
 */

import { test, expect, type Page } from '@playwright/test';

async function openSettings(page: Page, tab: string) {
  await page.goto(`/dashboard/settings?tab=${tab}`, { waitUntil: 'load' });
  await expect(page.locator('h1:visible')).toContainText('Impostazioni', { timeout: 60_000 });
  // The opened tab's panel, with a tile in it, is the load's positive anchor (Radix unmounts the
  // CONTENT of an inactive panel, so no other tab's tiles exist).
  await expect(page.locator(`#settings-tab-pill-panel-${tab} section`).first()).toBeVisible({ timeout: 30_000 });
}

const visibleSave = (page: Page) => page.locator('button:visible', { hasText: /^Salva$/ }).first();

test('il navbar con «Salva» resta in cima mentre la pagina scorre', async ({ page }) => {
  await openSettings(page, 'generale');
  await expect(page.locator('section[aria-label="Email periodiche"]')).toBeVisible();

  // `<main>` is the scroll container (AGENTS.md → Tailwind Breakpoints), not the document.
  await page.locator('main').evaluate((main) => main.scrollTo({ top: main.scrollHeight }));
  await expect.poll(() => page.locator('main').evaluate((main) => main.scrollTop)).toBeGreaterThan(1000);

  const box = await visibleSave(page).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThan(120);
  expect(box!.height).toBeGreaterThanOrEqual(44);
});

test('la barra delle modifiche non salvate sta sopra la pillola di navigazione', async ({ page }) => {
  await openSettings(page, 'allocazione');
  await page.getByRole('spinbutton', { name: 'Target Criptovalute' }).fill('15');

  const bar = page.getByRole('region', { name: 'Modifiche non salvate' });
  await expect(bar).toContainText('Modifiche non salvate in Allocazione');
  await page.locator('main').evaluate((main) => main.scrollTo({ top: main.scrollHeight / 3 }));

  const barBox = await bar.boundingBox();
  const navBox = await page.getByRole('navigation', { name: 'Navigazione principale' }).boundingBox();
  expect(barBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(barBox!.y).toBeGreaterThan(0);
  expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(navBox!.y);

  for (const name of ['Annulla modifiche', 'Salva']) {
    const target = await bar.getByRole('button', { name, exact: true }).boundingBox();
    expect(target!.height, name).toBeGreaterThanOrEqual(44);
  }

  await bar.getByRole('button', { name: 'Annulla modifiche' }).click();
  await expect(bar).toHaveCount(0);
});

test('«Ripristina default» ha un nome anche quando mostra solo l\'icona', async ({ page }) => {
  await openSettings(page, 'allocazione');
  const reset = page.locator('button:visible').filter({ has: page.locator('svg.lucide-rotate-ccw') }).first();
  await expect(reset).toHaveAccessibleName('Ripristina default');
  // Rounded: under a full suite the page's entrance spring (scale 0.995 → 1, lib/utils/motionVariants.ts)
  // can still be a frame from settled when the box is read, and `h-11` then measures 43,999998 —
  // the same 44px target, not a smaller one (2026-09-29, red in two full runs, green alone).
  expect(Math.round((await reset.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
});

// «Ticker o ISIN» (2026-12-02): below `desktop:` the field is the row's second line, under the name and the
// percentage. Seen red with the field on the percentage's line (`INSTRUMENT_CODE_ROW_CLASS` without its wrap).
test('«Ticker o ISIN» sta sulla seconda riga, largo e alto quanto un dito', async ({ page }) => {
  await openSettings(page, 'allocazione');
  await page.getByRole('button', { name: /^Apri sottocategorie di Azioni/ }).click();
  await page.locator('#toggle-equity').click();

  const code = page.getByRole('textbox', { name: 'Ticker o ISIN di World' });
  await code.scrollIntoViewIfNeeded();
  const codeBox = (await code.boundingBox())!;
  const pctBox = (await page.locator('input[id^="target-equity-sub-"][id$="-pct"]').first().boundingBox())!;
  expect(codeBox.y).toBeGreaterThanOrEqual(pctBox.y + pctBox.height);
  expect(codeBox.width).toBeGreaterThan(200);
  expect(Math.round(codeBox.height)).toBeGreaterThanOrEqual(44);
  expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
  // The opened group clips what is wider than it: a scroll to a field then cuts the group's left edge (2026-12-02,
  // seen red with the group's negative margin back).
  const clipped = await code.evaluate((el) => {
    const group = el.closest('.overflow-hidden')!;
    return group.scrollWidth - group.clientWidth;
  });
  expect(clipped).toBe(0);

  const bar = page.getByRole('region', { name: 'Modifiche non salvate' });
  await bar.getByRole('button', { name: 'Annulla modifiche' }).click();
  await expect(bar).toHaveCount(0);
});

// «Liquidità» with «fisso €» on (2026-12-04): the switch sat over the class's name. Seen red without `flex-wrap`.
test("l'interruttore «fisso €» non copre il nome «Liquidità»", async ({ page }) => {
  await openSettings(page, 'allocazione');
  const toggle = page.locator('#cashFixedToggle');
  await toggle.scrollIntoViewIfNeeded();
  if ((await toggle.getAttribute('aria-checked')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  const amount = page.getByRole('spinbutton', { name: 'Target Liquidità' });
  const name = amount.locator('xpath=ancestor::div[contains(@class,"py-3")][1]').getByText('Liquidità', { exact: true });
  // The name has room for its whole text: squeezed, its box shrank and the letters ran under the switch.
  expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const label = (await page.locator('label[for="cashFixedToggle"]').boundingBox())!;
  expect(label.x + label.width).toBeLessThanOrEqual((await amount.boundingBox())!.x);

  const bar = page.getByRole('region', { name: 'Modifiche non salvate' });
  if ((await bar.count()) > 0) await bar.getByRole('button', { name: 'Annulla modifiche' }).click();
  await expect(bar).toHaveCount(0);
});

test('nessun tab scorre di lato', async ({ page }) => {
  for (const tab of ['allocazione', 'generale', 'spese', 'dividendi', 'condivisione', 'aspetto']) {
    await openSettings(page, tab);
    const overflow = await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth);
    expect(overflow, tab).toBe(0);
  }
});

test("Aspetto: la riga della nota non tocca il selettore né le schede dei temi", async ({ page }) => {
  await openSettings(page, "aspetto");
  const panel = page.locator("#settings-tab-pill-panel-aspetto");
  const note = (start: string) => panel.getByText(start);
  const gap = async (above: ReturnType<Page["locator"]>, below: ReturnType<Page["locator"]>) =>
    (await below.boundingBox())!.y - ((await above.boundingBox())!.y + (await above.boundingBox())!.height);

  expect(await gap(panel.getByRole("group", { name: "Modalità del tema" }), note("Il passaggio anima"))).toBeGreaterThanOrEqual(12);
  expect(await gap(panel.getByRole("button", { name: /^Colore \d+ di / }).last(), note("La scelta si salva"))).toBeGreaterThanOrEqual(12);
});
