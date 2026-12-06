# ESP-42 — Temi: the hand of the icons, and the page emblems as the navigation's icons

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39 (`CostumeParts`, `useCostumeParts`,
> the scope properties, the print reset). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decisions
> **84** and **87**, first half: every costume redraws ALL the icons with its own hand — stroke weight, caps,
> joins — at once, and its twelve navigation icons are its page emblems. The drawn sets of the interface icons
> are ESP-43's mechanism and each costume's second spec. No costume is dressed here: Egeo and Orbita declare the
> three new properties at their «off»; Egeo's navigation takes its twelve emblems, Orbita's keeps lucide until
> ESP-46 gives it twelve.

## 1. The problem today (evidence on the code)

- **An icon has one hand.** Every lucide icon is an `svg.lucide` with `stroke-width="2" stroke-linecap="round"
  stroke-linejoin="round"` as presentation attributes; 161 files import one, and `app/globals.css` has no rule
  that names `.lucide`. A costume changes the type, the tiles and the charts, and every icon stays the same pen.
- **A route's icon is a component in a constant.** `NavItem` is `{ name, href, icon }`
  (`lib/constants/navigation.ts:15-19`), eleven routes in four exports; five sites draw it: `Sidebar.tsx:78`
  (`<item.icon />`, sized by the menu button's `[&>svg]:size-4`), `TabletRail.tsx:35` (`[&_svg]:size-5`),
  `BottomNavigation.tsx:142` (`h-5 w-5`), `SecondaryMenuDrawer.tsx:199`, `221`, `239` (`size-5`). The twelfth
  page, Impostazioni, is written by hand three times: `TabletRail.tsx:79` (an inline item),
  `Sidebar.tsx:272` and `SecondaryMenuDrawer.tsx:317` (`<Settings className="size-4" />`).
- **The emblem exists beside the page's name only.** `EmblemPage` has twelve ids
  (`lib/constants/themeCostume.ts:50-62`), one per page of the navigation; nothing ties a route to its id.

## 2. Goal and acceptance criteria

1. Inside the dashboard and its dialogs a costume sets the stroke width, the caps and the joins of every lucide
   icon through three scope tokens; at their «off» nothing changes by a pixel. Proof: U1, X1.
2. An icon that sets its own stroke for a reason keeps it. Proof: U1.
3. A route's icon, wherever the shell draws it, is the costume's emblem of that page when the costume has one,
   in the box and at the size the lucide icon had; otherwise the lucide icon, in the costume's hand. Proof: U2, X2.
4. The twelve pages are tied to their emblem in one place, and Impostazioni is one constant. Proof: U3.
5. The tones a navigation glyph is drawn in are visible on the shell. Proof: U4.

## 3. Decisions

**Owner's.** 84, 87: the hand on all the icons at once; the twelve navigation icons are the page emblems; the
122 category icons stay lucide, in the costume's hand; Default keeps today's icons; no new dependency.

**Adopted, reversible.**
- The stroke width is lucide's own unit: a number on the 24-unit grid, scaling with the icon as lucide's 2 does
  (the comps' rows «La mano di …» and «Lo stesso, a 16 px»). A costume's width is never under 1.3 — the thinnest
  approved hand — so a 16px icon is never under 0.87px; a 12px chevron in that hand draws at 0.65px.
- The glyph in the navigation is the emblem with `currentColor` as its ink and its second tone as drawn
  (the comps' sidebar); it follows the link's states through `currentColor` alone.
- The glyph keeps the shell's sizes (16px in the sidebar, 20px on the rail, the pill and the drawer), not the
  comps' 18px: the 44px targets and the collapsed rail do not move.
- A costume with one emblem for every page (Orbita today) keeps lucide in the navigation: twelve equal marks
  would name nothing.
- Until the costume's module arrives the route shows its lucide icon: same box, so nothing moves.
- Impostazioni's glyph is the emblem in the two account menus too: a route has one icon.

**Overturned.** Nothing.

## 4. Solution

### 4.1 Three scope properties and one rule

`COSTUME_SCOPE_PROPERTIES` (`lib/constants/themeCostume.ts`) gains, after `--costume-tip-shadow` (the last property of the charts' dress), so the list ends on them:

```ts
  '--costume-icon-stroke',
  '--costume-icon-cap',
  '--costume-icon-join',
```

| Property | «off» | Read by |
| --- | --- | --- |
| `--costume-icon-stroke` | `2` | the stroke width of every lucide icon, on its 24-unit grid |
| `--costume-icon-cap` | `round` | its `stroke-linecap` |
| `--costume-icon-join` | `round` | its `stroke-linejoin` |

Egeo and Orbita declare the three at «off» in their light scope block; the print reset lists them. In the gated
section of `app/globals.css`:

```css
/* The hand of the icons: a presentation attribute loses to any rule, so the costume's pen reaches every lucide
   icon of the dashboard without a prop. `.icon-own-stroke` keeps an icon whose width is its meaning. */
[data-costume] [data-costume-scope] .lucide:not(.icon-own-stroke) {
  stroke-width: var(--costume-icon-stroke, 2);
  stroke-linecap: var(--costume-icon-cap, round);
  stroke-linejoin: var(--costume-icon-join, round);
}
```

`components/goals/tiles/MilestoneTile.tsx:48` — the 10px check, `strokeWidth={3}` — gains `icon-own-stroke` in
its `className`. The two icons of `components/auth/PasswordRequirements.tsx:22-24` are outside the scope and are
not touched.

### 4.2 `lib/constants/navigation.ts`

```ts
import type { EmblemPage } from '@/lib/constants/themeCostume';

export type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** The page's emblem in a costume theme: its icon in the navigation (DESIGN.md → The Costume Rule). */
  emblem: EmblemPage;
};
```

Each item gains its id — `panoramica`, `patrimonio`, `cashflow`; `analisi`, `rendimenti`, `storico`,
`hall-of-fame`; `allocazione`, `fire`, `previdenza`; `assistente` — and the file gains

```ts
// Impostazioni — the account menus and the tablet rail, never a group: one constant for its three sites.
export const settingsNavItem: NavItem = {
  name: 'Impostazioni',
  href: '/dashboard/settings',
  icon: Settings,
  emblem: 'impostazioni',
};
```

`secondaryHrefs` reads `settingsNavItem.href`.

### 4.3 `components/ui/theme-costume.tsx`

```tsx
import type { NavItem } from '@/lib/constants/navigation';

/**
 * A route's icon: the costume's emblem of that page where a costume is worn, its parts are here and it draws
 * that page; else the lucide icon. Decorative both ways — the link's name is its text or its `aria-label`.
 */
export function NavGlyph({ item, className }: { item: Pick<NavItem, 'icon' | 'emblem'>; className?: string }) {
  const parts = useCostumeParts();
  const art = parts?.emblems.pages[item.emblem];
  if (!parts || !art) return <item.icon className={className} />;
  return (
    <svg viewBox={art.viewBox} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" {...parts.emblems.hand} className={className}>
      {art.body}
    </svg>
  );
}
```

The fallback of `CostumeEmblems` is never drawn here. The sites:

| Site | Before | After |
| --- | --- | --- |
| `Sidebar.tsx:78` | `<item.icon />` | `<NavGlyph item={item} />` |
| `TabletRail.tsx:35` | `<item.icon />` | `<NavGlyph item={item} />` |
| `TabletRail.tsx:79` | the inline `{ name: 'Impostazioni', … }` | `[settingsNavItem]` |
| `BottomNavigation.tsx:142` | `<item.icon className="relative z-10 h-5 w-5" aria-hidden="true" />` | `<NavGlyph item={item} className="relative z-10 h-5 w-5" />` |
| `SecondaryMenuDrawer.tsx:199`, `221` | `<nav.icon className="size-5 shrink-0" />` | `<NavGlyph item={nav} className="size-5 shrink-0" />` |
| `SecondaryMenuDrawer.tsx:239` | `<assistantNavItem.icon className="size-5 shrink-0" />` | `<NavGlyph item={assistantNavItem} className="size-5 shrink-0" />` |
| `Sidebar.tsx:272`, `SecondaryMenuDrawer.tsx:317` | `<Settings className="size-4" />` | `<NavGlyph item={settingsNavItem} className="size-4" />` |

The sidebar's `[&>svg]:size-4` and the rail's `[&_svg]:size-5` size the emblem's `svg` as they sized lucide's.
«Altro» (`MoreHorizontal`), «+» (`Plus`), the collapse toggle and `PageTabBar`'s tab icons stay lucide.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A CSS rule beats a presentation attribute, an inline `style` beats the rule.** No lucide icon in the app sets
  `style={{ strokeWidth }}`; one that did would escape the hand silently — U1 scans for it.
- **The emblem's hand, not the icons'.** A glyph in the navigation is drawn with `parts.emblems.hand` on its own
  22-unit grid; it has no `lucide` class and the rule of § 4.1 does not reach it.
- **The emblem's second tone is a token, not `currentColor`** (`COSTUME_PAINT.accent`, `.primary`): on the
  active route's fill and on hover it does not change. U4 holds the accent at 3:1 on `--sidebar` and on
  `--sidebar-accent`, in light and in dark — and `--primary` too, for a costume whose module names
  `COSTUME_PAINT.primary` (the test reads `components/costumes/<id>.tsx` as text: a costume that never paints
  with the primary is not held to it; three of the promoted palettes keep a dark primary that reads under 3:1
  on their active row, and their modules do not name it).
- **The Toaster is outside the scope** (`app/layout.tsx:126`): a toast's icons keep lucide's hand in every theme.
- **`e2e/settings.mobile.spec.ts:73`** finds a button by `svg.lucide-rotate-ccw`: it stays green here (the icon is
  not a route's) and is the selector ESP-43 rewrites.
- **`navigation.ts` imports a type from `themeCostume.ts`**: `import type`, so the shell's graph gains nothing.
- **A 16px emblem.** The emblems are drawn for 22px beside the page's name; at 16px a stroke of 1.6 on 22 units
  is 1.16px. A costume whose emblem closes up at 16px corrects the drawing in its own spec, not the size here.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (extended) | the list ends with the three names; every costume declares them, and a declared `--costume-icon-stroke` is a number ≥ 1.3; the rule's selector is the gate + `.lucide:not(.icon-own-stroke)` and reads the three with their fallbacks; a source scan of `app/` and `components/`: no JSX element holds both a lucide import's name and `style={{ strokeWidth`; `MilestoneTile`'s check carries `icon-own-stroke` | drop `:not(.icon-own-stroke)` |
| U2 | `__tests__/navGlyph.test.tsx` (new, `dom`) | Default: an `svg` whose class holds `lucide`, with the `className` passed; Egeo after the parts resolve: an `svg` with `stroke="currentColor"`, `aria-hidden="true"`, the emblem's `viewBox`, the `className` passed, no `lucide` class; Egeo before they resolve and Orbita after: lucide's | draw `parts.emblems.fallback` when the page has no art |
| U3 | `__tests__/navigation.test.ts` (new) | the eleven items and `settingsNavItem` name the twelve `EmblemPage` ids, each once; `secondaryHrefs` holds the settings' href | give two items the same id |
| U4 | `__tests__/themeCostumeContrast.test.ts` (K8, new case) | for every costume, light and dark: the resolved `--costume-accent` ≥ 3:1 on `--sidebar` and on `--sidebar-accent`; `--primary` too when the costume's module (`components/costumes/<id>.tsx`, read as text) names `COSTUME_PAINT.primary` | set a costume's `--costume-accent` to the value of its `--sidebar-accent` |
| X1 | `e2e/theme.costume.spec.ts` (one test more) | per costume at 1440: the computed `stroke-width`, `stroke-linecap`, `stroke-linejoin` of a tile's lucide icon equal the scope's three tokens; in Default they are `2px`, `round`, `round`; the milestone's check keeps `3px` | rename the class in the CSS rule |
| X2 | `e2e/theme.egeo.spec.ts`, `theme.egeo.mobile.spec.ts` (one test more each), `e2e/theme.egeo.tablet.spec.ts` (new: the filename picks both tablet viewports) | every route link of the sidebar and the account menu's «Impostazioni» (1440), of the pill and the drawer (390), of the rail (1024×768) holds one `svg` without the `lucide` class; its box is 16px (sidebar, menu) or 20px; every link's box equals the one read in Default | pass no `className` to the emblem's `svg` |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` — no route more than 0.2 KB gz above its value on
the starting commit. `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget`: green (the
pill is on every first screen; Default draws what it drew). B. `npx playwright test e2e/theme e2e/shell
e2e/settings`, headless, in the app's Terminal panel. C. A throwaway Playwright script on the fixtures, before
(the starting commit) and after, light and dark: Orbita and Default at 1440, 1024×768 and 390 on Panoramica,
Cashflow and Impostazioni — pixel by pixel, no difference; Egeo the same pages — the only difference is the
navigation's glyphs. The sidebar collapsed to the rail, a route hovered, the active route. D. The impeccable
detector on the Panoramica in Egeo at 1440 and at 390. E. With `--costume-icon-stroke: 1.3` and
`--costume-icon-cap: butt` set on Egeo's scope block as a probe (undone by the inverse edit): every icon of the
Panoramica, a dialog, a dropdown and a drawer takes the pen; a toast does not. F. **The owner, in production
after the PR to `main`**: with Egeo, the sidebar, the pill on his phone and the drawer show the twelve emblems;
with his own theme, nothing changed. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` § Il costume — the three properties and their «off»; «The hand of the icons» (the rule,
  the unit, the 1.3 floor, `icon-own-stroke`, what stays out: the Toaster, the access pages); «The navigation's
  glyphs» (`NavItem.emblem`, `NavGlyph`, one emblem for every page = lucide); «Suites to run» gains `navGlyph`
  and `navigation`.
- `doc/guide/shell.md` § Files — `settingsNavItem`, `NavGlyph` at the five sites.
- DESIGN.md, by hand, before/after. **The Costume Rule** (363): after «an emblem beside the page's name» →
  adds «— which is also that page's icon in the navigation — and the hand of every icon (its stroke's width,
  caps and joins)».
- CLAUDE.md — «Latest» replaced; the Themes line gains «the icons in the costume's hand, the emblems in the
  navigation».
- `doc/esperienza/README.md` § 6 — the row of 42 to `implemented`.

## 10. Declared out of scope

- A drawn glyph in place of a lucide one outside the navigation: ESP-43 and each costume's icon spec.
- Egeo's and Orbita's own hands (their values come with ESP-44 and ESP-46); Orbita's twelve emblems (ESP-46).
- The icons of the emails, the PDF, the landing, the access pages and the toasts.
- Hand-written `svg` marks that are not lucide icons (the charts' own marks, `SavingsRateBadge`'s `✦`).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-42-temi-mano-delle-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume), doc/guide/shell.md per intero (la sidebar, la pillola, il
  cassetto «Altro», il binario del tablet), la Costume Rule in DESIGN.md e
  doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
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

Una cosa PRIMA di scrivere codice: controlla nell'indice § 6 che ESP-39 sia `implemented`
(`NavGlyph` legge `useCostumeParts` e gli emblemi come JSX: se non lo è, fermati e dimmelo). Poi fai
gli screenshot «prima» del § 7.C sulle fixture.

Implementa la spec così com'è scritta, nell'ordine: le tre proprietà, la regola CSS e la classe sul
segno di `MilestoneTile` (§ 4.1) con U1 e U4, `NavItem.emblem` e `settingsNavItem` (§ 4.2) con U3,
`NavGlyph` e i suoi siti (§ 4.3) con U2, poi X1 e X2; poi il budget e `mobile:census` +
`mobile:budget`, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 42 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.
Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: in Orbita o nel tema Default uno screenshot differisce di un pixel dal
«prima»; un bersaglio della navigazione cambia misura con l'emblema al posto dell'icona; un emblema
di Egeo a 16px si chiude e non si legge (me lo mostri: si corregge nella spec di Egeo, non qui); K8
è rosso su un tema già nel repo; un'icona fuori dal dashboard (un toast, la pagina di accesso)
prende la mano del costume.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Sonnet 5.5**, effort **medium** — one CSS rule, one constant and one small component at
five sites of the shell.
Estimated size: M (0 new source files but `NavGlyph` in an existing one, 7 touched, 2 new Vitest
files and 2 extended, 4 E2E tests, 4 documents).
