/**
 * Analisi («Verdict over Tiles», 2026-08-25) — desktop regressions only a real browser can catch.
 *
 * Every figure asserted here comes from `scripts/seedAnalisiE2E.mts`: all expenses are dated
 * JANUARY of the current/previous year, so year-to-date windows contain them whatever month the
 * suite runs in, and every derived number below is exact. When an amount looks arbitrary, that
 * file explains the arithmetic.
 *
 * Deliberately NOT covered: what Vitest already proves. `analisiNarrative` decides the words,
 * `expenseEntityStats` the year table's numbers and `comparisonDeltas` the pacing/ranking — those
 * have unit tests. What is tested here is the page: that the verdict opens it, that a bookmarked
 * focus URL cold-loads into an open Scheda, that the search reaches a zero-spend entity, that the
 * focus survives a period switch, and that every entity entry point lands on the same tile.
 */

import { test, expect, type Page } from '@playwright/test';
import { colorToHex } from '../lib/utils/cssColorToHex';
import { tokenColorIn } from './themeCostume';
import { expectRingFiguresInside } from './ringFit';
import { FIRESTORE_DOCUMENTS } from './emulator';
import { atRest } from './atRest';

const CURRENT_YEAR = new Date().getFullYear();
const PREVIOUS_YEAR = CURRENT_YEAR - 1;
// The running year's window in the Scheda's «Per anno»: in January it is one month.
const SAME_MONTHS = new Date().getMonth() === 0 ? 'stesso mese' : 'stessi mesi';

/**
 * Match an exact euro amount as the tiles print it (compact, no cents) — Intl uses a
 * non-breaking space before €, and Italian CLDR prints four-digit amounts UNGROUPED ("2000 €").
 * Anchored, so "300" cannot also match "1300".
 */
function euro(amount: string): RegExp {
  return new RegExp(`^${amount.replace(/[.]/g, '\\.')}[\\s\\u00a0]*€$`);
}

/** The Scheda tile — the one landing place of every entity entry point. */
function scheda(page: Page) {
  return page.getByRole('region', { name: /^Scheda di / });
}

/** The dossier's period-scoped hero block ("Totale · {finestra}" + the amount under it). */
function dossierHero(page: Page, periodLabel: string) {
  return page.getByText(`Totale · ${periodLabel}`).locator('..');
}

/** The dossier's per-year table (the year-over-year answer). */
function perYearTable(page: Page) {
  return page.getByText('Per anno', { exact: true }).locator('..');
}

/** «Dettaglio» below the grid, where the Flusso lives since 2026-11-12: opened before any Flusso assertion. */
async function openDettaglio(page: Page): Promise<void> {
  const trigger = page.getByRole('button', { name: 'Dettaglio', exact: true });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
}

async function gotoAnalisi(page: Page, query = ''): Promise<void> {
  await page.goto(`/dashboard/analisi${query}`);
  // The verdict may be the server's summary: the page is settled when a tile of its own rows is there.
  await expect(page.getByRole('region', { name: 'Verdetto del periodo' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('region', { name: 'Periodo', exact: true })).toBeVisible({ timeout: 30_000 });
}

test('opens with the verdict and states the seeded KPI totals with their YoY pacing', async ({ page }) => {
  await gotoAnalisi(page);

  // The verdict answers before any number. The default period is «Anno corrente», which spans
  // twelve months, so its delta does too and names the bare year — a «su gen–ago 2025» here would
  // be a delta on a narrower window than the total beside it (owner's call, 2026-08-30;
  // «Da inizio anno» is the mode that keeps the same-months rule).
  const verdict = page.getByRole('region', { name: 'Verdetto del periodo' });
  await expect(verdict.getByRole('heading', { level: 2 })).toHaveText(`Nel ${CURRENT_YEAR} spendi meno dell'anno scorso.`);
  await expect(verdict).toContainText(/hai speso 780[\s\u00a0]*€/);
  await expect(verdict).toContainText(`−13,3% sul ${PREVIOUS_YEAR}`);
  await expect(verdict).not.toContainText(/su gen(–|naio)/);
  await expect(page.getByRole('region', { name: 'Cosa è cambiato' })).toContainText(`sul ${PREVIOUS_YEAR}`);

  // G0 — January-only fixture: Entrate 2000, Spese 780, Risparmio 1220 — the transfer row (+150)
  // must be inside none of them. The rows print no savings rate: the reading says it.
  const periodo = page.getByRole('region', { name: 'Periodo', exact: true });
  await expect(periodo.getByText(euro('2000'))).toBeVisible();
  await expect(periodo.getByText(euro('780'))).toBeVisible();
  await expect(periodo.getByText(euro('1220'))).toBeVisible();
  await expect(periodo).toContainText('Hai messo da parte il 61% delle entrate.');
  await expect(periodo.getByText('61,0%')).toHaveCount(0);

  // Pacing from comparisonDeltas: spese (780−900)/900, entrate (2000−1900)/1900 — the Comma
  // Rule, and ONE caption for both under the rows, verbatim from the module.
  await expect(periodo.getByText('↓ 13,3%')).toBeVisible();
  await expect(periodo.getByText('↑ 5,3%')).toBeVisible();
  // Same reason: on «Anno corrente» the caption is the bare year, with no «stessi mesi» clause.
  await expect(periodo.getByText(`vs ${PREVIOUS_YEAR}`, { exact: true })).toBeVisible();
});

test('lays the tiles on the 12-column grid at 1440 with nothing scrolling sideways', async ({ page }) => {
  await gotoAnalisi(page);

  // G1 — Dove vanno i soldi 7 · Spese maggiori 5 / Cosa è cambiato 5 · Entrate 3 · Periodo 4; the
  // Flusso is no tile of the grid (it opens in «Dettaglio»).
  const names = ['Dove vanno i soldi', 'Spese maggiori', 'Cosa è cambiato', 'Entrate', 'Periodo'];
  for (const name of names) await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Flusso', exact: true })).toHaveCount(0);

  const boxes = await page.evaluate((labels) => labels.map((name) => {
    const rect = document.querySelector(`section[aria-label="${name}"]`)!.getBoundingClientRect();
    return { top: rect.top, left: rect.left, width: rect.width };
  }), names);
  const [classifica, maggiori, cambiato, entrate, periodoBox] = boxes;
  // The first row: the ranking left, Spese maggiori beside it, the ranking the wider (7 against 5).
  expect(Math.abs(classifica.top - maggiori.top)).toBeLessThan(2);
  expect(maggiori.left).toBeGreaterThan(classifica.left + classifica.width - 2);
  expect(classifica.width).toBeGreaterThan(maggiori.width * 1.3);
  // The second row, under the first, in the order 5 · 3 · 4.
  expect(cambiato.top).toBeGreaterThan(classifica.top + 10);
  expect(Math.abs(cambiato.top - entrate.top)).toBeLessThan(2);
  expect(Math.abs(entrate.top - periodoBox.top)).toBeLessThan(2);
  expect(cambiato.left).toBeLessThan(entrate.left);
  expect(entrate.left).toBeLessThan(periodoBox.left);
  expect(cambiato.width).toBeGreaterThan(periodoBox.width);
  expect(periodoBox.width).toBeGreaterThan(entrate.width);

  // `main` is the horizontal scroll container (AGENTS.md): measure it and every element in it.
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const limit = main.getBoundingClientRect().left + main.clientWidth + 1;
    const culprits = Array.from(main.querySelectorAll('*')).filter((el) => el.getBoundingClientRect().right > limit).length;
    return { scroll: main.scrollWidth - main.clientWidth, culprits };
  });
  expect(overflow).toEqual({ scroll: 0, culprits: 0 });
});

test('without «Cosa è cambiato» the second row reads Entrate 5 · Periodo 7', async ({ page }) => {
  await gotoAnalisi(page);
  // Storico has neither a comparison nor a month to run the anomalies on: «Cosa è cambiato» leaves
  // the grid and its five columns go to Entrate and Periodo (2026-11-12). Seen red with Entrate held
  // at `desktop:col-span-3` and Periodo at `desktop:col-span-4` whatever the third tile.
  await page.getByRole('radiogroup', { name: 'Periodo di analisi' }).getByRole('radio', { name: 'Storico' }).click();
  await expect(page.getByRole('region', { name: 'Cosa è cambiato' })).toHaveCount(0);
  const names = ['Dove vanno i soldi', 'Spese maggiori', 'Entrate', 'Periodo'];
  for (const name of names) await expect(page.getByRole('region', { name, exact: true })).toBeVisible();

  const [classifica, maggiori, entrate, periodoBox] = await page.evaluate((labels) => labels.map((name) => {
    const rect = document.querySelector(`section[aria-label="${name}"]`)!.getBoundingClientRect();
    return { top: rect.top, left: rect.left, width: rect.width };
  }), names);
  // Entrate takes Spese maggiori's five columns, Periodo the ranking's seven, on one row under the first.
  expect(entrate.top).toBeGreaterThan(classifica.top + 10);
  expect(Math.abs(entrate.top - periodoBox.top)).toBeLessThan(2);
  expect(entrate.left).toBeLessThan(periodoBox.left);
  expect(Math.abs(entrate.width - maggiori.width)).toBeLessThan(2);
  expect(Math.abs(periodoBox.width - classifica.width)).toBeLessThan(2);
});

test('drills category → Scheda → subcategory transactions, writing the focus to the URL', async ({ page }) => {
  await gotoAnalisi(page);

  // Level 1 → Casa (aria-label from RankedRows: "name, value, share" on a real button).
  await page.getByRole('region', { name: 'Dove vanno i soldi' }).getByRole('button', { name: /^Casa, / }).click();

  // The Scheda: reading, period hero + per-year table + its own subcategory ranking.
  await expect(scheda(page)).toBeVisible();
  await expect(scheda(page)).toContainText(new RegExp(`Nel ${CURRENT_YEAR} hai speso 380[\\s\\u00a0]*€ in Casa`));
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^380[\s ]*€$/)).toBeVisible();
  const casaYears = perYearTable(page);
  await expect(casaYears.getByText('YTD')).toBeVisible();
  await expect(casaYears.getByText(new RegExp(`\\+40[\\s\\u00a0]*€ \\(\\+11,8%\\) vs ${PREVIOUS_YEAR} ${SAME_MONTHS}`))).toBeVisible();
  await expect(page.getByText(`Sottocategorie · ${CURRENT_YEAR}`)).toBeVisible();
  await expect(page).toHaveURL(/focusType=fixed/);
  await expect(page).toHaveURL(/focusCat=e2e-cat-casa/);
  // The focused row is marked in its tile.
  await expect(page.getByRole('region', { name: 'Dove vanno i soldi' }).getByRole('button', { name: /^Casa, / })).toHaveAttribute('aria-current', 'true');

  // Level 2 → Condominio: the condominio question, answered in place.
  await scheda(page).getByRole('button', { name: /^Condominio, / }).click();

  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^300[\s ]*€$/)).toBeVisible();
  const condYears = perYearTable(page);
  await expect(condYears.getByText(new RegExp(`\\+50[\\s\\u00a0]*€ \\(\\+20,0%\\) vs ${PREVIOUS_YEAR} ${SAME_MONTHS}`))).toBeVisible();
  // The oldest tracked year has no baseline — said in words, never a fabricated zero nor a dash.
  await expect(condYears.getByText(String(PREVIOUS_YEAR), { exact: true })).toBeVisible();
  await expect(condYears.getByText('primo anno registrato')).toBeVisible();

  // The transaction list is period-scoped and signed ("netto"), under the gross hero. The total
  // row is duplicated in the DOM (mobile list + desktop table): filter on visibility.
  await expect(page.getByText(`Transazioni · ${CURRENT_YEAR}`)).toBeVisible();
  await expect(page.getByText('Totale netto (1 voce)').filter({ visible: true })).toBeVisible();
  await expect(page).toHaveURL(/focusSub=e2e-sub-cond/);

  // Chiudi leaves the focus and clears the URL.
  await page.getByRole('button', { name: 'Chiudi la scheda' }).click();
  await expect(scheda(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/focusCat/);
});

// The Scheda rises in (8px, opacity 0 → 1) only when it OPENS. Until 2026-11-27 a subcategory picked
// inside it ran the entry again, and its backwards fill held the cell at opacity 0 for 250 ms: the
// page went empty and came back. Seen red by rising in on every landing (the minimum read 0).
test('a subcategory picked inside the open Scheda never hides it', async ({ page }) => {
  await gotoAnalisi(page);
  await page.getByRole('region', { name: 'Dove vanno i soldi' }).getByRole('button', { name: /^Casa, / }).click();
  await expect(scheda(page)).toBeVisible();
  // The cell that lands: the tile's parent. Its own entry has to be over before the second pick.
  const cell = scheda(page).locator('xpath=..');
  await expect.poll(() => cell.evaluate((el) => el.getAnimations().length)).toBe(0);

  // The lowest opacity the cell shows from now to 800 ms on, read at every frame.
  await cell.evaluate((el) => {
    const sample = { min: 1, done: false };
    (window as unknown as { schedaSample: typeof sample }).schedaSample = sample;
    const start = performance.now();
    const step = () => {
      sample.min = Math.min(sample.min, parseFloat(getComputedStyle(el).opacity));
      if (performance.now() - start < 800) requestAnimationFrame(step);
      else sample.done = true;
    };
    requestAnimationFrame(step);
  });
  await scheda(page).getByRole('button', { name: /^Condominio, / }).click();
  await expect(page.getByText(`Transazioni · ${CURRENT_YEAR}`)).toBeVisible();

  const readSample = () => page.evaluate(() => (window as unknown as { schedaSample: { min: number; done: boolean } }).schedaSample);
  await expect.poll(async () => (await readSample()).done).toBe(true);
  expect((await readSample()).min).toBe(1);
});

test('cold-loads a bookmarked focus URL straight into the open Scheda', async ({ page }) => {
  await gotoAnalisi(page, '?focusType=fixed&focusCat=e2e-cat-casa&focusSub=e2e-sub-cond');

  // No clicks: the deep link IS the check — breadcrumb, hero and year delta all present.
  await expect(page.getByLabel('Posizione nel drill-down').getByText('Condominio')).toBeVisible();
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^300[\s ]*€$/)).toBeVisible();
  await expect(perYearTable(page).getByText(/\+50[\s ]*€ \(\+20,0%\)/)).toBeVisible();
});

test('keeps the focus across a period switch — the period is a cursor, not a cage', async ({ page }) => {
  await gotoAnalisi(page, '?focusType=fixed&focusCat=e2e-cat-casa&focusSub=e2e-sub-cond');
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^300[\s ]*€$/)).toBeVisible();

  // The axis picks a value the whole page reads: a radiogroup, not a tablist with no panel.
  await page.getByRole('radiogroup', { name: 'Periodo di analisi' }).getByRole('radio', { name: 'Storico' }).click();

  // Same entity, re-scoped: 300 (CY) + 250 (PY) over the whole tracked history. In Storico there is
  // neither a comparison nor a month to run the anomalies on: «Cosa è cambiato» is absent.
  await expect(dossierHero(page, 'Storico completo').getByText(/^550[\s ]*€$/)).toBeVisible();
  await expect(page).toHaveURL(/focusSub=e2e-sub-cond/);
  await expect(page.getByRole('region', { name: 'Cosa è cambiato' })).toHaveCount(0);
});

test('reaches a zero-spend entity through the search — one interaction, honest empty Scheda', async ({ page }) => {
  await gotoAnalisi(page);

  await page.getByRole('button', { name: 'Vai a categoria' }).click();
  await page.getByPlaceholder(/Cerca categoria o sottocategoria/).fill('skipass');
  await page.getByRole('option', { name: /Skipass/ }).click();

  // Never spent a euro on it, still a legitimate focus — and the Scheda says so instead of
  // rendering empty chrome.
  await expect(scheda(page)).toContainText(`Nessuna transazione registrata per Skipass dal ${PREVIOUS_YEAR}.`);
  // The landing is the LAST scroll: until 2026-10-20 the modal's focus restore (after its exit
  // animation) pulled the page back up to the trigger a moment after the Scheda had scrolled in.
  await atRest(page);
  await expect(scheda(page)).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Vai a categoria' })).not.toBeInViewport();
});

test('excludes transfer categories from the entity search', async ({ page }) => {
  await gotoAnalisi(page);

  await page.getByRole('button', { name: 'Vai a categoria' }).click();
  const input = page.getByPlaceholder(/Cerca categoria o sottocategoria/);

  // The taxonomy HAS a "Giroconto" transfer category; net-zero movements have no Scheda, so the
  // search must not offer it.
  await input.fill('giroconto');
  await expect(page.getByText('Nessuna voce trovata')).toBeVisible();

  // Control: the same input finds a real spending entity, so the empty state above proves
  // exclusion, not a broken search.
  await input.fill('condominio');
  await expect(page.getByRole('option', { name: /Condominio/ })).toBeVisible();
});

test('ranks the YoY drivers in the Confronto disclosure, ceased categories included, rows focusing the Scheda', async ({ page }) => {
  await gotoAnalisi(page);

  // The disclosure row already carries the answer; open, the delta ranking is the default view.
  const trigger = page.getByRole('button', { name: 'Confronto annuale' });
  await expect(trigger).toContainText(/−120[\s\u00a0]*€/);
  await trigger.click();

  // Sorted by |Δ|: Alimentari −100, Palestra −60 (spent only last year → a driver, not an
  // omission), Casa +40. Aria-labels are the spoken form of each delta row.
  const alimentari = page.getByRole('button', { name: `Alimentari, meno 100 euro rispetto al ${PREVIOUS_YEAR}` });
  const palestra = page.getByRole('button', { name: `Palestra, cessata, meno 60 euro rispetto al ${PREVIOUS_YEAR}` });
  const casa = page.getByRole('button', { name: `Casa, più 40 euro rispetto al ${PREVIOUS_YEAR}` });
  await expect(alimentari).toBeVisible();
  await expect(palestra).toBeVisible();
  await expect(casa).toBeVisible();
  await expect(palestra.getByText('Cessata')).toBeVisible();

  const [alimentariBox, palestraBox, casaBox] = await Promise.all([alimentari.boundingBox(), palestra.boundingBox(), casa.boundingBox()]);
  expect(alimentariBox!.y).toBeLessThan(palestraBox!.y);
  expect(palestraBox!.y).toBeLessThan(casaBox!.y);

  // A delta row is an entity entry point like every other: it lands on the Scheda.
  await alimentari.click();
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^400[\s ]*€$/)).toBeVisible();
  await expect(page).toHaveURL(/focusCat=e2e-cat-alimentari/);
});

test('says what changed: the movers that explain the fall, the ceased category, a row landing on its Scheda', async ({ page }) => {
  await gotoAnalisi(page);

  // G2 — Casa +40, Palestra −60 (ceased), Alimentari −100 on a total of −120.
  const cambiato = page.getByRole('region', { name: 'Cosa è cambiato', exact: true });
  await expect(cambiato).toContainText('Alimentari e Palestra spiegano tutto il calo.');
  const rows = cambiato.getByRole('list', { name: 'Categorie che si sono mosse' }).getByRole('button');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveAccessibleName(/^Casa \+40[\s\u00a0]*€$/);
  await expect(rows.nth(1)).toHaveAccessibleName(/^Palestra cessata −60[\s\u00a0]*€$/);
  await expect(rows.nth(2)).toHaveAccessibleName(/^Alimentari −100[\s\u00a0]*€$/);
  await expect(cambiato).toContainText('Cessate: Palestra.');

  await rows.nth(2).click();
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^400[\s\u00a0]*€$/)).toBeVisible();
  await expect(page).toHaveURL(/focusCat=e2e-cat-alimentari/);
});

test('keeps the ranking and «Entrate» usable while an entity is focused', async ({ page }) => {
  await gotoAnalisi(page, '?focusType=fixed&focusCat=e2e-cat-casa');
  await expect(dossierHero(page, String(CURRENT_YEAR)).getByText(/^380[\s ]*€$/)).toBeVisible();

  // The Scheda is its own tile: the ranking and the income keep their rows.
  await expect(page.getByRole('region', { name: 'Entrate', exact: true }).getByRole('button', { name: /^Stipendio, / })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dove vanno i soldi' }).getByRole('button', { name: /^Alimentari, / })).toBeVisible();
});

test('breaks a category year row down by subcategory, with the previous year alongside', async ({ page }) => {
  await gotoAnalisi(page, '?focusType=fixed&focusCat=e2e-cat-casa');

  const casaYears = perYearTable(page);
  await expect(casaYears.getByText(new RegExp(`\\+40[\\s\\u00a0]*€ \\(\\+11,8%\\) vs ${PREVIOUS_YEAR} ${SAME_MONTHS}`))).toBeVisible();

  // The newest row opens by default: "this year vs last year" is the question the focus exists
  // to answer, so it must not need a click. Every year row keeps its own breakdown mounted (the
  // collapse is a CSS grid-rows transition, so a collapsed one still has a bounding box) — scope
  // through aria-controls, which names exactly the region the OPEN row owns.
  const openToggle = casaYears.getByRole('button', { expanded: true });
  const breakdown = page.locator(`[id="${await openToggle.getAttribute('aria-controls')}"]`);

  // Both figures the drill-down was asked for: the change AND the baseline it is measured against.
  await expect(breakdown.getByText('Condominio')).toBeVisible();
  await expect(breakdown.getByText(/^da 250[\s ]*€$/)).toBeVisible();
  await expect(breakdown.getByText(/^\+50[\s ]*€ \(\+20,0%\)$/)).toBeVisible();
  await expect(breakdown.getByText('Elettricità')).toBeVisible();
  await expect(breakdown.getByText(/^da 90[\s ]*€$/)).toBeVisible();
  await expect(breakdown.getByText(/^−10[\s\u00a0]*€ \(−11,1%\)$/)).toBeVisible();

  // Σ(subcategory delta) = the row's own delta: +50 − 10 = +40, the figure asserted on the year
  // row above. That identity is what the block leans on.

  // Collapsing closes the region — measured, because only the browser knows the grid-rows
  // transition actually reached zero — and leaves the year row untouched.
  await openToggle.click();
  await expect.poll(async () => (await breakdown.boundingBox())?.height ?? 0).toBeLessThan(2);
  await expect(casaYears.getByRole('button', { expanded: true })).toHaveCount(0);
  await expect(casaYears.getByText(new RegExp(`\\+40[\\s\\u00a0]*€ \\(\\+11,8%\\) vs ${PREVIOUS_YEAR} ${SAME_MONTHS}`))).toBeVisible();
});

test('offers no subcategory breakdown once the focus IS a subcategory', async ({ page }) => {
  await gotoAnalisi(page, '?focusType=fixed&focusCat=e2e-cat-casa&focusSub=e2e-sub-cond');

  // Nothing left to decompose — the year rows stay plain: no toggle, no chevron.
  const condYears = perYearTable(page);
  await expect(condYears.getByRole('button')).toHaveCount(0);
  await expect(condYears.getByText('Per sottocategoria')).toHaveCount(0);
});

// ── 50/30/20 roles (settings.spendingRolesEnabled) ─────────────────────────────────────────────
//
// The fixture's categories carry roles (scripts/seedAnalisiE2E.mts: Casa a need with Elettricità
// overridden as a want, Alimentari unclassified), inert while the account's flag is off — which is
// how every other test in this file sees the page. This block turns the flag on through the
// emulator and back off, whatever happens in between.

const FIRESTORE = FIRESTORE_DOCUMENTS;

async function setSpendingRolesEnabled(enabled: boolean): Promise<void> {
  const res = await fetch(`${FIRESTORE}/assetAllocationTargets/test-user-analisi?updateMask.fieldPaths=spendingRolesEnabled`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { spendingRolesEnabled: { booleanValue: enabled } } }),
  });
  expect(res.ok).toBe(true);
}

test.describe('Flusso by 50/30/20 role', () => {
  test.beforeAll(async () => setSpendingRolesEnabled(true));
  test.afterAll(async () => setSpendingRolesEnabled(false));

  test('opens on «Per ruolo»: the roles reading and the roles Sankey, a split category once per role', async ({ page }) => {
    await gotoAnalisi(page);
    await openDettaglio(page);
    const flusso = page.getByRole('region', { name: 'Flusso', exact: true });

    // The view switch is the tile-aside AsideToggle: a named group, ONE Tab stop on the pressed option.
    const grouping = flusso.getByRole('group', { name: 'Raggruppa il flusso' });
    await expect(grouping.getByRole('button', { name: 'Per ruolo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(grouping.getByRole('button', { name: 'Per tipo' })).toHaveAttribute('aria-pressed', 'false');
    await expect(grouping.getByRole('button', { name: 'Per ruolo' })).toHaveAttribute('tabindex', '0');
    await expect(grouping.getByRole('button', { name: 'Per tipo' })).toHaveAttribute('tabindex', '-1');
    // Current year: income 2000; Condominio 300 a need, Elettricità 80 a want, Alimentari 400
    // unclassified; Risparmi is the 1220 surplus (no row classified as a saving, so no «di cui»
    // clause). Shares of the 2000 that came in, in the order the Sankey draws the roles.
    await expect(flusso).toContainText(
      /Delle entrate \(2000[\s\u00a0]*€\): necessità 15%, desideri 4%, da classificare 20%, risparmi 61%\. Il riferimento è 50\/30\/20\./
    );

    const chart = flusso.getByRole('img');
    // The roles and «Budget» in the active theme's own tokens (2027-01-01), read by the real palette reader.
    const hexOf = async (token: string) => colorToHex(await tokenColorIn(page, '#page-main', token))!;
    const wanted = await Promise.all(['--role-need', '--role-want', '--role-saving', '--role-unclassified', '--chart-7'].map(hexOf));
    await expect
      .poll(async () => (await chart.locator('rect').evaluateAll((rects) => rects.map((rect) => rect.getAttribute('fill') ?? ''))).map((fill) => colorToHex(fill) ?? fill))
      .toEqual(expect.arrayContaining(wanted));
    for (const label of ['Necessità', 'Desideri', 'Da classificare', 'Risparmi', 'Casa (Necessità)', 'Casa (Desideri)']) {
      await expect(chart.locator('text').filter({ hasText: new RegExp(`^${label.replace(/[()]/g, '\\$&')}$`) })).toHaveCount(1);
    }
    // No deficit in this period: nothing drawn as covered by the wealth.
    await expect(chart.locator('text').filter({ hasText: 'Coperto dal patrimonio' })).toHaveCount(0);
  });

  test('«Per tipo» is one tap away and gives back today\'s view', async ({ page }) => {
    await gotoAnalisi(page);
    await openDettaglio(page);
    const flusso = page.getByRole('region', { name: 'Flusso', exact: true });

    await flusso.getByRole('button', { name: 'Per tipo' }).click();
    await expect(flusso.getByRole('button', { name: 'Per tipo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(flusso).not.toContainText('50/30/20');
    const chart = flusso.getByRole('img');
    await expect(chart.locator('text').filter({ hasText: /^Spese Necessarie$/ })).toHaveCount(1);
    await expect(chart.locator('text').filter({ hasText: /^Necessità$/ })).toHaveCount(0);
  });
});

// ── The calendar as the verdict's scope (2026-10-14; The Binding-Clause Rule) ───────────────────
//
// The fixture has nothing in the calendar (every row in January), so one row is planted on the 28th
// of December of this year, at noon UTC, and removed after: the scope renders under the paragraph
// at 1440, and the sentence no longer closes on it.

const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const CALENDAR_ROW_ID = 'e2e-exp-mob06-ornitorinco-desktop';

test.describe('the calendar at 1440', () => {
  test.beforeAll(async () => {
    const date = new Date(Date.UTC(CURRENT_YEAR, 11, 28, 12)).toISOString();
    const res = await fetch(`${FIRESTORE}/expenses/${CALENDAR_ROW_ID}`, {
      method: 'PATCH',
      headers: OWNER,
      body: JSON.stringify({
        fields: {
          userId: { stringValue: 'test-user-analisi' },
          type: { stringValue: 'variable' },
          categoryId: { stringValue: 'e2e-cat-alimentari' },
          categoryName: { stringValue: 'Alimentari' },
          amount: { doubleValue: -50 },
          currency: { stringValue: 'EUR' },
          notes: { stringValue: 'ornitorinco' },
          date: { timestampValue: date },
          createdAt: { timestampValue: date },
          updatedAt: { timestampValue: date },
        },
      }),
    });
    expect(res.ok).toBe(true);
  });
  test.afterAll(async () => {
    await fetch(`${FIRESTORE}/expenses/${CALENDAR_ROW_ID}`, { method: 'DELETE', headers: OWNER });
    expect((await fetch(`${FIRESTORE}/expenses/${CALENDAR_ROW_ID}`, { headers: OWNER })).status).toBe(404);
  });

  test('the calendar is a caption under the paragraph, not the sentence\'s last clause', async ({ page }) => {
    test.skip(new Date().getMonth() === 11 && new Date().getDate() >= 28, 'the planted row is no longer ahead');
    await gotoAnalisi(page);
    const verdict = page.getByRole('region', { name: 'Verdetto del periodo' });
    const scope = verdict.getByText(/Nel totale ci sono ancora 50\s?€ di spese già in calendario da qui a fine anno\./).filter({ visible: true });
    await expect(scope).toBeVisible();
    // The paragraph (the first sentence and «Casa pesa…») ends before the caption: two elements.
    const sentence = verdict.getByText(/hai speso/).filter({ visible: true });
    await expect(sentence).not.toContainText('in calendario');
    const [sentenceBottom, scopeTop] = await Promise.all([
      sentence.evaluate((el) => el.getBoundingClientRect().bottom),
      scope.evaluate((el) => el.getBoundingClientRect().top),
    ]);
    expect(scopeTop).toBeGreaterThanOrEqual(sentenceBottom - 1);
  });
});

// ── Both rings fit (every centre inside its hole, owner 2026-11-12; DESIGN → The Ring Rule) ─────
//
// The fixture has one income category, and one category is no ring: ONE second income row is planted
// in January of this year at noon UTC and removed after, so «Entrate» draws its ring. The LAST block
// of the file: no other test sees the row.

const RING_ROW_ID = 'e2e-exp-ring-fenicottero';

test.describe('the rings fit', () => {
  test.beforeAll(async () => {
    const date = new Date(Date.UTC(CURRENT_YEAR, 0, 20, 12)).toISOString();
    const res = await fetch(`${FIRESTORE}/expenses/${RING_ROW_ID}`, {
      method: 'PATCH',
      headers: OWNER,
      body: JSON.stringify({
        fields: {
          userId: { stringValue: 'test-user-analisi' },
          type: { stringValue: 'income' },
          categoryId: { stringValue: 'e2e-cat-rimborsi' },
          categoryName: { stringValue: 'Rimborsi' },
          amount: { doubleValue: 500 },
          currency: { stringValue: 'EUR' },
          notes: { stringValue: 'fenicottero' },
          date: { timestampValue: date },
          createdAt: { timestampValue: date },
          updatedAt: { timestampValue: date },
        },
      }),
    });
    expect(res.ok).toBe(true);
  });
  test.afterAll(async () => {
    await fetch(`${FIRESTORE}/expenses/${RING_ROW_ID}`, { method: 'DELETE', headers: OWNER });
    expect((await fetch(`${FIRESTORE}/expenses/${RING_ROW_ID}`, { headers: OWNER })).status).toBe(404);
  });

  test('«Dove vanno i soldi» and «Entrate» hold their totals inside their holes', async ({ page }) => {
    await gotoAnalisi(page);
    await expectRingFiguresInside(page.getByRole('region', { name: 'Dove vanno i soldi', exact: true }));
    await expectRingFiguresInside(page.getByRole('region', { name: 'Entrate', exact: true }));
  });
});
