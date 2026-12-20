import type { MonthShockResult } from '@/lib/utils/monthShock';

/** `'ai'`: the model wrote the text. `'app'`: the code's lines alone (the model's text failed its checks). */
export type MonthNoteOrigin = 'ai' | 'app';

export interface MonthNoteMarketFact {
  /** The clause that completes «È il mese in cui …», with no final full stop. */
  text: string;
  sourceUrl: string;
  /** The allowlisted domain the source belongs to: what «Fonte: …» prints. */
  sourceDomain: string;
}

export type MonthNoteFacts = Pick<MonthShockResult, 'year' | 'month' | 'netWorth' | 'shocks' | 'purchases' | 'parts'>;

/** `monthNotes/{ownerUid}/months/{yyyy-mm}`: written by the server only. */
export interface MonthNote {
  userId: string;
  year: number;
  month: number;
  origin: MonthNoteOrigin;
  /** What the code measured: the headline and the details are rendered from it at read time. */
  facts: MonthNoteFacts;
  /** The model's sentences; null for `'app'`. */
  text: string | null;
  marketFact: MonthNoteMarketFact | null;
  /** The search of the press failed: the cron asks it again, in this direction, on its remaining days. */
  marketFactPending?: 'down' | 'up';
  /** The model that answered (the fallback's id when it did); null for `'app'`. */
  model: string | null;
  writtenAt: Date;
  /** The user's text in place of the model's, who and when. */
  editedText?: string;
  editedAt?: Date;
  editedBy?: string;
  /** A removed note stays stored and is shown nowhere. */
  removedAt?: Date;
  removedBy?: string;
}
