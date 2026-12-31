/**
 * The costume's first pass at 1440 (DESIGN.md → The Costume Rule, doc/guide/temi.md § Il costume, 2026-11-22): what
 * floats out of the shell's DOM wears the costume (a portalled menu, a select, a popover carry `data-costume-scope`),
 * the controls take the costume's radii (Orbita squares its pills and chips, Egeo keeps them round), the sidebar's
 * labels and the wordmark wear the heading face, and each page draws its emblem — Egeo a temple on the Panoramica,
 * an amphora on Patrimonio, two waves on Cashflow; Orbita its planet on all three. Signed out, `/` and `/login`
 * carry no scope at all.
 *
 * The account's `colorTheme` is written for the run and put back (`e2e/themeEgeo.ts`). A pill's radius reads
 * `3.35544e+07px` (`calc(infinity * 1px)`), so a round one is asserted «> 1000».
 *
 * Seen red on 2026-11-22 with the spread dropped from `select.tsx`.
 *
 * The dialogs and the pages beyond the first three (2026-11-23): «Nuova Spesa» is a tile lifted off the page —
 * the tile's corner, its cap or marks, the default run's Float shadow, the title in the costume face, the
 * eyebrow's figures in the mono; Storico and FIRE draw their own Egeo emblem (a Hall of Fame bar, on the account
 * that has records: `theme.costume.hof.spec.ts`); the Compravendita's and the Consulente's scenes are tiles with a costume headline (the Consulente on a
 * PLANTED document, put back in `afterAll`: nothing is asked of a model); the book printed in Egeo is the
 * palette's; the drawdown's red is the token, through a mode switch and a theme change with no reload.
 *
 * A costume's drawings on demand, and the contract's shape, initial and eyebrow (2026-12-31). Seen red that day with
 * `EmblemBox` removed (the label moved), with Egeo's module imported statically (the default theme carried it) and with
 * the initial's rule dropped.
 */
import { expect, test } from '@playwright/test';
import { restoreColorTheme, settle, setAccountColorTheme, startWith, styleOf } from './themeEgeo';
import {
  COSTUMES,
  HEADING_CASE,
  MODES,
  MONO_FACE,
  TEMPLE,
  TILE_EYEBROW,
  TILE_IMAGE,
  computedOf,
  cornerOf,
  costumeFaceOf,
  desktopEmblem,
  expectEmblem,
  expectPills,
  firstFamily,
  rowOf,
  tokenColorIn,
  type Costume,
} from './themeCostume';
import { openReport, plant, rememberHeld, restoreHeld } from './consulenteReport';
import { afterIdle, atRest } from './atRest';
import { EGEO_COSTUME_SIGNATURE, holdChunks, probeChunks } from './chunkProbe';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

const AXIS_PILL = 'main [role="radiogroup"][aria-label="Periodo del grafico"]';
const AXIS_INDICATOR = `${AXIS_PILL} [role="radio"][aria-checked="true"] > span:first-child`;
const PATRIMONIO_CHIP = 'main section[aria-label="Patrimonio"] span.inline-flex.whitespace-nowrap';
const MENU = '[data-slot="dropdown-menu-content"]';
const POPOVER = '[data-radix-popper-content-wrapper] > [role="listbox"][aria-label="Available options"]';
const SELECT = '[data-slot="select-content"]';

/** Each costume's control radii, light and dark alike (the scope blocks declare them once). */
const RADII: Partial<Record<Costume, { menu: string; chip: string; frame: string }>> = {
  egeo: { menu: '3px', chip: '9px', frame: '4px' },
  orbita: { menu: '0px', chip: '0px', frame: '0px' },
};

test.afterAll(restoreColorTheme);

for (const costume of COSTUMES) {
  test.describe(`${costume}, signed in`, () => {
    test.beforeAll(async () => {
      await setAccountColorTheme(costume);
    });

    for (const mode of MODES) {
      test(`/dashboard · ${mode}: the menu, the axis, the chip, the sidebar's labels, the wordmark, the emblem`, async ({ page }) => {
        await startWith(page, costume, mode);
        await page.goto('/dashboard');
        await settle(page);

        const axis = await cornerOf(page, AXIS_PILL);
        const indicator = await cornerOf(page, AXIS_INDICATOR);
        expectPills(costume, [axis, indicator]);
        expect(await cornerOf(page, PATRIMONIO_CHIP)).toBe(rowOf(RADII, costume).chip);

        // The sidebar's «Analisi» label: the costume face, and the very colour of a tile's eyebrow.
        const label = await styleOf(page, '[data-sidebar="group-label"]', ['font-family', 'color']);
        const eyebrow = await styleOf(page, '#page-main [data-tile] .tile-eyebrow', ['color']);
        expect(firstFamily(label?.['font-family'])).toBe(await costumeFaceOf(page, TILE_EYEBROW));
        expect(label?.color).toBe(eyebrow?.color);

        const wordmark = await styleOf(page, '[data-sidebar="header"] .costume-wordmark', ['font-family', 'text-transform']);
        expect(firstFamily(wordmark?.['font-family'])).toBe(await costumeFaceOf(page));
        expect(wordmark?.['text-transform']).toBe(rowOf(HEADING_CASE, costume));

        await expectEmblem(page, costume, 'panoramica');

        await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
        const menu = page.locator(MENU);
        await expect(menu).toBeVisible();
        expect(await menu.evaluate((node) => node.hasAttribute('data-costume-scope'))).toBe(true);
        expect(await cornerOf(page, MENU)).toBe(rowOf(RADII, costume).menu);
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
      });

      test(`/dashboard/assets · ${mode}: the page's emblem`, async ({ page }) => {
        await startWith(page, costume, mode);
        await page.goto('/dashboard/assets');
        await settle(page);
        await expectEmblem(page, costume, 'patrimonio');
      });

      test(`/dashboard/cashflow?tab=tracking · ${mode}: the emblem, the category popover and a select, in scope`, async ({ page }) => {
        await startWith(page, costume, mode);
        await page.goto('/dashboard/cashflow?tab=tracking');
        await settle(page);
        await expectEmblem(page, costume, 'cashflow');

        // The category filter: `MultiSelect` → `PopoverContent`, the frame radius.
        await page.locator('#page-main').getByRole('combobox').filter({ hasText: 'Tutte le categorie' }).first().click();
        const popover = page.locator(POPOVER);
        await expect(popover).toBeVisible();
        expect(await popover.evaluate((node) => node.hasAttribute('data-costume-scope'))).toBe(true);
        expect(await cornerOf(page, POPOVER)).toBe(rowOf(RADII, costume).frame);
        await page.keyboard.press('Escape');
        await expect(popover).toBeHidden();

        // A Radix `Select`: the sort of the movements.
        await page.locator('#page-main [data-slot="select-trigger"]').first().click();
        const select = page.locator(SELECT);
        await expect(select).toBeVisible();
        expect(await select.evaluate((node) => node.hasAttribute('data-costume-scope'))).toBe(true);
        await page.keyboard.press('Escape');
        await expect(select).toBeHidden();
      });
    }
  });
}

// ─── The dialogs and the pages beyond the first three (2026-11-23) ───────────────────────────

const MODAL = '[data-slot="dialog-content"]';
/** Egeo's cap is one gradient, Orbita's console marks four: the tile's image layers, on a modal or a scene card. */
const FRAME_RADIUS: Partial<Record<Costume, string>> = { egeo: '4px', orbita: '0px' };
/** The scene headline at 1440: the costume's own size. */
const HEADLINE_SIZE: Partial<Record<Costume, string>> = { egeo: '34px', orbita: '28px' };

/** The Float shadow of the default run: a costume must leave it exactly as it is. */
let floatShadow: string | null = null;

test.describe('a modal is a tile lifted off the page', () => {
  for (const theme of ['default', ...COSTUMES] as const) {
    test(`«Nuova Spesa» · ${theme} · light: the corner, the cap or marks, the Float shadow, the title's face, the eyebrow's figures`, async ({ page }) => {
      await setAccountColorTheme(theme);
      await startWith(page, theme, 'light');
      await page.goto('/dashboard/cashflow?tab=tracking');
      await settle(page);
      await page.getByRole('button', { name: 'Nuova Spesa', exact: true }).click();
      const dialog = page.locator(MODAL);
      await expect(dialog).toBeVisible();
      await atRest(page);

      // One frame per open modal, and never a tile: `data-tile` would trade the Float for the tile's shadow.
      expect(await page.locator('[data-costume-frame]').count()).toBe(1);
      expect(await dialog.evaluate((node) => node.hasAttribute('data-tile'))).toBe(false);

      const surface = await styleOf(page, MODAL, ['border-top-left-radius', 'background-image', 'box-shadow']);
      const title = await styleOf(page, `${MODAL} [data-slot="dialog-title"]`, ['font-family', 'text-transform', 'font-size']);
      // The type picker's eyebrow: «Nuova voce · Passo 1 di 2».
      const figures = page.locator(`${MODAL} p.tile-eyebrow .costume-figure`);
      await expect(figures).toHaveText(['1', '2']);
      const figure = await styleOf(page, `${MODAL} p.tile-eyebrow .costume-figure`, ['font-family']);

      expect(surface?.['box-shadow']).toContain('24px');
      expect(title?.['font-size']).toBe('20px');
      if (theme === 'default') {
        floatShadow = surface?.['box-shadow'] ?? null;
        expect(surface?.['border-top-left-radius']).toBe('16px');
        expect(surface?.['background-image']).toBe('none');
        expect(title?.['font-family']).toMatch(/^"?Geist(?! Mono)/);
      } else {
        expect(surface?.['border-top-left-radius']).toBe(rowOf(FRAME_RADIUS, theme));
        expect(surface?.['background-image']).toMatch(rowOf(TILE_IMAGE, theme));
        if (floatShadow !== null) expect(surface?.['box-shadow']).toBe(floatShadow);
        expect(firstFamily(title?.['font-family'])).toBe(await costumeFaceOf(page));
        expect(title?.['text-transform']).toBe(rowOf(HEADING_CASE, theme));
        expect(figure?.['font-family']).toMatch(MONO_FACE);
      }

      await dialog.getByRole('button', { name: 'Annulla' }).first().click();
      await expect(dialog).toBeHidden();
    });
  }
});

for (const costume of COSTUMES) {
  test.describe(`${costume}: the pages beyond the first three`, () => {
    test.beforeAll(async () => {
      await setAccountColorTheme(costume);
    });

    test('Storico and FIRE draw their own emblem', async ({ page }) => {
      await startWith(page, costume, 'light');
      for (const [path, route] of [['/dashboard/history', 'storico'], ['/dashboard/fire-simulations', 'fire']] as const) {
        await page.goto(path);
        await settle(page);
        await expectEmblem(page, costume, route);
      }
    });

    test('Compravendita: the first screen is a tile, its headline the costume face, the eyebrow’s figures the mono', async ({ page }) => {
      await startWith(page, costume, 'light');
      await page.goto('/dashboard/assets/compravendita', { waitUntil: 'load' });
      const scene = page.getByRole('region', { name: /^Passo 1 di \d+: / });
      await expect(scene).toBeVisible({ timeout: 60_000 });
      await atRest(page);

      const card = await scene.evaluate((node) => {
        const style = getComputedStyle(node);
        const headline = node.querySelector('h2 + p');
        const figures = [...node.querySelectorAll('h2 .costume-figure')];
        return {
          tile: node.hasAttribute('data-tile'),
          radius: style.borderTopLeftRadius,
          image: style.backgroundImage,
          headlineFace: headline ? getComputedStyle(headline).fontFamily : null,
          headlineSize: headline ? getComputedStyle(headline).fontSize : null,
          figures: figures.map((figure) => getComputedStyle(figure).fontFamily),
        };
      });
      expect(card.tile).toBe(true);
      expect(card.radius).toBe(rowOf(FRAME_RADIUS, costume));
      expect(card.image).toMatch(rowOf(TILE_IMAGE, costume));
      expect(firstFamily(card.headlineFace)).toBe(await costumeFaceOf(page));
      expect(card.headlineSize).toBe(rowOf(HEADLINE_SIZE, costume));
      expect(card.figures).toHaveLength(2);
      for (const face of card.figures) expect(face).toMatch(MONO_FACE);
      await expectEmblem(page, costume, 'patrimonio');
    });
  });
}

test.describe('the Consulente on a planted document', () => {
  test.beforeAll(async () => {
    await rememberHeld();
    await plant('ready');
  });
  test.afterAll(restoreHeld);

  for (const costume of COSTUMES) {
    test(`${costume}: the path's scene is a tile, its headline the costume face, the scenarios' box a frame`, async ({ page }) => {
      await setAccountColorTheme(costume);
      await startWith(page, costume, 'light');
      // Over a finished report the screens open with `?rivedi=1`: nothing is asked of a model.
      await page.goto('/dashboard/allocation/consulente?rivedi=1', { waitUntil: 'load' });
      const scene = page.getByRole('region', { name: /^Passo 1 di 8: / });
      await expect(scene).toBeVisible({ timeout: 60_000 });
      await atRest(page);
      await expectEmblem(page, costume, 'allocazione');

      const card = await scene.evaluate((node) => {
        const style = getComputedStyle(node);
        const headline = node.querySelector('p.costume-heading');
        return {
          tile: node.hasAttribute('data-tile'),
          radius: style.borderTopLeftRadius,
          image: style.backgroundImage,
          headlineFace: headline ? getComputedStyle(headline).fontFamily : null,
          headlineSize: headline ? getComputedStyle(headline).fontSize : null,
          figures: [...node.querySelectorAll('h2 .costume-figure')].map((figure) => `${figure.textContent}:${getComputedStyle(figure).fontFamily}`),
        };
      });
      expect(card.tile).toBe(true);
      expect(card.radius).toBe(rowOf(FRAME_RADIUS, costume));
      expect(card.image).toMatch(rowOf(TILE_IMAGE, costume));
      expect(firstFamily(card.headlineFace)).toBe(await costumeFaceOf(page));
      expect(card.headlineSize).toBe(rowOf(HEADLINE_SIZE, costume));
      expect(card.figures.map((figure) => figure.split(':')[0])).toEqual(['1', '8']);
      for (const figure of card.figures) expect(figure.split(':')[1]).toMatch(MONO_FACE);

      // Step 2, the tolerance: the loss scenarios sit in a box inside the tile — a frame.
      await page.locator('#consulente-age').fill('35');
      await page.locator('#consulente-horizon').fill('20');
      await page.getByRole('button', { name: 'Avanti' }).click();
      const scenarios = page.getByRole('list', { name: 'Scenari di perdita sulla tua base' });
      await expect(scenarios).toBeVisible();
      expect(await scenarios.evaluate((node) => getComputedStyle(node).borderTopLeftRadius)).toBe(rowOf(FRAME_RADIUS, costume));
    });
  }

  test('egeo: the book on paper is the palette’s — Geist headings, no band, no emblem', async ({ page }) => {
    await setAccountColorTheme('egeo');
    await startWith(page, 'egeo', 'light');
    await openReport(page);
    await atRest(page);
    // On screen the costume is on: the band has its height and the header draws the meander.
    expect(await computedOf(page, '.costume-header-band', 'height')).toBe('7px');
    await expectEmblem(page, 'egeo', 'allocazione');

    // The art is in (`expectEmblem` waited for it): on paper it is the svg that hides, not its empty box.
    await page.emulateMedia({ media: 'print' });
    const heading = await computedOf(page, '[data-book-print] h2', 'font-family');
    expect(heading).toMatch(/^"?Geist(?! Mono)/);
    expect(await computedOf(page, '.costume-header-band', 'height')).toBe('0px');
    expect(await computedOf(page, '#page-main svg[aria-hidden="true"][width="22"]', 'display')).toBe('none');
    await page.emulateMedia({ media: 'screen' });
  });
});

test.describe('a costume’s drawings are fetched on demand', () => {
  const LABEL = '#page-main p.costume-header-label';
  const leftOf = (page: import('@playwright/test').Page, selector: string) => page.locator(selector).first().evaluate((node) => node.getBoundingClientRect().left);

  test('egeo: the label waits beside an empty box, and does not move when the temple arrives', async ({ page }) => {
    await setAccountColorTheme('egeo');
    await startWith(page, 'egeo', 'light');
    const chunk = await holdChunks(page, EGEO_COSTUME_SIGNATURE);
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await settle(page);

    await expect.poll(chunk.held, 'the temple’s chunk was asked for').toBe(1);
    const box = await page.locator(LABEL).evaluate((label) => {
      const node = label.previousElementSibling;
      return node ? [node.tagName, node.childNodes.length, node.getBoundingClientRect().width, node.getBoundingClientRect().height] : null;
    });
    expect(box, 'an empty box holds the place').toEqual(['SPAN', 0, 22, 22]);
    const before = await leftOf(page, LABEL);

    chunk.release();
    expect((await desktopEmblem(page)).paths).toEqual([TEMPLE]);
    expect(await leftOf(page, LABEL)).toBe(before);
  });

  test('default: nobody downloads a costume’s drawings', async ({ page }) => {
    await setAccountColorTheme('default');
    await startWith(page, 'default', 'light');
    const costume = probeChunks(page, EGEO_COSTUME_SIGNATURE);
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await settle(page);
    await afterIdle(page);
    await expect.poll(costume.pending).toBe(0);
    expect(await costume.matching()).toEqual([]);
  });
});

test.describe('the contract paints what a costume declares', () => {
  // Egeo and Orbita keep every one of these at «off»: a costume to come turns them on in its scope block, as here.
  const DECLARED = `[data-theme="egeo"] [data-costume-scope] {
    --costume-tile-radius: 18px 6px 18px 6px !important; --costume-tile-border-width: 3px !important;
    --costume-tile-border-color: rgb(1, 2, 3) !important; --costume-heading-style: italic !important;
    --costume-heading-shadow: rgb(4, 5, 6) 0px 0px 8px !important; --costume-heading-initial-float: left !important;
    --costume-heading-initial-size: 2em !important; --costume-heading-initial-leading: 0.8 !important;
    --costume-heading-initial-padding: 5px 8px 0 0 !important; --costume-heading-initial-color: rgb(7, 8, 9) !important;
    --costume-eyebrow-font: Georgia, serif !important; --costume-eyebrow-size: 18px !important;
    --costume-eyebrow-tracking: 2px !important; --costume-eyebrow-case: lowercase !important;
    --costume-eyebrow-style: italic !important; --costume-eyebrow-shadow: rgb(4, 5, 6) 0px 0px 6px !important;
    --costume-header-label-size: 14px !important; --costume-shell-eyebrow-size: 12px !important;
    --costume-wordmark-size: 16px !important; --costume-control-button-radius: 14px 14px 2px 2px !important;
  }`;

  test('a tile’s shape and border, a headline’s style and initial, an eyebrow’s own face, the buttons’ shape', async ({ page }) => {
    await setAccountColorTheme('egeo');
    await startWith(page, 'egeo', 'light');
    await page.goto('/dashboard/cashflow?tab=tracking');
    await settle(page);
    const initial = () => page.locator('#page-main h2.costume-heading').first().evaluate((node) => {
      const letter = getComputedStyle(node, '::first-letter');
      return { float: letter.float, size: letter.fontSize, padding: letter.padding, color: letter.color };
    });
    expect((await initial()).float, 'no initial in Egeo').toBe('none');
    // Egeo's own float is `none` too: only the headline's display tells the rule off from the rule on.
    expect(await computedOf(page, '#page-main h2.costume-heading', 'display'), 'the initial’s rule is off').not.toBe('flow-root');

    await page.addStyleTag({ content: DECLARED });
    await atRest(page);
    expect(await styleOf(page, '#page-main [data-tile]', ['border-radius', 'border-top-width', 'border-top-color'])).toEqual({
      'border-radius': '18px 6px',
      'border-top-width': '3px',
      'border-top-color': 'rgb(1, 2, 3)',
    });
    expect(await styleOf(page, '#page-main h2.costume-heading', ['font-style', 'text-shadow', 'font-size'])).toEqual({
      'font-style': 'italic',
      'text-shadow': 'rgb(4, 5, 6) 0px 0px 8px',
      'font-size': '34px',
    });
    expect(await computedOf(page, '#page-main h2.costume-heading', 'display'), 'the headline holds its float').toBe('flow-root');
    expect(await initial()).toEqual({ float: 'left', size: '68px', padding: '5px 8px 0px 0px', color: 'rgb(7, 8, 9)' });
    expect(await styleOf(page, TILE_EYEBROW, ['font-family', 'font-size', 'letter-spacing', 'text-transform', 'font-style', 'text-shadow'])).toEqual({
      'font-family': 'Georgia, serif',
      'font-size': '18px',
      'letter-spacing': '2px',
      'text-transform': 'lowercase',
      'font-style': 'italic',
      'text-shadow': 'rgb(4, 5, 6) 0px 0px 6px',
    });
    expect(await computedOf(page, '#page-main p.costume-header-label', 'font-size')).toBe('14px');
    expect(await computedOf(page, '[data-sidebar="group-label"]', 'font-size')).toBe('12px');
    expect(await styleOf(page, '[data-sidebar="header"] .costume-wordmark', ['font-size', 'font-style'])).toEqual({ 'font-size': '16px', 'font-style': 'italic' });
    // A button, a sidebar row and the active row's pill: one shape.
    for (const selector of ['#page-main [data-slot="button"][data-variant="default"]', '[data-sidebar="menu-button"]', '[data-sidebar="menu-item"] > div']) {
      expect(await computedOf(page, selector, 'border-radius'), selector).toBe('14px 14px 2px 2px');
    }

    // A dialog takes the tile's shape and its colour on a border of its own, and its title the headline's style.
    await page.getByRole('button', { name: 'Nuova Spesa', exact: true }).click();
    await expect(page.locator(MODAL)).toBeVisible();
    await atRest(page);
    expect(await styleOf(page, MODAL, ['border-radius', 'border-top-width', 'border-top-color'])).toEqual({ 'border-radius': '18px 6px', 'border-top-width': '1px', 'border-top-color': 'rgb(1, 2, 3)' });
    expect(await styleOf(page, `${MODAL} [data-slot="dialog-title"]`, ['font-style', 'text-shadow'])).toEqual({ 'font-style': 'italic', 'text-shadow': 'rgb(4, 5, 6) 0px 0px 8px' });
  });
});

test.describe('the drawdown’s red is the token', () => {
  const STOP = '#page-main linearGradient stop';

  test('egeo: var(--destructive) from the first frame, through a mode switch and back to the default theme, with no reload', async ({ page }) => {
    await setAccountColorTheme('egeo');
    await startWith(page, 'egeo', 'light');
    await page.goto('/dashboard/performance');
    await settle(page);
    await page.getByRole('button', { name: /^Dettaglio/ }).click();
    const stop = page.locator(STOP).first();
    await expect(stop).toHaveAttribute('stop-color', 'var(--destructive)', { timeout: 30_000 });

    const red = () => tokenColorIn(page, '#page-main', '--destructive');
    const painted = () => computedOf(page, STOP, 'stop-color');
    const light = await red();
    expect(await painted()).toBe(light);

    // Dark from the account menu, in place.
    await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
    await page.locator('[data-slot="dropdown-menu-content"]').getByTitle('Scuro').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.keyboard.press('Escape');
    await atRest(page);
    const dark = await red();
    expect(dark).not.toBe(light);
    expect(await painted()).toBe(dark);

    // Egeo → Default from Impostazioni › Aspetto, then back by the sidebar: client navigations only.
    await page.locator('[data-sidebar="footer"] [aria-haspopup="menu"]').click();
    await page.locator('[data-slot="dropdown-menu-content"]').getByRole('menuitem', { name: 'Impostazioni' }).click();
    await page.waitForURL(/\/dashboard\/settings/);
    await page.getByRole('tab', { name: 'Aspetto' }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /^Colore \d+ di \d+: Default$/ }).click();
    // The default theme is the absence of the attribute.
    await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-theme'))).toBe(false);
    await page.locator('[data-sidebar="sidebar"]').getByRole('link', { name: 'Rendimenti' }).click();
    await page.waitForURL(/\/dashboard\/performance/);
    await settle(page);
    await page.getByRole('button', { name: /^Dettaglio/ }).click();
    await expect(page.locator(STOP).first()).toHaveAttribute('stop-color', 'var(--destructive)', { timeout: 30_000 });
    expect(await painted()).toBe(await red());
  });
});

test.describe('signed out: no scope on / and /login', () => {
  // Signed in, `/` and `/login` redirect to `/dashboard`.
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const costume of COSTUMES) {
    for (const path of ['/', '/login']) {
      test(`${path} · ${costume}: no [data-costume-scope]`, async ({ page }) => {
        await startWith(page, costume, 'light');
        await page.goto(path);
        await expect(page.locator('h1, h2, h3').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
        expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(costume);
        expect(await page.locator('[data-costume-scope]').count()).toBe(0);
      });
    }
  }
});
