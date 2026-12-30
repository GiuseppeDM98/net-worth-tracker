/**
 * A `NEXT_PUBLIC_*` variable is written into the bundle by the build, and the Docker build sees only what the image
 * declares: one that is missing there is ignored in silence, whatever `.env.local` says. Left out on purpose: the
 * emulators' switch (no image talks to them) and the demo's three, which the image does not offer — declared and not
 * passed they would be baked empty, and the server, which reads the uid at run time, would no longer know the demo.
 *
 * Mutation that turns it red: a variable taken out of the Dockerfile's `ARG` or `ENV`, or of the compose file.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = execFileSync(
  'git', ['grep', '--untracked', '-ohE', 'process\\.env\\.NEXT_PUBLIC_[A-Z0-9_]+', '--', 'app', 'lib', 'components', 'contexts'],
  { encoding: 'utf8' },
);
const variables = [...new Set(read.match(/NEXT_PUBLIC_[A-Z0-9_]+/g))].filter((name) => !/^NEXT_PUBLIC_(USE_FIREBASE_EMULATOR|DEMO_)/.test(name));

describe('the Docker build', () => {
  it('should not bake the demo in', () => {
    expect(readFileSync('Dockerfile', 'utf8')).not.toContain('NEXT_PUBLIC_DEMO_');
  });

  it('should find the variables the app reads', () => {
    expect(variables).toContain('NEXT_PUBLIC_FIREBASE_API_KEY');
    expect(variables.length).toBeGreaterThan(10);
  });

  it.each(variables)('should receive %s', (name) => {
    const dockerfile = readFileSync('Dockerfile', 'utf8');

    expect(dockerfile).toMatch(new RegExp(`^ARG ${name}(=|\\r?$)`, 'm'));
    expect(dockerfile).toMatch(new RegExp(`^ENV ${name}=\\$${name}\\r?$`, 'm'));
    expect(readFileSync('docker-compose.yml', 'utf8')).toMatch(new RegExp(`^\\s+${name}: `, 'm'));
  });
});
