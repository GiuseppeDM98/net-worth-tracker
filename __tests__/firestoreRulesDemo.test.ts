/**
 * `firestore.rules` and the demo account (2026-12-07): no rule lets a token with the claim `demo` write.
 *
 * The rules cannot read an environment variable, so they know the demo by a custom claim on its token (set once on the
 * demo user by the seed script). Every write a client may make goes through one of two helpers, `canWrite` and
 * `ownerCanWrite`, which add `!isDemo()` to the access check; the reads keep `canAccess` / `isOwner`.
 *
 * This file reads the SOURCE: a collection added with `allow create: if canAccess(…)` turns it red. That the emulator
 * evaluates the claim as written here is proven by `e2e/demo.rules.spec.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
// Comments out: a commented `allow` is not a rule.
const rules = source.replace(/\/\/.*$/gm, '');

const statements = [...rules.matchAll(/allow\s+([a-z,\s]+?)\s*:\s*if\s+([\s\S]*?);/g)].map((match) => ({
  operations: match[1].split(',').map((operation) => operation.trim()),
  condition: match[2].replace(/\s+/g, ' ').trim(),
}));
const WRITE_OPERATIONS = ['create', 'update', 'delete', 'write'];
const writes = statements.filter((statement) => statement.operations.some((operation) => WRITE_OPERATIONS.includes(operation)));
const reads = statements.filter((statement) => statement.operations.every((operation) => !WRITE_OPERATIONS.includes(operation)));

describe('firestore.rules — the demo account is read-only', () => {
  it('finds the statements it is meant to read', () => {
    expect(writes.length).toBeGreaterThan(40);
    expect(reads.length).toBeGreaterThan(20);
  });

  it('defines the demo by the claim, absent on every other token', () => {
    expect(rules).toMatch(/function isDemo\(\)\s*\{\s*return isAuthenticated\(\) && request\.auth\.token\.get\('demo', false\) == true;\s*\}/);
    expect(rules).toMatch(/function canWrite\(ownerUid\)\s*\{\s*return canAccess\(ownerUid\) && !isDemo\(\);\s*\}/);
    expect(rules).toMatch(/function ownerCanWrite\(userId\)\s*\{\s*return isOwner\(userId\) && !isDemo\(\);\s*\}/);
  });

  it('grants no write through a helper that does not refuse the demo', () => {
    const open = writes
      .filter((statement) => statement.condition !== 'false')
      .filter((statement) => /\b(canAccess|isOwner|isMemberOf|isAuthenticated)\(/.test(statement.condition) || !/\b(canWrite|ownerCanWrite)\(/.test(statement.condition))
      .map((statement) => `${statement.operations.join(', ')}: ${statement.condition}`);
    expect(open).toEqual([]);
  });

  it('leaves the reads as they were: the demo reads its own account', () => {
    const narrowed = reads.filter((statement) => /\b(canWrite|ownerCanWrite|isDemo)\(/.test(statement.condition));
    expect(narrowed).toEqual([]);
  });
});
