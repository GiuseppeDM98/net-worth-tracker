# Allocazione › Consulente, il libro del report

> **When to open this guide** — whoever touches how a finished report is READ: `ConsulenteBook.tsx` (the book, the
> rail, «Indice», the print sheet `ConsulenteBookPrint`), `ConsulenteBookPages.tsx` (the pages' bodies),
> `useSceneTurn.ts` (the turn, shared with the Wizard), `ConsulenteInterviewTile.tsx` (`InterviewBody`), the pure
> `lib/utils/allocationAdviceBook.ts` (the page table, the heading reader, the address) and the verdict
> `buildConsulenteVerdict` (`lib/utils/allocationAdviceNarrative.ts`). Born on 2026-11-30 beside
> `doc/guide/consulente.md` (507 lines that day, past what a guide holds): the path, the run and what the report does
> on the server stay there; the operating plan and «Applica» are in `doc/guide/consulente-piano.md`. In `AGENTS.md`
> the stub with the essentials stays.

## Files

- `components/allocation/consulente/ConsulenteBook.tsx`, `ConsulenteBookPages.tsx`, `useSceneTurn.ts`,
  `ConsulenteInterviewTile.tsx`; `lib/utils/allocationAdviceBook.ts` (pure, imported only on the Consulente's route:
  by the book, and by `ConsulenteClient` for `bookPageUrl` — never by the Allocazione page).
- Suites: `allocationAdviceBook`, `allocationAdviceNarrative`, and on the `dom` project `consulenteBook`, `useSceneTurn`,
  `consulenteInterviewTile`, `consulenteRevisionTile`; browser `e2e/allocation.consulente.report.spec.ts` (the book at
  1440) and `allocation.consulente.book.mobile.spec.ts` (at 390), on the documents planted by `e2e/consulenteReport.ts`.

## The book

- **The report is read as a book** (owner, 2026-11-08: «una specie di libro, dove ogni pagina ha un senso logico da
  sola e quelle dopo continuano il racconto»): `ConsulenteBook` shows ONE page at a time on the path's scene card, the
  rail beside it (DESIGN.md → The Path-Scene Rule). The pages, in order, are `buildBookPages`
  (lib/utils/allocationAdviceBook.ts): «In una frase» (the cover: the verdict, then the text's first section;
  «La situazione» when the text is the strategy alone) · «L'allocazione proposta» · «Gli strumenti» · «Gli obiettivi» ·
  «Casa, fondi pensione e illiquidi» · «Cosa fare adesso» · «Il piano operativo» (2026-11-19, only with a usable plan
  of this report: doc/guide/consulente-piano.md) · «Rischi e revisione» · «Il colloquio» · «Chiedi una modifica» ·
  «Applica». A page exists when it has text or figures: the proposal's two with a proposal (the review
  date is required, so «Rischi e revisione» always follows a proposal), «Gli strumenti» with the instruments,
  «Gli obiettivi» with the proposal's goals, the roles' page with a change or a name not found, «Il colloquio» with a
  round, «Chiedi una modifica» with a report, «Cosa fare adesso» only with its section; the cover and «Applica» always.
- **Under a costume theme the scene cards and the book's cards are tiles** (2026-11-23; doc/guide/temi.md § Il
  costume): the wizard's, the interview's and the run's cards and every card of the book carry `data-tile`, the
  headlines `.costume-heading`, a model's page `[data-tile][data-generated]`; the boxes inside them are frames. The
  book printed from the browser is the palette's — the print reset, the emblem `print:hidden`
  (`e2e/theme.costume.spec.ts`, on a planted report).
- **The text splits by its sections onto the page of the tile it explains** (`splitReportSections`,
  `assignSections`): three heading shapes open a section — an ATX heading (`#`–`####`), a line that is only bold
  («**Gli strumenti**», «2. **…**»), and the contracts' own list shape «1. **In una frase** — testo» when the bold IS a
  page's alias —, never inside a fenced block. When an ATX heading names a page the ATX headings of its level open the
  sections and the bold shapes are text; otherwise the bold shapes do. The aliases are the contracts' titles
  (normalised: no accents, numbers, bold, colons): the review's seven, the strategy's «La situazione», «Obiettivi»,
  «Cosa cambia rispetto a oggi», «Rispetto al piano precedente», the revision's «La tua richiesta». A heading the reader
  does not know lands on the page before, under its own `##` line; the heading line is dropped only when it is the
  page's printed title. When the known headings land on fewer than two pages the book is DEGENERATE: the cover holds
  the verdict alone and ONE page «Il report» (or «La strategia») holds the whole text. The reader decides only where
  the prose is shown: no figure and no decision is taken from it. On the first real path read as a book (the mirror,
  2026-11-12) the review wrote its seven sections as `##` headings, each its page's own title, and bold-only lines inside
  them (a class in «Gli strumenti», a step in «Cosa fare adesso») stayed text on that page: ten pages, none on «Il
  report».
- **The pager** is the card's footer on every width: «Indietro» (disabled on the first page) and, below `desktop:`,
  «Indice»; the page's own buttons — «Avanti» (absent on «Applica»), on «Chiedi una modifica» «Rivedi il report» and
  «Salta le domande» with «Avanti» as an outline, on «Applica» «Applica alle impostazioni» and «Rifai il percorso»; the plan of accumulation's tick and, once applied, «Crea il piano di accumulo» live in the page's body (2026-11-20, doc/guide/consulente-piano.md § The book and «Applica»).
  Below `tablet:` a column, the page's buttons full width on top. From `desktop:` the rail's labels are buttons, ONE
  Tab stop (the arrows move along the rail); below it «Indice» opens «Vai a una pagina», a `ResponsiveModal` of 44px
  rows — the route's one modal. The WHOLE page slides along the turn, the leaving page `inert`; after a turn the
  headline takes the focus (`useSceneTurn`, shared with the Wizard: only the scene the turn renders may take it, so a
  gesture made while the previous scene is still sliding in keeps its focus, 2026-11-12) and the card's top scrolls into view when it is
  above the page's scroll box. From `desktop:` the book's grid is `items-start`: a short page's card hugs its text
  instead of stretching to the ten-row rail, where its footer floated mid-card (seen at 1440 in phase E, 2026-11-11);
  the path's grid keeps the stretch.
- **A page is an address**: `?pagina=<id>` opens it (`page.tsx` reads it on the server); every turn writes it with
  `replaceState` from the gesture (`bookPageUrl`: `pagina` set, removed on the cover; `rivedi` removed), so the history
  never grows; «Rifai il percorso» removes it. The page id lives in `ConsulenteClient`, BY ID and for one document
  (`createdAt`): a revision that rewrites the report leaves the reader on «Chiedi una modifica»; a page that no longer
  exists is the cover; a document newer than the page's opening opens on its cover whatever the address says.
- **The accent follows the author**: a page is `generated` when its body is the model's — the proposal's pages, the
  instruments, the goals, the roles, «Cosa fare adesso», «Rischi e revisione», «Il report»; the cover only when it
  carries model text (the verdict it opens with is never accented). «Il colloquio», «Chiedi una modifica» and
  «Applica» never are. «{model} · {date}» of the text's source is the cover's aside (the `report` page's in the
  degenerate book).
- **The motion**: the page shown at open cascades its blocks once per JS session (`consulenteReportEntrance.cascade`)
  and does not slide; the proposed percentages count up the first time «L'allocazione proposta» mounts in the session
  (`consulenteReportEntrance.countUp`, 620 ms), whichever page was opened; under reduced motion the turn fades and
  nothing cascades or counts.
- **A printer gets the whole book** (`ConsulenteBookPrint`): the verdict, then every page but «Chiedi una modifica»
  and «Applica», its title, aside, reading, text and figures, no accent and no button; the grid is `print:hidden`, and
  `app/globals.css` opens the shell for the printer only while `[data-book-print]` is in the page.
- **The running view is unchanged**: the verdict, «Le fasi» and «Ricomincia il percorso». A failed document is a book
  over the text it has, the negative verdict on the cover and «Rifai il percorso» alone on «Applica».
- **The verdict is `buildConsulenteVerdict`**: «La proposta è pronta.» with the `summary` and the review date;
  «Allocazione applicata.» with the date; «Il percorso non si è concluso.» with the error's sentence; and, with the
  report but without a valid block, a `warning` that says why «Applica» is not there.
- **«Il colloquio»** (`InterviewBody`, its page between «Rischi e revisione» and «Chiedi una modifica»):
  the rounds the Consulente asked before the strategy, each with its note, its questions and what the user answered
  («non risposta» for what was skipped), the aside «1 tornata» / «N tornate» (« · saltato» when skipped); nothing
  with zero rounds (2026-11-01). It recaps the user's own words, so it does NOT wear `generated` (2026-11-06).
- **The pages' figures** are the former tiles' bodies, moved (`ConsulenteBookPages.tsx`): «L'allocazione proposta»
  (today → proposal per class, `buildProposalRows` on `currentAllocationOnBase`, the held classes the proposal drops
  appended at the end at 0; the footnote the base sentence alone), «Gli strumenti» (the candidates per sub-target,
  «in portafoglio» when already held, the `caveat` in amber), «Gli obiettivi», «Casa, fondi pensione e illiquidi»
  (only the changes that change something, `planRoleChanges`; a name not found is listed and ignored), «Rischi e
  revisione» (the aside «rivedi entro il …», the reason, `proposal.risks` as rows), «Chiedi una modifica», «Applica».
  The generated card — the 1px `--ai-accent` border, the accented eyebrow — follows § The book above;
  «Le fasi» of the running view wears it.

## Per-page blind spots

- **jsdom ignores `inert`** (2026-11-11): during a turn the leaving page is still in the DOM with the same buttons, so a
  DOM test of the book waits until `[data-scene]` is the new page before it clicks (`landed(id)` in
  `__tests__/consulenteBook.test.tsx`); that the leaving page IS inert is proven in the browser, frame by frame
  (`e2e/allocation.consulente.book.mobile.spec.ts`, red without it).
- **`?pagina=` is ignored with `rivedi=1`**, and a turn removes `rivedi`.
- **Copy and the browser's find see the open page only**; the print sheet holds every page.
- **The arrows and a swipe never turn the card** (2026-11-11): a textarea and radios live on the pages; the arrows move
  along the rail only, from `desktop:`.
- **The book remembers no page across sessions**: the address is the memory (`?pagina=`), no localStorage.
- **The book changed no contract of the model** (2026-11-11): it reads the sections the strategy's and the review's
  contracts already prescribe; a heading a contract adds needs its alias in `BOOK_PAGE_TABLE`, or it lands on the page
  before.
- **A stale `?pagina=` stays in the address** when the document lost that page: the cover shows, and the next turn
  rewrites the address.
