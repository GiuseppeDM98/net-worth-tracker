/**
 * An axis label says its tick's own value. The ticks come from Recharts itself (`getNiceTickValues`), over
 * ranges of every size: a label read back must give the tick. Seen red on 2026-12-24 with the thousands
 * rounded whole («8k €» for 7500) and with one decimal («1,4k €» for 1350).
 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
// @ts-expect-error -- an internal module of Recharts, without types
import { getNiceTickValues } from 'recharts/lib/util/scale/getNiceTickValues';
import { barAxisDomain, formatCurrencyTick, formatEuroTick, formatTickNumber } from '@/lib/utils/chartTicks';

const ROOT = path.resolve(__dirname, '..');
const plain = (text: string) => text.replace(/\u00A0/g, ' ');
const readNumber = (text: string) => Number(text.replace('\u2212', '-').replace(/\./g, '').replace(',', '.'));

function readBack(label: string): number {
  const [, figure, unit] = /^([\u2212\d.,]+?)( Mln|k)?\u00A0€$/.exec(label)!;
  return readNumber(figure) * (unit === 'k' ? 1_000 : unit === ' Mln' ? 1_000_000 : 1);
}

describe('formatCurrencyTick', () => {
  it.each([
    [0, '0 €'],
    [250, '250 €'],
    [1_350, '1,35k €'],
    [1_575, '1575 €'],
    [7_500, '7,5k €'],
    [0.000015, '0,000015 €'],
    [1.0875, '1,0875 €'],
    [100.065, '100,065 €'],
    [8_000, '8k €'],
    [-2_500, '−2,5k €'],
    [850_000, '850k €'],
    [1_000_000, '1 Mln €'],
    [1_250_000, '1,25 Mln €'],
    [1_035_000, '1035k €'],
  ])('%d reads %s', (value, label) => {
    expect(plain(formatCurrencyTick(value))).toBe(label);
  });

  it('says the value of every tick Recharts draws', () => {
    const ranges: [number, number][] = [];
    for (let top = 0.00001; top < 20_000_000; top *= 1.13) ranges.push([0, top], [-top / 3, top], [top, top * 1.15]);
    // A narrow band on a high value: the daily price of a bond.
    for (let span = 0.02; span < 50; span *= 1.3) ranges.push([100, 100 + span], [98.7, 98.7 + span]);
    const wrong = ranges
      .flatMap(([min, max]) => getNiceTickValues([min, max], 5) as number[])
      .filter((tick) => tick !== 0 && Math.abs(readBack(formatCurrencyTick(tick)) - tick) > Math.abs(tick) * 1e-6);
    expect(ranges.length).toBeGreaterThan(300);
    expect(wrong).toEqual([]);
  });
});

describe('formatEuroTick', () => {
  // Seen red on 2026-12-24 with whole euros: a category of 2 € a month read «0 €, 1 €, 1 €, 2 €, 2 €».
  it('writes a small amount and a large one out, and never the same label twice', () => {
    expect([0, 0.5, 1, 1.5, 2, 1200, 30_250].map((value) => plain(formatEuroTick(value)))).toEqual(['0 €', '0,5 €', '1 €', '1,5 €', '2 €', '1200 €', '30.250 €']);
  });
});

describe('formatTickNumber', () => {
  it('keeps the decimals a percentage or a number of years needs, and never a minus zero', () => {
    expect([0, -0, 20, 7.5, -12.5, 0.1 + 0.2].map((value) => formatTickNumber(value))).toEqual(['0', '0', '20', '7,5', '−12,5', '0,3']);
  });
});

describe('the axes of the app', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return sources(full);
      return name.endsWith('.tsx') ? [full] : [];
    });
  const axes = ['app', 'components']
    .flatMap((dir) => sources(path.join(ROOT, dir)))
    .flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('<YAxis')
        .slice(1)
        .map((rest) => ({ where: path.relative(ROOT, file).split(path.sep).join('/'), props: rest.slice(0, rest.indexOf('/>')) })),
    );

  it('never round a tick to a whole number, and give an exact euro label the width it needs', () => {
    expect(axes.length).toBeGreaterThan(15);
    expect(axes.filter(({ props }) => /formatCurrencyCompact|Math\.round|toFixed|formatPercentage|formatValue|formatCurrency\(|[fF]ormatCurrencyEUR/.test(props)).map((axis) => axis.where)).toEqual([]);
    expect(axes.filter(({ props }) => /formatCurrencyTick|formatEuroTick/.test(props) && !props.includes('width="auto"')).map((axis) => axis.where)).toEqual([]);
  });
});

describe('barAxisDomain', () => {
  it.each([
    [[-12_000], ['auto', 0]],
    [[-1, -5], ['auto', 0]],
    [[-1, 0], [0, 'auto']],
    [[-1, 5], [0, 'auto']],
    [[5], [0, 'auto']],
    [[], [0, 'auto']],
  ])('%j → %j', (values, domain) => {
    expect(barAxisDomain(values)).toEqual(domain);
  });
});
