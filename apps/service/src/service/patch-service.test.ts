import { describe, test, expect, beforeEach } from 'vitest';
import { PatchArtifact } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';
import { createPatch } from './patch-service.js';
import type { CreatePatchInput, CreatePatchDeps } from './patch-service.js';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput } from './plan-service.js';
import { getArtifact, getArtifactVersion } from './artifact-service.js';
import { getSessionArtifacts } from './session-service.js';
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
const PATCH_ID = '550e8400-e29b-41d4-a716-446655440099';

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

function validPatchInput(overrides?: Partial<CreatePatchInput>): CreatePatchInput {
  return {
    sessionId: 'test-session',
    artifactId: PATCH_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    appliesTo: { artifactId: TARGET_PLAN_ID, version: 1 },
    summary: 'Fix error handling in auth module',
    targetFiles: [{
      path: 'src/auth/handler.ts',
      language: 'typescript',
      hunks: [{
        oldRange: { start: 10, count: 3 },
        newRange: { start: 10, count: 5 },
        oldContent: 'const result = await auth();',
        newContent: 'try {\n  const result = await auth();\n} catch (e) {\n  return handleError(e);\n}',
      }],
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

describe('createPatch', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let deps: CreatePatchDeps;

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

  // --- 6.2.1: Patch Creation Tests (SVC-PA) ---

  // SVC-PA-1: valid patch with required fields yields ok: true
  test('valid patch with required fields yields ok: true', async () => {
    const result = await createPatch(deps, validPatchInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe(PATCH_ID);
    expect(result.data.sessionId).toBe('test-session');
    expect(result.data.version).toBe(1);
    expect(result.data.artifactType).toBe('patch');
    expect(result.data.summary).toBe('Fix error handling in auth module');
    expect(result.data.targetFiles).toHaveLength(1);
    expect(result.data.appliesTo).toEqual({ artifactId: TARGET_PLAN_ID, version: 1 });
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-PA-2: optional fields preserved (tags, metadata, language)
  test('optional fields (tags, metadata, language) preserved', async () => {
    const input = validPatchInput({
      tags: ['bugfix', 'auth'],
      metadata: { reviewer: 'human' },
    });
    const result = await createPatch(deps, input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tags).toEqual(['bugfix', 'auth']);
    expect(result.data.metadata).toEqual({ reviewer: 'human' });
    expect(result.data.targetFiles[0].language).toBe('typescript');
  });

  // SVC-PA-3: non-existent sessionId yields NOT_FOUND
  test('non-existent sessionId yields NOT_FOUND', async () => {
    const result = await createPatch(deps, validPatchInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-PA-4: non-existent appliesTo artifactId yields REFERENCE_INVALID
  test('non-existent appliesTo artifactId yields REFERENCE_INVALID', async () => {
    const result = await createPatch(deps, validPatchInput({
      appliesTo: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-PA-5: appliesTo in different session yields REFERENCE_INVALID
  test('appliesTo in different session yields REFERENCE_INVALID', async () => {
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

    const result = await createPatch(deps, validPatchInput({
      appliesTo: { artifactId: otherPlanId, version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  // SVC-PA-6: closed session yields SESSION_CLOSED
  test('closed session yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createPatch(deps, validPatchInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-PA-7: invalid schema (missing summary) yields VALIDATION_ERROR
  test('missing summary yields VALIDATION_ERROR', async () => {
    const input = validPatchInput();
    const { summary: _, ...noSummary } = input;
    const result = await createPatch(deps, noSummary as CreatePatchInput);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-PA-8: invalid schema (empty targetFiles) yields VALIDATION_ERROR
  test('empty targetFiles yields VALIDATION_ERROR', async () => {
    const result = await createPatch(deps, validPatchInput({ targetFiles: [] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // SVC-PA-9: createdAt is server-set (matches injected now)
  test('createdAt matches injected now()', async () => {
    const result = await createPatch(deps, validPatchInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(FIXED_TIME);
  });

  // SVC-PA-10: artifactType forced to 'patch' regardless of input
  test('artifactType is patch', async () => {
    const result = await createPatch(deps, validPatchInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactType).toBe('patch');
  });

  // SVC-PA-11: persistence failure mapped via mapRepositoryError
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

    const failDeps: CreatePatchDeps = { sessionRepo, artifactRepo: failingRepo, now: () => FIXED_TIME };
    const result = await createPatch(failDeps, validPatchInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // SVC-PA-12: corrupting repository yields INTERNAL_ERROR (revalidation)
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

    const corruptDeps: CreatePatchDeps = { sessionRepo, artifactRepo: corruptingRepo, now: () => FIXED_TIME };
    const result = await createPatch(corruptDeps, validPatchInput());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('INTERNAL_ERROR');
  });

  // SVC-PA-13: returned artifact passes PatchArtifact.safeParse()
  test('returned artifact passes PatchArtifact.safeParse()', async () => {
    const result = await createPatch(deps, validPatchInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const reparse = PatchArtifact.safeParse(result.data);
    expect(reparse.success).toBe(true);
  });

  // SVC-PA-14: closed session + non-existent appliesTo yields SESSION_CLOSED (precedence)
  test('closed session + non-existent appliesTo yields SESSION_CLOSED', async () => {
    await setupClosedSession(sessionRepo);
    const result = await createPatch(deps, validPatchInput({
      appliesTo: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  // SVC-PA-15: second patch with different artifactId succeeds
  test('second patch with different artifactId succeeds', async () => {
    await createPatch(deps, validPatchInput());
    const result = await createPatch(deps, validPatchInput({
      artifactId: '440e8400-e29b-41d4-a716-446655440000',
    }));
    expect(result.ok).toBe(true);
  });

  // SVC-PA-16: artifact persisted and retrievable via repo.findById
  test('artifact persisted and retrievable via repo.findById', async () => {
    const input = validPatchInput();
    const result = await createPatch(deps, input);
    expect(result.ok).toBe(true);

    const found = await artifactRepo.findById(input.artifactId, input.version);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.data.artifactId).toBe(input.artifactId);
    expect(found.data.version).toBe(input.version);
  });

  // --- 6.2.2: Version Tests (SVC-PA-V) ---

  // SVC-PA-V1: version 2 with supersedesVersion 1 succeeds
  test('SVC-PA-V1: v2 with valid supersession succeeds', async () => {
    await createPatch(deps, validPatchInput());

    const result = await createPatch(deps, validPatchInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.supersedesVersion).toBe(1);
  });

  // SVC-PA-V2: duplicate version yields VERSION_CONFLICT
  test('SVC-PA-V2: duplicate version returns VERSION_CONFLICT', async () => {
    const input = validPatchInput();
    await createPatch(deps, input);

    const result = await createPatch(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // SVC-PA-V3: version 2 with missing prior yields VERSION_CONFLICT
  test('SVC-PA-V3: missing prior version returns VERSION_CONFLICT', async () => {
    const result = await createPatch(deps, validPatchInput({
      version: 2,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('does not exist');
  });

  // SVC-PA-V4: branching supersession returns VERSION_CONFLICT
  test('SVC-PA-V4: branching supersession returns VERSION_CONFLICT', async () => {
    await createPatch(deps, validPatchInput());
    await createPatch(deps, validPatchInput({
      version: 2,
      supersedesVersion: 1,
    }));
    // Try to create another version that also supersedes v1 — branching
    const result = await createPatch(deps, validPatchInput({
      version: 3,
      supersedesVersion: 1,
    }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.message).toContain('already superseded');
  });

  // SVC-PA-V5: valid v3 chain succeeds
  test('SVC-PA-V5: valid v3 chain succeeds', async () => {
    await createPatch(deps, validPatchInput());
    await createPatch(deps, validPatchInput({
      version: 2,
      supersedesVersion: 1,
    }));
    const result = await createPatch(deps, validPatchInput({
      version: 3,
      supersedesVersion: 2,
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(3);
    expect(result.data.supersedesVersion).toBe(2);
  });

  // SVC-PA-V6: VERSION_CONFLICT includes correct details
  test('SVC-PA-V6: VERSION_CONFLICT includes correct details', async () => {
    const input = validPatchInput();
    await createPatch(deps, input);

    const result = await createPatch(deps, input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VERSION_CONFLICT');
    expect(result.error.details).toBeDefined();
    expect(result.error.details?.artifactId).toBe(input.artifactId);
    expect(result.error.details?.version).toBe(input.version);
  });

  // SVC-PA-V7: schema-invalid version inputs return VALIDATION_ERROR
  test('SVC-PA-V7: schema-invalid version inputs return VALIDATION_ERROR', async () => {
    // version 2 without supersedesVersion is schema-invalid
    const result = await createPatch(deps, validPatchInput({ version: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // --- 6.2.3: Retrieval Tests (SVC-PA-R) ---

  // SVC-PA-R1: created Patch retrievable via getArtifact
  test('SVC-PA-R1: created Patch retrievable via getArtifact', async () => {
    const input = validPatchInput();
    await createPatch(deps, input);

    const result = await getArtifact({ artifactRepo }, input.artifactId as any);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe(input.artifactId);
    expect(result.data.artifactType).toBe('patch');
  });

  // SVC-PA-R2: created Patch retrievable via getArtifactVersion
  test('SVC-PA-R2: created Patch retrievable via getArtifactVersion', async () => {
    const input = validPatchInput();
    await createPatch(deps, input);

    const result = await getArtifactVersion({ artifactRepo }, input.artifactId as any, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.artifactId).toBe(input.artifactId);
    expect(result.data.version).toBe(1);
    expect(result.data.artifactType).toBe('patch');
  });

  // SVC-PA-R3: created Patch appears in getSessionArtifacts listing
  test('SVC-PA-R3: created Patch appears in getSessionArtifacts listing', async () => {
    const input = validPatchInput();
    await createPatch(deps, input);

    const result = await getSessionArtifacts(
      { sessionRepo, artifactRepo },
      'test-session'
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const patchArtifacts = result.data.filter((a: Artifact) => a.artifactType === 'patch');
    expect(patchArtifacts).toHaveLength(1);
    expect(patchArtifacts[0].artifactId).toBe(input.artifactId);
  });

  // --- Logging Tests (SVC-PA-L) ---

  // SVC-PA-L1: successful creation logs attempt and success
  test('SVC-PA-L1: successful creation logs attempt and success', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createPatch(logDeps, validPatchInput());
    expect(result.ok).toBe(true);

    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();
    expect(attemptLog?.level).toBe('info');
    expect((attemptLog?.obj as any).artifactType).toBe('patch');

    const successLog = calls.find(c => (c.obj as any).event === 'artifact.create.success');
    expect(successLog).toBeDefined();
    expect(successLog?.level).toBe('info');
    expect((successLog?.obj as any).artifactType).toBe('patch');
  });

  // SVC-PA-L2: session gate failure logs attempt and failure
  test('SVC-PA-L2: session gate failure logs attempt and failure', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createPatch(logDeps, validPatchInput({ sessionId: 'nonexistent' }));
    expect(result.ok).toBe(false);

    const attemptLog = calls.find(c => (c.obj as any).event === 'artifact.create.attempt');
    expect(attemptLog).toBeDefined();

    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('NOT_FOUND');
  });

  // SVC-PA-L3: reference validation failure logs with REFERENCE_INVALID
  test('SVC-PA-L3: reference validation failure logs with REFERENCE_INVALID', async () => {
    const { logger, calls } = createMockLogger();
    const logDeps = { ...deps, logger };

    const result = await createPatch(logDeps, validPatchInput({
      appliesTo: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
    }));
    expect(result.ok).toBe(false);

    const failureLog = calls.find(c => (c.obj as any).event === 'artifact.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).errorCode).toBe('REFERENCE_INVALID');
  });
});
