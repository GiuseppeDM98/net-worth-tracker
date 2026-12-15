# ESP-19 — Obiettivi gets its «Il perché»; Previdenza with two contributors keeps one sentence

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-16 (`composeClosedVerdict`, the
> registry). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 5; decisions 18, 25, 61, 133.

## 1. The problem today (evidence on the code)

- **Obiettivi's verdict is one sentence with a clause per goal, whole on a phone.** `lib/utils/goalsNarrative.ts ›
  buildGoalsVerdict` (168–214) joins up to five groups with «; » (206–209): «3 obiettivi in corso e 1 raggiunto:
  Casa richiede 270 € al mese in più per arrivare a giugno 2029; Auto è in rotta per marzo 2028 e Studi figli per
  settembre 2034; Fondo emergenza è raggiunto.» The tab mounts no «Il perché»:
  `components/fire-simulations/GoalBasedInvestingTab.tsx` calls `useMobileSections` without `restId` (213) and
  `PageVerdict` without `restCollapse` (339); `doc/guide/fire-obiettivi.md` (51): no strip and no cut, the verdict whole on every width.
- **Previdenza with two or more contributors prints every contributor's sentence.**
  `lib/utils/pensionNarrative.ts › buildPensionVerdict` (182–202): one `blockSentence` (130–153) per block, about
  140 characters each, and no cut unless `hasPensionStrip` — one measured contributor
  (`lib/utils/pensionSummary.ts`, 471–473), whose comment (464–470) gives the reason: «with two contributors the
  sentence of the one who lost ground must not end behind a tap». Pinned by
  `__tests__/pensionNarrative.test.ts`, «keeps the whole sentence with two contributors» (463–469).
- **`buildPensionLoadErrorVerdict`** (`pensionNarrative.ts`, 566) is the verdict of a failed read: two sentences
  without a figure.

## 2. Goal and acceptance criteria

Obiettivi keeps its count and its first group under the title and puts the other groups behind «Il perché · gli
altri obiettivi». Previdenza with two or more contributors keeps ONE contributor's sentence — the fund that lost
ground first — and names who is behind the tap. At 1440 Obiettivi changes punctuation only; Previdenza changes
the order of the contributors' sentences only when a fund that lost ground was not the first.

1. `buildGoalsVerdict`: the lead is the opening and the first group, closed by a full stop; every other group is
   a sentence of its own; with one group there is no cut. A first group of several goals that passes 160
   characters keeps the count and its FIRST goal in view and sends the group's other goals behind «Il perché»
   (decision 133). Proof: U1.
2. The Obiettivi tab mounts «Il perché» with the id `obv-perche`; with goals in more than one group the phone
   shows the first sentence and the closed button. Proof: X1.
3. `buildPensionVerdict` with two or more blocks: the blocks whose measured return is negative come first, in
   their own order, then the others in theirs; the lead is the first block's sentence; `restLabel` names the one
   fund behind the tap, or «gli altri fondi». One block is unchanged. Proof: U2.
4. Previdenza passes the composed model to `PageVerdict`. Proof: U2 (the contract), X2.
5. `buildGoalsVerdict` and `buildPensionVerdict` are `CONTRACT_CHECKED`; `buildPensionLoadErrorVerdict` is
   `CONTRACT_EXEMPT`; `PENDING_CEILING` is lowered by three. Proof: U3.
6. `mobile:census` + `mobile:budget` close green; the `verdictHeight` of Previdenza and Obiettivi does not grow.
   Proof: phase A.

## 3. Decisions

**The owner's** (index § 3): 18 (Obiettivi and Previdenza with two or more contributors: ONE sentence with a
figure, cut on a full stop; Obiettivi receives «Il perché», `obv-perche`) · 25 · 61 (Previdenza: the fund that
lost ground comes first, at 1440 too) · 133 (Obiettivi, a first group past 160 characters: the count and the
FIRST goal of the group in view, the rest behind «Il perché»).

**Adopted, reversible** (declared in the index § 4):
- (a) Obiettivi's first sentence is the opening and the FIRST group in the builder's order — the late goals when
  there are any, then the ones in time, the undated, the open, the reached. The groups keep their order.
- (b) At 1440 Obiettivi's «; » between groups becomes «. » (the principle of decision 24, applied where decision
  18 asks for a cut on a full stop); a goal's name opens its sentence as typed.
- (c) Obiettivi's `restLabel`: «gli altri obiettivi»; «l'altro obiettivo» when one goal alone is behind the tap.
- (g) Decision 133 cuts on a full stop inside the group, so in that case alone the words change at 1440 too: the
  group's second goal opens a sentence of its own in its full form («…per arrivare a giugno 2029. Auto richiede
  70 € al mese in più…»). A first group of ONE goal that passes 160 characters stays whole (a line of
  doc/guide/fire-obiettivi.md § Per-page blind spots).
- (d) Previdenza's `restLabel`: with one fund behind the tap its own subject — «il fondo di Anna», «i fondi di
  Anna», «il fondo {fund name}» —; with more, «gli altri fondi».
- (e) With two funds that lost ground the second is behind the tap: the headline counts them («Due fondi su tre
  hanno perso terreno.») and the label names what follows.
- (f) A failed read is not bound by the contract: `buildPensionLoadErrorVerdict` is exempt.

**Overturned**: «with two contributors the sentence of the one who lost ground must not end behind a tap», read
until today as «nothing is cut» (`pensionSummary.ts`, 464–470; the test at 463–469) — kept in its intent by
decision 61 (that sentence comes first) and by decision 18 (one sentence). `doc/guide/fire-obiettivi.md` (51) «no
cut» — by decision 18.

## 4. Solution

### 4.1 Obiettivi — `lib/utils/goalsNarrative.ts`, `lib/utils/goalsSummary.ts`, `GoalBasedInvestingTab.tsx`

A group becomes its goals and the way it says any number of them, so the builder can say the first goal alone
(module level, above `buildGoalsVerdict`):

```ts
/** One group of the sentence: its goals, and how it says any number of them. */
interface GoalGroup {
  goals: GoalLine[];
  say: (goals: GoalLine[]) => Narrative;
}
```

`const groups: Narrative[] = [];` (187) becomes `const groups: GoalGroup[] = [];` and each `groups.push(x)` becomes
`groups.push({ goals, say })` with the SAME expression inside `say`, read from its argument: `{ goals: late, say:
(goals) => joinClauses(goals.map(lateClause)) }`, `{ goals: inTime, say: (goals) =>
joinClauses(goals.map(onTrackClause)) }`, `{ goals: undated, say: (goals) => (goals.some((g) => g.projectedDate) ?
joinClauses(goals.map(undatedClause)) : sharedClause(goals.map((g) => g.name), 'non ha una scadenza', 'non hanno
una scadenza')) }`, and the two `sharedClause` groups of `open` and `done` the same way.

Then, from `const sentence: Narrative = [...opening];` (205) to the return:

```ts
  // On a phone the verdict is the count and its FIRST group — the late goals when there are any
  // (owner, 2026-12-05); every other group is a sentence of its own behind «Il perché» («; »
  // became «. », at 1440 too). A goal's name opens its sentence as typed.
  const [first, ...others] = groups;
  let lead: Narrative = [...opening, ...first.say(first.goals), prose('.')];
  const behind = others.map((group) => group.say(group.goals));
  let goalsBehind = others.reduce((total, group) => total + group.goals.length, 0);
  // A first group of several goals past 160 characters: the count and its first goal stay, the
  // group's others open the rest as a sentence of their own (owner, 2026-12-06).
  if (plainLength(lead) > LEAD_MAX_CHARS && first.goals.length > 1) {
    lead = [...opening, ...first.say(first.goals.slice(0, 1)), prose('.')];
    behind.unshift(first.say(first.goals.slice(1)));
    goalsBehind += first.goals.length - 1;
  }
  const sentence: Narrative = [...lead];
  if (behind.length === 0) return { headline, tone, sentence };
  const leadLength = sentence.length;
  for (const part of behind) sentence.push(prose(' '), ...part, prose('.'));
  return { headline, tone, sentence, leadLength, restLabel: goalsBehind === 1 ? "l'altro obiettivo" : 'gli altri obiettivi' };
```

`LEAD_MAX_CHARS` and `plainLength` come from `@/lib/utils/closedVerdict`: `plainLength` (ESP-16, private there)
gains `export` — the count of decision 17 has one home.

(`overview.counts.total > 0` at that point, and every goal has one of the five verdicts, so `groups[0]` exists.)

`lib/utils/goalsSummary.ts`, under `GOALS_SECTION_IDS` (42–47):

```ts
/** The verdict's «Il perché» on the Obiettivi tab (its own id: the FIRE tabs share one page). */
export const GOALS_REST_ID = 'obv-perche';
```

The tab: `useMobileSections({ route: 'fire-simulations', tab: 'goals', sections: sectionSpecs, restId:
GOALS_REST_ID })` (213) and, in `stageContent` (339), `<PageVerdict verdict={verdict} ariaLabel="Verdetto sugli
obiettivi" restCollapse={sections.collapse(GOALS_REST_ID)} />`. The disabled state's `PageVerdict` (304) is
unchanged. The tab has no strip: `composeClosedVerdict` is not called, as on every page without a strip. The tab's header
comment (15) and the comment above `useMobileSections` (208) say the verdict is cut at its first group behind «Il
perché · gli altri obiettivi».

### 4.2 Previdenza — `lib/utils/pensionNarrative.ts`, `lib/utils/pensionSummary.ts`, `PensionOverview.tsx`

In `pensionNarrative.ts`, above `buildPensionVerdict`:

```ts
/** A block whose measured return is below zero: the fund the headline says «ha perso terreno». */
function lostGround(block: PensionMemberBlock): boolean {
  return block.returnState === 'measured' && (block.return?.twr ?? 0) < 0;
}

/** «il fondo di Anna», «i fondi di Anna», «il fondo Cometa» — a block as the object of «Il perché». */
function blockLabel(block: PensionMemberBlock): string {
  if (block.kind !== 'member') return `il fondo ${block.fundNames[0]}`;
  return block.fundIds.length > 1 ? `i fondi di ${block.name}` : `il fondo di ${block.name}`;
}
```

`buildPensionVerdict`, from `const sentence: Narrative = [];` (190) to the end:

```ts
  // The funds that lost ground first (owner, 2026-12-05): a phone keeps ONE contributor's
  // sentence under the title, and it is the one the headline is about; the others keep their order.
  const ordered = blocks.length > 1 ? [...blocks.filter(lostGround), ...blocks.filter((block) => !lostGround(block))] : blocks;
  const sentences = ordered.map((block) => blockSentence(block, taxYear, currentYear));
  const sentence: Narrative = sentences.flatMap((part, index) => (index > 0 ? [prose(' '), ...part] : part));

  // With ONE contributor measured the strip prints the three causes, and the sentence would print
  // them again: «title only» on a phone (The Binding-Clause Rule, `leadLength: 0`), the sentence
  // whole behind «Il perché», where it may repeat the cells (The Lifted-Figure Rule).
  if (hasPensionStrip(blocks)) return { headline, tone, sentence, leadLength: 0, restLabel: 'le tre cause' };
  // One contributor whose return is not a measure: one sentence, nothing to cut.
  if (ordered.length === 1) return { headline, tone, sentence };
  // Two or more: the first contributor's sentence, the others behind «Il perché», named.
  const restLabel = ordered.length === 2 ? blockLabel(ordered[1]) : 'gli altri fondi';
  return { headline, tone, sentence, leadLength: sentences[0].length, restLabel };
```

`resolveHeadline(blocks)` is untouched (it counts, it does not order). `pensionSummary.ts`, the comment of
`hasPensionStrip` (464–470): «…with two contributors the sentence of the one who lost ground comes first and
stays under the title (`buildPensionVerdict`), the others behind «Il perché»…».

`components/pension/PensionOverview.tsx`, after the `strip` (229): `const closedVerdict =
composeClosedVerdict(verdict, strip);` and the composed page's `<PageVerdict verdict={closedVerdict} …>` (320); the
no-fund `PageVerdict` (275) keeps `verdict`. With two contributors the strip is `[]` and the composer answers the
builder's model; with one measured contributor the builder's `leadLength: 0` stands. `PensionOverview.tsx`'s header
comment (17–19): with two or more, the first contributor's sentence and «Il perché», no strip.

## 5. Constraints and traps

- **The Binding-Clause Rule**: here it means nothing — neither builder marks a segment `binding`, and the cut
  hides no clause that changes a printed figure: each contributor's sentence carries its own figures whole.
- **The First-Screen Rule**: a failed read and the two empty states of Obiettivi («non sono attivi», «Nessun
  obiettivo ancora») keep their sentence whole; the tests pass the contract the recorded cases only.
- **Names are the reader's**: a goal's and a contributor's name are printed as typed.
- **The members' order**: `blocks` arrives in the household's order; `filter` keeps it inside each of the two
  groups, so with no fund in the red the sentence is byte-identical to today's.
- **The FIRE page keeps every tab's controller apart** (doc/guide/fire.md § Composizione mobile): the id
  `obv-perche` is the tab's own, as `trk-perche` and `bud-perche` are on Cashflow.
- **«Il perché» is the visit's** (ESP-15): the new `restId` is never a row of the memory.
- **The census** runs only from day 5 to the second-to-last day of the month; the chain starts detached.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | goalsNarrative | the pinned sentences with more than one group rewritten with «. » (128–135: «…per arrivare a giugno 2029. Auto è in rotta per marzo 2028 e Studi figli per settembre 2034. Fondo emergenza è raggiunto.»; 174–179); for each: the lead (plain) ends at the first group's full stop, `restLabel` «gli altri obiettivi»; the sentences of one group (141, 154, 171, 183, 188, 193) unchanged and with no `leadLength`; a goal named «casa» opens the rest as «casa è in rotta…»; one goal alone behind the tap (late + reached) → `restLabel` «l'altro obiettivo»; three late goals whose group passes 160 characters → the lead is the count and the first goal's full clause, the rest opens «<second goal> richiede …» in its full form, then the other groups, and `closedVerdictViolations(v, [])` is `[]`; the same three under 160 characters → the group whole in the lead; `closedVerdictViolations(v, [])` `[]` on the recorded cases; the two empty states are not passed | join with «; » again |
| U2 | pensionNarrative | two blocks, the second in the red: the sentence opens on the second's, the lead is its sentence alone, `restLabel` «il fondo di Mario»; two blocks, none in the red: the plain sentence equals today's, the lead is the first's, `restLabel` «il fondo di Anna»; the test «Un fondo su due ha perso terreno.» (194–216) rewritten: its pinned sentence opens on «I fondi di Anna valgono 12.000 €…» and closes on Mario's, headline and tone unchanged; three blocks, the first in the red at −0,50% and the third at −1,20% (so a sort by return would put the third first): order first, third, second, `restLabel` «gli altri fondi»; a block with two funds behind the tap → «i fondi di …»; a fund linked to no member → «il fondo {name}»; one measured block: `leadLength` 0, «le tre cause» (the test at 457–461 unchanged); one block not measured: no cut; the test at 463–469 rewritten; the contract `[]` with `selectPensionStrip`'s cells for one block and `[]` for two; the composed model the SAME object in every case | sort every block by return instead of keeping the members' order |
| U3 | closedVerdictRegistry | the two keys in `CONTRACT_CHECKED`, `buildPensionLoadErrorVerdict` in `CONTRACT_EXEMPT` («a failed read: its sentence whole»); `PENDING_CEILING` three lower than this session found it | leave `lib/utils/pensionNarrative.ts#buildPensionLoadErrorVerdict` in `CONTRACT_PENDING` too (the «exactly once» test turns red) |
| X1 | `e2e/fire.obiettivi.mobile.spec.ts` (new) | on the base account (`test-user-1`), planted in `beforeAll` with `pointAdminAtEmulator()` and the Admin SDK as X2: `goalBasedInvesting/test-user-1` with three goals (invented names and round amounts) assigned to the base seed's instruments — one whose target and deadline its quota cannot reach (late), one it reaches in time, one whose quota already exceeds its target (reached) — and `goalBasedInvestingEnabled: true` merged into `assetAllocationTargets/test-user-1`; in `afterAll` the document deleted and the flag restored to the value read in `beforeAll`: at 390 the first sentence in view, «Il perché · gli altri obiettivi» closed with `aria-controls="obv-perche-panel"`, the other groups hidden; a tap shows them; a reload finds it closed | — |
| X2 | `e2e/pension.two-contributors.mobile.spec.ts` (new) | the file exists because the data must be planted (the base fixture `scripts/seedPensionE2E.mts` has one contributor and `e2e/pension.mobile.spec.ts` plants nothing): in `beforeAll`, the way `e2e/pension.contribution-edit.spec.ts` plants its fund (`pointAdminAtEmulator()` and the Admin SDK), a second `familyMembers` entry merged into `assetAllocationTargets/test-user-1` (invented name and RAL), a `pensionFund` asset whose `pensionFundDetails.familyMemberId` points at it and one contribution; all removed in `afterAll`, `familyMembers` back to Marco alone; one test: one contributor's sentence in view, «Il perché · il fondo di …» closed, no strip. `e2e/pension.mobile.spec.ts` unchanged | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`,
`npm run build`; the census chain, then `npm run mobile:budget -- --tighten` on the reference machine, `mobile:budget` and `perf:budget`
green; the two surfaces' `verdictHeight` before and after in `doc/guide/prima-schermata-misure.md`. B.
`npx playwright test e2e/fire e2e/pension`, headless, in the app's Terminal panel. C. A throwaway Playwright
script on the emulator at 390, 768×1024, 1024×768 and 1440 (the landscape stage: the cut verdict on the left, «Il
perché» closed): Obiettivi with one group, with four, and with three late goals past 160 characters; Previdenza with two contributors
— none in the red, the second in the red — and with three; screenshots side by side; the 1440 text compared with
today's: Obiettivi differs by «; » → «. » only, Previdenza by the order only where a fund in the red was not
first. D. `npx impeccable detect` on the two pages. E. Keyboard and screen reader at 390: Obiettivi's new button
with Tab, Enter and Space; its name is «Il perché · gli altri obiettivi». F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): Obiettivi with four goals, Previdenza with two contributors in the two orders; the labels of adopted
(c) and (d) are his to change. G. Throwaway scripts, users and screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/fire-obiettivi.md` § Composizione mobile (51) — the cut, `obv-perche`, the two labels, the long first
  group (decision 133); every bullet that says «no cut» or «whole» (Lifted blocks, `binding` clauses and the
  `scope`, 768 and the landscape stage, The specs); the new spec file among the page's specs; § Per-page blind
  spots: one late goal alone past 160 characters stays whole.
- `doc/guide/fire.md` § Composizione mobile — Obiettivi among the tabs with an «Il perché».
- `doc/guide/previdenza.md` § Composizione mobile — «The cut» (226): two or more contributors, the order, the
  label; the per-page blind spot «a fund in the red comes first in the verdict, whatever the household's order»; «The
  specs» — the new file.
- `doc/guide/prima-schermata-misure.md` — the heights before and after; the fixture table from the JSON.
- `doc/guide/e2e-playwright.md` — the two new spec files in its list, with what each plants and removes.
- DESIGN.md — nothing. CLAUDE.md — «Latest» replaced. README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 19 to `implemented`.

## 10. Declared out of scope

- A strip for Obiettivi or for Previdenza with two contributors → never in this series (doc/guide/fire-obiettivi.md,
  51; doc/guide/previdenza.md, «The strip»).
- The other FIRE tabs, and every other builder → ESP-20.
- The headline of Previdenza naming the fund in the red → not planned.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-19-verdetti-obiettivi-previdenza.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/fire-obiettivi.md e doc/guide/previdenza.md (per intero), doc/guide/fire.md
  § Composizione mobile, doc/guide/prima-schermata.md, doc/guide/e2e-emulatori.md e
  doc/guide/e2e-playwright.md e, in DESIGN.md, The First-Screen Rule e The Binding-Clause Rule PRIMA
  di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: di' che giorno del mese è oggi in Italia — il censimento gira
solo dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere, dimmelo e
fermati. Due: chiedimi con AskUserQuestion se questa è la macchina di riferimento del budget
(doc/guide/prima-schermata.md): senza il mio sì non si lancia nessun `--tighten`. Controlla anche che
ESP-16 sia implementata e ritirata: la sua riga non è più nell'indice § 6, e
`lib/utils/closedVerdict.ts` esporta `composeClosedVerdict`. `PENDING_CEILING` scende di tre rispetto al valore
che trovi: questa spec non dipende dall'ordine con ESP-17 e ESP-18.

Implementa la spec così com'è scritta, nell'ordine: Obiettivi (§ 4.1; U1, X1), Previdenza (§ 4.2; U2,
X2), il registro (U3), poi il censimento e `npm run mobile:budget -- --tighten`, i due budget verdi, i documenti del § 9 e la
riga 19 di doc/esperienza/README.md § 6 a `implemented`. OGNI test nuovo del § 6 va visto rosso con
la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo. I dati di X1
e di X2 si piantano nell'emulatore con nomi e cifre inventati, mai dal mirror. Le suite E2E e la
catena build → serve → censimento si lanciano headless e staccate (WORKFLOW.md § 3), nel pannello
Terminale dell'app; `perf:serve` si ferma prima di ogni `perf:build`.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: a 1440 la frase di Obiettivi cambia in qualcosa che non sia «; » → «. », o
quella di Previdenza in qualcosa che non sia l'ordine delle frasi dei contribuenti; con nessun fondo
in perdita la frase di Previdenza non è identica a quella di oggi; una `verdictHeight` di Obiettivi o
Previdenza cresce sul censimento; una voce del budget peggiora su una metrica che non sia
figuresAboveFold o figuresOutsideVerdict; il nome di un obiettivo o di un contribuente esce con una
maiuscola che l'utente non ha scritto; un altro tab di FIRE cambia comportamento.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — two areas, the reversal of a tested rule, a new «Il perché» on a page
that had none, a new E2E file that plants its own data, and a closing on the first-screen budget; the builders'
code is written here. Estimated size: M (6 files of code, 5 tests, one census chain, 5 guides).
