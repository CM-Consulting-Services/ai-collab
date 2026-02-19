import { describe, test, expect, vi } from 'vitest';
import { validateRunRequest } from './verification-request-validator.js';
import type { RunResultSaver, ValidatedRunRequest } from './verification-request-validator.js';
import type { AllowlistPolicy } from './verification-policy.js';
import type { VerificationRunRequest, RunResult } from '@ai-collab/protocol';

// Fixed test values
const FIXED_TIME_START = '2026-02-19T10:00:00.000Z';
const FIXED_TIME_END = '2026-02-19T10:00:00.001Z';
const FIXED_UUID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const SESSION_ID = 'test-session-123';

function makePolicy(commands: string[]): AllowlistPolicy {
  return {
    entries: commands.map(cmd => ({ command: cmd })),
  };
}

function makePolicyWithArgs(entries: Array<{ command: string; args?: string[] }>): AllowlistPolicy {
  return { entries };
}

function makeRequest(overrides?: Partial<VerificationRunRequest>): VerificationRunRequest {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: '550e8400-e29b-41d4-a716-446655440000',
    decisionVersion: 1,
    commands: ['npm test'],
    ...overrides,
  };
}

function makeRepo(savedResults: RunResult[] = []): RunResultSaver {
  return {
    save: async (result: RunResult) => {
      savedResults.push(result);
    },
  };
}

// Clock counter for deterministic now() with two different return values
function makeTwoShotClock(first: string, second: string): () => string {
  let count = 0;
  return () => {
    count++;
    return count === 1 ? first : second;
  };
}

describe('validateRunRequest', () => {
  // VRV-1: Valid request with permitted command → returns ValidatedRunRequest
  describe('valid requests — permitted commands', () => {
    test('returns ok: true with ValidatedRunRequest when command is permitted', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
    });

    test('ValidatedRunRequest contains all fields from request', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({
        commands: ['npm test'],
        decisionVersion: 3,
        timeoutMs: 30000,
      });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const validated: ValidatedRunRequest = result.data;
      expect(validated.sessionId).toBe(SESSION_ID);
      expect(validated.decisionArtifactId).toBe(request.decisionArtifactId);
      expect(validated.decisionVersion).toBe(3);
      expect(validated.commands).toEqual(['npm test']);
      expect(validated.timeoutMs).toBe(30000);
    });

    test('returns ok: true with undefined timeoutMs when not specified', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.timeoutMs).toBeUndefined();
    });

    test('no RunResult is persisted when command is permitted', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['npm test'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(savedResults).toHaveLength(0);
    });

    test('allows multiple permitted commands in a single request', async () => {
      const policy = makePolicy(['npm', 'cargo']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['npm test', 'cargo build'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
    });
  });

  // VRV-2: Denied request → returns POLICY_DENIED error AND RunResult is persisted
  describe('denied requests — policy denials', () => {
    test('returns ok: false with POLICY_DENIED errorCode when command is denied', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['cargo build'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
    });

    test('denial error message mentions the denied command', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['cargo build'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.message).toContain('cargo');
    });

    test('persists exactly one RunResult on denial (ADR-002 §5 Rule 5)', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults).toHaveLength(1);
    });

    // VRV-3: Denial RunResult has correct fields
    test('denial RunResult has state: failure', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.state).toBe('failure');
    });

    test('denial RunResult has errorCode: POLICY_DENIED', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.errorCode).toBe('POLICY_DENIED');
    });

    test('denial RunResult contains the commands from the request', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.commands).toEqual(['cargo build']);
    });

    test('denial RunResult has startedAt timestamp', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.startedAt).toBe(FIXED_TIME_START);
    });

    test('denial RunResult has completedAt timestamp', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.completedAt).toBeDefined();
      expect(typeof savedResults[0]?.completedAt).toBe('string');
    });

    test('denial RunResult has correct sessionId and decisionArtifactId', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({
        commands: ['cargo build'],
        sessionId: SESSION_ID,
        decisionArtifactId: '550e8400-e29b-41d4-a716-446655440000',
      });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.sessionId).toBe(SESSION_ID);
      expect(savedResults[0]?.decisionArtifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
    });

    test('denial RunResult has a runId (UUID)', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.runId).toBe(FIXED_UUID);
    });

    test('denial RunResult has empty outputs array (no execution occurred)', async () => {
      const policy = makePolicy(['npm']);
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(savedResults[0]?.outputs).toEqual([]);
    });
  });

  // VRV-4: Validation short-circuits before runner is invoked
  describe('short-circuit behavior', () => {
    test('stops at the first denied command and does not check subsequent commands', async () => {
      const policy = makePolicy(['npm']); // only npm allowed
      const savedResults: RunResult[] = [];
      const repo = makeRepo(savedResults);

      // First command is denied, second would be allowed
      const request = makeRequest({ commands: ['cargo build', 'npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
      // Exactly one RunResult persisted (not two — short-circuited)
      expect(savedResults).toHaveLength(1);
    });

    test('RunResult is persisted before the error is returned to the caller', async () => {
      const policy = makePolicy([]);
      const persistOrder: string[] = [];
      const repo: RunResultSaver = {
        save: async () => {
          persistOrder.push('persisted');
        },
      };
      const request = makeRequest({ commands: ['npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      // If ok: false, then persist happened before return
      expect(result.ok).toBe(false);
      expect(persistOrder).toContain('persisted');
    });

    test('repo.save is called exactly once on denial', async () => {
      const policy = makePolicy(['npm']);
      const saveSpy = vi.fn(() => Promise.resolve());
      const repo: RunResultSaver = { save: saveSpy };
      const request = makeRequest({ commands: ['cargo build'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(saveSpy).toHaveBeenCalledTimes(1);
    });

    test('repo.save is never called when request is permitted', async () => {
      const policy = makePolicy(['npm']);
      const saveSpy = vi.fn(() => Promise.resolve());
      const repo: RunResultSaver = { save: saveSpy };
      const request = makeRequest({ commands: ['npm test'] });

      await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(saveSpy).not.toHaveBeenCalled();
    });
  });

  // VRV-5: Empty allowlist denies all
  describe('empty allowlist behavior', () => {
    test('empty allowlist denies any request', async () => {
      const policy = makePolicy([]);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
    });
  });

  // VRV-6: Command canonicalization (VR-6)
  describe('command canonicalization (VR-6)', () => {
    test('trims whitespace from command before policy check', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      // "  npm  test" — after trim+split: executable="npm", args=["test"]
      const request = makeRequest({ commands: ['  npm  test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
    });

    test('case sensitivity preserved — NPM is not npm', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['NPM test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
    });

    test('path-qualified commands are denied when allowlist has bare name', async () => {
      const policy = makePolicy(['npm']);
      const repo = makeRepo();
      const request = makeRequest({ commands: ['/usr/bin/npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
    });
  });

  // VRV-7: Policy with args constraint
  describe('policy with args constraint from request validator', () => {
    test('allows command when policy entry has matching args constraint', async () => {
      const policy = makePolicyWithArgs([{ command: 'npm', args: ['test'] }]);
      const repo = makeRepo();
      // "npm test" → executable="npm", args=["test"]
      const request = makeRequest({ commands: ['npm test'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: () => FIXED_TIME_START,
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(true);
    });

    test('denies command when policy entry args constraint does not match', async () => {
      const policy = makePolicyWithArgs([{ command: 'npm', args: ['test'] }]);
      const repo = makeRepo();
      // "npm install" → executable="npm", args=["install"]
      const request = makeRequest({ commands: ['npm install'] });

      const result = await validateRunRequest(request, policy, repo, SESSION_ID, {
        now: makeTwoShotClock(FIXED_TIME_START, FIXED_TIME_END),
        uuid: () => FIXED_UUID,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('POLICY_DENIED');
    });
  });
});
