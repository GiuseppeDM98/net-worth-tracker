# ESP-38 — Installing the app from Impostazioni: the tile «App» in Aspetto, and no banner by itself

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-21 (the manifest: without it no
> browser offers the install and no window is `standalone`) and comes after ESP-27 (the Aspetto tab on demand:
> the same file). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. The owner's words of 2026-12-05
> on a phone («in alto c'è l'URL con una descrizione: non si può togliere?»); **decision 75** (the invitation is
> an entry in Impostazioni › Aspetto, with the steps for an iPhone; no banner).

## 1. The problem today (evidence on the code)

- **With the manifest of ESP-21 the site can be installed, and nothing in the app says so.** The way in is the
  browser's own menu, different on every browser; on an iPhone it is three taps nobody guesses.
- **Chromium offers the install by itself** once a manifest exists: on Android a bar at the bottom of the page,
  at a moment the browser chooses. Nothing in the repo listens to `beforeinstallprompt` (`grep -rn
  "beforeinstallprompt" app components lib` is empty), so nothing holds it.
- **Aspetto has two tiles** (`components/settings/tabs/AspettoTab.tsx`): «Modalità» (47, `desktop:col-span-4`,
  «questo dispositivo») and «Tema colori» (77, `tablet:col-span-2 desktop:col-span-8`), in the panel's grid
  (`components/settings/tabs/shared.tsx:59`: one column, two from `tablet:`, twelve from `desktop:`). The tab has
  no slice of the settings draft: both choices save themselves (file header, 6–8).
- **The document's head already runs one inline script before the first paint**, the stored colour theme
  (`app/layout.tsx:112`, `COLOR_THEME_INIT_SCRIPT`).

## 2. Goal and acceptance criteria

1. Impostazioni › Aspetto has a third tile, «App», for this device: it says the app is installed when it runs
   installed, and that it is installed on this device after an install made from this very tab; shows «Installa
   l'app» where the browser has offered the install; gives the three steps on an iPhone; names the browser's menu
   elsewhere. Proof: U1, U2, X1.
2. A press on «Installa l'app» opens the browser's own install dialog, once; nothing calls it before the press.
   Proof: U2, X1.
3. No banner and no prompt appears by itself on any page. Proof: X1 (`defaultPrevented`), phase C.
4. The offer made before the tile exists is not lost: opened later, the tile shows the button. Proof: X1.
5. No route's first load grows by more than 0.2 KB gz (the estimate); `perf:budget` green — a route that sat
   within those tenths of its ceiling follows doc/guide/velocita.md § Il ratchet e il tetto alzato. Proof: phase
   A.

## 3. Decisions

**Owner's.** 75.

**Adopted, reversible.**
(a) The browser's offer is caught by one inline script in the document's head, beside the theme's: no bundle
grows, and the event — fired once per document, possibly before any chunk runs — is never lost.
(b) Five states, resolved by a pure function: `installed` · `installedHere` · `prompt` · `ios` · `manual`.
`installedHere` is the browser tab an install was just made from: its window is not `standalone`, and without
the state the tile would tell a user who has just installed to install from the menu.
(c) The tile is the second in the tab's order: on a phone it follows «Modalità»; from `tablet:` it sits beside
it; from `desktop:` under it, «Tema colori» taking the two rows on the right.
(d) The tile shows in the demo too: installing writes nothing.
(e) The button leaves at the press — an offer answers one `prompt()` —; after a refusal the tile names the
browser's menu, and the browser decides when to offer again.

**Overturned.** Nothing: the manifest's spec left the entry and its `beforeinstallprompt` handler to this one.
Decision 134's temporary exception (Chrome's own bar between the manifest and this spec) ends here.

## 4. Solution

### 4.1 `lib/utils/installPrompt.ts` (new, pure)

```ts
/** Where the inline script parks the browser's install offer, and the event it fires when that changes. */
export const INSTALL_PROMPT_GLOBAL = '__nwtInstallPrompt';
/** Set by the inline script on `appinstalled`: an install was made from this document. */
export const INSTALLED_HERE_GLOBAL = '__nwtInstalled';
export const INSTALL_PROMPT_EVENT = 'nwt:installprompt';

/**
 * In <head>: catch the browser's offer before any bundle runs and keep its own banner from showing
 * (`preventDefault`); the tile in Impostazioni › Aspetto calls the parked event's `prompt()` on a press.
 */
export const INSTALL_PROMPT_CAPTURE_SCRIPT = `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.${INSTALL_PROMPT_GLOBAL}=e;window.dispatchEvent(new Event('${INSTALL_PROMPT_EVENT}'));});window.addEventListener('appinstalled',function(){window.${INSTALL_PROMPT_GLOBAL}=null;window.${INSTALLED_HERE_GLOBAL}=true;window.dispatchEvent(new Event('${INSTALL_PROMPT_EVENT}'));});`;

export type InstallState = 'installed' | 'installedHere' | 'prompt' | 'ios' | 'manual';

/** An iPad calls itself a Mac: the touch points tell them apart. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function resolveInstallState(input: { standalone: boolean; installedHere: boolean; canPrompt: boolean; ios: boolean }): InstallState {
  if (input.standalone) return 'installed';
  if (input.installedHere) return 'installedHere';
  if (input.canPrompt) return 'prompt';
  return input.ios ? 'ios' : 'manual';
}
```

`app/layout.tsx`, in `<head>` after the theme's script (112):
`<script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_CAPTURE_SCRIPT }} />`, with one comment line: the
offer is fired once per document, possibly before hydration.

### 4.2 `lib/hooks/useInstallState.ts` (new)

```ts
'use client';

import { useSyncExternalStore } from 'react';
import {
  INSTALL_PROMPT_EVENT,
  INSTALL_PROMPT_GLOBAL,
  INSTALLED_HERE_GLOBAL,
  isIosDevice,
  resolveInstallState,
  type InstallState,
} from '@/lib/utils/installPrompt';

interface ParkedInstallPrompt {
  prompt: () => Promise<unknown>;
  userChoice: Promise<unknown>;
}
type InstallWindow = Window & { [INSTALL_PROMPT_GLOBAL]?: ParkedInstallPrompt | null; [INSTALLED_HERE_GLOBAL]?: boolean };

const STANDALONE_QUERY = '(display-mode: standalone)';

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(STANDALONE_QUERY);
  window.addEventListener(INSTALL_PROMPT_EVENT, listener);
  media.addEventListener('change', listener);
  return () => {
    window.removeEventListener(INSTALL_PROMPT_EVENT, listener);
    media.removeEventListener('change', listener);
  };
}

function readInstallState(): InstallState {
  const standalone =
    window.matchMedia(STANDALONE_QUERY).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return resolveInstallState({
    standalone,
    installedHere: (window as InstallWindow)[INSTALLED_HERE_GLOBAL] === true,
    canPrompt: Boolean((window as InstallWindow)[INSTALL_PROMPT_GLOBAL]),
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
  });
}

/** The browser's dialog, once: the offer is taken off the window at the press, so a second press finds nothing, whatever the answer. */
async function install(): Promise<void> {
  const target = window as InstallWindow;
  const parked = target[INSTALL_PROMPT_GLOBAL];
  if (!parked) return;
  target[INSTALL_PROMPT_GLOBAL] = null;
  window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
  try {
    await parked.prompt();
    await parked.userChoice;
  } catch {
    // The browser refused the dialog: its next offer brings the button back.
  }
}

/** This device's relation to the installed app; `'manual'` on the server and until hydration. */
export function useInstallState(): { state: InstallState; install: () => Promise<void> } {
  const state = useSyncExternalStore(subscribe, readInstallState, () => 'manual' as const);
  return { state, install };
}
```

### 4.3 `lib/utils/settingsNarrative.ts`, after `describeColorTheme`

```ts
/** App — whether this device runs the installed app, or what installing it gives. */
export function describeInstallState(state: InstallState): Narrative {
  if (state === 'installed') return [prose("Stai usando l'app installata su questo dispositivo.")];
  if (state === 'installedHere') return [prose("L'app è installata su questo dispositivo: aprila dalla schermata Home o dal Dock.")];
  return [prose("Installata, l'app si apre in una finestra sua, senza la barra del browser.")];
}
```

(`import type { InstallState } from '@/lib/utils/installPrompt'`.)

### 4.4 `components/settings/tabs/AspettoTab.tsx`

`const { state: installState, install } = useInstallState();` beside the other hooks. The new cell goes BETWEEN
the two existing ones:

```tsx
      {/* App — install on this device; the browser's own banner is held by the script in <head> */}
      <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-4')}>
        <Tile eyebrow="App" aside="questo dispositivo" reading={describeInstallState(installState)}>
          {installState === 'prompt' && (
            <Button type="button" className="mt-3.5 h-11 desktop:h-8" onClick={() => void install()}>
              Installa l&apos;app
            </Button>
          )}
          {installState === 'ios' && (
            <ol className="mt-3.5 list-decimal space-y-1 pl-5 text-[12px] leading-[1.5] text-muted-foreground">
              <li>Apri questa pagina in Safari.</li>
              <li>Tocca Condividi.</li>
              <li>Scegli «Aggiungi alla schermata Home».</li>
            </ol>
          )}
          {installState === 'manual' && (
            <p className="mt-3.5 text-[12px] leading-[1.5] text-muted-foreground">
              Dal menu del browser scegli «Installa app», «Aggiungi al Dock» o «Aggiungi a schermata Home».
            </p>
          )}
        </Tile>
      </div>
```

and the cell of «Tema colori» (77) becomes
`cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-8 desktop:col-start-5 desktop:row-start-1 desktop:row-span-2')`:
placed first by the grid, it leaves the column on the left to «Modalità» and «App», one above the other. `Button`
is `@/components/ui/button`. The file's header (4–8) gains «and the tile that installs the app on this device».

## 5. Constraints and traps

- **`beforeinstallprompt` exists only in Chromium**, fires once per document and only when the browser judges the
  site installable (the manifest of ESP-21, https or localhost): the tile never promises a button elsewhere.
- **`preventDefault()` in the inline script is what holds the browser's own bar** (decision 75): the script is
  never moved into a component — an offer fired before hydration would show the bar and be lost.
- **An offer answers ONE `prompt()`**: the global is cleared at the press, before `prompt()`; a second press
  finds nothing, and a `prompt()` the browser rejects is swallowed.
- **`installed` and `installedHere` show nothing under the reading.**
- **`navigator.standalone` is Safari's** (an app opened from the Home screen); `(display-mode: standalone)` is
  everyone else's. Both are read.
- **The snapshot of `useSyncExternalStore` is a string**: stable by value, no object built per read.
- **The inline script is plain ES5 and reads nothing of the user**: it runs under the Report-Only policy like
  the theme's (`next.config.ts`).
- **`matchMedia` in the `dom` project** is `__tests__/domSetup.ts`'s stub (`matches: false`): the four existing
  cases of `__tests__/aspettoTab.test.tsx` keep rendering the tab as `manual`; U2 replaces it with
  `vi.stubGlobal('matchMedia', …)` only for the standalone case, and `navigator.userAgent` with
  `vi.spyOn(navigator, 'userAgent', 'get')` for the iPhone.
- **The Tile rules** (DESIGN.md): the eyebrow, the aside and the reading are the tile's; the button is the
  page's one control height (`h-11` on touch, `h-8` from `desktop:`).
- **Invented figures only in any screenshot; the owner's screenshot of 2026-12-05 enters no file. No dependency
  added or upgraded.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/installPrompt.test.ts` (new) | `resolveInstallState`: standalone wins over everything; `installedHere` wins over a parked offer and over an iPhone; a parked offer → `prompt`, on an iPhone too; an iPhone, an iPad that calls itself a Mac with touch → `ios`; a desktop Mac, Firefox on Android → `manual`. The script names the global and the event the module exports and calls `preventDefault`; evaluated in a fake window it parks a dispatched offer and, on `appinstalled`, clears it and sets `INSTALLED_HERE_GLOBAL` | let `ios` win over `canPrompt`; drop `preventDefault` |
| U2 | `__tests__/aspettoTab.test.tsx` (extended, `dom`) | with a parked offer the button «Installa l'app» is there and a press calls its `prompt()` once, never before the press, the button leaves on the press and a second press calls nothing; a `prompt()` that rejects leaves no unhandled rejection; `appinstalled` dispatched → «L'app è installata su questo dispositivo: aprila dalla schermata Home o dal Dock.» and nothing under it; with an iPhone's user agent the three steps and no button; with `(display-mode: standalone)` matching, the installed sentence and nothing under it; the event dispatched after the mount turns the browser's line into the button | call `prompt()` on mount |
| U3 | `__tests__/settingsNarrative.test.ts` (extended) | `describeInstallState`: the installed sentence for `installed`, the installed-here sentence for `installedHere`, the same promise for the other three | return the promise for `installed` |
| X1 | `e2e/settings.spec.ts` (one test more) | on `/dashboard` a synthetic `beforeinstallprompt` (cancelable, with a counting `prompt` and a resolved `userChoice`) is dispatched: `defaultPrevented` is `true`; then Impostazioni › Aspetto by client navigation shows «Installa l'app»; a press raises the counter to 1 and the button leaves. Without the event — the test first sets `window.__nwtInstallPrompt = null` with `page.evaluate` and dispatches `nwt:installprompt`, so an offer Chromium itself may have made cannot show the button — the tab shows the browser's line and no button | remove the script from `app/layout.tsx` |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` (the estimate: no route moves more than 0.2 KB gz). B. `npx
playwright test e2e/settings e2e/shell.boot e2e/theme.costume`, headless, in the app's Terminal panel. C. A
throwaway Playwright script on the fixtures: the Aspetto tab at 390, 768, 1024 and 1440 in the five states (the
event dispatched by hand, `appinstalled` dispatched by hand, an iPhone's user agent, `display-mode: standalone`
emulated), in the default theme
dark and light and in one costume — the three tiles' places as adopted (c), no overflow, the button's height;
a page load with the event fired: no bar. D. The impeccable detector on the Aspetto tab. E. Keyboard: the
button is reached and pressed; the steps are a list a screen reader counts (three items). F. **The owner, in
production after the PR to `main`, on his phone**: Impostazioni › Aspetto → «Installa l'app»; the browser's
dialog; the icon named «Net Worth»; the app opens without the browser's bar and the tile reads «Stai usando
l'app installata su questo dispositivo.»; no bar offered itself while he browsed; back in
the browser's tab, the tile reads «L'app è installata su questo dispositivo…». An iPhone, when he has one at
hand: the three steps (until then the `ios` state stands on U2 and phase C). G. Throwaway scripts deleted;
processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. PR `develop` → `main`: an app installed from a
preview is an app of the preview's address — the owner installs from production.

## 9. Documentation

- `doc/guide/impostazioni.md` — the tile «App», its five states, why it has no slice of the draft, the grid's
  three places. `doc/guide/shell.md` § L'app installata — the inline script beside the
  theme's, why it is not a component, and that the install is offered only from Impostazioni › Aspetto (no
  banner); § Per-page blind spots: the line on Chrome's own install bar (decision 134) leaves.
- `Draft Release Temp.md` — prepended: «Impostazioni › Aspetto: la tessera «App» installa l'app su questo
  dispositivo (su iPhone, i tre passi)».
- README.md — «Installare l'app» in two lines (Impostazioni › Aspetto). SETUP.md, DESIGN.md — nothing.
- CLAUDE.md — «Latest» replaced; the Impostazioni line names the tile.
- `doc/esperienza/README.md` § 6 — the row of 38 to `implemented`.

## 10. Declared out of scope

- The manifest, the icons, the name under the icon: `app/manifest.ts`, doc/guide/shell.md § L'app installata.
- A service worker, offline use, push notifications → not planned (decision 41).
- A banner, a prompt at the sign-in, an invitation on the landing or on Panoramica → not planned (decision 75).
- `viewport-fit=cover` and a page drawn under the status bar → not planned (doc/guide/shell.md § L'app
  installata).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-38-installa-app-da-impostazioni.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/impostazioni.md e doc/guide/shell.md (per intero, § L'app installata compresa), doc/guide/temi.md (il costume vale anche per la tessera nuova), le regole della tessera
  in DESIGN.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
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

Tre cose PRIMA di scrivere codice. Uno: controlla che `app/manifest.ts` esista e che la riga 21
non sia più nell'indice § 6 (ESP-21 implementata e ritirata; senza il manifest il browser non offre
l'installazione: se manca, fermati e dimmelo). Due: la riga 27 non è più nell'indice § 6 e
`components/settings/tabs/AspettoTab.tsx` è caricata a richiesta da `LazyAspettoTab`: la tessera va
in quel file. Tre: lo screenshot che ti ho mandato il 2026-12-05 mostra cifre
mie: non entra in nessun file; ogni immagine di collaudo è sulle fixture.

Implementa la spec così com'è scritta, nell'ordine: il modulo puro con U1 (§ 4.1) e lo script nel
head, l'hook (§ 4.2), la frase con U3 (§ 4.3), la tessera e la griglia con U2 (§ 4.4), X1; poi
`perf:budget`, i documenti del § 9 e la riga 38 di doc/esperienza/README.md § 6 a `implemented`.
OGNI test del § 6 va visto rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto
TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC. Il codice del § 4 è già scritto nella spec:
copialo. I testi in italiano sono quelli dei §§ 4.3 e 4.4, parola per parola.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una barra o un banner del browser compare da solo; `prompt()` parte senza una
pressione; a 1440 le tre tessere non stanno come dice la scelta adottata (c) o a 390/768 qualcosa
esce dal bordo (me lo mostri); il peso di una pagina si muove di più di 0,2 KB gz e un tetto dovrebbe salire di più di 1 KB gz; una spec di
e2e/settings, e2e/shell.boot o e2e/theme.costume diventa rossa; la console stampa un avviso nuovo
per lo script nel head.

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

Model: **Sonnet 5.5**, effort **medium** — one pure module, one hook, one tile with five states in
one area.
Estimated size: S (2 new source files, 3 files touched, 1 new Vitest file and 2 extended, 1 E2E
test, 6 documents).
