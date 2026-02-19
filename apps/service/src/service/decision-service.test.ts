import { describe, test, expect, beforeEach } from 'vitest';
import { DecisionArtifact } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';
import { createDecision, updateDecision } from './decision-service.js';
import type { CreateDecisionInput, CreateDecisionDeps, UpdateDecisionDeps, AuditLogService, DecisionSupersessionEvent } from './decision-service.js';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput } from './plan-service.js';
import { createCritique } from './critique-service.js';
import type { CreateCritiqueInput } from './critique-service.js';
import { InMemorySessionRepository, InMemoryArtifactRepository, InMemoryRunResultRepository } from '../repository/index.js';
import type { ArtifactRepository, RepositoryResult, RepositoryErrorCode } from '../repository/index.js';
import type { RunResultRepository } from '../repository/run-result-repository.js';
import { createSession } from './session-service.js';
import type { Logger } from './types.js';

const FIXED_TIME = '2026-02-02T12:00:00.000Z';

interface LogCall {
  level: 'info' | 'warn' | 'error';
  obj: object;
  msg?: string;
}

function createMockLogger(): { logger: Logger; calls: LogCall[] } {
  const calls: LogCall[] = [];
  return {
    logger: {
      info: (obj: object, msg?: string) => calls.push({ level: 'info', obj, msg }),
      warn: (obj: object, msg?: string) => calls.push({ level: 'warn', obj, msg }),
      error: (obj: object, msg?: string) => calls.push({ level: 'error', obj, msg }),
    },
    calls,
  };
}
const TARGET_PLAN_ID = '660e8400-e29b-41d4-a716-446655440000';
const TARGET_CRITIQUE_ID = '770e8400-e29b-41d4-a716-446655440000';
const DECISION_ID = '550e8400-e29b-41d4-a716-446655440000';

function targetPlanInput(): CreatePlanInput {
  return {
    sessionId: 'test-session',
    artifactId: TARGET_PLAN_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Target problem',
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Test check',
        expectedIfTrue: 'True result',
        expectedIfFalse: 'False result',
      },
    }],
  };
}

function targetCritiqueInput(): CreateCritiqueInput {
  return {
    sessionId: 'test-session',
    artifactId: TARGET_CRITIQUE_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    target: { artifactId: TARGET_PLAN_ID, version: 1 },
    summary: 'Plan needs improvement',
    findings: [{
      id: 'f1',
      category: 'gap',
      statement: 'Missing error handling',
      severity: 'medium',
    }],
  };
}

function validDecisionInput(overrides?: Partial<CreateDecisionInput>): CreateDecisionInput {
  return {
    sessionId: 'test-session',
    artifactId: DECISION_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    decision: 'Proceed with hypothesis h1',
    rationale: 'Evidence supports the connection pool theory',
    considered: [{ artifactId: TARGET_PLAN_ID, version: 1 }],
    ...overrides,
  };
}

async function setupOpenSession(
  sessionRepo: InMemorySessionRepository,
  sessionId: string = 'test-session'
): Promise<void> {
  await createSession(sessionRepo, {
    uuid: () => sessionId,
    now: () => FIXED_TIME,
  });
}

async function setupClosedSession(
  sessionRepo: InMemorySessionRepository,
  sessionId: string = 'test-session'
): Promise<void> {
  await setupOpenSession(sessionRepo, sessionId);
  await sessionRepo.save({
    sessionId,
    state: 'closed',
    createdAt: FIXED_TIME,
    closedAt: FIXED_TIME,
  });
}

describe('createDecision', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let deps: CreateDecisionDeps;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    deps = { sessionRepo, artifactRepo, now: () => FIXED_TIME };
    await setupOpenSession(sessionRepo);
    await createPlan(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      targetPlanInput()
    );
  });

  // SVC-D1: valid decision with required fields yields ok: true
  test('valid decision with required fields yields ok: true', async () => {
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe(DECISION_ID);
    expect(result.data.sessionId).toBe('test-session');
    expect(result.data.version).toBe(1);
    expect(result.data.artifactType).toBe('decision');
    expect(result.data.decision).toBe('Proceed with hypothesis h1');
    expect(result.data.rationale).toBe('Evidence supports the connection pool theory');
    expect(result.data.considered).toEqual([{ artifactId: TARGET_PLAN_ID, version: 1 }]);
  });

  // SVC-D2: optional fields preserved (tags, metadata)
  test('optional fields (tags, metadata) preserved', async () => {
    const input = validDecisionInput({
      tags: ['approved', 'phase-1'],
      metadata: { approver: 'human' },
    });
    const result = await createDecision(deps, input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tags).toEqual(['approved', 'phase-1']);
    expect(result.data.metadata).toEqual({ approver: 'human' });
  });

  // SVC-D3: non-existent sessionId yields NOT_FOUND
  test('non-existent sessionId yields NOT_FOUND', async () => {
    const result = await createDecision(deps, validDecisionInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-D4: non-existent considered artifactId yields REFERENCE_INVALID
  test('non-existent considered artifactId yields REFERENCE_INVALID', async () => {
    const result = await createDecision(deps, validDecisionInput({
      considered: [{ artifactId: '880e8400-e29b-41d4-a716-446655440000', version: 1 }],
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-D5: considered artifact in different session yields REFERENCE_INVALID
  test('considered artifact in different session yields REFERENCE_INVALID', async () => {
    const otherSessionId = 'other-session';
    await setupOpenSession(sessionRepo, otherSessionId);
    const otherPlanId = '880e8400-e29b-41d4-a716-446655440000';
    await createPlan(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      {
        ...targetPlanInput(),
        sessionId: otherSessionId,
        artifactId: otherPlanId,
      }
    );

    const result = await createDecision(deps, validDecisionInput({
      considered: [{ artifactId: otherPlanId, version: 1 }],
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-D6: closed session yields SESSION_CLOSED
  test('closed session yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-D7: empty considered array yields VALIDATION_ERROR
  test('empty considered array yields VALIDATION_ERROR', async () => {
    const result = await createDecision(deps, validDecisionInput({ considered: [] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-D8: duplicate (artifactId, version) yields VERSION_CONFLICT
  test('duplicate (artifactId, version) yields VERSION_CONFLICT', async () => {
    const input = validDecisionInput();
    const first = await createDecision(deps, input);
    expect(first.ok).toBe(true);

    const second = await createDecision(deps, input);
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // SVC-D9: second decision with different artifactId succeeds
  test('second decision with different artifactId succeeds', async () => {
    await createDecision(deps, validDecisionInput());
    const result = await createDecision(deps, validDecisionInput({
      artifactId: '440e8400-e29b-41d4-a716-446655440000',
    }));
    expect(result.ok).toBe(true);
  });

  // SVC-D10: createdAt matches injected now()
  test('createdAt matches injected now()', async () => {
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-D11: artifactType is 'decision'
  test('artifactType is decision', async () => {
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactType).toBe('decision');
  });

  // SVC-D12: artifact persisted and retrievable via repo.findById
  test('artifact persisted and retrievable via repo.findById', async () => {
    const input = validDecisionInput();
    const result = await createDecision(deps, input);
    expect(result.ok).toBe(true);

    const found = await artifactRepo.findById(input.artifactId, input.version);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.data.artifactId).toBe(input.artifactId);
    expect(found.data.version).toBe(input.version);
  });

  // SVC-D13: returned artifact passes DecisionArtifact.safeParse()
  test('returned artifact passes DecisionArtifact.safeParse()', async () => {
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const reparse = DecisionArtifact.safeParse(result.data);
    expect(reparse.success).toBe(true);
  });

  // SVC-D14: closed session + non-existent considered yields SESSION_CLOSED (precedence)
  test('closed session + non-existent considered yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createDecision(deps, validDecisionInput({
      considered: [{ artifactId: '880e8400-e29b-41d4-a716-446655440000', version: 1 }],
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-D15: corrupting repository yields INTERNAL_ERROR
  test('corrupting repository yields INTERNAL_ERROR', async () => {
    const innerRepo = new InMemoryArtifactRepository();
    await createPlan(
      { sessionRepo, artifactRepo: innerRepo, now: () => FIXED_TIME },
      targetPlanInput()
    );

    const corruptingRepo: ArtifactRepository = {
      async create(artifact: Artifact): Promise<RepositoryResult<Artifact>> {
        const result = await innerRepo.create(artifact);
        if (!result.ok) return result;
        return { ok: true, data: { ...result.data, artifactType: 'corrupted' as any } };
      },
      async findById(artifactId, version) {
        return innerRepo.findById(artifactId, version);
      },
      async findBySessionId(sessionId) {
        return innerRepo.findBySessionId(sessionId);
      },
      async exists(artifactId, version) {
        return innerRepo.exists(artifactId, version);
      },
      async findAllVersions(artifactId) {
        return innerRepo.findAllVersions(artifactId);
      },
    };

    const corruptDeps: CreateDecisionDeps = { sessionRepo, artifactRepo: corruptingRepo, now: () => FIXED_TIME };
    const result = await createDecision(corruptDeps, validDecisionInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // SVC-D16: unknown repository error code yields INTERNAL_ERROR
  test('unknown repository error code yields INTERNAL_ERROR', async () => {
    const innerRepo = new InMemoryArtifactRepository();
    await createPlan(
      { sessionRepo, artifactRepo: innerRepo, now: () => FIXED_TIME },
      targetPlanInput()
    );

    const failingRepo: ArtifactRepository = {
      async create(_artifact: Artifact): Promise<RepositoryResult<Artifact>> {
        return {
          ok: false,
          error: { code: 'FUTURE_CODE' as RepositoryErrorCode, message: 'unexpected repository error' },
        };
      },
      async findById(artifactId, version) {
        return innerRepo.findById(artifactId, version);
      },
      async findBySessionId(sessionId) {
        return innerRepo.findBySessionId(sessionId);
      },
      async exists(artifactId, version) {
        return innerRepo.exists(artifactId, version);
      },
      async findAllVersions(artifactId) {
        return innerRepo.findAllVersions(artifactId);
      },
    };

    const failDeps: CreateDecisionDeps = { sessionRepo, artifactRepo: failingRepo, now: () => FIXED_TIME };
    const result = await createDecision(failDeps, validDecisionInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // SVC-D17: closesSession=true closes session
  test('closesSession=true closes session', async () => {
    const result = await createDecision(deps, validDecisionInput({ closesSession: true }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.closesSession).toBe(true);

    const session = await sessionRepo.findById('test-session');
    expect(session.ok).toBe(true);
    if (!session.ok) return;
    expect(session.data.state).toBe('closed');
    expect(session.data.closedAt).toBe(FIXED_TIME);
  });

  // SVC-D18: closesSession=false leaves session open
  test('closesSession=false leaves session open', async () => {
    const result = await createDecision(deps, validDecisionInput({ closesSession: false }));
    expect(result.ok).toBe(true);

    const session = await sessionRepo.findById('test-session');
    expect(session.ok).toBe(true);
    if (!session.ok) return;
    expect(session.data.state).toBe('open');
  });

  // SVC-D19: multiple considered references all validated
  test('multiple considered references all validated', async () => {
    await createCritique(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      targetCritiqueInput()
    );

    const result = await createDecision(deps, validDecisionInput({
      considered: [
        { artifactId: TARGET_PLAN_ID, version: 1 },
        { artifactId: TARGET_CRITIQUE_ID, version: 1 },
      ],
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.considered).toEqual([
      { artifactId: TARGET_PLAN_ID, version: 1 },
      { artifactId: TARGET_CRITIQUE_ID, version: 1 },
    ]);
  });

  // --- Version validation integration tests (VER-D) ---

  // VER-D1: v1 creation succeeds (schema valid, no prior artifacts)
  test('VER-D1: v1 creation succeeds', async () => {
    const result = await createDecision(deps, validDecisionInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(1);
  });

  // VER-D2: duplicate version returns VERSION_CONFLICT
  test('VER-D2: duplicate version returns VERSION_CONFLICT', async () => {
    const input = validDecisionInput();
    await createDecision(deps, input);

    const result = await createDecision(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // VER-D3: v2 with valid supersession succeeds
  test('VER-D3: v2 with valid supersession succeeds', async () => {
    await createDecision(deps, validDecisionInput());

    const result = await createDecision(deps, validDecisionInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.supersedesVersion).toBe(1);
  });

  // VER-D4: missing prior version returns VERSION_CONFLICT
  test('VER-D4: missing prior version returns VERSION_CONFLICT', async () => {
    // No v1 exists, try to create v2 superseding v1
    const result = await createDecision(deps, validDecisionInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('does not exist');
  });

  // VER-D5: branching supersession returns VERSION_CONFLICT
  test('VER-D5: branching supersession returns VERSION_CONFLICT', async () => {
    // Create v1
    await createDecision(deps, validDecisionInput());
    // Create v2 superseding v1
    await createDecision(deps, validDecisionInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Try to create another version (v3) that also supersedes v1 — branching
    const result = await createDecision(deps, validDecisionInput({
      version: 3,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('already superseded');
  });

  // VER-D6: valid v3 chain succeeds
  test('VER-D6: valid v3 chain succeeds', async () => {
    // Create v1
    await createDecision(deps, validDecisionInput());
    // Create v2 superseding v1
    await createDecision(deps, validDecisionInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Create v3 superseding v2 (valid linear chain)
    const result = await createDecision(deps, validDecisionInput({
      version: 3,
      supersedesVersion: 2,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(3);
    expect(result.data.supersedesVersion).toBe(2);
  });

  // VER-D7: VERSION_CONFLICT includes correct details
  test('VER-D7: VERSION_CONFLICT includes correct details', async () => {
    const input = validDecisionInput();
    await createDecision(deps, input);

    const result = await createDecision(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.details).toBeDefined();
    expect(result.error.details?.artifactId).toBe(input.artifactId);
    expect(result.error.details?.version).toBe(input.version);
  });

  // VER-D8: schema-invalid inputs return VALIDATION_ERROR (not VERSION_CONFLICT)
  test('VER-D8: schema-invalid inputs return VALIDATION_ERROR', async () => {
    // version 2 without supersedesVersion is schema-invalid
    const result = await createDecision(deps, validDecisionInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // --- Logging tests (LOG-D) ---

  // LOG-D-1: successful creation logs attempt and success
  test('LOG-D-1: successful creation logs attempt and success', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createDecision(logDeps, validDecisionInput());
    expect(result.ok).toBe(true);

    // Check attempt log
    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();
    expect(attemptLog?.level).toBe('info');
    expect((attemptLog?.obj as any).sessionId).toBe('test-session');
    expect((attemptLog?.obj as any).artifactId).toBe(DECISION_ID);
    expect((attemptLog?.obj as any).artifactType).toBe('decision');

    // Check success log
    const successLog = calls.find(c => (c.obj as any).event === 'artifact.create.success');
    expect(successLog).toBeDefined();
    expect(successLog?.level).toBe('info');
    expect((successLog?.obj as any).sessionId).toBe('test-session');
    expect((successLog?.obj as any).artifactId).toBe(DECISION_ID);
    expect((successLog?.obj as any).artifactType).toBe('decision');
  });

  // LOG-D-2: validation failure logs attempt and failure
  test('LOG-D-2: validation failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    // Empty considered triggers VALIDATION_ERROR
    const result = await createDecision(logDeps, validDecisionInput({ considered: [] }));
    expect(result.ok).toBe(false);

    // Check attempt log
    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();

    // Check failure log
    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('VALIDATION_ERROR');
  });

  // LOG-D-3: reference validation failure logs attempt and failure
  test('LOG-D-3: reference validation failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createDecision(logDeps, validDecisionInput({
      considered: [{ artifactId: '880e8400-e29b-41d4-a716-446655440000', version: 1 }],
    }));
    expect(result.ok).toBe(false);

    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('REFERENCE_INVALID');
  });

  // LOG-D-4: session closure logs session.close.success
  test('LOG-D-4: session closure logs session.close.success', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createDecision(logDeps, validDecisionInput({ closesSession: true }));
    expect(result.ok).toBe(true);

    // Check session closure log
    const closeLog = calls.find(c => (c.obj as any).event === 'session.close.success');
    expect(closeLog).toBeDefined();
    expect(closeLog?.level).toBe('info');
    expect((closeLog?.obj as any).sessionId).toBe('test-session');
    expect((closeLog?.obj as any).artifactId).toBe(DECISION_ID);
  });
});

// ─── updateDecision tests ────────────────────────────────────────────────────

describe('updateDecision', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let runResultRepo: InMemoryRunResultRepository;
  let deps: UpdateDecisionDeps;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    runResultRepo = new InMemoryRunResultRepository();
    deps = { artifactRepo, runResultRepo, now: () => FIXED_TIME };

    await setupOpenSession(sessionRepo);
    await createPlan(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      targetPlanInput()
    );
    // Create v1 of the decision to use as prior version
    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      validDecisionInput()
    );
  });

  // UPD-1: valid update creates new version
  test('UPD-1: valid update creates new version (v2 supersedes v1)', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.supersedesVersion).toBe(1);
    expect(result.data.artifactType).toBe('decision');
    expect(result.data.artifactId).toBe(DECISION_ID);
  });

  // UPD-2: invalid input (non-UUID targetArtifactId) yields VALIDATION_ERROR
  test('UPD-2: invalid targetArtifactId yields VALIDATION_ERROR', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: 'not-a-uuid' as any,
      targetVersion: 2,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // UPD-3: targetVersion = 0 yields VALIDATION_ERROR
  test('UPD-3: targetVersion = 0 yields VALIDATION_ERROR', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 0 as any,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // UPD-4: targetVersion = 1 yields VERSION_CONFLICT (no prior to supersede)
  test('UPD-4: targetVersion = 1 yields VERSION_CONFLICT (no prior to supersede)', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 1,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // UPD-5: prior version not found yields NOT_FOUND
  test('UPD-5: prior version not found yields NOT_FOUND', async () => {
    const unknownId = '880e8400-e29b-41d4-a716-446655440000';
    const result = await updateDecision(deps, {
      targetArtifactId: unknownId,
      targetVersion: 2,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // UPD-6: valid evidenceRunId (run exists) → update succeeds with runResultId set
  test('UPD-6: valid evidenceRunId sets runResultId on new version', async () => {
    const runId = '990e8400-e29b-41d4-a716-446655440000';
    // Seed a run result with all required fields (RunState: 'success' not 'passed')
    await runResultRepo.createRunResult({
      runId,
      sessionId: 'test-session',
      decisionArtifactId: DECISION_ID,
      state: 'success',
      commands: ['npm test'],
      outputs: [{
        command: 'npm test',
        exitCode: 0,
        stdout: 'All tests passed',
        stderr: '',
        durationMs: 1000,
      }],
      startedAt: FIXED_TIME,
      completedAt: FIXED_TIME,
    });

    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
      evidenceRunId: runId,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.runResultId).toBe(runId);
    expect(result.data.version).toBe(2);
  });

  // UPD-7: evidenceRunId not found yields RUN_NOT_FOUND
  test('UPD-7: non-existent evidenceRunId yields RUN_NOT_FOUND', async () => {
    const missingRunId = '990e8400-e29b-41d4-a716-446655440001';
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
      evidenceRunId: missingRunId,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('RUN_NOT_FOUND');
  });

  // UPD-8: evidenceRunId provided without runResultRepo yields INTERNAL_ERROR
  test('UPD-8: evidenceRunId without runResultRepo yields INTERNAL_ERROR', async () => {
    const runId = '990e8400-e29b-41d4-a716-446655440000';
    const depsNoRepo: UpdateDecisionDeps = { artifactRepo, now: () => FIXED_TIME };
    const result = await updateDecision(depsNoRepo, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
      evidenceRunId: runId,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // UPD-9: duplicate targetVersion (VERSION_CONFLICT from version chain)
  test('UPD-9: duplicate targetVersion yields VERSION_CONFLICT', async () => {
    // Create v2 first
    await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    // Try to create v2 again
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // UPD-10: returned artifact passes DecisionArtifact.safeParse
  test('UPD-10: returned artifact passes DecisionArtifact.safeParse', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const reparse = DecisionArtifact.safeParse(result.data);
    expect(reparse.success).toBe(true);
  });

  // UPD-11: createdAt matches injected now()
  test('UPD-11: createdAt matches injected now()', async () => {
    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // UPD-12: non-linear supersession (branching) yields VERSION_CONFLICT
  test('UPD-12: branching supersession yields VERSION_CONFLICT', async () => {
    // Create v2 superseding v1
    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });
    // Try to create another v2 → already exists
    const result = await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });
});

// ─── Audit Log Emission tests (AUDIT-D) ──────────────────────────────────────

describe('updateDecision — audit log emission', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let runResultRepo: InMemoryRunResultRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    runResultRepo = new InMemoryRunResultRepository();

    await setupOpenSession(sessionRepo);
    await createPlan(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      targetPlanInput()
    );
    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      validDecisionInput()
    );
  });

  function captureAuditLog(): { service: AuditLogService; events: DecisionSupersessionEvent[] } {
    const events: DecisionSupersessionEvent[] = [];
    const service: AuditLogService = {
      logDecisionSupersession: (event) => events.push(event),
    };
    return { service, events };
  }

  // AUDIT-D1: Supersession emits DECISION_SUPERSESSION event
  test('AUDIT-D1: updateDecision emits DECISION_SUPERSESSION event on success', async () => {
    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    const result = await updateDecision(auditDeps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(true);

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('DECISION_SUPERSESSION');
  });

  // AUDIT-D2: predecessorArtifactId and successorArtifactId correctly identify before/after
  test('AUDIT-D2: predecessorArtifactId and successorArtifactId correctly identify before and after', async () => {
    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(auditDeps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });

    const event = events[0];
    // Both predecessor and successor point to the same artifact (same line, different versions)
    expect(event.predecessorArtifactId).toBe(DECISION_ID);
    expect(event.successorArtifactId).toBe(DECISION_ID);
    // Version relationship is correct: predecessor is v1, successor is v2
    expect(event.predecessorVersion).toBe(1);
    expect(event.successorVersion).toBe(2);
  });

  // AUDIT-D3: evidenceRunId is set on the audit event when provided
  test('AUDIT-D3: evidenceRunId is included in audit event when run is cited', async () => {
    const runId = '990e8400-e29b-41d4-a716-446655440000';
    await runResultRepo.createRunResult({
      runId,
      sessionId: 'test-session',
      decisionArtifactId: DECISION_ID,
      state: 'success',
      commands: ['npm test'],
      outputs: [{
        command: 'npm test',
        exitCode: 0,
        stdout: 'All tests passed',
        stderr: '',
        durationMs: 1000,
      }],
      startedAt: FIXED_TIME,
      completedAt: FIXED_TIME,
    });

    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(auditDeps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
      evidenceRunId: runId,
    });

    expect(events[0].evidenceRunId).toBe(runId);
  });

  // AUDIT-D4: No audit event emitted on failure
  test('AUDIT-D4: no audit event emitted when updateDecision fails', async () => {
    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    const unknownId = '880e8400-e29b-41d4-a716-446655440000';
    const result = await updateDecision(auditDeps, {
      targetArtifactId: unknownId,
      targetVersion: 2,
    });
    expect(result.ok).toBe(false);
    expect(events).toHaveLength(0);
  });

  // AUDIT-D5: All required fields are present in the audit event
  test('AUDIT-D5: audit event has all required structured fields', async () => {
    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(auditDeps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });

    const event = events[0];
    expect(event).toMatchObject({
      eventType: 'DECISION_SUPERSESSION',
      predecessorArtifactId: expect.any(String),
      successorArtifactId: expect.any(String),
      predecessorVersion: expect.any(Number),
      successorVersion: expect.any(Number),
      timestamp: expect.any(String),
    });
    // evidenceRunId key must exist (may be undefined)
    expect('evidenceRunId' in event).toBe(true);
  });

  // AUDIT-D6: timestamp from injected now()
  test('AUDIT-D6: audit event timestamp matches injected now()', async () => {
    const { service, events } = captureAuditLog();
    const auditDeps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(auditDeps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });

    expect(events[0].timestamp).toBe(FIXED_TIME);
  });
});
