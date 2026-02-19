/**
 * Tests for verification-logging.ts
 *
 * Verification plan from 17.4.x:
 * - Security logs emitted and redacted (no secrets in log payload)
 * - Pre-launch audit write ordering (policy decision logged before process spawn)
 * - No raw args in audit entries (commandId contains allowlist identifier only)
 * - Correct event names and log levels for allowed vs denied decisions
 */

import { describe, test, expect, vi } from 'vitest';
import { logPolicyDecision, logTerminalState } from './verification-logging.js';
import type { AuditEntry } from './verification-logging.js';
import type { Logger } from './types.js';

// ========================================================================
// Test utilities
// ========================================================================

type LogCall = { level: string; obj: object; msg?: string };

function createMockLogger(): { logger: Logger; calls: LogCall[] } {
  const calls: LogCall[] = [];
  return {
    logger: {
      info: (obj: object, msg?: string) => { calls.push({ level: 'info', obj, msg }); },
      warn: (obj: object, msg?: string) => { calls.push({ level: 'warn', obj, msg }); },
      error: (obj: object, msg?: string) => { calls.push({ level: 'error', obj, msg }); },
    },
    calls,
  };
}

const FIXED_NOW = '2026-02-19T10:00:00.000Z';
const fixedClock = () => FIXED_NOW;

const SESSION_ID = 'session-abc-123';
const RUN_ID = '550e8400-e29b-41d4-a716-446655440000';
const COMMAND_ID = 'npm'; // allowlist identifier — executable name only, never "npm test --token=X"

// ========================================================================
// logPolicyDecision — allowed path
// ========================================================================

describe('logPolicyDecision — allowed', () => {
  test('VL-1: logs at info level for allowed decision', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });

    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('info');
  });

  test('VL-2: audit entry contains required fields for allowed decision', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });

    const entry = calls[0].obj as AuditEntry;
    expect(entry.timestamp).toBe(FIXED_NOW);
    expect(entry.sessionId).toBe(SESSION_ID);
    expect(entry.runId).toBe(RUN_ID);
    expect(entry.commandId).toBe(COMMAND_ID);
    expect(entry.policyDecision).toBe('allowed');
    expect(entry.event).toBe('verification.policy.decision');
    expect(entry.terminalState).toBeUndefined();
  });

  test('VL-3: log message is a non-empty string for allowed decision', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });

    expect(typeof calls[0].msg).toBe('string');
    expect(calls[0].msg!.length).toBeGreaterThan(0);
  });
});

// ========================================================================
// logPolicyDecision — denied path
// ========================================================================

describe('logPolicyDecision — denied', () => {
  test('VL-4: logs at warn level for denied decision', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'denied', { now: fixedClock });

    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('warn');
  });

  test('VL-5: audit entry contains required fields for denied decision', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'denied', { now: fixedClock });

    const entry = calls[0].obj as AuditEntry;
    expect(entry.timestamp).toBe(FIXED_NOW);
    expect(entry.sessionId).toBe(SESSION_ID);
    expect(entry.runId).toBe(RUN_ID);
    expect(entry.commandId).toBe(COMMAND_ID);
    expect(entry.policyDecision).toBe('denied');
    expect(entry.event).toBe('verification.policy.decision');
  });
});

// ========================================================================
// Security: no raw args in log payload
// ========================================================================

describe('Security: no raw args or sensitive data in audit entries', () => {
  test('VL-6: commandId must not contain raw arg strings — only executable identifier', () => {
    const { logger, calls } = createMockLogger();
    // The commandId should be the allowlist entry identifier ("npm"), not the full
    // command line ("npm install --token=SECRET_TOKEN_VALUE").
    const allowlistId = 'npm'; // This is what the caller MUST pass — not the full command

    logPolicyDecision(logger, SESSION_ID, RUN_ID, allowlistId, 'denied', { now: fixedClock });

    const logString = JSON.stringify(calls);
    // Verify no sensitive arg values leaked through
    expect(logString).not.toContain('--token');
    expect(logString).not.toContain('SECRET');
    // The commandId is the allowlist identifier only
    const entry = calls[0].obj as AuditEntry;
    expect(entry.commandId).toBe('npm');
  });

  test('VL-7: log payload contains no unexpected fields beyond AuditEntry schema', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });

    const entry = calls[0].obj as Record<string, unknown>;
    const allowedKeys = new Set(['timestamp', 'sessionId', 'runId', 'commandId', 'policyDecision', 'terminalState', 'event']);
    const actualKeys = Object.keys(entry);
    for (const key of actualKeys) {
      expect(allowedKeys.has(key)).toBe(true);
    }
  });

  test('VL-8: denied entry contains no subprocess output or stderr content', () => {
    const { logger, calls } = createMockLogger();
    // Even if a subprocess had previously produced output, that must not
    // appear in the policy-denial audit entry.
    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'denied', { now: fixedClock });

    const logString = JSON.stringify(calls);
    // No subprocess-related fields
    expect(logString).not.toContain('stdout');
    expect(logString).not.toContain('stderr');
    expect(logString).not.toContain('exitCode');
  });
});

// ========================================================================
// Pre-launch audit write ordering
// ========================================================================

describe('Pre-launch audit ordering', () => {
  test('VL-9: logPolicyDecision is synchronous — logger is called before caller proceeds', () => {
    // logPolicyDecision is a synchronous function. This test verifies that
    // the logger call completes within the synchronous execution frame,
    // ensuring audit write ordering (policy decision logged before any I/O).
    const callOrder: string[] = [];

    const orderedLogger: Logger = {
      info: (obj, msg) => {
        callOrder.push('audit-log');
        void obj; void msg;
      },
      warn: (obj, msg) => {
        callOrder.push('audit-log');
        void obj; void msg;
      },
      error: (obj, msg) => {
        callOrder.push('audit-log');
        void obj; void msg;
      },
    };

    logPolicyDecision(orderedLogger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });
    callOrder.push('after-log-call');

    // audit-log must appear before after-log-call
    expect(callOrder[0]).toBe('audit-log');
    expect(callOrder[1]).toBe('after-log-call');
  });
});

// ========================================================================
// logTerminalState
// ========================================================================

describe('logTerminalState — success', () => {
  test('VL-10: logs at info level for success terminal state', () => {
    const { logger, calls } = createMockLogger();

    logTerminalState(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'success', { now: fixedClock });

    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('info');
  });

  test('VL-11: audit entry contains terminalState for terminal events', () => {
    const { logger, calls } = createMockLogger();

    logTerminalState(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'success', { now: fixedClock });

    const entry = calls[0].obj as AuditEntry;
    expect(entry.terminalState).toBe('success');
    expect(entry.event).toBe('verification.run.terminal');
    expect(entry.policyDecision).toBe('allowed');
    expect(entry.sessionId).toBe(SESSION_ID);
    expect(entry.runId).toBe(RUN_ID);
    expect(entry.commandId).toBe(COMMAND_ID);
    expect(entry.timestamp).toBe(FIXED_NOW);
  });
});

describe('logTerminalState — failure states', () => {
  test.each([
    { state: 'failure' as const, expectedLevel: 'warn' },
    { state: 'timeout' as const, expectedLevel: 'warn' },
    { state: 'cancelled' as const, expectedLevel: 'warn' },
  ])('VL-12: $state → $expectedLevel level', ({ state, expectedLevel }) => {
    const { logger, calls } = createMockLogger();

    logTerminalState(logger, SESSION_ID, RUN_ID, COMMAND_ID, state, { now: fixedClock });

    expect(calls[0].level).toBe(expectedLevel);
    const entry = calls[0].obj as AuditEntry;
    expect(entry.terminalState).toBe(state);
  });

  test('VL-13: terminal state entry contains no subprocess content', () => {
    const { logger, calls } = createMockLogger();

    logTerminalState(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'failure', { now: fixedClock });

    const logString = JSON.stringify(calls);
    expect(logString).not.toContain('stdout');
    expect(logString).not.toContain('stderr');
    expect(logString).not.toContain('exitCode');
  });
});

// ========================================================================
// Clock injection / determinism
// ========================================================================

describe('Clock injection', () => {
  test('VL-14: uses injected clock for timestamp', () => {
    const { logger, calls } = createMockLogger();
    const customNow = () => '2026-01-01T00:00:00.000Z';

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: customNow });

    const entry = calls[0].obj as AuditEntry;
    expect(entry.timestamp).toBe('2026-01-01T00:00:00.000Z');
  });

  test('VL-15: uses system clock when no clock provided (smoke test)', () => {
    const { logger, calls } = createMockLogger();

    // Should not throw when no clock is provided
    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed');

    const entry = calls[0].obj as AuditEntry;
    // Timestamp should be a valid ISO 8601 string
    expect(() => new Date(entry.timestamp)).not.toThrow();
    expect(new Date(entry.timestamp).getFullYear()).toBeGreaterThanOrEqual(2026);
  });

  test('VL-16: repeated calls with fixed clock produce identical timestamps', () => {
    const { logger, calls } = createMockLogger();

    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });
    logPolicyDecision(logger, SESSION_ID, RUN_ID, COMMAND_ID, 'denied', { now: fixedClock });

    const t1 = (calls[0].obj as AuditEntry).timestamp;
    const t2 = (calls[1].obj as AuditEntry).timestamp;
    expect(t1).toBe(FIXED_NOW);
    expect(t2).toBe(FIXED_NOW);
  });
});

// ========================================================================
// Spy-based pre-launch ordering test (verification plan criterion)
// ========================================================================

describe('Spy-based pre-launch audit ordering (verification plan criterion)', () => {
  test('VL-17: audit call precedes process spawn (mock spawn captures ordering)', () => {
    // This test uses a spy on Logger to assert audit call precedes process spawn.
    // The "spawn" is mocked to capture ordering — logPolicyDecision must complete
    // before any spawn operation begins (SR-7.1, ADR-002 §5 pre-launch ordering).

    const callOrder: string[] = [];

    const spyLogger: Logger = {
      info: vi.fn((_obj, _msg) => {
        callOrder.push('audit');
      }),
      warn: vi.fn((_obj, _msg) => {
        callOrder.push('audit');
      }),
      error: vi.fn((_obj, _msg) => {
        callOrder.push('audit');
      }),
    };

    // Simulate the pre-launch sequence:
    // 1. Log policy decision (audit)
    // 2. Spawn process (mock)
    logPolicyDecision(spyLogger, SESSION_ID, RUN_ID, COMMAND_ID, 'allowed', { now: fixedClock });
    callOrder.push('spawn'); // mock spawn — occurs after audit

    expect(callOrder).toEqual(['audit', 'spawn']);
    expect(spyLogger.info).toHaveBeenCalledTimes(1);
  });
});
