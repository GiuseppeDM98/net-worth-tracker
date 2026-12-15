import { describe, expect, it } from 'vitest';
import {
  PRIMI_PASSI_AUTO_END_SNAPSHOTS,
  resolvePrimiPassi,
  shouldShowPrimiPassi,
  type PrimiPassi,
  type PrimiPassiFlags,
} from '@/lib/utils/primiPassi';

const EMPTY: Required<PrimiPassiFlags> = {
  assetDocCount: 0,
  instrumentDocCount: 0,
  instrumentHeldCount: 0,
  snapshotCount: 0,
  hasExpenses: false,
};

const statesOf = (passi: PrimiPassi | null) => passi?.steps.map((step) => step.state);

describe('resolvePrimiPassi — unknown is never «to do»', () => {
  it('returns null for flags null or undefined', () => {
    expect(resolvePrimiPassi(null)).toBeNull();
    expect(resolvePrimiPassi(undefined)).toBeNull();
  });

  it.each(Object.keys(EMPTY) as Array<keyof PrimiPassiFlags>)('returns null when %s is absent', (key) => {
    const flags: PrimiPassiFlags = { ...EMPTY };
    delete flags[key];
    expect(resolvePrimiPassi(flags)).toBeNull();
  });
});

describe('resolvePrimiPassi — the steps of an account', () => {
  it('reads an untouched account: every step to do, the snapshot after the instrument, nothing recorded', () => {
    const passi = resolvePrimiPassi(EMPTY);

    expect(passi?.steps.map((step) => step.id)).toEqual(['strumento', 'voce', 'snapshot']);
    expect(statesOf(passi)).toEqual(['todo', 'todo', 'after-instrument']);
    expect(passi?.next).toBe('strumento');
    expect(passi?.nothingRecorded).toBe(true);
  });

  it('keeps the measured zero of an account that deleted every instrument but holds snapshots', () => {
    expect(resolvePrimiPassi({ ...EMPTY, snapshotCount: 2 })?.nothingRecorded).toBe(false);
  });

  it('reads instruments all at quantity 0 as created, not bought, and holds the snapshot after them', () => {
    const passi = resolvePrimiPassi({
      ...EMPTY,
      assetDocCount: 2,
      instrumentDocCount: 2,
      instrumentHeldCount: 0,
      snapshotCount: 1,
    });

    expect(statesOf(passi)).toEqual(['created-not-bought', 'todo', 'after-instrument']);
    expect(passi?.nothingRecorded).toBe(false);
  });

  it('never counts a loan as the first instrument, nor its account as nothing recorded', () => {
    const passi = resolvePrimiPassi({ ...EMPTY, assetDocCount: 1, instrumentDocCount: 0, instrumentHeldCount: 0 });

    expect(passi?.steps[0].state).toBe('todo');
    expect(passi?.nothingRecorded).toBe(false);
  });

  it('asks for the snapshot once an instrument is held and a row recorded', () => {
    const passi = resolvePrimiPassi({
      ...EMPTY,
      assetDocCount: 1,
      instrumentDocCount: 1,
      instrumentHeldCount: 1,
      snapshotCount: 0,
      hasExpenses: true,
    });

    expect(statesOf(passi)).toEqual(['done', 'done', 'todo']);
    expect(passi?.next).toBe('snapshot');
  });

  it('has no next step once everything is done', () => {
    const passi = resolvePrimiPassi({
      assetDocCount: 3,
      instrumentDocCount: 3,
      instrumentHeldCount: 2,
      snapshotCount: 1,
      hasExpenses: true,
    });

    expect(statesOf(passi)).toEqual(['done', 'done', 'done']);
    expect(passi?.next).toBeNull();
  });
});

describe('shouldShowPrimiPassi', () => {
  const open = resolvePrimiPassi(EMPTY);
  const done = resolvePrimiPassi({
    assetDocCount: 1,
    instrumentDocCount: 1,
    instrumentHeldCount: 1,
    snapshotCount: 1,
    hasExpenses: true,
  });
  const visible = { passi: open, snapshotCount: 0, hidden: false, isDemo: false };

  it('hides in the demo, on an unknown, while the choice is read and once hidden', () => {
    expect(shouldShowPrimiPassi({ ...visible, isDemo: true })).toBe(false);
    expect(shouldShowPrimiPassi({ ...visible, passi: null })).toBe(false);
    expect(shouldShowPrimiPassi({ ...visible, snapshotCount: undefined })).toBe(false);
    expect(shouldShowPrimiPassi({ ...visible, hidden: undefined })).toBe(false);
    expect(shouldShowPrimiPassi({ ...visible, hidden: true })).toBe(false);
  });

  it('hides once every step is done', () => {
    expect(shouldShowPrimiPassi({ ...visible, passi: done })).toBe(false);
  });

  it('shows with a step open until the account holds the auto-end count of snapshots', () => {
    expect(PRIMI_PASSI_AUTO_END_SNAPSHOTS).toBe(3);
    expect(shouldShowPrimiPassi({ ...visible, snapshotCount: 2 })).toBe(true);
    expect(shouldShowPrimiPassi({ ...visible, snapshotCount: 3 })).toBe(false);
  });
});
