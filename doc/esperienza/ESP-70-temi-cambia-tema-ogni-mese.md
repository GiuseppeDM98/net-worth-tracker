# ESP-70 — Temi: «Cambia tema ogni mese»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on the twelve costume specs — ESP-44, 46, 48,
> 50, 52, 54, 56, 58, 60, 62, 64 and 66: every month of the calendar wears a costume, and five of its names
> (`vetta`, `erbario`, `vetrata`, `mastro`, `deco`) exist only after theirs — on ESP-39 (`loadCostume`), on
> ESP-23 (the preferences' service behind `import()`: `loadUserPreferences`) and on ESP-68 (`italyMonthOf`, the
> switch that saves itself in Aspetto, the season's three fields of the context). Written on 2026-12-06; every `file:line` is
> cited @ a17ae44d, and what an earlier spec creates is cited by its name. Decisions **93** (a switch per person,
> off until they turn it on) and **108** (the calendar).

## 1. The problem today (evidence on the code)

- **The theme is one stored name.** `readStoredTheme` reads `color-theme` and nothing else
  (`contexts/ColorThemeContext.tsx:65-73`); the provider's `colorTheme` is that name (`:89`), and the script in
  `<head>` puts that name on `<html>` (`lib/constants/colorTheme.ts:80-92`).
- **Every reader of the theme reads the context's `colorTheme`**: the browser bar's colour
  (`components/providers/ThemeColorSync.tsx:21`), the costume's parts (`components/ui/theme-costume.tsx:53`,
  `:60`), the charts' palette (`lib/hooks/useThemePaletteReader.ts:22`), Aspetto (`components/settings/tabs/AspettoTab.tsx:38`).
  A theme decided by the month has one place to enter: the store.
- **The person's preferences are merged field by field** (`setDoc(ref, prefs, { merge: true })`,
  `lib/services/userPreferencesService.ts:22-28`) and the owner of `userPreferences/{uid}` may write any field
  (`firestore.rules:276-280`; never the demo, refused by `ownerCanWrite` since 2026-12-07).
- **Aspetto's «Tema colori» is a grid of swatches that save themselves** (`AspettoTab.tsx:76-118`): the active
  one is the context's `colorTheme` (`:81`), a click calls `setColorTheme` (`:86`), the reading is
  `describeColorTheme(name)` (`lib/utils/settingsNarrative.ts:949-951`).

## 2. Goal and acceptance criteria

1. A switch «Cambia tema ogni mese» in Impostazioni › Aspetto, inside «Tema colori», off until the person turns
   it on. On, the app wears the theme of the Italian month — January Vetta, February Velluto, March Erbario,
   April Vetrata, May Gettone, June Egeo, July Tramonto, August Orbita, September Mastro, October Notturno,
   November Neon, December Déco — from the month's first day to its last. Proof: U1, U3, X1.
2. The month's theme is on `<html>` before the first paint, costume included. Proof: U2.
3. The person's own pick stays stored underneath: turning the switch off wears it again. Proof: U3, X1.
4. Picking a theme by hand while the switch is on wears that theme AND turns the switch off, in one write.
   Proof: U3, U4, X1.
5. The switch is the person's, on every device: `userPreferences/{uid}.monthlyTheme`. Proof: U3.
6. Light and dark are untouched: the mode stays the device's. Proof: X1.
7. With the switch off — every account today, every fixture — nothing changes: the existing suites, the census
   and the budgets pass as they are. Proof: X3.
8. No route's first load grows by more than 0.3 KB gz of JavaScript. Proof: § 7.A.

## 3. Decisions

**Owner's.** 93, 108.

**Adopted, reversible.**
- The switch is stored like the theme: `userPreferences/{uid}.monthlyTheme` (a boolean, absent = off) and the key
  `monthly-theme` (`'on'` / `'off'`, absent = off) in `localStorage`, which the `<head>` script reads. Off is the
  default on every build: no suite needs to know the month.
- The context's `colorTheme` becomes the theme WORN — the month's when the switch is on, the pick otherwise — so
  every reader follows without a change; the pick is a new field, `pickedTheme`.
- A pick by hand turns the switch off (criterion 4): a person who chooses a theme means to see it now. The words
  under the swatches say so.
- Default is in no month: every month wears a costume. It stays a theme to pick by hand.
- With the switch on, a swatch's second line reads its month («Marzo») in place of its description; Default keeps
  its description. It is the calendar's only display.
- The month is the device's instant on the Italian clock, read by the same `Intl` formatter as the seasonal
  layer's. A tab left open across the month's midnight changes theme at its next load — or at the next render of
  the root provider, which a navigation does not cause: no listener on the tab's return, a blind spot of the
  guide.
- The switch's row and the months on the swatches are held at the tablet's two viewports too (X2b): «Tema
  colori» spans two columns there.
- In August and in December the seasonal layer lies over Orbita and Déco by itself: the two switches do not know
  of each other.
- The words: «Cambia tema ogni mese»; the reading «{Tema} è il tema di {mese}: il primo del mese prossimo cambia
  da solo.», followed by «Il tuo, {Scelto}, torna quando spegni il cambio.» when the pick is another theme.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/constants/colorTheme.ts` — the calendar, the key, the rule, the script

`ITALY_MONTH` and `italyMonthOf` (the seasonal layer's, further down the same module) move above `buildColorThemeInitScript`, unchanged. After
`COSTUME_THEMES`:

```ts
// ─── The theme of the month ──────────────────────────────────────────────────

/**
 * The theme each Italian month wears for who turned «Cambia tema ogni mese» on, January first. Every entry has a
 * costume and no theme is there twice; `'default'` is in no month (doc/guide/temi.md § Il tema del mese).
 */
export const MONTHLY_THEMES = [
  'vetta',
  'elegant-luxury',
  'erbario',
  'vetrata',
  'retro-arcade',
  'egeo',
  'solar-dusk',
  'orbita',
  'mastro',
  'midnight-bloom',
  'cyberpunk',
  'deco',
] as const satisfies readonly ColorTheme[];

/** `'on'` or `'off'`; absent = off. */
export const MONTHLY_THEME_STORAGE_KEY = 'monthly-theme';

/** The theme of an Italian month, 1–12. */
export function monthlyThemeOf(month: number): ColorTheme {
  return MONTHLY_THEMES[month - 1];
}

/** The theme to wear: the month's when the person asked for it, their own pick otherwise. */
export function resolveColorTheme(picked: ColorTheme, month: number | null): ColorTheme {
  return month === null ? picked : monthlyThemeOf(month);
}
```

The script takes the calendar and resolves the same rule without a module:

```ts
export function buildColorThemeInitScript(
  attributeThemes: readonly string[],
  costumeThemes: readonly string[],
  monthlyThemes: readonly string[],
): string {
  return (
    '(function(){try{' +
    `var theme=localStorage.getItem(${JSON.stringify(COLOR_THEME_STORAGE_KEY)});` +
    `if(localStorage.getItem(${JSON.stringify(MONTHLY_THEME_STORAGE_KEY)})==='on')` +
    `theme=${JSON.stringify(monthlyThemes)}[Number(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Rome',month:'numeric'}).format(new Date()))-1];` +
    `if(theme&&${JSON.stringify(attributeThemes)}.indexOf(theme)!==-1){` +
    `document.documentElement.setAttribute(${JSON.stringify(COLOR_THEME_ATTRIBUTE)},theme);` +
    `if(${JSON.stringify(costumeThemes)}.indexOf(theme)!==-1)` +
    `document.documentElement.setAttribute(${JSON.stringify(COSTUME_ATTRIBUTE)},'')}` +
    '}catch(e){}})()'
  );
}

export const COLOR_THEME_INIT_SCRIPT = buildColorThemeInitScript(ATTRIBUTE_THEMES, COSTUME_THEMES, MONTHLY_THEMES);
```

Its doc comment gains: «With «Cambia tema ogni mese» on, the theme is the Italian month's, read from the calendar
it is given.»

### 4.2 `lib/services/userPreferencesService.ts`

`UserPreferences` gains `/** «Cambia tema ogni mese»: absent = off. */ monthlyTheme?: boolean;`.

### 4.3 `contexts/ColorThemeContext.tsx` — the theme worn, the pick, the month

The store's readers and writers become (the rest of the store, `loadCostume` included, does not change):

```ts
/** The person's own pick: what the swatches write, and what is worn while the month does not choose. */
function readPickedTheme(): ColorTheme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    // The same acceptance as the pre-hydration script: a stale or hand-edited value is the default.
    return isColorTheme(stored) ? stored : DEFAULT_COLOR_THEME;
  } catch {
    return DEFAULT_COLOR_THEME;
  }
}

/** The Italian month whose theme is worn, 1–12, or `null` while the person's pick is («Cambia tema ogni mese»
 *  off). `new Date()` is read here, in the snapshot, so a tab crosses the month's midnight at its next render. */
function readThemeMonth(): number | null {
  try {
    return localStorage.getItem(MONTHLY_THEME_STORAGE_KEY) === 'on' ? italyMonthOf(new Date()) : null;
  } catch {
    return null;
  }
}

/** The theme worn now — the same rule as the `<head>` script. */
const readWornTheme = (): ColorTheme => resolveColorTheme(readPickedTheme(), readThemeMonth());
const readServerTheme = (): ColorTheme => DEFAULT_COLOR_THEME;
const readServerThemeMonth = (): number | null => null;

/** Applies what the device holds to the document at once — before React re-renders. */
function applyStoredTheme() {
  const theme = readWornTheme();
  applyThemeAttribute(theme);
  void loadCostume(theme);
  listeners.forEach((listener) => listener());
}

/** Persists the pick. */
function writePickedTheme(theme: ColorTheme) {
  localStorage.setItem(STORAGE_KEY, theme);
  applyStoredTheme();
}

/** Persists «Cambia tema ogni mese». */
function writeMonthlySwitch(on: boolean) {
  localStorage.setItem(MONTHLY_THEME_STORAGE_KEY, on ? 'on' : 'off');
  applyStoredTheme();
}
```

(`readStoredTheme` and `writeStoredTheme` are renamed: nothing outside the module names them.)
`ColorThemeContextType` becomes

```ts
interface ColorThemeContextType {
  /** The theme WORN: the month's while «Cambia tema ogni mese» is on, the person's pick otherwise. */
  colorTheme: ColorTheme;
  /** The person's own pick, kept under the month's theme. */
  pickedTheme: ColorTheme;
  /** The Italian month whose theme is worn, or `null` while the pick is. */
  themeMonth: number | null;
  /** Picks a theme by hand — and turns «Cambia tema ogni mese» off: who picks means to see it. */
  setColorTheme: (theme: ColorTheme) => void;
  setMonthlyTheme: (on: boolean) => void;
  // The seasonal layer's three fields, unchanged.
  season: Season | null;
  seasonEnabled: boolean;
  setSeasonEnabled: (on: boolean) => void;
}
```

(defaults `'default'`, `'default'`, `null`, two no-ops; the season's as they are). In the provider:

```ts
  const colorTheme = useSyncExternalStore(subscribe, readWornTheme, readServerTheme);
  const pickedTheme = useSyncExternalStore(subscribe, readPickedTheme, readServerTheme);
  const themeMonth = useSyncExternalStore(subscribe, readThemeMonth, readServerThemeMonth);
```

Every call into `lib/services/userPreferencesService` stays behind `loadUserPreferences()`, the dynamic `import()` this file has since Firestore left the root: no static import comes back. The Firestore sync (line 103 @ a17ae44d), in the `.then((prefs) => …)` that receives the preferences, writes both keys and applies once — the theme worn is computed from the two together, so no intermediate theme is put on `<html>` or fetched:

```ts
      if (typeof prefs.monthlyTheme === 'boolean') localStorage.setItem(MONTHLY_THEME_STORAGE_KEY, prefs.monthlyTheme ? 'on' : 'off');
      if (isColorTheme(prefs.colorTheme)) localStorage.setItem(STORAGE_KEY, prefs.colorTheme);
      applyStoredTheme();
      // … the seasonal layer's line, unchanged
```

(the comment on the guard stays, its «the acceptance `readStoredTheme` already has» now naming `readPickedTheme`), and the two setters are

```ts
  function setColorTheme(theme: ColorTheme) {
    const wasMonthly = readThemeMonth() !== null;
    if (wasMonthly) localStorage.setItem(MONTHLY_THEME_STORAGE_KEY, 'off');
    writePickedTheme(theme);
    // The demo writes nothing (the gate `setColorTheme` has since 2026-12-07; the rules refuse it): its choice stays on the device.
    if (user && !isDemoUid(user.uid)) {
      // One write: the pick, and the switch it turned off.
      void loadUserPreferences().then(({ setUserPreferences }) =>
        setUserPreferences(user.uid, wasMonthly ? { colorTheme: theme, monthlyTheme: false } : { colorTheme: theme }),
      );
    }
  }

  function setMonthlyTheme(on: boolean) {
    writeMonthlySwitch(on);
    if (user && !isDemoUid(user.uid)) {
      void loadUserPreferences().then(({ setUserPreferences }) => setUserPreferences(user.uid, { monthlyTheme: on }));
    }
  }
```

The provider's value gains the three fields. `useThemeCostume`, `useCostumeParts`, `ThemeColorSync`,
`useThemePaletteReader` and `theme-costume.tsx` read `colorTheme` and do not change.

### 4.4 `lib/utils/settingsNarrative.ts`

```ts
/** Aspetto's «Tema colori» reading: the theme worn and, when the month chooses it, whose turn it is. */
export function describeColorTheme(themeName: string, monthly?: { month: number; pickedName: string }): Narrative {
  if (!monthly) return [prose(`${themeName} attivo, sincronizzato su tutti i dispositivi.`)];
  const turn = `${themeName} è il tema di ${MONTH_NAMES[monthly.month - 1].toLowerCase()}: il primo del mese prossimo cambia da solo.`;
  return [prose(monthly.pickedName === themeName ? turn : `${turn} Il tuo, ${monthly.pickedName}, torna quando spegni il cambio.`)];
}
```

(`MONTH_NAMES` is already imported, line 23.)

### 4.5 `components/settings/tabs/AspettoTab.tsx` — inside «Tema colori»

```tsx
  const { colorTheme, pickedTheme, themeMonth, setColorTheme, setMonthlyTheme, season, seasonEnabled, setSeasonEnabled } = useColorTheme();
  const isMonthly = themeMonth !== null;
```

(the season's three fields are the «Stagione» tile's, unchanged.)

The tile's reading becomes

```tsx
reading={describeColorTheme(
  COLOR_THEME_META[colorTheme].name,
  themeMonth === null ? undefined : { month: themeMonth, pickedName: COLOR_THEME_META[pickedTheme].name },
)}
```

its first child, before the grid of swatches (whose `mt-3.5` becomes `mt-1.5`), is

```tsx
          <label className="mt-3.5 flex min-h-11 items-center justify-between gap-3 text-[13px] font-medium">
            Cambia tema ogni mese
            <Switch checked={isMonthly} onCheckedChange={setMonthlyTheme} />
          </label>
```

a swatch's second line (line 106) becomes

```tsx
                  <span className="mt-1 text-[11px] text-muted-foreground">
                    {isMonthly && monthIndex !== -1 ? MONTH_NAMES[monthIndex] : description}
                  </span>
```

with `const monthIndex = (MONTHLY_THEMES as readonly ColorTheme[]).indexOf(id);` beside `isActive`, and the
tile's foot (line 115)

```tsx
            {isMonthly
              ? "Ogni mese il suo tema, dal primo all'ultimo giorno (ora italiana). Scegliere un tema a mano spegne il cambio."
              : "La scelta si salva da sola sull'account: nessun Salva necessario."}
```

Imports: `MONTHLY_THEMES` and `type ColorTheme` from `@/lib/constants/colorTheme`, `MONTH_NAMES` from
`@/lib/constants/months`, `Switch` from `@/components/ui/switch` (already imported for the «Stagione» tile). `isActive` stays
`colorTheme === id`: the swatch marked is the theme worn. The module's header comment: «the three choices save
themselves» becomes «the four choices save themselves», its parenthesis naming «the theme, the month's switch and
the seasonal layers' switch through `ColorThemeContext`, on the account».

### 4.6 The E2E helper — `e2e/monthlyTheme.ts` (new)

`wearMonthlyTheme(page, uid, instant)`: reads `userPreferences/{uid}` on the emulator, PATCHes
`monthlyTheme: true` with an `updateMask` (the pattern of `e2e/themeEgeo.ts:16-33`), calls
`page.clock.setFixedTime(instant)` and returns a function that puts back the `monthlyTheme` field as it was
(absent → removed with an empty `fields` and the mask, the pattern of `patchColorTheme`); a spec calls it in
`try`/`finally`.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **The script and the store resolve ONE rule**: the pick, replaced by `MONTHLY_THEMES[month − 1]` when the key is
  `'on'`. Both read the month through `Intl` on `Europe/Rome`; U2 runs the script on the instants U1 gives the
  function.
- **`MONTHLY_THEMES` is declared before `COLOR_THEME_INIT_SCRIPT`**, a module-level constant that reads it; and
  `italyMonthOf` moves up with it. The module still imports nothing: the root layout inlines it.
- **The snapshots are primitives** (a name, a number or `null`): `useSyncExternalStore` compares by identity.
  Never return `{ theme, month }` from one snapshot.
- **`setColorTheme` turns the switch off in storage BEFORE it writes the pick**: `writePickedTheme` applies what
  the device holds, and must find the switch already off, or the month's theme stays on `<html>`.
- **One Firestore write per gesture**: a pick while the switch is on sends `{ colorTheme, monthlyTheme: false }`
  together; two writes could land on another device in the wrong order.
- **`React Compiler` and `new Date()`**: the month is read in a store snapshot, never in a render — Aspetto takes
  `themeMonth` from the context.
- **A calendar entry without a costume is a lesser month**: U1 holds every entry's `costume` non-null and the
  calendar equal, as a set, to `COSTUME_THEMES`. A thirteenth costume theme turns it red on purpose: the owner
  decides its month.
- **The first sync on a device** (a switch turned on elsewhere) changes the theme after hydration, once: the path
  the theme's own sync already has.
- **The demo account and a shared account** follow the theme's path: the switch is the viewer's (`user.uid`), one
  `userPreferences` call per gesture for a non-demo viewer; in demo the setters write nothing (`isDemoUid`, as
  `setColorTheme` since 2026-12-07; the rules refuse the demo's write through `ownerCanWrite`), so the switch and
  the pick stay on the visitor's device and never reach the next visitor.
- **The preferences' service stays behind `import()`** (`loadUserPreferences`): a static import puts Firestore
  back in every route's first load; `__tests__/firestoreOffTheRoot.test.ts` holds it and is in § 7.A's Vitest
  run. A test awaits the write (`vi.waitFor`): the service arrives by `import()`.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/colorTheme.test.ts` (extended) | `MONTHLY_THEMES`: twelve entries, none twice, none `'default'`, every `COLOR_THEME_META[id].costume` non-null, as a set equal to `COSTUME_THEMES`; their names in order are Vetta, Velluto, Erbario, Vetrata, Gettone, Egeo, Tramonto, Orbita, Mastro, Notturno, Neon, Déco; `resolveColorTheme('egeo', null)` is `'egeo'`, `('egeo', 3)` `'erbario'`, `('default', 12)` `'deco'`; `monthlyThemeOf(italyMonthOf(d))` on `2026-02-28T22:59:00Z` is `'elegant-luxury'`, on `2026-02-28T23:00:00Z` `'erbario'`, on `2026-12-31T23:00:00Z` `'vetta'` | index the calendar by `month` |
| U2 | `__tests__/colorTheme.test.ts` (extended; `runInitScript` takes a map of keys and a fixed `Date`; the call that is there today, line 81, `buildColorThemeInitScript(['a', 'b'], ['b'])`, gains `[]` as its third argument — the parameter is required; every existing `runInitScript(name)` becomes `runInitScript({ [COLOR_THEME_STORAGE_KEY]: name })`; the case `should read its own key only`, line 64, becomes `should read its two keys only`: `getItem` called twice, with `COLOR_THEME_STORAGE_KEY` and `MONTHLY_THEME_STORAGE_KEY`, and with no other key) | the shipped script on 15 March: with `monthly-theme` `'on'` and the pick `'egeo'` it sets `data-theme="erbario"` and `data-costume`; with `'on'` and no pick the same; with `'off'`, with no key and with `'x'` it sets the pick, as today; on `2026-02-28T23:00:00Z` with `'on'` it sets `erbario`; a `getItem` that throws sets nothing; `buildColorThemeInitScript(['a', 'b'], ['b'], [])` with `'on'` sets nothing | drop the `-1` in the script |
| U3 | `__tests__/monthlyThemeStore.test.tsx` (new, `dom`) | with the clock on 15 March (`vi.setSystemTime`), the pick `'egeo'` and the key `'on'`: the provider gives `colorTheme` `'erbario'`, `pickedTheme` `'egeo'`, `themeMonth` 3, the attribute `erbario`, and Erbario's parts arrived (`vi.mock('@/components/costumes/erbario', () => ({ default: ERBARIO_PARTS }))`; a probe that reads `useCostumeParts()` inside a costume scope sees `ERBARIO_PARTS`, awaited with `vi.waitFor`); `setMonthlyTheme(false)` writes `'off'`, wears `'egeo'` and calls `setUserPreferences(uid, { monthlyTheme: false })` (every write awaited with `vi.waitFor`: the service arrives by `import()`); `setColorTheme('orbita')` while on: the key `'off'`, the pick and the attribute `orbita`, ONE call `setUserPreferences(uid, { colorTheme: 'orbita', monthlyTheme: false })`; while off: one call with `{ colorTheme: 'orbita' }` alone; a synced `monthlyTheme: true` writes `'on'` and wears the month's; a preference without the field leaves the key alone; with no key `themeMonth` is `null` on any date | remove the `localStorage.setItem(…, 'off')` from `setColorTheme` |
| U4 | `__tests__/aspettoTab.test.tsx` (extended; the file renders the real provider: the state is the two keys in `localStorage` and `vi.setSystemTime` on 15 March) | «Tema colori» holds a switch named «Cambia tema ogni mese», checked with the key `'on'` and unchecked without it; a click on the unchecked switch writes `'on'`; with `'on'` and the pick `'egeo'`: the pressed swatch is Erbario's and Egeo's is not, each calendar swatch's second line is its month («Gennaio» … «Dicembre»), Default's is its description, the foot names «a mano»; without the key: the descriptions and today's foot; a click on a swatch stores the pick in both states and, with `'on'`, writes `'off'` | read `pickedTheme` in `isActive` |
| U5 | `__tests__/settingsNarrative.test.ts` (extended) | `describeColorTheme('Egeo')` is today's sentence; `('Erbario', { month: 3, pickedName: 'Egeo' })` names «marzo» and «Il tuo, Egeo»; `('Erbario', { month: 3, pickedName: 'Erbario' })` has no second sentence | index `MONTH_NAMES` by `month` |
| X1 | `e2e/theme.monthly.spec.ts` (new) | at 1440 × 1200, an account that picked Egeo (the base account, through `setAccountColorTheme('egeo')` of `e2e/themeEgeo.ts` in `beforeAll`, put back by `restoreColorTheme()` in `afterAll`; `wearMonthlyTheme`'s restore in `finally`), the switch worn, the clock on 15 March: `html[data-theme="erbario"][data-costume]` on the Panoramica; Aspetto: the switch on, Erbario's swatch pressed, the reading names «marzo» and «Egeo»; the clock on 15 April and a reload: `vetrata`; the mode set to dark before and after: the `dark` class unchanged; the switch turned off: `egeo` at once and after a reload; turned on again, then a click on Orbita's swatch: `orbita`, the switch off, and after a reload still `orbita` with the switch off (the account holds `monthlyTheme: false`) | wear `pickedTheme` in the provider (`readPickedTheme` as the worn snapshot) |
| X2 | `e2e/theme.monthly.mobile.spec.ts` (new) | at 390 in Aspetto: the switch's row is at least 44px high, the swatches' months do not wrap or overflow, no horizontal overflow | drop `min-h-11` from the row |
| X2b | `e2e/theme.monthly.tablet.spec.ts` (new) | on both tablet viewports in Aspetto, the switch worn: the switch's row is at least 44px high, each swatch's month is on one line, no horizontal overflow | give the swatch's second line a fixed width of 40px |
| X3 | every existing suite, `npm run mobile:census`, `npm run mobile:budget` | green and unchanged: no fixture holds the switch | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` — no route more than 0.3 KB gz of JavaScript
above the starting commit (before and after in the session's notes); `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green, with no entry moved. B. `npx playwright test
e2e/theme e2e/settings e2e/shell.boot e2e/season`, headless, in the app's Terminal panel. C. **The year, in a
strip**: a throwaway Playwright script on the fixtures, the switch worn, sets the clock on the 15th of each month
and takes the Panoramica at 1440 — twelve screenshots, each beside its costume's comp
(`doc/esperienza/comp/NN-<nome>-panoramica.html`); August and December with the seasonal layer worn too; then
the three midnights 31 January → 1 February, 28 February → 1 March and 31 December → 1 January, one minute before
and one after, Italian clock. D. The impeccable detector on Impostazioni › Aspetto with the switch on and off, at
1440 and at 390. E. With JavaScript's bundle held (a route intercepted), the first paint of `/dashboard` with the
key `'on'`: the month's `data-theme` and `data-costume` are on `<html>` from the HTML alone. F. **The owner, in
production after the PR to `main`**: he turns the switch on in Aspetto and sees this month's theme on his desktop
and, after a reload, on his phone; picks a theme by hand and sees the switch go off; turns it on again if he
wants it. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. Nobody's theme changes: the switch is off for every
account until its person turns it on.

## 9. Documentation

- `doc/guide/temi.md` — line 18 names `writeStoredTheme`: it becomes `writePickedTheme` (which applies through `applyStoredTheme`); a new § «Il tema del mese»: the calendar, the key and the field, the theme worn against
  the pick (`colorTheme`, `pickedTheme`, `themeMonth`), the pick by hand that turns the switch off, the script;
  § Adding a theme gains «a costume theme takes a month, or the calendar's test is red»; § Files; «Suites to
  run» gains `monthlyThemeStore`, `e2e/theme.monthly*`; blind spots: a tab open across the month's midnight
  keeps its theme until its next load, the first sync on a device, Default in no month, in demo the switch is per
  device (nothing is written for the demo).
- `Draft Release Temp.md` — prepended: «In Impostazioni › Aspetto c'è «Cambia tema ogni mese»: acceso, l'app
  indossa ogni mese un tema diverso, da Vetta a gennaio a Déco a dicembre; scegliere un tema a mano lo spegne.»
- `doc/guide/impostazioni.md` — Aspetto: the switch inside «Tema colori», the months on the swatches.
- `doc/guide/e2e-playwright.md` — `wearMonthlyTheme`.
- DESIGN.md — by hand, before and after shown in the PR: in The Costume Rule, one sentence — «A person may let
  the month choose the costume («Cambia tema ogni mese», off until they turn it on): twelve costumes, one a
  month; the pick by hand wins and turns it off.»
- README.md — the themes' paragraph: the switch and the calendar in one line.
- CLAUDE.md — the Themes line; «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 70 to `implemented`.

## 10. Declared out of scope

- A calendar the person edits, a theme per season or per week, a random theme.
- The mode (light or dark) by the month or by the hour.
- A notice «il tema è cambiato» on the first day of the month.
- A rule of its own for the landing or the access pages: they take the palette of the theme worn, as today, and
  wear no costume (DESIGN.md → The Costume Rule).
- Turning the switch on for anyone: decision 93 leaves it off.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-70-temi-cambia-tema-ogni-mese.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume, § Adding a theme), doc/guide/temi-stagioni.md,
  doc/guide/impostazioni.md (Aspetto), doc/guide/velocita.md (§ Il budget),
  doc/guide/e2e-playwright.md e DESIGN.md → The Costume Rule; apri `contexts/ColorThemeContext.tsx`
  e `lib/constants/colorTheme.ts` come sono quel giorno (le sessioni precedenti li hanno già cambiati:
  le preferenze si caricano con `import()` dinamico, `loadCostume` passa da `createCostumeStore`, lo
  strato di stagione ha i suoi tre campi; la spec cita il loro codice per nome)
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Tre cose PRIMA di scrivere codice. Uno: controlla che la spec che precede questa nell'ordine sia
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop) e che
`COSTUME_THEMES` abbia dodici nomi, ognuno col suo modulo in `components/costumes/`: il calendario nomina
dodici temi e ognuno deve avere il suo costume. Se ne manca uno, fermati e dimmelo: non si mette un mese su
un tema senza costume. Due: misura il punto di partenza — `npm run perf:build`, `npm run perf:serve` e `npm
run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` sul commit di partenza — e tieni il
file.
Tre: controlla che i nomi dei dodici temi nel registro siano quelli della decisione 108 (Vetta,
Velluto, Erbario, Vetrata, Gettone, Egeo, Tramonto, Orbita, Mastro, Notturno, Neon, Déco): se uno è
diverso, dimmelo prima di scrivere il test U1.

Implementa la spec così com'è scritta, nell'ordine: il calendario, la chiave, la regola e lo script
(§ 4.1) con U1 e U2; il campo della preferenza (§ 4.2); lo store — il tema indossato, la scelta, il
mese (§ 4.3) con U3; la lettura (§ 4.4) con U5; Aspetto (§ 4.5) con U4; l'helper E2E (§ 4.6) con X1,
X2 e X2b; poi la corsa intera, il censimento e i budget (X3), la misura del § 7.A, l'anno in striscia e
le tre mezzanotti del § 7.C, il primo paint del § 7.E, i documenti del § 9 (DESIGN.md a mano,
prima/dopo) e la riga 70 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto
rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso
della macchina e sotto TZ=UTC.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un lettore del tema (la barra del browser, il costume, la palette dei
grafici) non segue il tema del mese senza una modifica sua; lo script di `<head>` e lo store danno
due temi diversi per lo stesso istante; il primo paint mostra il tema scelto e poi quello del mese;
una rotta cresce di più di 0,3 KB gz o nasce un chunk condiviso; una suite esistente, il censimento
o un budget si muove; una scelta a mano non spegne l'interruttore, o lo spegne con due scritture su
Firestore; un mese del calendario cade su un tema senza costume.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Con il commit in develop ricordami la PR develop → main (regola dell'indice § 8): la mia fase F è in
produzione, dopo il merge.

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — it changes what the shared theme store means (the theme
worn against the pick) under every reader, and the script that runs before the first paint.
Estimated size: M (0 new source files, 5 touched, 1 new Vitest file and 3 extended, 3 new E2E files
and a helper, 7 documents).
