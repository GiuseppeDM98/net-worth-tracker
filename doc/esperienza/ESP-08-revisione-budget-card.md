# ESP-08 — Yearly budget review, the card: «Conferma», «Modifica», «Ignora» on each proposal, written once

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-05 (C5, C6), ESP-06 (C7), ESP-07 (C9).
> Feeds ESP-09 (its E2E confirms a card). Extends contract C6 (two sentences in `lib/utils/budgetNarrative.ts`) and
> C9 (`AssistantProposalState.amount`, the outcome key `budget:N`). Written on 2026-12-05; every `file:line` is
> cited @ a17ae44d (the function's name is the anchor). Owner's point 6; decisions 26, 32, 34.

## 1. The problem today (evidence on the code)

- **After ESP-07 a review is text.** `components/assistant/AssistantStreamingResponse.tsx` renders a complete
  answer as `ReactMarkdown` of `message.content` (268–290); its cards exist only for fenced blocks
  (`MarkdownPre`, 106–131: goal, expense, trade, asset, question). The table ESP-07 stores on the message
  (`AssistantMessage.budgetReview`) has no reader.
- **A card's outcome key is a closed shape with no budget.** `lib/server/validation.ts › proposalPatchSchema`
  (283–298) accepts `^(expense|goal|question|trade|asset):\d+$`; `lib/utils/expenseProposal.ts › proposalKey` (131)
  takes the same five kinds.
- **An outcome cannot say which amount was written.** `types/assistant.ts › AssistantProposalState` holds
  `status`, `writtenIds`, `month`, `answer`, `at`; `lib/server/assistant/store.ts › mapProposals` (120–133) maps
  those back.
- **The only writer of the budgets is the Budget tab** (`lib/hooks/useBudgetConfig.ts`). The «Tetto del mese» is
  checked in two places, both inside the tab: `BudgetItemDialog` (180–193) refuses an amount above the headroom
  the other items leave, and `useBudgetConfig` (105–124) runs `validateBudgetAllocation` on the whole list and
  holds the autosave while it is not valid. A write from outside the tab passes through neither. ESP-05 wrote the applier
  (`lib/utils/budgetReviewApply.ts › applyBudgetReviewProposal`); nothing calls it.
- **The pattern to follow exists**: `components/assistant/GoalProposalCard.tsx` — the outcome on the message
  (`useMessageId`, `patchMessageProposal`, 131–138, 164–193), the AI surface (214), the buttons (297–337), the
  write in a module-level function because of the React Compiler (36–73).

## 2. Goal and acceptance criteria

An answer of mode `budget_review` that holds a table is drawn as the verdict, one card per proposal and the closing
lines. Each card writes ONE change to `budgets/{ownerId}` on «Conferma» — the proposed amount, or the one typed
after «Modifica» — after re-reading the document, or is set aside by «Ignora»; the outcome is stored on the
message.

1. An answer with `budgetReview` shows the verdict, a card per entry of `cards` in order and the closing lines; an
   answer of the mode without a table (1–3 January) and every other answer render as today. Proof: D1.
2. A card shows the label, the period, code's move and reason, the model's comment when present, and — when the
   change would exceed the «Tetto del mese» — the sentence that «Conferma» lifts the ceiling too. Proof: D2.
3. «Conferma» re-reads the configuration, applies the proposal with `applyBudgetReviewProposal`, saves the whole
   document with every setting it held (`reviewedYear` included), invalidates the configuration's key, records
   `budget:N` as `written` with the id and the amount. Proof: D3.
4. «Modifica» opens an amount field on the card; «Conferma» then writes the typed amount; an empty or non-positive
   amount keeps «Conferma» disabled. Proof: D4.
5. «Ignora» records `ignored` and writes nothing to the budgets. Proof: D5.
6. A proposal that no longer applies — the budget gone, its amount changed, the category budgeted meanwhile, an
   allocation already over the ceiling — shows its sentence instead of «Conferma», before the click and after it.
   Proof: D6, U1.
7. After a reload a written card reads «Budget portato a 450 € al mese» (or «Budget creato: 180 € al mese») with
   the amount that was written, an ignored one «Proposta ignorata»; neither offers buttons. Proof: D7, U2, R1.
8. The review's code stays out of the Assistente's first chunk. Proof: `npm run perf:budget`.

## 3. Decisions

**The owner's (index § 3):** 26 (one card per budget: Conferma / Modifica / Ignora) · 32 (a card «Nuovo budget»
with the same three buttons) · 34 (the ceiling moves only as a consequence, and the card says so).

**Adopted here, reversible (index § 4):**

- (a) The cards are drawn from the table stored on the message, not from fenced blocks in its text.
- (b) «Modifica» is a field on the card (`MoneyField`), not a dialog.
- (c) The written amount is stored on the outcome (`AssistantProposalState.amount`).
- (d) A card whose proposal no longer applies offers «Ignora» only; a refusal met at the click falls when a later
  read of the configuration no longer gives it (the preview decides again).
- (g) A written card that also lifted the «Tetto del mese» says only the budget after a reload: decision 34's
  sentence is said before the click, and the ceiling is read in the Budget tab.
- (h) A failed read of the configuration is a state of the card: its sentence, «Riprova», and «Conferma»
  disabled until the read succeeds.
- (i) The cards of a page write one at a time (a module-level chain): each write replaces the whole document.
- (e) The card's Italian: eyebrow «L'Assistente propone», chip «Mensile» / «Annuale» / «Nuovo budget», the five
  sentences of § 4.2.
- (f) No line «In modalità demo i budget non si salvano»: the Assistente is locked in the demo, the card is never
  drawn there; its buttons keep the demo guard of the goal card.

**Overturned:** nothing.

## 4. Solution

### 4.1 The outcome — types, key, schema, store

- `types/assistant.ts › AssistantProposalState` gains, after `month`: `// The amount a budget card wrote (it may
  be the one typed after «Modifica»); only with status 'written'.` `amount?: number;`
- `lib/utils/expenseProposal.ts › proposalKey`: the kind union gains `'budget'`.
- `lib/server/validation.ts › proposalPatchSchema`: the regex becomes
  `/^(expense|goal|question|trade|asset|budget):\d+$/`; the object gains `amount: z.number().positive().optional()`
  and a third refine `body.amount === undefined || body.status === 'written'` («amount belongs to a written
  budget»).
- `lib/server/assistant/store.ts › mapProposals`: `...(typeof state.amount === 'number' ? { amount: state.amount }
  : {})` after `month`. `setAssistantMessageProposal` already spreads the state.

### 4.2 The sentences — `lib/utils/budgetNarrative.ts` (contract C6, extended)

Under the banner `// ─── Revisione annuale ───` of ESP-05, adding ONE import, `import type { BudgetReviewApplyResult }
from '@/lib/utils/budgetReviewApply'` (`BudgetPeriod` is already imported from `@/types/budget` at line 24):

```ts
/** What a review card says instead of «Conferma» when its proposal can no longer be applied. */
export function describeBudgetReviewRefusal(result: Exclude<BudgetReviewApplyResult, { status: 'ok' }>, period: BudgetPeriod): string {
  if (result.status === 'gone') return 'Questo budget non è più nella scheda Budget: la proposta non si applica.';
  if (result.status === 'changed') return `L'importo è cambiato dopo la revisione: oggi è ${euro(result.currentAmount)} ${perPeriod(period)}. Chiedi una nuova revisione.`;
  if (result.status === 'exists') return 'La categoria ha già un budget: lo trovi nella scheda Budget.';
  return 'I budget mensili superano già il tetto del mese: sistemali nella scheda Budget, poi torna qui.';
}

/** «Budget portato a 450 € al mese» · «Budget creato: 180 € al mese». */
export function describeBudgetReviewWritten(kind: 'change' | 'new', amount: number, period: BudgetPeriod): string {
  return kind === 'new' ? `Budget creato: ${euro(amount)} ${perPeriod(period)}` : `Budget portato a ${euro(amount)} ${perPeriod(period)}`;
}
```

### 4.3 `components/assistant/BudgetReviewAnswer.tsx` (new)

Exports `BudgetReviewAnswer({ table }: { table: AssistantBudgetReview })`: the verdict as a paragraph
(`text-sm leading-[1.55] text-foreground`), then `table.cards.map((card, index) => <BudgetReviewProposalCard
key={card.ref} card={card} index={index} />)`, then each closing line as a paragraph (`mt-2 text-[13px]
leading-[1.45] text-muted-foreground`). The card is in the same file (one chunk).

**The write, module-level** (the card's `try` holds no branch — the goal card's rule):

```ts
type CardWriteResult = BudgetReviewApplyResult;

function toWrite(card: AssistantBudgetReviewCard, amount: number, newItemId: string): BudgetReviewWrite {
  return card.kind === 'change'
    ? { kind: 'change', itemId: card.itemId, expectedAmount: card.currentAmount, amount }
    : { kind: 'new', categoryId: card.categoryId, categoryName: card.label, period: card.period, amount, newItemId };
}

/**
 * Re-reads the configuration (the document is replaced whole: a copy read earlier may be stale), applies the
 * one proposal, and saves every setting the document held. A refusal writes nothing.
 */
async function writeBudgetReviewCard(queryClient: QueryClient, ownerId: string, write: BudgetReviewWrite): Promise<CardWriteResult> {
  const config = await queryClient.fetchQuery(budgetConfigQueryOptions(ownerId));
  const result = applyBudgetReviewProposal(config, write);
  if (result.status !== 'ok') return result;
  await saveBudgetConfig(ownerId, result.items, {
    overallMonthlyAmount: result.overallMonthlyAmount,
    alertsEnabled: config?.alertsEnabled,
    alertThresholds: config?.alertThresholds,
    reviewedYear: config?.reviewedYear,
  });
  await queryClient.invalidateQueries({ queryKey: queryKeys.budgetConfig.byOwner(ownerId) });
  return result;
}
```

**The card** `BudgetReviewProposalCard({ card, index })`:

- Reads: `useActiveAccount().ownerId`, `useDemoMode()`, `useQueryClient()`, `useMessageId()`,
  `useBudgetConfigQuery(ownerId)` (C7). State: `saving`, `editing` (boolean), `draft` (`number | null`, seeded with
  `card.target` when «Modifica» opens), `refused` (`{ result, at }`: a `BudgetReviewApplyResult` that is not `ok`, set by a refused write, with the
  `dataUpdatedAt` of the configuration read that write made — `queryClient.getQueryState(queryKeys.budgetConfig.
  byOwner(ownerId))?.dataUpdatedAt`).
- `key = proposalKey('budget', index)`; `persisted = proposals[key]`; `interrupted =
  messageId.startsWith('local-')`.
- `amount = editing ? draft : card.target`. The preview, computed during render and only while no outcome is
  persisted and the query has data: `preview = persisted === undefined && configQuery.data !== undefined && amount
  !== null && amount > 0 ? applyBudgetReviewProposal(configQuery.data, toWrite(card, amount, 'preview')) : null` —
  `data` is `null` when the owner has no budget document, which IS data; `undefined` (loading, a failed read) is
  no preview. The refusal shown is the click's while the configuration is the one it was computed on, the
  preview's afterwards: `(refused && refused.at === configQuery.dataUpdatedAt ? refused.result : null) ??
  (preview && preview.status !== 'ok' ? preview : null)`.
- The frame is the goal card's (`motion.div` with `cardEnterVariants`, `data-generated`, `data-proposal={key}`,
  `cn('my-3 border p-4', COSTUME_GENERATED_FILL_CLASS, COSTUME_FRAME_RADIUS_CLASS, AI_GENERATED_SURFACE_CLASS)`).
- Head: the eyebrow `cn(TILE_EYEBROW_CLASS, AI_GENERATED_EYEBROW_CLASS)` «L'Assistente propone»; the label at 15px
  semibold; a chip (`COSTUME_PILL_RADIUS_CLASS`, `bg-muted text-muted-foreground`, 11px) «Nuovo budget» for a new
  budget, else «Mensile» or «Annuale».
- Body: `card.move` (`mt-2 font-mono text-[13px] tabular-nums text-foreground`); `card.reason` (`mt-2 text-[13px]
  leading-[1.45] text-foreground`); `card.comment`, when present (`mt-1.5 text-[13px] leading-[1.45]
  text-muted-foreground`); when `preview?.status === 'ok' && preview.raisedOverallTo !== null`,
  `describeBudgetReviewCeiling(configQuery.data?.overallMonthlyAmount ?? 0, preview.raisedOverallTo)` (`mt-2
  text-[13px] leading-[1.45] text-foreground`).
- While `editing`: `<MoneyField id={`budget-review-${messageId}-${index}`} label={card.period === 'monthly' ? 'Nuovo importo al
  mese' : "Nuovo importo all'anno"} value={draft} onChange={setDraft} hint={draft === null || draft <= 0 ? 'Scrivi
  un importo maggiore di zero.' : null} />` (`components/ui/path-fields.tsx`, 77–91: it reads an amount typed the
  Italian way).
- Foot, in this order of precedence:
  1. `persisted?.status === 'written'` → `Check` + `describeBudgetReviewWritten(card.kind, persisted.amount ??
     card.target, card.period)` (`text-[13px] font-medium text-positive`);
  2. `persisted?.status === 'ignored'` → «Proposta ignorata» (`text-[13px] text-muted-foreground`);
  3. `interrupted` → `PROPOSAL_INTERRUPTED_LINE`;
  4. a refusal → `describeBudgetReviewRefusal(refusal, card.period)` (`text-[13px] leading-[1.45]
     text-warning-foreground`) and «Ignora» alone;
  5. the configuration's read failed (`configQuery.isError`) → no ceiling sentence; «I budget non sono stati
     letti.» (`text-[13px] text-muted-foreground`) with a text button «Riprova» (`configQuery.refetch()`), then
     the three buttons of the next point with «Conferma» disabled;
  6. else «Conferma» (primary; disabled while `saving`, in the demo, without `ownerId`, while the configuration is
     loading, or when `amount` is null or not positive; `aria-label` «Conferma — non disponibile in modalità demo»
     in the demo), «Modifica» (`variant="outline"`; while `editing` it reads «Annulla» and closes the field), «Ignora»
     (`variant="ghost"`, with `X`); «Modifica» and «Ignora» are disabled while `saving`, as the goal card's
     «Ignora». Every button `size="sm"` and `className="h-11 desktop:h-9"`.
- `handleConfirm`:

```tsx
  const handleConfirm = async () => {
    if (!ownerId || isDemo || amount === null || amount <= 0) return;
    const written = roundToCents(amount);
    const write = toWrite(card, written, crypto.randomUUID());
    setSaving(true);
    try {
      const result = await queueBudgetReviewWrite(queryClient, ownerId, write);
      settle(result, written, write, ownerId);
    } catch {
      toast.error('Impossibile salvare il budget');
    }
    setSaving(false);
  };
```

  with `settle(result, written, write, ownerId: string)` a plain function declared above it in the component (it
  holds the branches, outside the `try`; it takes `ownerId` as a parameter because `useActiveAccount().ownerId` is
  `string | undefined` and the guard of `handleConfirm` does not narrow it there): a
  result that is not `ok` → `setRefused({ result, at })` with the `dataUpdatedAt` read as above; `ok` → `const outcome = { status: 'written' as const, writtenIds:
  [write.kind === 'change' ? write.itemId : write.newItemId], amount: written }`, `recordProposal(key, outcome)`,
  `setEditing(false)`, `toast.success(describeBudgetReviewWritten(card.kind, written, card.period))`, then
  `void patchMessageProposal({ ownerId, threadId, messageId, key, state: outcome }).then((saved) => { if (saved
  === false) toast.error(BUDGET_STATE_NOT_SAVED); })`.
- The cards of a page write one at a time, beside `writeBudgetReviewCard`: `let budgetWriteChain: Promise<unknown>
  = Promise.resolve();` at module level and `function queueBudgetReviewWrite(queryClient, ownerId, write) { const
  next = budgetWriteChain.then(() => writeBudgetReviewCard(queryClient, ownerId, write)); budgetWriteChain =
  next.catch(() => undefined); return next; }` — the second card re-reads the document the first one saved
  (`saveBudgetConfig` replaces it whole).
- `handleIgnore`: the goal card's (189–193), with this key.
- `BUDGET_STATE_NOT_SAVED` joins `lib/utils/dialogNarrative.ts` beside `GOAL_STATE_NOT_SAVED` (1193): «Il budget è
  salvato, ma l'esito della proposta no: ricaricando la pagina la card tornerà con i suoi pulsanti.»

### 4.4 `components/assistant/AssistantStreamingResponse.tsx` — the branch

At module level, beside `LazyAssetProposalBlock` (102): `const LazyBudgetReviewAnswer = lazyComponent(() =>
import('@/components/assistant/BudgetReviewAnswer').then((m) => m.BudgetReviewAnswer));`.

In the complete-answer branch (270–288), inside the existing `MessageIdProvider`: when `message.mode ===
'budget_review' && message.budgetReview`, the provider's child is `<LazyBudgetReviewAnswer
table={message.budgetReview} fallback={<ReactMarkdown remarkPlugins={[remarkGfm]}
components={MARKDOWN_COMPONENTS}>{message.content}</ReactMarkdown>} />` — the text stays on screen until the chunk
arrives; otherwise the `MessageQuestionsProvider` and `ReactMarkdown` of today, unchanged. The streaming branch
(249–265) is not touched: the one `text` event of a review shows the Markdown until `done`.

## 5. Constraints and traps

- **The AI-Accent Rule** (DESIGN.md): the card wears `AI_GENERATED_SURFACE_CLASS` and the accented eyebrow; the
  confirm button never takes the accent. Here it means: «Conferma» is the default `Button`.
- **The Conversation-Is-Content Rule**: the card is a muted sub-tile of the message (`COSTUME_GENERATED_FILL_CLASS`),
  never `bg-card`.
- **Full replacement** (`budgetService.ts` header; doc/guide/cashflow-budget.md): the save carries `alertsEnabled`, `alertThresholds`
  and `reviewedYear` of the document just read.
- **Never reconcile**: the applier returns the items as read plus the one change; `reconcileBudgetItems` is not
  called (a category list still loading would drop budgets).
- **A component never calls a read service** (AGENTS.md § React Query): the fresh read is
  `queryClient.fetchQuery(budgetConfigQueryOptions(ownerId))`, `staleTime: 0`.
- **React Compiler**: `handleConfirm`'s `try` holds two statements and no branch; the branches are in
  `writeBudgetReviewCard` (module-level) and `settle`.
- **`MARKDOWN_COMPONENTS` stays module-level**: the review is not a Markdown component; it replaces the Markdown
  for this one mode.
- **Tailwind v4**: every class is a literal.
- **Demo / shared account**: the goal card's guards; a co-owner confirms on the owner's document
  (`firestore.rules`, `budgets`).
- **An open Budget tab in another window** overwrites a card's write with its next autosave (a declared blind
  spot: doc/guide/cashflow-budget.md § Per-page blind spots).
- **No owner data**: invented names and round figures.

## 6. Tests per level (each with the mutation that proves it)

Dom tests in `__tests__/budgetReviewAnswer.dom.test.tsx` (Testing Library under jsdom; a `QueryClientProvider`
with `retry: false`; `@/lib/services/budgetService`, `MessageIdContext`'s `patchMessageProposal` and `sonner`
mocked; the card inside a `MessageIdProvider`).

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | budgetNarrative | the four refusal sentences, the `changed` one with the amount and the period; both written sentences | swap `gone` and `exists` |
| U2 | assistantThreadsStore | a stored outcome with `amount: 450` maps back with it; one without maps back without the key | drop the spread |
| R1 | assistantMessageRoute | the PATCH accepts `budget:0` with `status: 'written'`, `writtenIds` and `amount`; refuses `amount` with `ignored`, `amount: 0`, and `budgets:0` | leave the regex as it is |
| D1 | assistantStreamingResponse | a `budget_review` answer with a table shows the verdict, two cards and the closing lines once the lazy chunk resolves, and no raw Markdown of them; the same mode with no table shows its text; a `chat` answer is untouched | render the Markdown beside the cards |
| D2 | budgetReviewAnswer.dom | a `change` card: label, «Mensile», the move, the reason, the comment; with a configuration whose ceiling the change exceeds, the ceiling sentence with both amounts; with one where it fits, and on an annual card, no ceiling sentence; the query still loading → no refusal and «Conferma» disabled; the query failed → «I budget non sono stati letti.», «Riprova», «Conferma» disabled; a `new` card reads «Nuovo budget» | show the ceiling sentence whatever the preview |
| D3 | budgetReviewAnswer.dom | «Conferma»: `getBudgetConfig` is read again, `saveBudgetConfig` receives the items with the one amount changed and the settings `overallMonthlyAmount`, `alertsEnabled`, `alertThresholds`, `reviewedYear` of the document; the configuration's key is invalidated; `recordProposal('budget:0', { status: 'written', writtenIds: ['<item id>'], amount: 460 })`; the PATCH is sent | omit `reviewedYear` from the save |
| D4 | budgetReviewAnswer.dom | «Modifica» shows the field seeded with the target; «450» typed then «Conferma» saves 450 and records `amount: 450`; the field emptied disables «Conferma» and shows the hint; «Annulla» restores the proposed amount | write `card.target` whatever was typed |
| D5 | budgetReviewAnswer.dom | «Ignora» records `ignored`, sends the PATCH, never calls `saveBudgetConfig` | call the save |
| D6 | budgetReviewAnswer.dom | a configuration without the item → the `gone` sentence and «Ignora» alone; the item at another amount → `changed`; a `new` card whose category has a budget → `exists`; a monthly raise on an allocation already over the ceiling → `invalid-before`, a cut on the same allocation → the three buttons; two cards confirmed without awaiting the first → `saveBudgetConfig`'s second call holds both changes; a refusal after the click falls when the query's data change; a configuration that changes between the render and the click → the refusal after the click, no save | apply without re-reading; call `writeBudgetReviewCard` directly |
| D7 | budgetReviewAnswer.dom | a card whose target is 460 with a persisted `written` outcome of `amount: 450` reads «Budget portato a 450 € al mese» and no button; `ignored` reads «Proposta ignorata» | read `card.target` on a written card |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, the whole Vitest suite under the three zones, `npx playwright
test e2e/assistant.chat.spec.ts e2e/assistant.register.spec.ts`, `npm run perf:budget`. B. Desktop, emulators, a
throwaway Playwright script (deleted in G) on a thread planted through the Admin SDK — an answer of mode
`budget_review` with a table of three cards (a raise beyond the ceiling, a cut, a new annual budget) against a
planted `budgets/{uid}` — expected: the three cards under the verdict; «Conferma» on the raise → the toast, «Budget
portato a …», and `budgets/{uid}` shows the new amount AND the lifted ceiling; «Modifica» on the cut, another
amount, «Conferma» → that amount in the document; «Ignora» on the third → «Proposta ignorata» and no item added; a
reload shows the three outcomes; Cashflow › Budget shows the two changes. C. 390 px: the cards do not overflow, the
buttons are 44 px tall, the field opens above the keyboard's reach. D. Under the UI: the message document holds
`proposals.budget:0…2` with status, `writtenIds`, `amount`; `budgets/{uid}` keeps `alertsEnabled`,
`alertThresholds` and `reviewedYear`. E. A second window with the amount of a budget changed in the Budget tab,
then «Conferma» on its card in the first → the `changed` sentence, nothing written. F. The owner, on the mirror
(`npm run mirror:seed`, WORKFLOW.md § 3), opens the planted review and confirms one card — no model is called.
G. The planted thread, the planted budgets and the scripts are removed; `npm run mirror:remove`.

## 8. Putting it into service

No rule, no index, no migration. `npm run perf:budget` green: the review's chunk is lazy. With the commit in
`develop`, the owner opens the PR `develop` → `main`; from there a review written to the Assistente has its cards.

## 9. Documentation

- `doc/guide/revisione-budget.md` — new § La card: the table as its source, the preview against the live
  configuration, the four refusals, the write (re-read, apply, save whole, invalidate), «Modifica», the outcome and
  its `amount`, the ceiling sentence; § Per-page blind spots: an old review's cards refuse by themselves once the
  amounts moved.
- `doc/guide/assistente.md` — the sixth card (after goal, expense, trade, asset and question), the only one that is not a fenced block; the outcome key `budget:N`.
- `doc/guide/cashflow-budget.md` — the second writer of `budgets/{ownerId}` and what it carries.
- CLAUDE.md — «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10). `Draft Release Temp.md` — the cards, in the
  owner's words.
- `doc/esperienza/README.md` § 6 — the row of 08 to `implemented`.

## 10. Declared out of scope

- The invites, the one-tap start, the yearly email's line and the E2E of the whole flow → ESP-09.
- «Conferma tutte» → not planned (decision 26: one confirmation per card).
- Undoing a written card from the conversation → not planned (the Budget tab edits it).
- Changing a budget's period from the card → not planned (decision 36).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-08-revisione-budget-card.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/revisione-budget.md, doc/guide/assistente.md, doc/guide/assistente-registra.md (le
  card e il loro esito sul messaggio) e doc/guide/cashflow-budget.md PRIMA di scrivere codice in quei
  domini; leggi components/assistant/GoalProposalCard.tsx per intero: è il modello della card
- Tocca la UI: leggi DESIGN.md (The AI-Accent Rule, The Conversation-Is-Content Rule, The
  Question-Card Rule) e doc/guide/temi.md § Il costume (le classi COSTUME_* della card)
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

Implementa la spec così com'è scritta, nell'ordine: l'esito (§ 4.1; U2, R1), le due frasi (§ 4.2,
già scritte; U1), BudgetReviewAnswer.tsx con la scrittura a livello di modulo e la card (§ 4.3;
D2–D7), il ramo in AssistantStreamingResponse (§ 4.4; D1), i documenti del § 9 e la riga 08 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Nessun modello si chiama in questa sessione: il collaudo usa un thread piantato con l'Admin SDK
sull'emulatore.

Fermati e chiedimi se: ESP-05, ESP-06 o ESP-07 non sono in develop; il React Compiler rifiuta la
card (me lo mostri con l'errore: la scrittura resta a livello di modulo); perf:budget alza un tetto
dell'Assistente; una frase italiana della card ti sembra sbagliata in un caso (le parole sono mie).

Collaudo: § 7 (A–E e G; F la faccio io sul mirror quando mi dici «pronto»). Un branch, un commit,
solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa. A commit in
develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec, but a second writer of a document that is replaced whole (a
wrong save erases budgets or settings) and an extension of two shared contracts (C6, C9). Estimated size: M (one
new code file and one new test file, seven touched, 10 tests).
