/**
 * The whole Playwright run's build is never built on Turbopack's warm cache (doc/guide/e2e-suite.md § The suite's speed):
 * a warm one gave back a stylesheet of days before, twice. Seen red on 2026-12-31 with the call taken out of
 * `scripts/e2eBuild.mjs`, and with `dropBundlerCache` pointed at another folder.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dropBundlerCache } from '../scripts/buildFingerprint.mjs';

describe('dropBundlerCache', () => {
  it('should remove the bundler’s cache, leave the rest of the build, and accept a build that has none', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nwt-dist-'));
    try {
      mkdirSync(join(dist, 'cache', 'turbopack', 'v1'), { recursive: true });
      writeFileSync(join(dist, 'cache', '.tsbuildinfo'), '{}');

      dropBundlerCache(dist);
      dropBundlerCache(dist);

      expect(existsSync(join(dist, 'cache', 'turbopack'))).toBe(false);
      expect(existsSync(join(dist, 'cache', '.tsbuildinfo'))).toBe(true);
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it('should run before the build the whole suite is served from', () => {
    const script = readFileSync(resolve(__dirname, '../scripts/e2eBuild.mjs'), 'utf8');
    const drop = script.indexOf('dropBundlerCache(E2E_DIST);');
    expect(drop).toBeGreaterThan(-1);
    expect(drop).toBeLessThan(script.indexOf("spawnSync('npx next build'"));
  });
});
