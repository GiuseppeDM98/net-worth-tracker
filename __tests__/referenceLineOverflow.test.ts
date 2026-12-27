/**
 * A horizontal `ReferenceLine` whose value is outside the axis is DROPPED by Recharts (`ifOverflow` is
 * «discard» by default), without a word: the legend, the footer or the reading then name a line nobody
 * sees. The class was in three charts (an objective above every point of the series): every horizontal
 * line extends the axis to itself, save the one at zero, which an axis of amounts always holds.
 *
 * A scan of the sources: Recharts draws nothing under jsdom without a given size. Seen red on 2026-12-24 with `ifOverflow`
 * taken off each of the three.
 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');

function listComponents(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listComponents(full);
    return name.endsWith('.tsx') ? [full] : [];
  });
}

/** Every `<ReferenceLine … y={…}` of app/ and components/, as «file: y». */
const horizontalLines = ['app', 'components']
  .flatMap((dir) => listComponents(path.join(ROOT, dir)))
  .flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('<ReferenceLine')
      .slice(1)
      .map((rest) => rest.slice(0, rest.indexOf('/>')))
      .filter((props) => /\sy=\{/.test(props))
      .map((props) => ({ where: path.relative(ROOT, file).split(path.sep).join('/'), y: /\sy=\{([^}]*)\}/.exec(props)![1], extends: props.includes('ifOverflow="extendDomain"') })),
  );

/** Every `<ReferenceArea>`: with the default a band that reaches past the axis is dropped whole, as the savings rate's red one was. */
const areas = ['app', 'components']
  .flatMap((dir) => listComponents(path.join(ROOT, dir)))
  .flatMap((file) => readFileSync(file, 'utf8').split('<ReferenceArea').slice(1).map((rest) => rest.slice(0, rest.indexOf('/>'))));

describe('a reference area', () => {
  it('is clipped to the plot, never dropped', () => {
    expect(areas.length).toBeGreaterThan(0);
    expect(areas.filter((props) => !props.includes('ifOverflow="hidden"'))).toEqual([]);
  });
});

describe('a horizontal reference line', () => {
  it('extends the axis to its own value', () => {
    // The scan finds the lines it is about, or it would pass on nothing.
    expect(horizontalLines.map((line) => line.where)).toEqual(
      expect.arrayContaining(['components/goals/GoalProjectionChart.tsx', 'components/fire-simulations/FireDettaglioBody.tsx', 'components/cashflow/SavingsRateLineChart.tsx']),
    );
    expect(horizontalLines.filter((line) => line.y !== '0' && !line.extends)).toEqual([]);
  });
});
