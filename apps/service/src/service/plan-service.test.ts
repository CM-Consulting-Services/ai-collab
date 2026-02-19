import { describe, test, expect, beforeEach } from 'vitest';
import { PlanArtifact } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput, CreatePlanDeps } from './plan-service.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';
import type { ArtifactRepository } from '../repository/index.js';
import type { RepositoryResult } from '../repository/index.js';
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

function validPlanInput(overrides?: Partial<CreatePlanInput>): CreatePlanInput {
  return {
    sessionId: 'test-session',
    artifactId: '550e8400-e29b-41d4-a716-446655440000',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Service timeout under load',
    hypotheses: [{
      id: 'h1',
      statement: 'Connection pool exhaustion causes timeouts',
      falsification: {
        test: 'Monitor pool usage under load',
        expectedIfTrue: 'Pool at 100% before timeouts',
        expectedIfFalse: 'Pool has capacity during timeouts',
      },
    }],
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
  // Close the session via save with closed state
  await sessionRepo.save({
    sessionId,
    state: 'closed',
    createdAt: FIXED_TIME,
    closedAt: FIXED_TIME,
  });
}

describe('createPlan', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let deps: CreatePlanDeps;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    deps = { sessionRepo, artifactRepo, now: () => FIXED_TIME };
    await setupOpenSession(sessionRepo);
  });

  // SVC-T1: valid plan with required fields yields ok: true
  test('valid plan with required fields yields ok: true', async () => {
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(result.data.sessionId).toBe('test-session');
    expect(result.data.version).toBe(1);
    expect(result.data.artifactType).toBe('plan');
    expect(result.data.problemSummary).toBe('Service timeout under load');
    expect(result.data.hypotheses).toHaveLength(1);
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-T2: optional fields preserved
  test('optional fields (tags, metadata, steps, assumptions, unknowns) preserved', async () => {
    const input = validPlanInput({
      tags: ['perf', 'backend'],
      metadata: { priority: 'high' },
      steps: [{ id: 's1', title: 'Profile connections' }],
      assumptions: ['Load is sustained'],
      unknowns: ['Exact connection limit'],
    });
    const result = await createPlan(deps, input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tags).toEqual(['perf', 'backend']);
    expect(result.data.metadata).toEqual({ priority: 'high' });
    expect(result.data.steps).toEqual([{ id: 's1', title: 'Profile connections', produces: [] }]);
    expect(result.data.assumptions).toEqual(['Load is sustained']);
    expect(result.data.unknowns).toEqual(['Exact connection limit']);
  });

  // SVC-T3: non-existent sessionId yields NOT_FOUND
  test('non-existent sessionId yields NOT_FOUND', async () => {
    const result = await createPlan(deps, validPlanInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-T4: closed session yields SESSION_CLOSED
  test('closed session yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-T5: duplicate (artifactId, version) yields VERSION_CONFLICT
  test('duplicate (artifactId, version) yields VERSION_CONFLICT', async () => {
    const input = validPlanInput();
    const first = await createPlan(deps, input);
    expect(first.ok).toBe(true);

    // Same payload, same identity — version validation catches duplicate
    const second = await createPlan(deps, input);
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // SVC-T6: second plan with different artifactId in same session succeeds
  test('second plan with different artifactId in same session succeeds', async () => {
    await createPlan(deps, validPlanInput());
    const result = await createPlan(deps, validPlanInput({
      artifactId: '660e8400-e29b-41d4-a716-446655440001',
    }));
    expect(result.ok).toBe(true);
  });

  // SVC-T7: createdAt matches injected now()
  test('createdAt matches injected now()', async () => {
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-T8: artifactType is 'plan'
  test('artifactType is plan', async () => {
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactType).toBe('plan');
  });

  // SVC-T9: empty hypotheses array yields VALIDATION_ERROR
  test('empty hypotheses array yields VALIDATION_ERROR', async () => {
    const result = await createPlan(deps, validPlanInput({ hypotheses: [] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-T10: version 2 without supersedesVersion yields VALIDATION_ERROR
  test('version 2 without supersedesVersion yields VALIDATION_ERROR', async () => {
    const result = await createPlan(deps, validPlanInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-T11: artifact persisted and retrievable via repo.findById
  test('artifact persisted and retrievable via repo.findById', async () => {
    const input = validPlanInput();
    const result = await createPlan(deps, input);
    expect(result.ok).toBe(true);

    const found = await artifactRepo.findById(input.artifactId, input.version);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.data.artifactId).toBe(input.artifactId);
    expect(found.data.version).toBe(input.version);
  });

  // SVC-T12: returned artifact passes PlanArtifact.safeParse()
  test('returned artifact passes PlanArtifact.safeParse()', async () => {
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const reparse = PlanArtifact.safeParse(result.data);
    expect(reparse.success).toBe(true);
  });

  // SVC-T13: non-UUID sessionId (valid NonEmptyString) accepted
  test('non-UUID sessionId (valid NonEmptyString) accepted', async () => {
    const nonUuidSessionId = 'my-custom-session-id';
    await setupOpenSession(sessionRepo, nonUuidSessionId);
    const result = await createPlan(deps, validPlanInput({ sessionId: nonUuidSessionId }));
    expect(result.ok).toBe(true);
  });

  // SVC-T14: closed session + version 2 without supersedesVersion yields SESSION_CLOSED
  test('closed session + version 2 without supersedesVersion yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    // version: 2 with no supersedesVersion passes CreatePlanBody (no superRefine)
    // but would fail PlanArtifact.safeParse() due to ArtifactBase.superRefine
    const result = await createPlan(deps, validPlanInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    // Error precedence: session gate (tier 2-3) beats schema validation (tier 4)
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-T15: corrupting repository yields INTERNAL_ERROR
  test('corrupting repository yields INTERNAL_ERROR', async () => {
    const innerRepo = new InMemoryArtifactRepository();
    const corruptingRepo: ArtifactRepository = {
      async create(artifact: Artifact): Promise<RepositoryResult<Artifact>> {
        const result = await innerRepo.create(artifact);
        if (!result.ok) return result;
        // Corrupt the returned artifact's artifactType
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

    const corruptDeps: CreatePlanDeps = { sessionRepo, artifactRepo: corruptingRepo, now: () => FIXED_TIME };
    const result = await createPlan(corruptDeps, validPlanInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // --- Version validation integration tests (VER-P) ---

  // VER-P1: v1 creation succeeds (schema valid, no prior artifacts)
  test('VER-P1: v1 creation succeeds', async () => {
    const result = await createPlan(deps, validPlanInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(1);
  });

  // VER-P2: duplicate version returns VERSION_CONFLICT
  test('VER-P2: duplicate version returns VERSION_CONFLICT', async () => {
    const input = validPlanInput();
    await createPlan(deps, input);

    const result = await createPlan(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // VER-P3: v2 with valid supersession succeeds
  test('VER-P3: v2 with valid supersession succeeds', async () => {
    await createPlan(deps, validPlanInput());

    const result = await createPlan(deps, validPlanInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.supersedesVersion).toBe(1);
  });

  // VER-P4: missing prior version returns VERSION_CONFLICT
  test('VER-P4: missing prior version returns VERSION_CONFLICT', async () => {
    // No v1 exists, try to create v2 superseding v1
    const result = await createPlan(deps, validPlanInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('does not exist');
  });

  // VER-P5: branching supersession returns VERSION_CONFLICT
  test('VER-P5: branching supersession returns VERSION_CONFLICT', async () => {
    // Create v1
    await createPlan(deps, validPlanInput());
    // Create v2 superseding v1
    await createPlan(deps, validPlanInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Try to create another version (v3) that also supersedes v1 — branching
    const result = await createPlan(deps, validPlanInput({
      version: 3,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('already superseded');
  });

  // VER-P6: valid v3 chain succeeds
  test('VER-P6: valid v3 chain succeeds', async () => {
    // Create v1
    await createPlan(deps, validPlanInput());
    // Create v2 superseding v1
    await createPlan(deps, validPlanInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Create v3 superseding v2 (valid linear chain)
    const result = await createPlan(deps, validPlanInput({
      version: 3,
      supersedesVersion: 2,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(3);
    expect(result.data.supersedesVersion).toBe(2);
  });

  // VER-P7: VERSION_CONFLICT includes correct details
  test('VER-P7: VERSION_CONFLICT includes correct details', async () => {
    const input = validPlanInput();
    await createPlan(deps, input);

    const result = await createPlan(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.details).toBeDefined();
    expect(result.error.details?.artifactId).toBe(input.artifactId);
    expect(result.error.details?.version).toBe(input.version);
  });

  // VER-P8: schema-invalid inputs return VALIDATION_ERROR (not VERSION_CONFLICT)
  test('VER-P8: schema-invalid inputs return VALIDATION_ERROR', async () => {
    // version 2 without supersedesVersion is schema-invalid
    const result = await createPlan(deps, validPlanInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // --- Logging tests (LOG-P) ---

  // LOG-P-1: successful creation logs attempt and success
  test('LOG-P-1: successful creation logs attempt and success', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createPlan(logDeps, validPlanInput());
    expect(result.ok).toBe(true);

    // Check attempt log
    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();
    expect(attemptLog?.level).toBe('info');
    expect((attemptLog?.obj as any).sessionId).toBe('test-session');
    expect((attemptLog?.obj as any).artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect((attemptLog?.obj as any).artifactType).toBe('plan');

    // Check success log
    const successLog = calls.find(c => (c.obj as any).event === 'artifact.create.success');
    expect(successLog).toBeDefined();
    expect(successLog?.level).toBe('info');
    expect((successLog?.obj as any).sessionId).toBe('test-session');
    expect((successLog?.obj as any).artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect((successLog?.obj as any).artifactType).toBe('plan');
  });

  // LOG-P-2: validation failure logs attempt and failure
  test('LOG-P-2: validation failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    // Empty hypotheses triggers VALIDATION_ERROR
    const result = await createPlan(logDeps, validPlanInput({ hypotheses: [] }));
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

  // LOG-P-3: session not found logs attempt and failure
  test('LOG-P-3: session not found logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createPlan(logDeps, validPlanInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);

    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('NOT_FOUND');
  });
});
