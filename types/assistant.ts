// WARNING: a new mode is handled EXPLICITLY at each of these (none may fall through to chat):
// - lib/server/validation.ts (assistantStreamRequestSchema's mode enum)
// - stream/route.ts (the context branch) and context/route.ts (a mode with no period: 400)
// - lib/services/assistantMonthContextService.ts (its context builder; `budget_review` has none)
// - a mode with its own pipeline (`budget_review`): `stream/route.ts › budgetReviewResponse`, never `streamAssistantResponse`
// - prompts.ts (its prompt builder) and anthropicStream.ts (buildPrompt, max_tokens, isStructuredAnalysis,
//   buildMessagesArray's history cap)
// - webSearchPolicy.ts (STRUCTURED_ANALYSIS_MODES, resolveAssistantWebSearchPolicy)
// - store.ts (getDefaultThreadTitle, buildThreadTitleFromPrompt)
// - assistantPeriodOptions.ts (getActivePeriodLabel, getModeBadgeLabel)
// - lib/utils/assistantChatNarrative.ts (describeRoute)
// - useAssistantStreaming.ts (buildStreamRequestBody) and useAssistantPeriodContext.ts (the period preview)
// - AssistantPageClient.tsx (MODE_ORDER, shouldFetchContext) and assistantNarrative.ts (describeConversation)
// - lib/utils/assistantRoute.ts (ASSISTANT_MODES, checkRouteConsistency, routeToSelection,
//   routeToChooserDraft, chooserDraftToOverride) and
//   lib/server/assistant/router.ts (the intents of its system prompt)
export type AssistantMode = 'month_analysis' | 'year_analysis' | 'ytd_analysis' | 'history_analysis' | 'chat' | 'register' | 'budget_review';

/**
 * The outcome of a card inside a message (2026-11): written on «Conferma», ignored, or — a question
 * card — answered. Stored on the message document under `proposals["kind:N"]`, so a reload shows
 * the outcome instead of the buttons and a row is never written twice.
 */
export interface AssistantProposalState {
  status: 'written' | 'ignored' | 'answered';
  // The ids of what «Conferma» wrote (the expense rows, the goal; a trade and, when the card created it, its instrument — 2026-11-30).
  writtenIds?: string[];
  // The Italian month (YYYY-MM) the written row was SAVED in, when it may differ from the
  // proposal's: «Modifica» lets the user move the date, and «apri in Cashflow» opens the row's
  // month (2026-11-11). Absent: the proposal's own month.
  month?: string;
  // The amount a budget card wrote (it may be the one typed after «Modifica»); only with status 'written'.
  amount?: number;
  // The text a question card was answered with; only with `status: 'answered'`.
  answer?: string;
  at: Date;
}

interface AssistantBudgetReviewCardBase {
  /** `b1`, `b2`, … (lib/utils/budgetReview.ts); the card's outcome is stored under `budget:<index in cards>`. */
  ref: string;
  /** The budget's label, or the category's name for a new budget. */
  label: string;
  period: 'monthly' | 'annual';
  /** The proposed amount for the period. */
  target: number;
  /** «Da 400 € a 460 € al mese» — by code. */
  move: string;
  /** The reason — by code. */
  reason: string;
  /** The model's sentence, present only when it passed the gate (lib/utils/budgetReviewAnswer.ts). */
  comment?: string;
}

/** One proposal of a yearly budget review as stored on its answer: everything the card needs, computed by code. */
export type AssistantBudgetReviewCard =
  | (AssistantBudgetReviewCardBase & { kind: 'change'; itemId: string; currentAmount: number; direction: 'raise' | 'lower' })
  | (AssistantBudgetReviewCardBase & { kind: 'new'; categoryId: string });

/** The yearly budget review an answer holds (mode `budget_review`). */
export interface AssistantBudgetReview {
  year: number;
  /** The opening sentence — by code. */
  verdict: string;
  cards: AssistantBudgetReviewCard[];
  /** The closing lines — by code. */
  closing: string[];
}

/**
 * What the Registra mode knows, as the companion tile prints it. Computed in the browser from the
 * hooks already loaded (`recent: null`) and again on the server, where the count of the rows read
 * is known: that one arrives with the `register` SSE event.
 */
export interface AssistantRegisterSummary {
  accounts: { id: string; name: string; balance: number; roles: ('addebito' | 'accredito')[] }[];
  categories: number;
  costCentersEnabled: boolean;
  membersEnabled: boolean;
  recent: { rows: number; cut: number } | null; // null: computed in the browser, before the server answered
}

export interface AssistantMonthSelectorValue {
  year: number;
  month: number;
}

export interface AssistantPreferences {
  responseStyle: 'balanced' | 'concise' | 'deep';
  includeMacroContext: boolean;
  memoryEnabled: boolean;
  // When enabled, dummy (test fixture) snapshots are included in context bundles.
  // Off by default — intended for test accounts only.
  includeDummySnapshots: boolean;
}

export interface AssistantThread {
  id: string;
  userId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessagePreview: string;
  messageCount: number;
  mode: AssistantMode;
  pinnedMonth?: AssistantMonthSelectorValue | null;
  // Used for year_analysis threads to identify which year is pinned.
  // null for all other modes.
  pinnedYear?: number | null;
}

export interface AssistantMessage {
  id: string;
  threadId: string;
  userId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: Date;
  mode: AssistantMode;
  monthContext?: AssistantMonthSelectorValue | null;
  webSearchUsed?: boolean;
  // The outcome of each card of this message, keyed `proposalKey(kind, index)` — «expense:0»,
  // «goal:0» (lib/utils/expenseProposal.ts). Absent until a card is confirmed or ignored.
  proposals?: Record<string, AssistantProposalState>;
  // How the server read the message this one answers (2026-11): only on an assistant message of a
  // request sent with `mode: 'auto'`; absent on every older message and on an explicit mode's.
  routeReading?: AssistantRouteReading;
  // The next questions the model wrote at the end of its answer (lib/utils/assistantAnswerTail.ts);
  // absent on a user message, on Registra and on every answer saved before the deploy of 2026-11-26.
  followUps?: string[];
  // Only on an answer of mode `budget_review` that is not the 1–3 January one.
  budgetReview?: AssistantBudgetReview;
}

/**
 * The period of a reading (2026-11): the five kinds a free question can carry
 * (`AssistantChatContextType`), each analysis owning one of them, Registra none.
 */
export type AssistantRoutePeriod =
  | { kind: 'none' }
  | { kind: 'month'; year: number; month: number }
  | { kind: 'year'; year: number }
  | { kind: 'ytd' }
  | { kind: 'history' };

/** How one message was read: which of today's modes, on which period, with or without the web. */
export interface AssistantRoute {
  intent: AssistantMode;
  period: AssistantRoutePeriod;
  webSearch: boolean;
  /** 0..1; 1 for an override. */
  confidence: number;
}

/** A reading the client sends (the request's `route`): taken as is and stamped `confidence: 1`. */
export type AssistantRouteOverride = Omit<AssistantRoute, 'confidence'>;

/** 'carried': a route the client re-sent from the previous turn's reading (the request's `routeCarried`). */
export type AssistantRouteSource = 'router' | 'override' | 'carried' | 'fallback';

export type AssistantRouteFallbackReason = 'error' | 'timeout' | 'invalid' | 'low-confidence';

export interface AssistantRouteReading {
  route: AssistantRoute;
  source: AssistantRouteSource;
  /** Only with `source: 'fallback'`. */
  reason?: AssistantRouteFallbackReason;
}

export interface AssistantMemoryItem {
  id: string;
  userId: string;
  category: 'goal' | 'preference' | 'risk' | 'fact';
  text: string;
  structuredGoal?: AssistantStructuredGoal;
  sourceThreadId?: string;
  sourceMessageId?: string;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  derivedFromContext?: boolean;
  evidenceSummary?: string;
  lastEvaluationAt?: Date;
  lastEvaluationResult?: AssistantGoalEvaluationResult;
  status: 'active' | 'completed' | 'archived';
}

export type AssistantStructuredGoalKind =
  | 'cash_target'
  | 'liquid_net_worth_target'
  | 'net_worth_target'
  | 'asset_class_value_target'
  | 'sub_category_value_target'
  | 'asset_class_percentage_target';

/**
 * The machine-evaluable half of a memory goal. Produced by the Haiku extraction
 * tool (never parsed from free text) and evaluated against the CURRENT month.
 *
 * A goal without this object is legitimate — it is simply not auto-trackable,
 * and the memory panel says so rather than leaving it indistinguishable from a
 * goal that is one euro short.
 */
export interface AssistantStructuredGoal {
  kind: AssistantStructuredGoalKind;
  targetValue: number;
  // Derived from `kind`, never asked of the model: only the percentage kind is 'percent'.
  unit: 'eur' | 'percent';
  // Which side of the target satisfies the goal. Optional for backwards compatibility:
  // legacy goals stored without one read as 'at_least', the only semantics the old >= had.
  direction?: 'at_least' | 'at_most';
  assetClass?: import('@/types/assets').AssetClass;
  subCategory?: string;
  // YYYY-MM-DD. A passed deadline never changes whether the goal is matched —
  // it only makes the evaluation summary say so.
  deadlineIso?: string;
}

export interface AssistantGoalEvaluationResult {
  matched: boolean;
  metricValue: number | null;
  targetValue: number;
  unit: 'eur' | 'percent';
  evaluatedAgainst: 'cash' | 'liquid_net_worth' | 'total_net_worth' | 'asset_class_value' | 'sub_category_value' | 'asset_class_percentage';
  // Which period the metric was read from — the evaluation is always run against
  // the current month, never the period the user happened to be looking at.
  evaluatedPeriod?: { year: number; month: number };
  deadlinePassed?: boolean;
  summary: string;
}

export interface AssistantMemorySuggestion {
  id: string;
  userId: string;
  itemId: string;
  type: 'complete_goal';
  status: 'pending' | 'ignored' | 'accepted';
  createdAt: Date;
  updatedAt: Date;
  evidenceSummary: string;
  evaluation: AssistantGoalEvaluationResult;
}

export interface AssistantThreadDetail {
  thread: AssistantThread;
  messages: AssistantMessage[];
}

export interface AssistantMemoryDocument {
  preferences: AssistantPreferences;
  items: AssistantMemoryItem[];
  suggestions: AssistantMemorySuggestion[];
  updatedAt: Date | null;
  // Computed server-side, GET only (queries monthly-snapshots — store.ts's write
  // helpers have no way to know this). Absent, never fabricated as `false`, on
  // documents returned from PATCH/DELETE. Used to conditionally show the
  // "Snapshot di test" toggle in the UI.
  hasDummySnapshots?: boolean;
}

/**
 * One page of `GET /api/ai/assistant/threads`: `nextCursor` is the `after` of the
 * next page, `null` on the last one.
 */
export interface AssistantThreadsResponse {
  threads: AssistantThread[];
  nextCursor: string | null;
}

// Extends the memory document with computed fields returned only by the GET endpoint.
// hasDummySnapshots is computed server-side to conditionally show the test toggle in the UI.
export interface AssistantMemoryResponse extends AssistantMemoryDocument {
  hasDummySnapshots: boolean;
}

// The GET endpoint returns the thread detail as-is; the alias keeps the wire type nameable.
export type AssistantThreadResponse = AssistantThreadDetail;

export interface AssistantCreateThreadInput {
  userId: string;
  mode?: AssistantMode;
  pinnedMonth?: AssistantMonthSelectorValue | null;
  // Used for year_analysis threads
  pinnedYear?: number | null;
}

// Full numeric context bundle for a selected period, built server-side.
// The period selector comes from the client on an explicit mode and from the router's reading on mode 'auto' (the
// page's only mode since 2026-11-16); the server regenerates this from Firestore — never trust client-supplied numbers.
//
// The `selector.month` field encodes the period type:
//   month > 0  → monthly analysis (standard)
//   month === 0 → full-year analysis (pinnedYear = selector.year)
//   month === -1 → YTD (Jan 1 → latest month of current year)
//   month === -2 → total history (from cashflowHistoryStartYear → now)
export interface AssistantMonthContextBundle {
  selector: { year: number; month: number };
  currentSnapshot: import('@/types/assets').MonthlySnapshot | null;
  previousSnapshot: import('@/types/assets').MonthlySnapshot | null;
  // Shape matches CashflowBreakdown['totals'] exactly — the service spreads it across.
  cashflow: {
    totalIncome: number;
    totalExpenses: number;
    totalDividends: number;
    netCashFlow: number;
    transactionCount: number; // rows that fed the totals (transfers excluded)
    expenseTransactionCount: number; // rows classified as spending
  };
  netWorth: {
    start: number | null;
    end: number | null;
    delta: number | null;
    deltaPct: number | null;
  };
  allocationChanges: {
    assetClass: string;
    previousValue: number | null;
    currentValue: number | null;
    /** Null without a snapshot to start from. */
    absoluteChange: number | null;
    percentagePointsChange: number | null;
    /**
     * The pension funds inside the class (2026-11-16): their change, from both snapshots'
     * `pension.byAssetClass`, and the contributions recorded in the period split by each fund's
     * composition. Null when a snapshot does not record the funds' part or they never touch the class.
     */
    pension?: { change: number; paidIn: number } | null;
  }[];
  // EXHAUSTIVE spending tree for the period: every category, every subcategory used.
  // Replaced a top-5 flat list that made the assistant answer "N/D" on subcategories
  // sitting in Firestore all along — a model cannot tell "missing from my data" from
  // "missing from the world" unless the data block says which one it is.
  expensesByCategory: import('@/types/expenses').ExpenseCategoryBreakdown[];
  // Income per category, dividends excluded (they are already in cashflow.totalDividends,
  // so leaving them out keeps Σ incomeByCategory === cashflow.totalIncome).
  incomeByCategory: import('@/types/expenses').IncomeCategoryBreakdown[];
  // Fisse / Variabili / Debiti (plus a "Non classificate" bucket for typeless legacy rows).
  expensesByType: {
    type: import('@/types/expenses').ExpenseBreakdownType;
    label: string;
    total: number; // negative
  }[];
  // Largest individual expenses; the count scales with the period length. Carries
  // subcategory, note and date so Claude can attribute a spike to a specific event.
  topIndividualExpenses: import('@/types/expenses').IndividualExpenseRow[];
  // Sub-category breakdown within each asset class, built from live asset records.
  // Only populated when assets have subCategory set; empty object when no breakdown exists.
  // Claude uses this to cite specific sub-allocations (e.g. "Azioni USA €42.000").
  bySubCategoryAllocation: {
    [assetClass: string]: {
      [subCategory: string]: number; // EUR value from snapshot
    };
  };
  // Target allocation the app itself is measuring against.
  // null when the user has not configured any targets.
  // subTargets percentages are relative to the asset class (not total portfolio):
  //   e.g. equity 60% total, US Stocks 70% of equity → 42% of portfolio.
  targetAllocation: {
    [assetClass: string]: {
      targetPercentage: number; // % of total portfolio
      subTargets?: { [subCategory: string]: number }; // % relative to this asset class
    };
  } | null;
  // Where targetAllocation came from. With goalDrivenAllocationEnabled on, the
  // Allocazione page overrides the manual targets with ones derived from the goals,
  // so reporting the manual numbers would have the assistant reasoning about targets
  // the app stopped using. Stated in the prompt so Claude can name the source.
  targetAllocationSource: 'manual' | 'goal_driven';
  // Goal-Based Investing (goalBasedInvesting/{userId}) — a DIFFERENT thing from the
  // assistant's own memory goals (AssistantMemoryItem.category === 'goal').
  // null when the feature is off or the user has no goal document at all.
  goals: {
    enabled: boolean; // settings.goalBasedInvestingEnabled
    goalDrivenAllocationEnabled: boolean;
    // EXHAUSTIVE: every configured goal, never a top-N.
    items: {
      // The goal's id (2026-10-20): what a ```goal-proposal block names in `goalId` to MODIFY it.
      id: string;
      name: string;
      targetAmount?: number;
      targetDateIso?: string;
      priority: import('@/types/goals').GoalPriority;
      currentValue: number; // assigned portfolio value, composite assets included
      monthlyContribution?: number;
      recommendedAllocation?: Partial<Record<import('@/types/assets').AssetClass, number>>;
      // Trajectory verdict; absent when it is not computable for that goal.
      verdict?: import('@/lib/utils/goalTrajectory').GoalVerdict;
      // The trajectory numbers: the first two only for a goal that has BOTH a target and a
      // deadline still ahead — there is nothing to project otherwise. They are projections,
      // not measurements: assumedAnnualReturn travels with them precisely so the prompt
      // can say what they rest on. Without it the other two are unfalsifiable.
      requiredMonthlyContribution?: number;
      projectedValueAtDeadline?: number;
      /** The deadline has gone by with the target not reached: no pace and no value at the deadline. */
      deadlinePassed?: true;
      /**
       * The arrival at today's pace of a goal not yet reached, and the months it lands past its deadline, as
       * FIRE › Obiettivi prints them (`date` null: never at this pace; `monthsLate` null: in time, in the deadline's own month, no deadline, or never).
       */
      projectedArrival?: { date: import('@/lib/utils/goalsSummary').GoalDate | null; monthsLate: number | null };
      assumedAnnualReturn?: number; // % nominal, derived from recommendedAllocation
      // What stands behind the goal (2026-10-20): each assigned instrument with its quota as the
      // user wrote it («50%», «273 quote») and the euro that quota is worth today. The model
      // reads what a goal is made of, never only its total.
      assignments: { assetName: string; ticker?: string; quota: string; valueEur: number }[];
    }[];
  } | null;
  // The portfolio as a whole, today (2026-10-20; lib/utils/assistantPortfolioContext.ts): every
  // instrument with its role, PMC and owner; the allocation on the Allocazione page's base;
  // the trade ledger; the dividend registry and the bonds' coupons; the pension funds and their
  // contributions; the loans; the household. REQUIRED, like `goals`: every builder fills it
  // from the same documents, and the prompt prints each list whole or says what it cut.
  portfolio: import('@/lib/utils/assistantPortfolioContext').AssistantPortfolioContext;
  /**
   * The change of the period split as Storico's Driver splits it (2026-11-16); null without both
   * snapshots or across a month without one; absent on a bundle with no period (today's).
   */
  netWorthDrivers?: import('@/lib/utils/assistantNetWorthDrivers').AssistantNetWorthDrivers | null;
  // Full category/subcategory taxonomy configured by the user (Settings → Categorie),
  // independent of the analysis period. Lets Claude suggest where to file a new
  // expense or whether a new category is warranted, instead of only seeing the
  // top-5 categories actually used in this period.
  expenseCategories: {
    name: string;
    type: import('@/types/expenses').ExpenseType;
    subCategories: string[];
  }[];
  dataQuality: {
    hasSnapshot: boolean;
    hasPreviousBaseline: boolean;
    hasCashflowData: boolean;
    // True when the analysis period is in progress (current month, current year, YTD with current month, etc.)
    isPartialMonth: boolean;
    notes: string[];
  };
}

/**
 * What a free question with NO period still receives (2026-10-20): the portfolio of today, the
 * goals and the targets they are measured against — the slice of the bundle that does not depend
 * on a period. Until then «Nessuno» sent nothing at all, and the assistant answered «non vedo il
 * blocco STRUMENTI» to «quali strumenti ho liberi da obiettivi?» (the owner's run).
 */
export type AssistantTodayContext = Pick<
  AssistantMonthContextBundle,
  'portfolio' | 'goals' | 'targetAllocation' | 'targetAllocationSource'
>;

// Context type for chat mode. Determines which period bundle is built server-side.
// 'none' → the portfolio of today only (AssistantTodayContext); 'month' → monthly bundle; 'year/ytd/history' → respective builders.
export type AssistantChatContextType = 'none' | 'month' | 'year' | 'ytd' | 'history';

export interface AssistantStreamRequest {
  userId: string;
  // 'auto' (2026-11): the server reads mode, period and web search (lib/server/assistant/router.ts).
  mode: AssistantMode | 'auto';
  prompt: string;
  threadId?: string;
  // Used for month_analysis and chat modes
  month?: AssistantMonthSelectorValue;
  // Used for year_analysis mode and chat mode with year context
  year?: number;
  // Used only in chat mode to specify the context period type
  chatContext?: AssistantChatContextType;
  preferences?: AssistantPreferences;
  // Only with mode 'auto': a reading chosen by the client, so the router is not called.
  route?: AssistantRouteOverride;
  // Only beside `route`: the route was inherited from the previous turn, never picked by the owner.
  routeCarried?: boolean;
}

export type AssistantStreamEvent =
  | { type: 'meta'; threadId?: string; title?: string }
  // Only for mode 'auto', right after `meta`: how the server read the message.
  | { type: 'route'; reading: AssistantRouteReading }
  // Sent once before text streaming starts, carrying the server-built context bundle.
  // Client uses this to render the numeric panel without a separate fetch.
  | { type: 'context'; bundle: AssistantMonthContextBundle }
  // Registra only, after `meta` and before the text: what the server read for the register block.
  | { type: 'register'; summary: AssistantRegisterSummary }
  | { type: 'text'; text: string }
  | { type: 'status'; status: 'searching' | 'writing' | 'computing' | 'saving' }
  // `content` is the text as saved (the tail cut off) and `followUps` the questions it held; both
  // absent from a server older than the deploy of 2026-11-26, when the streamed text stays as it is.
  | { type: 'done'; threadId?: string; messageId?: string; webSearchUsed: boolean; content?: string; followUps?: string[]; budgetReview?: AssistantBudgetReview }
  | { type: 'error'; error: string; retryable?: boolean };
