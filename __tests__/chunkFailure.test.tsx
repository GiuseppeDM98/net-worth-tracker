/**
 * A chart whose code did not download says so, with «Riprova» (owner, 2026-12-27): before, its box stayed
 * empty, or a skeleton went on for good. And every chart on demand has that notice: a scan of the sources.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartFailure, SectionFailure } from '@/components/ui/chunk-failure';
import { lazyComponent } from '@/components/ui/lazy-component';
import { CHUNK_FAILURE_MESSAGE, RETRY_LABEL, RETRYING_LABEL } from '@/lib/utils/statesNarrative';
import { staticRouteTo } from './staticImportGraph';

/** A download the test settles by hand, one answer per request. */
function download(name: string) {
  const asked: { land: () => void; fail: () => void }[] = [];
  const load = () =>
    new Promise<() => React.ReactElement>((resolve, reject) => {
      asked.push({ land: () => resolve(() => <p>{name}</p>), fail: () => reject(new Error('offline')) });
    });
  return { asked, load };
}
const fallback = <span data-testid="attesa" />;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a chart that did not download', () => {
  it('should wait on its placeholder, then say it, and draw the chart after «Riprova»', async () => {
    const { asked, load } = download('fenicottero');
    const Chart = lazyComponent(load, ChartFailure);
    render(<Chart fallback={fallback} />);
    expect(screen.queryByRole('button')).toBeNull();

    await act(async () => asked[0].fail());
    expect(screen.getByRole('status').textContent).toContain(CHUNK_FAILURE_MESSAGE.chart);
    // The placeholder still holds the box, out of sight.
    expect(screen.getByTestId('attesa').closest('.invisible')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: RETRY_LABEL }));
    expect(screen.getByRole('button', { name: RETRYING_LABEL }).getAttribute('aria-disabled')).toBe('true');
    await act(async () => asked[1].land());
    expect(screen.getByText('fenicottero')).toBeDefined();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('should hand the focus to the chart’s place when it lands, and leave alone a focus that was elsewhere', async () => {
    const { asked, load } = download('fenicottero');
    const Chart = lazyComponent(load, ChartFailure);
    const { unmount } = render(<div data-testid="posto"><Chart fallback={fallback} /></div>);
    await act(async () => asked[0].fail());
    screen.getByRole('button').focus();
    fireEvent.click(screen.getByRole('button'));
    await act(async () => asked[1].land());
    expect(document.activeElement).toBe(screen.getByTestId('posto'));
    unmount();

    const other = download('ornitorinco');
    const Other = lazyComponent(other.load, ChartFailure);
    render(<div><input aria-label="altrove" /><Other fallback={fallback} /></div>);
    await act(async () => other.asked[0].fail());
    fireEvent.click(screen.getByRole('button'));
    screen.getByLabelText('altrove').focus();
    await act(async () => other.asked[1].land());
    expect(document.activeElement).toBe(screen.getByLabelText('altrove'));
  });

  it('should stay after a second failure, the focus on the button, and ask once per press', async () => {
    const { asked, load } = download('fenicottero');
    const Chart = lazyComponent(load, ChartFailure);
    render(<Chart fallback={fallback} />);
    await act(async () => asked[0].fail());
    const button = screen.getByRole('button', { name: RETRY_LABEL });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(asked).toHaveLength(2);
    await act(async () => asked[1].fail());
    expect(await screen.findByRole('button', { name: RETRY_LABEL })).toBe(document.activeElement);
    fireEvent.click(button);
    expect(asked).toHaveLength(3);
  });

  it('should ask again for every failed chart of the page with one press, never for one that left', async () => {
    const [first, second, gone] = [download('fenicottero'), download('ornitorinco'), download('ghiandaia')];
    const [First, Second, Gone] = [first, second, gone].map(({ load }) => lazyComponent(load, ChartFailure));
    const { rerender } = render(<><First fallback={fallback} /><Second fallback={fallback} /><Gone fallback={fallback} /></>);
    await act(async () => [first, second, gone].forEach(({ asked }) => asked[0].fail()));
    rerender(<><First fallback={fallback} /><Second fallback={fallback} /></>);

    fireEvent.click(screen.getAllByRole('button', { name: RETRY_LABEL })[0]);
    expect(gone.asked).toHaveLength(1);
    await act(async () => [first, second].forEach(({ asked }) => asked[1].land()));
    await waitFor(() => expect(screen.getByText('ornitorinco')).toBeDefined());
    expect(screen.getByText('fenicottero')).toBeDefined();
  });

  it('should name a part of the page, not a chart, and drop the placeholder of a whole section', async () => {
    const { asked, load } = download('fenicottero');
    const Section = lazyComponent(load, SectionFailure);
    render(<Section fallback={fallback} />);
    await act(async () => asked[0].fail());
    expect(screen.getByRole('status').textContent).toContain(CHUNK_FAILURE_MESSAGE.section);
    expect(screen.queryByTestId('attesa')).toBeNull();
  });

  it('should hand the focus to the nearest place still in the page when the notice takes its own panel away', async () => {
    const { asked, load } = download('fenicottero');
    const Tab = lazyComponent(load, (props) => <div data-testid="pannello"><SectionFailure {...props} /></div>);
    render(<div data-testid="posto" tabIndex={0}><Tab fallback={fallback} /></div>);
    await act(async () => asked[0].fail());
    screen.getByRole('button').focus();
    fireEvent.click(screen.getByRole('button'));
    await act(async () => asked[1].land());
    expect(screen.queryByTestId('pannello')).toBeNull();
    // A panel that is a Tab stop stays one.
    expect(screen.getByTestId('posto').tabIndex).toBe(0);
    expect(document.activeElement).toBe(screen.getByTestId('posto'));
  });

  it('should keep the placeholder where no notice is given (a dialog)', async () => {
    const { asked, load } = download('fenicottero');
    const Dialog = lazyComponent(load);
    render(<Dialog fallback={fallback} />);
    await act(async () => asked[0].fail());
    expect(screen.getByTestId('attesa').closest('.invisible')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('every chart and every tab on demand has the notice', () => {
  /** A row's 40px line, where the notice does not fit. */
  const WITHOUT = ['AssetSparkline'];
  const isTab = (name: string) => /Tab$/.test(name);

  const lazies = ['app', 'components'].flatMap((root) =>
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((file) => `${root}/${file.replaceAll('\\', '/')}`)
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/const (\w+) = lazyComponent\(\s*\(\) =>\s*import\('([^']+)'\)([\s\S]*?)\);\r?\n/g)].map(([, name, specifier, rest]) => ({
          name,
          module: specifier.startsWith('@/') ? specifier.slice(2) : path.posix.join(path.posix.dirname(file), specifier),
          hasNotice: /(Failure|failureOf\('\w+'\))\s*$/.test(rest),
        })),
      ),
  );
  const entryOf = (module: string) => [`${module}.tsx`, `${module}.ts`].find((file) => { try { return readFileSync(file) !== null; } catch { return false; } })!;
  const charts = lazies.filter(({ name, module }) => isTab(name) || /ProposalBlock$/.test(name) || staticRouteTo('recharts', entryOf(module)) !== null || /Sankey|FlussoTile/.test(module));

  it('finds them', () => {
    expect(charts.map(({ name }) => name)).toEqual(expect.arrayContaining(['LazyEvoluzionePlot', 'LazyFireFanChart', 'EntityTrendChart', 'UnderwaterDrawdownChart', 'CashflowSankeyChart', 'LazyTradeProposalBlock', 'LazyAssetProposalBlock', ...WITHOUT]));
    expect(charts.filter(({ name }) => isTab(name))).toHaveLength(15);
  });

  it.each(charts.map(({ name, hasNotice }) => [name, hasNotice] as const))('%s', (name, hasNotice) => {
    expect(hasNotice).toBe(!WITHOUT.includes(name));
  });
});
