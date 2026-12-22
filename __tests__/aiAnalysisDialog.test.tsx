/**
 * The AI report of Rendimenti as the dialog closes it (components/performance/AIAnalysisDialog.tsx): the route ends
 * every report on `[DONE]`, so a stream that ends without it was cut (2026-12-22). Invented figures.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { PerformanceMetrics } from '@/types/performance';

const { authenticatedFetch } = vi.hoisted(() => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch }));

import { AIAnalysisDialog } from '@/components/performance/AIAnalysisDialog';

const METRICS = {
  startDate: new Date('2025-12-15T12:00:00'),
  endDate: new Date('2026-11-15T12:00:00'),
  timeWeightedReturn: 5,
  volatility: 10,
  sharpeRatio: 1,
  maxDrawdown: -10,
  numberOfMonths: 12,
  netCashFlow: 1000,
  endNetWorth: 100000,
} as unknown as PerformanceMetrics;

const CUT = /Il report si è interrotto prima della fine/;

const openOn = (...lines: string[]) => {
  authenticatedFetch.mockResolvedValue(new Response(lines.map((line) => `data: ${line}\n\n`).join('')));
  render(<AIAnalysisDialog open onOpenChange={() => {}} metrics={METRICS} verdict={{ headline: 'Rende.', tone: 'positive', sentence: [] }} timePeriod="1Y" userId="u1" />);
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AIAnalysisDialog, the end of the report', () => {
  // Red with the end of the stream read as success.
  it('says the report is incomplete when the stream ends without [DONE], and keeps the text', async () => {
    openOn('{"text":"Il portafoglio"}');
    expect((await screen.findAllByText(CUT)).length).toBeGreaterThan(0);
    expect(screen.getByText('Il portafoglio')).toBeTruthy();
  });

  it('says nothing of the kind on a report closed by [DONE]', async () => {
    openOn('{"text":"Il portafoglio"}', '[DONE]');
    expect(await screen.findByText('Il portafoglio')).toBeTruthy();
    expect(screen.queryAllByText(CUT)).toHaveLength(0);
  });
});
