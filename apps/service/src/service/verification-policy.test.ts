import { describe, test, expect } from 'vitest';
import { evaluatePolicy } from './verification-policy.js';
import type { AllowlistPolicy, AllowlistEntry } from './verification-policy.js';

function makePolicy(entries: AllowlistEntry[]): AllowlistPolicy {
  return { entries };
}

describe('evaluatePolicy', () => {
  // POL-1: Empty allowlist denies all requests (fail-closed, INV-12)
  describe('empty allowlist', () => {
    test('denies any command when allowlist is empty', () => {
      const policy = makePolicy([]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(false);
    });

    test('denial reason mentions fail-closed', () => {
      const policy = makePolicy([]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(false);
      if (result.allowed) return;
      expect(result.reason).toMatch(/empty|fail-closed/i);
    });

    test('denies even a simple no-args command with empty allowlist', () => {
      const policy = makePolicy([]);
      const result = evaluatePolicy(policy, 'ls', []);
      expect(result.allowed).toBe(false);
    });
  });

  // POL-2: Command not in allowlist → denied
  describe('command not in allowlist', () => {
    test('denies command that is not in the allowlist', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'cargo', []);
      expect(result.allowed).toBe(false);
    });

    test('denial reason identifies the denied command', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'cargo', []);
      expect(result.allowed).toBe(false);
      if (result.allowed) return;
      expect(result.reason).toContain('cargo');
    });

    test('denies command with args when command is not in allowlist', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'make', ['build']);
      expect(result.allowed).toBe(false);
    });
  });

  // POL-3: Command in allowlist, no args constraint → allowed regardless of args
  describe('command with no args constraint', () => {
    test('allows command with no args when no args constraint is set', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(true);
    });

    test('allows command with any args when no args constraint is set', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(true);
    });

    test('allows command with multiple args when no args constraint is set', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'npm', ['run', 'build', '--silent']);
      expect(result.allowed).toBe(true);
    });
  });

  // POL-4: Command in allowlist with args constraint → allowed only on exact match
  describe('command with args constraint', () => {
    test('allows command when args match exactly', () => {
      const policy = makePolicy([{ command: 'npm', args: ['test'] }]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(true);
    });

    test('denies command when args do not match', () => {
      const policy = makePolicy([{ command: 'npm', args: ['test'] }]);
      const result = evaluatePolicy(policy, 'npm', ['install']);
      expect(result.allowed).toBe(false);
    });

    test('denies command when args are empty but constraint specifies args', () => {
      const policy = makePolicy([{ command: 'npm', args: ['test'] }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(false);
    });

    test('denies command when request has more args than the constraint', () => {
      const policy = makePolicy([{ command: 'npm', args: ['test'] }]);
      const result = evaluatePolicy(policy, 'npm', ['test', '--coverage']);
      expect(result.allowed).toBe(false);
    });

    test('denies command when request has fewer args than the constraint', () => {
      const policy = makePolicy([{ command: 'npm', args: ['run', 'build'] }]);
      const result = evaluatePolicy(policy, 'npm', ['run']);
      expect(result.allowed).toBe(false);
    });

    test('allows command with empty args constraint when request has no args', () => {
      const policy = makePolicy([{ command: 'npm', args: [] }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(true);
    });

    test('denies command with empty args constraint when request has args', () => {
      const policy = makePolicy([{ command: 'npm', args: [] }]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(false);
    });

    test('allows multi-arg command when all args match positionally', () => {
      const policy = makePolicy([{ command: 'cargo', args: ['test', '--release'] }]);
      const result = evaluatePolicy(policy, 'cargo', ['test', '--release']);
      expect(result.allowed).toBe(true);
    });

    test('denies when arg order differs from constraint', () => {
      const policy = makePolicy([{ command: 'cargo', args: ['test', '--release'] }]);
      const result = evaluatePolicy(policy, 'cargo', ['--release', 'test']);
      expect(result.allowed).toBe(false);
    });
  });

  // POL-5: Multiple entries — first matching entry wins
  describe('multiple allowlist entries', () => {
    test('allows command matching the second entry when first does not match', () => {
      const policy = makePolicy([
        { command: 'npm', args: ['test'] },
        { command: 'npm', args: ['build'] },
      ]);
      const result = evaluatePolicy(policy, 'npm', ['build']);
      expect(result.allowed).toBe(true);
    });

    test('allows command when a later entry has no args constraint', () => {
      const policy = makePolicy([
        { command: 'npm', args: ['test'] },
        { command: 'npm' },
      ]);
      const result = evaluatePolicy(policy, 'npm', ['install']);
      expect(result.allowed).toBe(true);
    });

    test('allows the correct command when multiple different commands are listed', () => {
      const policy = makePolicy([
        { command: 'npm', args: ['test'] },
        { command: 'cargo' },
      ]);
      const resultNpm = evaluatePolicy(policy, 'npm', ['test']);
      const resultCargo = evaluatePolicy(policy, 'cargo', ['build']);
      const resultMake = evaluatePolicy(policy, 'make', []);
      expect(resultNpm.allowed).toBe(true);
      expect(resultCargo.allowed).toBe(true);
      expect(resultMake.allowed).toBe(false);
    });
  });

  // POL-6: Canonicalization — whitespace-trimmed tokens match
  describe('canonicalization', () => {
    test('trims leading/trailing whitespace from request command before matching', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, '  npm  ', ['test']);
      expect(result.allowed).toBe(true);
    });

    test('trims leading/trailing whitespace from request args before matching', () => {
      const policy = makePolicy([{ command: 'npm', args: ['test'] }]);
      const result = evaluatePolicy(policy, 'npm', ['  test  ']);
      expect(result.allowed).toBe(true);
    });

    test('trims leading/trailing whitespace from allowlist command entry', () => {
      const policy = makePolicy([{ command: '  npm  ' }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(true);
    });

    test('trims leading/trailing whitespace from allowlist args entry', () => {
      const policy = makePolicy([{ command: 'npm', args: ['  test  '] }]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(true);
    });

    test('both sides trimmed so they match each other', () => {
      const policy = makePolicy([{ command: '  npm  ', args: ['  test  '] }]);
      const result = evaluatePolicy(policy, '  npm  ', ['  test  ']);
      expect(result.allowed).toBe(true);
    });
  });

  // POL-7: Case sensitivity — "NPM" ≠ "npm"
  describe('case sensitivity', () => {
    test('NPM is not equal to npm — denied when only npm is in allowlist', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'NPM', []);
      expect(result.allowed).toBe(false);
    });

    test('npm is not equal to NPM — denied when only NPM is in allowlist', () => {
      const policy = makePolicy([{ command: 'NPM' }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(false);
    });

    test('Npm is not equal to npm — case folding is not applied', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, 'Npm', []);
      expect(result.allowed).toBe(false);
    });

    test('exact case match is allowed', () => {
      const policy = makePolicy([{ command: 'NPM' }]);
      const result = evaluatePolicy(policy, 'NPM', []);
      expect(result.allowed).toBe(true);
    });

    test('args are also case-sensitive', () => {
      const policy = makePolicy([{ command: 'npm', args: ['TEST'] }]);
      const result = evaluatePolicy(policy, 'npm', ['test']);
      expect(result.allowed).toBe(false);
    });
  });

  // POL-8: Path specificity — "/usr/bin/npm" ≠ "npm"
  describe('path specificity', () => {
    test('/usr/bin/npm is not equal to npm — no path expansion', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, '/usr/bin/npm', []);
      expect(result.allowed).toBe(false);
    });

    test('npm is not equal to /usr/bin/npm — no path expansion', () => {
      const policy = makePolicy([{ command: '/usr/bin/npm' }]);
      const result = evaluatePolicy(policy, 'npm', []);
      expect(result.allowed).toBe(false);
    });

    test('./npm is not equal to npm', () => {
      const policy = makePolicy([{ command: 'npm' }]);
      const result = evaluatePolicy(policy, './npm', []);
      expect(result.allowed).toBe(false);
    });

    test('exact path match works when policy specifies full path', () => {
      const policy = makePolicy([{ command: '/usr/bin/npm' }]);
      const result = evaluatePolicy(policy, '/usr/bin/npm', []);
      expect(result.allowed).toBe(true);
    });
  });
});
