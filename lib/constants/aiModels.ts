/**
 * The Anthropic model ids this app calls, in ONE place.
 *
 * Why a constants file for a few string literals: the AI analysis modal used to print
 * «Generato da Claude Sonnet 4.6» as hand-written copy beside the report. A claim about the
 * tool typed into the copy outlives the tool the moment the route changes model — the same
 * failure as the landing's «6 classi di asset», which stayed on screen for ten days after the
 * union grew to eight. Any surface that NAMES the model reads it from here — or, since the
 * server-side fallback, from the response that says which model answered.
 *
 * ONE generation since 2026-10-08 (owner's decision): the prose surfaces run on the
 * current Sonnet, the structured calls on the current Haiku (the memory extraction; the Assistente's
 * router too since 2026-11-16). Until then the performance
 * analysis sat on Sonnet 4.6 while the assistant and the emails had moved to Sonnet 5 — a
 * divergence the separate constants made visible, which is why they stay separate: a surface
 * that needs a different model changes its own line and leaves the others alone.
 *
 * WARNING (Checklist Comment): every call reads content blocks by `type`; the prose
 * surfaces (the month note's two requests among them) and the budget review send `thinking: { type: 'adaptive' }` with an `effort` (`high`, written because
 * Sonnet 5.6 defaults to `medium`, kept without an effort sweep: owner's decision of 2026-10-23; the Assistente
 * on Opus at `medium`, that model's default, since 2026-11-25), the memory
 * extraction and the Assistente's router (`lib/server/assistant/router.ts`) send neither and force
 * `tool_choice` — Haiku 5.5 accepts it and then skips
 * thinking, so its `max_tokens` holds the tool input alone; Sonnet 5.6 / Opus 5.6 refuse a forced
 * `tool_choice` (400), so moving the extraction or the router up a tier means `tool_choice: 'auto'` plus
 * `strict: true` on the tool and room for thinking in `max_tokens`. A Sonnet 5.6
 * decline is an HTTP 200 with `stop_reason: 'refusal'` and often no text. Every Sonnet call opts
 * into the server-side fallback (`SERVER_SIDE_FALLBACK_BETA` below, 2026-10-12), which rescues
 * only some declines, so every prose surface still reads `stop_reason` and says so — the
 * assistant (`REFUSAL_NOTICE`), Rendimenti's analysis (an `{ error }` before `[DONE]`, for a
 * refusal and for a `max_tokens` cut alike) — and the emails drop any comment that did not end on
 * `end_turn`. A new surface on these models owes the same branch. A call with a `json_schema` format can also
 * close on `schema_enforcement_failed` (new on the 5.6 models, an HTTP 200): its text is thrown away — the callers
 * that keep `end_turn` alone already do. The yearly budget review
 * (`BUDGET_REVIEW_MODEL`, `lib/server/assistant/budgetReviewComments.ts`, 2026-12-16) is one of the
 * Sonnet 5.6 calls: adaptive thinking, effort `high`, a `json_schema` format, `stop_reason` read
 * (only `end_turn` with the format counts; anything else keeps code's reasons alone). The month note
 * (`MONTH_NOTE_MODEL`, `lib/server/monthNoteModel.ts`, 2026-12-20) is the fourth prose surface: adaptive thinking,
 * effort `high`, only `end_turn` read, and its text stored only through the checks of `lib/utils/monthNoteText.ts`.
 */

/**
 * The beta that opts a Sonnet 5.6 or Opus 5.6 request into the server-side fallback, sent beside
 * `fallbacks: 'default'` on `anthropic.beta.messages` (owner's decision, 2026-10-12; sdk ≥ 0.115
 * types the `'default'` form). On a policy decline the API re-runs the SAME request on the model
 * Anthropic routes that refusal category to, inside the same call. From Sonnet 5.6 (docs read on
 * 2026-12-22) `cyber` and `frontier_llm` go to Sonnet 5, `bio` and `cryptanalysis` (a category new
 * to the Sonnets with 5.6) to Sonnet 5.5. From Opus 5.6 the docs name one route, `cryptanalysis` to Opus 5.5;
 * the models it may fall back to are Opus 5.5, Opus 5 and Opus 4.8. On both, `reasoning_extraction` and
 * `general_harms` are never retried — hence the refusal branch above. The response's `model` (on a stream, `message_start`
 * and the `fallback` content block) names the model that answered, so a surface that prints the
 * model prints that one. Claude API only (not Bedrock, Vertex or Foundry); never on the Haiku
 * extraction — Haiku 5.5 has no server-side fallback.
 */
export const SERVER_SIDE_FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** The performance report of Rendimenti → «Analizza con AI». */
export const PERFORMANCE_ANALYSIS_MODEL = 'claude-sonnet-5-6';

/**
 * The conversational assistant: Opus since 2026-11-25 (the owner's decision of 2026-11-23), 5.6 since 2026-12-22, at its
 * default effort `medium`. Opus 5.6 asks the organisation's 30-day data retention (5.5 did not), as Fable 5.2 below.
 */
export const ASSISTANT_MODEL = 'claude-opus-5-6';

/**
 * The prose of the periodic emails: Sonnet at effort `high` since 2026-11-28 (owner's decision, Opus 5.5 from
 * 2026-11-23), 5.6 since 2026-12-22. On Opus 5.5 a monthly took 168–204 s and a yearly 174 s, and on 1 January the cron sends both in one
 * call under Vercel's 300 s.
 */
export const EMAIL_ANALYSIS_MODEL = 'claude-sonnet-5-6';

/**
 * The month note (`lib/server/monthNoteModel.ts`, 2026-12): one to three sentences on a closed month, and the
 * market fact with web search. Sonnet 5.6 at `high`, as the emails.
 */
export const MONTH_NOTE_MODEL = 'claude-sonnet-5-6';

/** The sentences of the yearly budget review (2026-12): short prose beside figures code computed. */
export const BUDGET_REVIEW_MODEL = 'claude-sonnet-5-6';

/** Structured extraction (assistant memory): a small, fast model on purpose. */
export const MEMORY_EXTRACTION_MODEL = 'claude-haiku-5-5';

/** The Assistente's router (2026-11): one forced tool call per message — Haiku 5.5 accepts it, Sonnet and Opus 5.6 refuse it. */
export const ASSISTANT_ROUTER_MODEL = 'claude-haiku-5-5';

/**
 * The Consulente of the Allocazione page (2026-10-20, owner's decision): the strategy, the
 * final review and, since 2026-11-08, the interview round that precedes them on the current
 * Opus — «le cose più difficili e importanti» — and the instrument search, which is reading and
 * verifying listings with web search, on the current Sonnet. Both opt into the server-side
 * fallback (`SERVER_SIDE_FALLBACK_BETA`), both read `stop_reason`.
 */
export const ALLOCATION_ADVICE_STRATEGY_MODEL = 'claude-opus-5-6';
export const ALLOCATION_ADVICE_INSTRUMENTS_MODEL = 'claude-sonnet-5-6';

/**
 * The effort of each Consulente model. Opus 5.6 defaults to `medium`, as Opus 5.5 did (chosen on 5.5, when the
 * strategy took 210 s of a 300 s function at `high`). The search stays at `high`, written here because
 * Sonnet 5.6 defaults to `medium` (owner, 2026-10-23: no effort sweep). Lower effort, not prose, is the lever for
 * less thinking.
 */
export const ALLOCATION_ADVICE_STRATEGY_EFFORT = 'medium' as const;
export const ALLOCATION_ADVICE_INSTRUMENTS_EFFORT = 'high' as const;

/**
 * The Consulente's supervisor (2026-12-08, owner's decision): the finished report reread by ANOTHER model,
 * so its blind spots are not the author's — Fable 5.2, the tier above Opus. What differs from the two above,
 * on the Claude API: thinking is always on (adaptive; a `budget_tokens` or a forced `tool_choice` is a 400),
 * the default effort is `high` and is set here explicitly, structured outputs are accepted, a decline is
 * `stop_reason: 'refusal'` like Sonnet 5.6's and the same server-side fallback applies; its rate limits are a
 * pool of their own, and the model asks the organisation's 30-day data retention. $8 / $40 per million tokens
 * in and out against Opus 5.6's $4 / $20: one reading of a report is the place to spend it.
 */
export const ALLOCATION_ADVICE_SUPERVISOR_MODEL = 'claude-fable-5-2';
export const ALLOCATION_ADVICE_SUPERVISOR_EFFORT = 'high' as const;
