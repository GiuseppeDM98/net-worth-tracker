/**
 * The chunk signatures of the browser suite (`e2e/chunkProbe.ts`) stay unique to their module.
 *
 * A signature is how a Playwright spec knows a chunk by its content, on `next dev` and on the
 * production build alike (2026-11-16). One that another source file also carries would match that
 * file's chunk too: a «downloaded» check would turn green on the wrong chunk, an «absent» one red on a
 * page that is right. Our own sources are the files that can grow a copy, comments included — a dev
 * chunk keeps them.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CHUNK_SIGNATURES, readChunk } from '../e2e/chunkProbe';

const SOURCE_ROOTS = ['app', 'components', 'lib'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts|js|mjs|css)$/.test(name) ? [path.replaceAll('\\', '/')] : [];
  });
}

const sources = SOURCE_ROOTS.flatMap(sourceFiles).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

describe('chunk signatures', () => {
  for (const [name, { text, module }] of Object.entries(CHUNK_SIGNATURES)) {
    it(`${name}: «${text}» is in ${module} and in no other source of ours`, () => {
      expect(readFileSync(module, 'utf8')).toContain(text);
      const carriers = sources.filter((file) => file.text.includes(text)).map((file) => file.path);
      expect(carriers).toEqual(module.startsWith('node_modules/') ? [] : [module]);
    });
  }
});

describe('a chunk read on its way through a route', () => {
  const route = (failure: string) => {
    let continued = 0;
    const fake = {
      fetch: async () => ({ text: async () => Promise.reject(new Error(failure)) }),
      continue: async () => void continued++,
    };
    return { route: fake as never, continued: () => continued };
  };

  // Seen red (2027-01-02) with the `catch` rethrowing everything: a test that ends with a chunk in flight was one «flaky».
  it('is let go when the test ended while it was on its way', async () => {
    const disposed = route('apiResponse.text: Response has been disposed');
    await expect(readChunk(disposed.route)).resolves.toBeNull();
    expect(disposed.continued()).toBe(1);
  });

  it('fails the test for any other reason', async () => {
    await expect(readChunk(route('read ECONNRESET').route)).rejects.toThrow('ECONNRESET');
  });
});
