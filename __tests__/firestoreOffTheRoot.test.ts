/**
 * The Firestore SDK stays off the first load of the pages that ask it nothing (doc/guide/velocita.md): no
 * chain of static imports reaches `firebase/firestore` from the root layout, the public pages, the
 * dashboard's shell or the Panoramica. A service the root needs is loaded with `import()` through a
 * module-level loader. Held on the sources, so no build is needed; a red prints the chain to cut.
 *
 * Mutations that turn it red: `getSharedAccounts` imported statically in contexts/ActiveAccountContext.tsx; the
 * loader there written without its arrow, `const x = import(…)`; `syncServerSession` imported statically in
 * contexts/AuthContext.tsx.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { staticFilesOf, staticRouteTo } from './staticImportGraph';

const FIRESTORE = 'firebase/firestore';

const FIRST_LOADS = [
  'app/layout.tsx',
  'app/page.tsx',
  'app/login/page.tsx',
  'app/register/page.tsx',
  'app/dashboard/layout.tsx',
  'app/dashboard/(panoramica)/loading.tsx',
];

describe('the static graph of the first load', () => {
  it.each(FIRST_LOADS)('should reach no Firestore SDK from %s', (entry) => {
    expect(staticRouteTo(FIRESTORE, entry)).toBeNull();
  });

  it('should reach it from a page that reads Firestore: the walk is not blind', () => {
    const chain = staticRouteTo(FIRESTORE, 'app/dashboard/history/page.tsx');

    expect(chain?.[0]).toBe('app/dashboard/history/page.tsx');
    expect(chain?.at(-1)).toBe(FIRESTORE);
  });

  it.each(FIRST_LOADS)('should leave the session cookie’s requests out of %s: they wait for the browser to be idle', (entry) => {
    expect(staticRouteTo('lib/utils/serverSessionClient.ts', entry)).toBeNull();
  });

  it('should start no download at module level: an `import()` waits inside a function', () => {
    const files = [...new Set(FIRST_LOADS.flatMap(staticFilesOf))];
    // A statement at the first column is the module's own, on one line or broken after `=`, `(` or `[`;
    // `=>` before the call makes it a loader.
    const moduleLevelImport = /^(?![/*])(\S.*\bimport\(|\S.*[=([]\s*\n\s+import\()/gm;
    const bare = files.flatMap((file) =>
      [...readFileSync(path.resolve(__dirname, '..', file), 'utf8').matchAll(moduleLevelImport)]
        .map((match) => `${file}: ${match[0]}`)
        .filter((statement) => !/=>.*\bimport\(|typeof import\(/.test(statement)),
    );

    expect(files).toContain('contexts/ActiveAccountContext.tsx');
    expect(bare).toEqual([]);
  });

  it('should keep the auth module below the Firestore one, never the other way round', () => {
    expect(staticRouteTo(FIRESTORE, 'lib/firebase/auth.ts')).toBeNull();
    expect(staticRouteTo('lib/firebase/config.ts', 'lib/firebase/auth.ts')).toBeNull();
    expect(staticRouteTo('lib/firebase/auth.ts', 'lib/firebase/config.ts')).toEqual([
      'lib/firebase/config.ts',
      'lib/firebase/auth.ts',
    ]);
  });
});
