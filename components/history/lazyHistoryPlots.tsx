'use client';

/**
 * Storico's plots and its «Dettaglio», on demand: recharts is not in the page's first JavaScript. The
 * page preloads them at mount, while idle, and not once its data is in — the first screen draws a
 * chart, so its code must be there when the data lands.
 */

import { ChartFailure, SectionFailure } from '@/components/ui/chunk-failure';
import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyEvoluzionePlot = lazyComponent(() => import('./historyPlots').then((module) => module.EvoluzionePlot), ChartFailure);
export const LazyComposizionePlot = lazyComponent(() => import('./historyPlots').then((module) => module.ComposizionePlot), ChartFailure);
export const LazyValoreStrumentoPlot = lazyComponent(() => import('./historyPlots').then((module) => module.ValoreStrumentoPlot), ChartFailure);
export const LazyStoricoDettaglioBody = lazyComponent(() => import('./historyPlots').then((module) => module.StoricoDettaglioBody), SectionFailure);

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const HISTORY_PLOTS = [LazyEvoluzionePlot, LazyComposizionePlot, LazyValoreStrumentoPlot, LazyStoricoDettaglioBody] as const;
