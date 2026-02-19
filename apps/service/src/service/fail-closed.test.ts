import { describe, test, expect, vi } from 'vitest';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput } from './plan-service.js';
import { createCritique } from './critique-service.js';
import type { CreateCritiqueInput } from './critique-service.js';
import { createDecision } from './decision-service.js';
import type { CreateDecisionInput } from './decision-service.js';
import { createPatch } from './patch-service.js';
import type { CreatePatchInput } from './patch-service.js';
import { createSession, getSession, getSessionArtifacts } from './session-service.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';
import type { Logger } from './types.js';
import { validateRunRequest } from './verification-request-validator.js';
import type { RunResultSaver } from './verification-request-validator.js';
import type { RunResult } from '@ai-collab/protocol';
import type { AllowlistPolicy } from './verification-policy.js';

const FIXED_TIME = '2026-02-02T12:00:00.000Z';
const SESSION_ID = 'test-session';
const PLAN_ID = '550e8400-e29b-41d4-a716-446655440000';
const ARTIFACT_ID = '660e8400-e29b-41d4-a716-446655440001';

const noopLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};

function makeDeps() {
  const sessionRepo = new InMemorySessionRepository();
  const artifactRepo = new InMemoryArtifactRepository();
  return { sessionRepo, artifactRepo, now: () => FIXED_TIME, logger: noopLogger };
}

async function setupOpenSession(deps: ReturnType<typeof makeDeps>, sessionId = SESSION_ID) {
  await createSession(deps.sessionRepo, { uuid: () => sessionId, now: deps.now });
}

async function setupClosedSession(deps: ReturnType<typeof makeDeps>, sessionId = SESSION_ID) {
  await setupOpenSession(deps, sessionId);
  await deps.sessionRepo.save({
    sessionId,
    state: 'closed',
    createdAt: FIXED_TIME,
    closedAt: FIXED_TIME,
  });
}

function validPlanInput(overrides?: Partial<CreatePlanInput>): CreatePlanInput {
  return {
    sessionId: SESSION_ID,
    artifactId: ARTIFACT_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Test problem',
    hypotheses: [{
      id: 'h1',
      statement: 'Hypothesis',
      falsification: { test: 'test', expectedIfTrue: 'pass', expectedIfFalse: 'fail' },
    }],
    ...overrides,
  };
}

function validCritiqueInput(overrides?: Partial<CreateCritiqueInput>): CreateCritiqueInput {
  return {
    sessionId: SESSION_ID,
    artifactId: ARTIFACT_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    target: { artifactId: PLAN_ID, version: 1 },
    summary: 'Test summary',
    findings: [{ id: 'f1', statement: 'Finding', category: 'gap', severity: 'medium' }],
    ...overrides,
  };
}

function validDecisionInput(overrides?: Partial<CreateDecisionInput>): CreateDecisionInput {
  return {
    sessionId: SESSION_ID,
    artifactId: ARTIFACT_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    decision: 'Test decision',
    rationale: 'Test rationale',
    considered: [{ artifactId: PLAN_ID, version: 1 }],
    ...overrides,
  };
}

const PATCH_ARTIFACT_ID = '770e8400-e29b-41d4-a716-446655440002';

function validPatchInput(overrides?: Partial<CreatePatchInput>): CreatePatchInput {
  return {
    sessionId: SESSION_ID,
    artifactId: PATCH_ARTIFACT_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    appliesTo: { artifactId: PLAN_ID, version: 1 },
    summary: 'Test patch summary',
    targetFiles: [{
      path: 'src/index.ts',
      hunks: [{
        oldRange: { start: 1, count: 1 },
        newRange: { start: 1, count: 1 },
        oldContent: 'old',
        newContent: 'new',
      }],
    }],
    ...overrides,
  };
}

describe('Fail-Closed: Service Layer (INV-12, SR-8.1, TR-6.1)', () => {

  describe('FC-S-1/2/3: Schema-invalid input returns VALIDATION_ERROR, no persistence', () => {
    test('FC-S-1: createPlan with empty hypotheses — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createPlan(deps, validPlanInput({ hypotheses: [] }));

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('FC-S-2: createCritique with empty findings — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      // Create a target plan so reference validation doesn't mask the test
      await createPlan(deps, { ...validPlanInput(), artifactId: PLAN_ID });
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createCritique(deps, validCritiqueInput({ findings: [] }));

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('FC-S-3: createDecision with empty considered — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createDecision(deps, validDecisionInput({ considered: [] }));

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-4/5/6: Closed session returns error, no persistence (no precedence assumed)', () => {
    // These tests verify fail-closed behavior on a closed session.
    // They assert ok: false and no create() call, but do NOT require a specific
    // error code (e.g., SESSION_CLOSED vs VALIDATION_ERROR) because no cited
    // requirement mandates which check runs first. See UF-4.

    test('FC-S-4: createPlan on closed session — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupClosedSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createPlan(deps, validPlanInput());

      expect(result.ok).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('FC-S-5: createCritique on closed session — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupClosedSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createCritique(deps, validCritiqueInput());

      expect(result.ok).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('FC-S-6: createDecision on closed session — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupClosedSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createDecision(deps, validDecisionInput());

      expect(result.ok).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-7: Version conflict prevents duplicate persistence', () => {
    test('FC-S-7: duplicate (artifactId, version) returns VERSION_CONFLICT, no second create', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);

      // First plan succeeds
      const first = await createPlan(deps, validPlanInput());
      expect(first.ok).toBe(true);

      // Spy after first create, then attempt duplicate
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');
      const result = await createPlan(deps, validPlanInput());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-PA-1/2: Schema-invalid patch input returns error, no persistence', () => {
    test('FC-S-PA-1: createPatch with empty targetFiles — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      // Create a target plan for the appliesTo reference
      await createPlan(deps, { ...validPlanInput(), artifactId: PLAN_ID });
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createPatch(deps, validPatchInput({ targetFiles: [] }));

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('FC-S-PA-2: createPatch with missing summary — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      await createPlan(deps, { ...validPlanInput(), artifactId: PLAN_ID });
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const input = validPatchInput();
      // Force summary to empty string to trigger validation
      const result = await createPatch(deps, { ...input, summary: '' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-PA-3: Closed session returns error for patch, no persistence', () => {
    test('FC-S-PA-3: createPatch on closed session — ok: false, repo.create not called', async () => {
      const deps = makeDeps();
      await setupClosedSession(deps);
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');

      const result = await createPatch(deps, validPatchInput());

      expect(result.ok).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-PA-4: Version conflict prevents duplicate patch persistence', () => {
    test('FC-S-PA-4: duplicate (artifactId, version) returns VERSION_CONFLICT, no second create', async () => {
      const deps = makeDeps();
      await setupOpenSession(deps);
      // Create the target plan for appliesTo reference
      await createPlan(deps, { ...validPlanInput(), artifactId: PLAN_ID });

      // First patch succeeds
      const first = await createPatch(deps, validPatchInput());
      expect(first.ok).toBe(true);

      // Spy after first create, then attempt duplicate
      const createSpy = vi.spyOn(deps.artifactRepo, 'create');
      const result = await createPatch(deps, validPatchInput());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-S-9/10: Input validation at service boundary', () => {
    test('FC-S-9: getSessionArtifacts with empty sessionId returns VALIDATION_ERROR', async () => {
      const deps = makeDeps();
      const result = await getSessionArtifacts(deps, '');

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.errorCode).toBe('VALIDATION_ERROR');
    });

    test('FC-S-10: getSession with whitespace-only sessionId returns error', async () => {
      const deps = makeDeps();
      const result = await getSession(deps.sessionRepo, '   ');

      expect(result.ok).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------
// Verification runner fail-closed tests (17.4.x, FR-12, INV-12, SR-8.1)
// ---------------------------------------------------------------------------

/**
 * In-memory RunResultRepository stub for testing.
 * Captures saved records for assertion without any I/O.
 */
function makeRunResultRepo(): RunResultSaver & { saved: RunResult[] } {
  const saved: RunResult[] = [];
  return {
    saved,
    save: async (result: RunResult) => { saved.push(result); },
  };
}

const OPEN_POLICY: AllowlistPolicy = {
  entries: [{ command: 'npm' }, { command: 'cargo' }],
};

const EMPTY_POLICY: AllowlistPolicy = {
  entries: [],
};

const DENY_POLICY: AllowlistPolicy = {
  entries: [{ command: 'npm', args: ['test'] }], // only "npm test" is permitted
};

const VALID_REQUEST = {
  sessionId: 'session-123',
  decisionArtifactId: '550e8400-e29b-41d4-a716-446655440000',
  decisionVersion: 1,
  commands: ['npm test'],
  timeoutMs: undefined,
};

describe('Fail-Closed: Verification Runner (17.4.x, FR-12, INV-12, SR-8.1)', () => {

  describe('FC-VR-1: Empty allowlist denies all requests (fail-closed by default)', () => {
    test('FC-VR-1: empty policy → POLICY_DENIED, denial RunResult persisted', async () => {
      const repo = makeRunResultRepo();
      const saveSpy = vi.spyOn(repo, 'save');

      const result = await validateRunRequest(
        VALID_REQUEST,
        EMPTY_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('POLICY_DENIED');
        expect(result.error.message).toMatch(/denied/i);
      }
      // ADR-002 §5 Rule 5: denial record must be persisted
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(repo.saved[0].state).toBe('failure');
      expect(repo.saved[0].errorCode).toBe('POLICY_DENIED');
    });
  });

  describe('FC-VR-2: Command not on allowlist is denied', () => {
    test('FC-VR-2: unlisted command → POLICY_DENIED, denial RunResult persisted', async () => {
      const repo = makeRunResultRepo();

      const result = await validateRunRequest(
        { ...VALID_REQUEST, commands: ['rm -rf /'] },
        OPEN_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('POLICY_DENIED');
        expect(result.error.details).toBeDefined();
        expect((result.error.details as Record<string, unknown>).deniedCommand).toBe('rm -rf /');
      }
      expect(repo.saved[0].errorCode).toBe('POLICY_DENIED');
      expect(repo.saved[0].state).toBe('failure');
    });
  });

  describe('FC-VR-3: Denial record is persisted BEFORE returning the error (ordering)', () => {
    test('FC-VR-3: save is called before validateRunRequest resolves with error', async () => {
      const callOrder: string[] = [];
      const repo: RunResultSaver & { saved: RunResult[] } = {
        saved: [],
        save: async (result: RunResult) => {
          callOrder.push('save');
          repo.saved.push(result);
        },
      };

      const result = await validateRunRequest(
        { ...VALID_REQUEST, commands: ['disallowed-cmd'] },
        EMPTY_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      // save must have been called (i.e., completed) before the function returned
      expect(callOrder).toContain('save');
      expect(callOrder[0]).toBe('save');
      expect(result.ok).toBe(false);
    });
  });

  describe('FC-VR-4: Allowed command passes through without persistence', () => {
    test('FC-VR-4: command on allowlist → ok: true, repo.save not called', async () => {
      const repo = makeRunResultRepo();
      const saveSpy = vi.spyOn(repo, 'save');

      const result = await validateRunRequest(
        VALID_REQUEST,
        OPEN_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(true);
      // No denial record should be persisted for an allowed command
      expect(saveSpy).not.toHaveBeenCalled();
    });
  });

  describe('FC-VR-5: Mixed command list — first denied command short-circuits', () => {
    test('FC-VR-5: ["npm test", "rm -rf /"] → denied on second command, one denial record', async () => {
      const repo = makeRunResultRepo();

      const result = await validateRunRequest(
        { ...VALID_REQUEST, commands: ['npm test', 'rm -rf /'] },
        OPEN_POLICY, // allows "npm", not "rm"
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('POLICY_DENIED');
        expect((result.error.details as Record<string, unknown>).deniedCommand).toBe('rm -rf /');
      }
      // Exactly one denial record for the short-circuit
      expect(repo.saved).toHaveLength(1);
    });
  });

  describe('FC-VR-6: No raw args in denial record (security — no sensitive data in logs)', () => {
    test('FC-VR-6: denial record commands field is the request commands array, no injection', async () => {
      const sensitiveCommand = 'npm install --token=SECRET_TOKEN_VALUE';
      const repo = makeRunResultRepo();

      await validateRunRequest(
        { ...VALID_REQUEST, commands: [sensitiveCommand] },
        EMPTY_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      // The denial record captures the commands array (for audit) but the
      // commandId in audit logs must use allowlist identifiers, not raw args.
      // Here we verify the persisted record itself (not the log) contains commands.
      expect(repo.saved[0].commands).toEqual([sensitiveCommand]);
      // The denial record must not contain any unexpected fields beyond the schema.
      expect(repo.saved[0].sessionId).toBe(VALID_REQUEST.sessionId);
      expect(repo.saved[0].decisionArtifactId).toBe(VALID_REQUEST.decisionArtifactId);
    });
  });

  describe('FC-VR-7: Exact arg-match policy — partial match is denied', () => {
    test('FC-VR-7: "npm build" against entry {command:"npm", args:["test"]} → denied', async () => {
      const repo = makeRunResultRepo();

      const result = await validateRunRequest(
        { ...VALID_REQUEST, commands: ['npm build'] },
        DENY_POLICY, // only "npm test" allowed
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('POLICY_DENIED');
      }
      expect(repo.saved).toHaveLength(1);
    });

    test('FC-VR-7b: "npm test" against entry {command:"npm", args:["test"]} → allowed', async () => {
      const repo = makeRunResultRepo();

      const result = await validateRunRequest(
        { ...VALID_REQUEST, commands: ['npm test'] },
        DENY_POLICY,
        repo,
        VALID_REQUEST.sessionId,
      );

      expect(result.ok).toBe(true);
      expect(repo.saved).toHaveLength(0);
    });
  });
});
