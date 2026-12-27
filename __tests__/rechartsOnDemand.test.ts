/**
 * No page carries recharts in its first JavaScript (2026-12; AGENTS.md § Dynamic Imports and Module
 * Hygiene): a chart is reached only through an `import()`. The pages, with the layouts and templates around
 * them, are listed from the disk, so a new one is held too.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { staticRouteTo } from './staticImportGraph';

const DOOR = 'components/ui/charts/recharts.ts';

const pages = readdirSync('app', { recursive: true, encoding: 'utf8' })
  .map((file) => `app/${file.replaceAll('\\', '/')}`)
  .filter((file) => /\/(page|layout|template)\.tsx$/.test(file));

describe('recharts on demand', () => {
  it('lists the pages it is about, and knows a file that does reach recharts', () => {
    expect(pages).toEqual(expect.arrayContaining(['app/page.tsx', 'app/dashboard/layout.tsx', 'app/dashboard/history/page.tsx', 'app/dashboard/fire-simulations/page.tsx']));
    // Without this the walker could stop finding the package and every page would pass.
    expect(staticRouteTo('recharts', 'components/history/tiles/EvoluzionePlot.tsx')).toEqual(['components/history/tiles/EvoluzionePlot.tsx', DOOR, 'recharts']);
  });

  it.each(pages)('%s has no static route to recharts', (page) => {
    expect(staticRouteTo('recharts', page)).toBeNull();
  });

  // These two draw a chart on their first screen: the code is asked for at mount, not once the data is in.
  it.each([
    ['app/dashboard/history/page.tsx', 'usePreloadWhenIdle(HISTORY_PLOTS);'],
    ['components/fire-simulations/FireCalculatorTab.tsx', 'usePreloadWhenIdle(FIRE_PLOTS);'],
  ])('%s preloads its plots at mount', (file, call) => {
    expect(readFileSync(file, 'utf8')).toContain(call);
  });
});
