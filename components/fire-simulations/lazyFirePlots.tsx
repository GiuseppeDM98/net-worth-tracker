'use client';

/**
 * The Calcolatore's two charts and its «Dettaglio», on demand: recharts is not in the page's first
 * JavaScript. Preloaded at mount, while idle, and not once the data is in — the first screen draws a
 * chart, so its code must be there when the data lands.
 */

import { ChartFailure, SectionFailure } from '@/components/ui/chunk-failure';
import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyFIREProjectionChart = lazyComponent(() => import('./firePlots').then((module) => module.FIREProjectionChart), ChartFailure);
export const LazyFireFanChart = lazyComponent(() => import('./firePlots').then((module) => module.FireFanChart), ChartFailure);
export const LazyFireDettaglioBody = lazyComponent(() => import('./firePlots').then((module) => module.FireDettaglioBody), SectionFailure);

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const FIRE_PLOTS = [LazyFIREProjectionChart, LazyFireFanChart, LazyFireDettaglioBody] as const;
