/**
 * The review date of an applied plan (lib/utils/adviceReviewDate.ts): where today stands against it, the
 * invite near and past it, the «rivedi entro» line of the Allocazione header. A module of its own because
 * Allocazione and the plan's path read ONLY this of the Consulente: the Consulente's sentences
 * (`allocationAdviceNarrative.ts`, with the supervisor's page behind them) stay on the Consulente's route.
 *
 * Mutations that turn it red: `daysLeft <= 0` → `< 0` (the day itself reads «soon»); the status check dropped
 * (a report merely ready prints the line); an import of `allocationAdviceNarrative` on Allocazione's page or in
 * `PianoClient.tsx` (+3,6 and +2,8 KB gz on those routes, measured on 2026-12-08).
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AllocationAdviceDocument } from '@/types/allocationAdvice';
import { describeReviewBy, describeReviewInvite, REVIEW_INVITE_LABEL, REVIEW_SOON_DAYS, reviewDueState } from '@/lib/utils/adviceReviewDate';
import * as narrative from '@/lib/utils/allocationAdviceNarrative';

const NOW = new Date('2026-10-20T12:00:00.000Z');

const document = (over: Partial<AllocationAdviceDocument> = {}): AllocationAdviceDocument =>
  ({
    userId: 'u1',
    status: 'ready',
    answers: {},
    stage: 'review',
    createdAt: NOW,
    updatedAt: NOW,
    startedAt: NOW,
    strategy: null,
    instruments: null,
    report: { markdown: 'r', proposal: { reviewByIso: '2028-10-20' }, model: 'o', finishedAt: NOW },
    error: null,
    applied: null,
    interview: null,
    ...over,
  }) as unknown as AllocationAdviceDocument;

const applied = document({ status: 'applied', applied: { at: NOW, targetsWritten: true, rolesChanged: 0, goalsWritten: 0 } });

describe('reviewDueState', () => {
  it('is none without an applied plan, or without a proposal to read the date from', () => {
    expect(reviewDueState(null, '2028-10-20')).toEqual({ state: 'none' });
    expect(reviewDueState(undefined, '2028-10-20')).toEqual({ state: 'none' });
    expect(reviewDueState(document(), '2028-10-20')).toEqual({ state: 'none' });
    expect(reviewDueState({ ...applied, report: null }, '2028-10-20')).toEqual({ state: 'none' });
  });

  it('reads later, soon within thirty days, due on the day and after', () => {
    expect(REVIEW_SOON_DAYS).toBe(30);
    expect(reviewDueState(applied, '2027-01-01')).toEqual({ state: 'later', reviewByIso: '2028-10-20', daysLeft: 658 });
    expect(reviewDueState(applied, '2028-09-19')).toMatchObject({ state: 'later', daysLeft: 31 });
    expect(reviewDueState(applied, '2028-09-20')).toMatchObject({ state: 'soon', daysLeft: 30 });
    expect(reviewDueState(applied, '2028-10-19')).toMatchObject({ state: 'soon', daysLeft: 1 });
    expect(reviewDueState(applied, '2028-10-20')).toMatchObject({ state: 'due', daysLeft: 0 });
    expect(reviewDueState(applied, '2028-11-03')).toMatchObject({ state: 'due', daysLeft: -14 });
  });

  it('falls back to the strategy’s proposal when the report has none', () => {
    const fromStrategy = { ...applied, report: null, strategy: { markdown: 's', proposal: { reviewByIso: '2029-01-10' }, model: 'o', finishedAt: NOW } } as unknown as AllocationAdviceDocument;
    expect(reviewDueState(fromStrategy, '2029-01-01')).toMatchObject({ state: 'soon', reviewByIso: '2029-01-10', daysLeft: 9 });
  });
});

describe('the sentences', () => {
  it('invites only near the date and past it', () => {
    expect(describeReviewInvite(reviewDueState(applied, '2027-01-01'))).toBeNull();
    expect(describeReviewInvite({ state: 'none' })).toBeNull();
    expect(describeReviewInvite(reviewDueState(applied, '2028-10-19'))).toBe('La revisione del piano è vicina: entro il 20/10/2028, fra 1 giorno.');
    expect(describeReviewInvite(reviewDueState(applied, '2028-10-10'))).toBe('La revisione del piano è vicina: entro il 20/10/2028, fra 10 giorni.');
    expect(describeReviewInvite(reviewDueState(applied, '2028-10-20'))).toBe('Oggi è il giorno della revisione del piano (20/10/2028).');
    expect(describeReviewInvite(reviewDueState(applied, '2028-10-21'))).toBe('La data della revisione del piano, 20/10/2028, è passata da 1 giorno.');
    expect(describeReviewInvite(reviewDueState(applied, '2028-11-03'))).toBe('La data della revisione del piano, 20/10/2028, è passata da 14 giorni.');
    expect(REVIEW_INVITE_LABEL).toBe('Rivedi con il Consulente');
  });

  it('prints the header’s line only once applied, with the date when a proposal gives one', () => {
    expect(describeReviewBy(null)).toBeNull();
    expect(describeReviewBy(document())).toBeNull();
    expect(describeReviewBy(applied)).toBe('Piano del Consulente applicato il 20/10/2026 · rivedi entro il 20/10/2028');
    expect(describeReviewBy({ ...applied, report: null })).toBe('Piano del Consulente applicato il 20/10/2026');
  });
});

describe('where it is loaded from', () => {
  it('the Consulente’s sentences hand on the same functions: one rule, two doors', () => {
    expect(narrative.reviewDueState).toBe(reviewDueState);
    expect(narrative.describeReviewBy).toBe(describeReviewBy);
    expect(narrative.describeReviewInvite).toBe(describeReviewInvite);
    expect(narrative.REVIEW_INVITE_LABEL).toBe(REVIEW_INVITE_LABEL);
  });

  it('Allocazione and the plan’s path load this module, never the Consulente’s sentences', () => {
    for (const file of ['app/dashboard/allocation/page.tsx', 'components/allocation/piano/PianoClient.tsx']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).toContain("from '@/lib/utils/adviceReviewDate'");
      expect(source, file).not.toContain('allocationAdviceNarrative');
    }
  });
});
