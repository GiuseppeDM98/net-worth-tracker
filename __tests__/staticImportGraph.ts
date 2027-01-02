/**
 * A walk of the static imports, for the tests that say what a page must NOT load at open. It follows `@/`
 * and relative specifiers, skips `import type` and the braces whose every name is `type`, and does not
 * follow `import()` — which is the point: a module reached only that way is a chunk of its own. A helper,
 * not a test: no project of vitest.config.ts collects it.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
const IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

const repoPath = (file: string): string => path.relative(ROOT, file).split(path.sep).join('/');

function resolveSpecifier(specifier: string, from: string): string | null {
  let base: string | null = null;
  if (specifier.startsWith('@/')) base = path.join(ROOT, specifier.slice(2));
  else if (specifier.startsWith('.')) base = path.resolve(path.dirname(from), specifier);
  if (!base) return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  return EXTENSIONS.map((extension) => base + extension).find((candidate) => existsSync(candidate)) ?? null;
}

/** True for `{ type A, type B }`: erased by the compiler like `import type`. */
function bindsTypesOnly(clause: string): boolean {
  const braces = clause.match(/^\{([^}]*)\}$/);
  if (!braces) return false;
  const names = braces[1].split(',').map((name) => name.trim()).filter(Boolean);
  return names.every((name) => name.startsWith('type '));
}

/** Each file read once per run: the walks of fifty routes share most of their modules, and on a loaded machine the rereads alone
 *  passed a test's five seconds (2027-01-02). */
const importsOf = new Map<string, string[]>();

function staticImports(file: string): string[] {
  const known = importsOf.get(file);
  if (known) return known;
  const specifiers: string[] = [];
  for (const [, typeOnly, clause, from, sideEffect] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
    if (sideEffect) specifiers.push(sideEffect);
    else if (!typeOnly && !bindsTypesOnly(clause)) specifiers.push(from);
  }
  importsOf.set(file, specifiers);
  return specifiers;
}

/** Every file of the repo that `entry` reaches through static imports, itself included. */
export function staticFilesOf(entry: string): string[] {
  const files = [path.join(ROOT, entry)];
  // The list grows while it is walked.
  for (const file of files) {
    for (const specifier of staticImports(file)) {
      const resolved = resolveSpecifier(specifier, file);
      if (resolved && !files.includes(resolved)) files.push(resolved);
    }
  }
  return files.map(repoPath);
}

/**
 * The chain of files from `entry` to the first static import of `target`, or null. `target` is a
 * package specifier ('firebase/firestore') or a file of the repo ('components/assets/AssetDialog.tsx').
 */
export function staticRouteTo(target: string, entry: string): string[] | null {
  const start = path.join(ROOT, entry);
  const cameFrom = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const specifier of staticImports(file)) {
      const resolved = resolveSpecifier(specifier, file);
      if (specifier === target || (resolved && repoPath(resolved) === target)) {
        const chain = [target];
        for (let step: string | null = file; step; step = cameFrom.get(step) ?? null) chain.unshift(repoPath(step));
        return chain;
      }
      if (resolved && !cameFrom.has(resolved)) {
        cameFrom.set(resolved, file);
        queue.push(resolved);
      }
    }
  }
  return null;
}
