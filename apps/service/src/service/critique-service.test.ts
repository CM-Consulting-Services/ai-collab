import { describe, test, expect, beforeEach } from 'vitest';
import { CritiqueArtifact } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';
import { createCritique } from './critique-service.js';
import type { CreateCritiqueInput, CreateCritiqueDeps } from './critique-service.js';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput } from './plan-service.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';
import type { ArtifactRepository, RepositoryResult, RepositoryErrorCode } from '../repository/index.js';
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
const CRITIQUE_ID = '550e8400-e29b-41d4-a716-446655440000';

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

function validCritiqueInput(overrides?: Partial<CreateCritiqueInput>): CreateCritiqueInput {
  return {
    sessionId: 'test-session',
    artifactId: CRITIQUE_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    target: { artifactId: TARGET_PLAN_ID, version: 1 },
    summary: 'The plan has gaps in error handling',
    findings: [{
      id: 'f1',
      category: 'gap',
      statement: 'No retry logic for transient failures',
      severity: 'medium',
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
  await sessionRepo.save({
    sessionId,
    state: 'closed',
    createdAt: FIXED_TIME,
    closedAt: FIXED_TIME,
  });
}

describe('createCritique', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let deps: CreateCritiqueDeps;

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

  // SVC-C1: valid critique with required fields yields ok: true
  test('valid critique with required fields yields ok: true', async () => {
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe(CRITIQUE_ID);
    expect(result.data.sessionId).toBe('test-session');
    expect(result.data.version).toBe(1);
    expect(result.data.artifactType).toBe('critique');
    expect(result.data.summary).toBe('The plan has gaps in error handling');
    expect(result.data.findings).toHaveLength(1);
    expect(result.data.target).toEqual({ artifactId: TARGET_PLAN_ID, version: 1 });
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-C2: optional fields preserved (tags, metadata, evidence, recommendation)
  test('optional fields (tags, metadata, evidence, recommendation) preserved', async () => {
    const input = validCritiqueInput({
      tags: ['security', 'review'],
      metadata: { reviewer: 'human' },
      findings: [{
        id: 'f1',
        category: 'risk',
        statement: 'SQL injection possible',
        severity: 'high',
        evidence: 'User input concatenated in query at line 42',
        recommendation: 'Use parameterized queries',
      }],
    });
    const result = await createCritique(deps, input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tags).toEqual(['security', 'review']);
    expect(result.data.metadata).toEqual({ reviewer: 'human' });
    expect(result.data.findings[0].evidence).toBe('User input concatenated in query at line 42');
    expect(result.data.findings[0].recommendation).toBe('Use parameterized queries');
  });

  // SVC-C3: non-existent sessionId yields NOT_FOUND
  test('non-existent sessionId yields NOT_FOUND', async () => {
    const result = await createCritique(deps, validCritiqueInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-C4: non-existent target artifactId yields REFERENCE_INVALID
  test('non-existent target artifactId yields REFERENCE_INVALID', async () => {
    const result = await createCritique(deps, validCritiqueInput({
      target: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-C5: target in different session yields REFERENCE_INVALID
  test('target in different session yields REFERENCE_INVALID', async () => {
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

    const result = await createCritique(deps, validCritiqueInput({
      target: { artifactId: otherPlanId, version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-C6: closed session yields SESSION_CLOSED
  test('closed session yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-C7: empty findings array yields VALIDATION_ERROR
  test('empty findings array yields VALIDATION_ERROR', async () => {
    const result = await createCritique(deps, validCritiqueInput({ findings: [] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-C8: duplicate (artifactId, version) yields VERSION_CONFLICT
  test('duplicate (artifactId, version) yields VERSION_CONFLICT', async () => {
    const input = validCritiqueInput();
    const first = await createCritique(deps, input);
    expect(first.ok).toBe(true);

    const second = await createCritique(deps, input);
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // SVC-C9: second critique with different artifactId succeeds
  test('second critique with different artifactId succeeds', async () => {
    await createCritique(deps, validCritiqueInput());
    const result = await createCritique(deps, validCritiqueInput({
      artifactId: '440e8400-e29b-41d4-a716-446655440000',
    }));
    expect(result.ok).toBe(true);
  });

  // SVC-C10: createdAt matches injected now()
  test('createdAt matches injected now()', async () => {
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-C11: artifactType is 'critique'
  test('artifactType is critique', async () => {
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactType).toBe('critique');
  });

  // SVC-C12: artifact persisted and retrievable via repo.findById
  test('artifact persisted and retrievable via repo.findById', async () => {
    const input = validCritiqueInput();
    const result = await createCritique(deps, input);
    expect(result.ok).toBe(true);

    const found = await artifactRepo.findById(input.artifactId, input.version);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.data.artifactId).toBe(input.artifactId);
    expect(found.data.version).toBe(input.version);
  });

  // SVC-C13: returned artifact passes CritiqueArtifact.safeParse()
  test('returned artifact passes CritiqueArtifact.safeParse()', async () => {
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const reparse = CritiqueArtifact.safeParse(result.data);
    expect(reparse.success).toBe(true);
  });

  // SVC-C14: closed session + non-existent target yields SESSION_CLOSED (precedence)
  test('closed session + non-existent target yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createCritique(deps, validCritiqueInput({
      target: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-C15: corrupting repository yields INTERNAL_ERROR
  test('corrupting repository yields INTERNAL_ERROR', async () => {
    const innerRepo = new InMemoryArtifactRepository();
    // Seed the target plan in the inner repo so reference validation passes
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

    const corruptDeps: CreateCritiqueDeps = { sessionRepo, artifactRepo: corruptingRepo, now: () => FIXED_TIME };
    const result = await createCritique(corruptDeps, validCritiqueInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // SVC-C16: unknown repository error code yields INTERNAL_ERROR
  test('unknown repository error code yields INTERNAL_ERROR', async () => {
    const innerRepo = new InMemoryArtifactRepository();
    // Seed the target plan in the inner repo so reference validation passes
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

    const failDeps: CreateCritiqueDeps = { sessionRepo, artifactRepo: failingRepo, now: () => FIXED_TIME };
    const result = await createCritique(failDeps, validCritiqueInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // --- Version validation integration tests (VER-C) ---

  // VER-C1: v1 creation succeeds (schema valid, no prior artifacts)
  test('VER-C1: v1 creation succeeds', async () => {
    const result = await createCritique(deps, validCritiqueInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(1);
  });

  // VER-C2: duplicate version returns VERSION_CONFLICT
  test('VER-C2: duplicate version returns VERSION_CONFLICT', async () => {
    const input = validCritiqueInput();
    await createCritique(deps, input);

    const result = await createCritique(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // VER-C3: v2 with valid supersession succeeds
  test('VER-C3: v2 with valid supersession succeeds', async () => {
    await createCritique(deps, validCritiqueInput());

    const result = await createCritique(deps, validCritiqueInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.supersedesVersion).toBe(1);
  });

  // VER-C4: missing prior version returns VERSION_CONFLICT
  test('VER-C4: missing prior version returns VERSION_CONFLICT', async () => {
    // No v1 exists, try to create v2 superseding v1
    const result = await createCritique(deps, validCritiqueInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('does not exist');
  });

  // VER-C5: branching supersession returns VERSION_CONFLICT
  test('VER-C5: branching supersession returns VERSION_CONFLICT', async () => {
    // Create v1
    await createCritique(deps, validCritiqueInput());
    // Create v2 superseding v1
    await createCritique(deps, validCritiqueInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Try to create another version (v3) that also supersedes v1 — branching
    const result = await createCritique(deps, validCritiqueInput({
      version: 3,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('already superseded');
  });

  // VER-C6: valid v3 chain succeeds
  test('VER-C6: valid v3 chain succeeds', async () => {
    // Create v1
    await createCritique(deps, validCritiqueInput());
    // Create v2 superseding v1
    await createCritique(deps, validCritiqueInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Create v3 superseding v2 (valid linear chain)
    const result = await createCritique(deps, validCritiqueInput({
      version: 3,
      supersedesVersion: 2,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(3);
    expect(result.data.supersedesVersion).toBe(2);
  });

  // VER-C7: VERSION_CONFLICT includes correct details
  test('VER-C7: VERSION_CONFLICT includes correct details', async () => {
    const input = validCritiqueInput();
    await createCritique(deps, input);

    const result = await createCritique(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.details).toBeDefined();
    expect(result.error.details?.artifactId).toBe(input.artifactId);
    expect(result.error.details?.version).toBe(input.version);
  });

  // VER-C8: schema-invalid inputs return VALIDATION_ERROR (not VERSION_CONFLICT)
  test('VER-C8: schema-invalid inputs return VALIDATION_ERROR', async () => {
    // version 2 without supersedesVersion is schema-invalid
    const result = await createCritique(deps, validCritiqueInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // --- Logging tests (LOG-C) ---

  // LOG-C-1: successful creation logs attempt and success
  test('LOG-C-1: successful creation logs attempt and success', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createCritique(logDeps, validCritiqueInput());
    expect(result.ok).toBe(true);

    // Check attempt log
    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();
    expect(attemptLog?.level).toBe('info');
    expect((attemptLog?.obj as any).sessionId).toBe('test-session');
    expect((attemptLog?.obj as any).artifactId).toBe(CRITIQUE_ID);
    expect((attemptLog?.obj as any).artifactType).toBe('critique');

    // Check success log
    const successLog = calls.find(c => (c.obj as any).event === 'artifact.create.success');
    expect(successLog).toBeDefined();
    expect(successLog?.level).toBe('info');
    expect((successLog?.obj as any).sessionId).toBe('test-session');
    expect((successLog?.obj as any).artifactId).toBe(CRITIQUE_ID);
    expect((successLog?.obj as any).artifactType).toBe('critique');
  });

  // LOG-C-2: validation failure logs attempt and failure
  test('LOG-C-2: validation failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    // Empty findings triggers VALIDATION_ERROR
    const result = await createCritique(logDeps, validCritiqueInput({ findings: [] }));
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

  // LOG-C-3: reference validation failure logs attempt and failure
  test('LOG-C-3: reference validation failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createCritique(logDeps, validCritiqueInput({
      target: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);

    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('REFERENCE_INVALID');
  });
});
