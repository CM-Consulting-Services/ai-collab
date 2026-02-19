import { describe, test, expect, beforeEach } from 'vitest';
import type { Artifact, PlanArtifactType } from '@ai-collab/protocol';
import { getArtifact, getArtifactVersion } from './artifact-service.js';
import type { GetArtifactDeps } from './artifact-service.js';
import { InMemoryArtifactRepository } from '../repository/index.js';

const FIXED_TIME = '2026-02-07T12:00:00.000Z';
const TEST_ARTIFACT_ID = '550e8400-e29b-41d4-a716-446655440000';
const TEST_SESSION_ID = 'test-session';

function makePlanArtifact(overrides?: Partial<PlanArtifactType>): PlanArtifactType {
  return {
    artifactId: TEST_ARTIFACT_ID,
    artifactType: 'plan',
    sessionId: TEST_SESSION_ID,
    version: 1,
    createdAt: FIXED_TIME,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Test problem',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Test method',
        expectedIfTrue: 'Expected true',
        expectedIfFalse: 'Expected false',
      },
    }],
    steps: [],
    tags: [],
    ...overrides,
  };
}

describe('getArtifact', () => {
  let artifactRepo: InMemoryArtifactRepository;
  let deps: GetArtifactDeps;

  beforeEach(() => {
    artifactRepo = new InMemoryArtifactRepository();
    deps = { artifactRepo };
  });

  // SVC-R1: getArtifact returns latest version when multiple exist
  test('returns latest version when v1 and v2 exist', async () => {
    const v1 = makePlanArtifact({ version: 1 });
    const v2 = makePlanArtifact({ version: 2, supersedesVersion: 1 });
    await artifactRepo.create(v1);
    await artifactRepo.create(v2);

    const result = await getArtifact(deps, TEST_ARTIFACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
  });

  // SVC-R2: getArtifact returns only version when single exists
  test('returns only version when single exists', async () => {
    const v1 = makePlanArtifact({ version: 1 });
    await artifactRepo.create(v1);

    const result = await getArtifact(deps, TEST_ARTIFACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(1);
    expect(result.data.artifactId).toBe(TEST_ARTIFACT_ID);
  });

  // SVC-R3: getArtifact returns NOT_FOUND when no versions exist
  test('returns NOT_FOUND when no versions exist', async () => {
    const result = await getArtifact(deps, TEST_ARTIFACT_ID);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
    expect(result.error.message).toContain(TEST_ARTIFACT_ID);
  });

  // SVC-R1 variant: verifies latest is returned even with out-of-order insert
  test('returns latest version with out-of-order insert', async () => {
    // Insert v2 before v1 to verify sorting is handled by repository
    const v2 = makePlanArtifact({ version: 2, supersedesVersion: 1 });
    const v1 = makePlanArtifact({ version: 1 });
    await artifactRepo.create(v2);
    await artifactRepo.create(v1);

    const result = await getArtifact(deps, TEST_ARTIFACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
  });
});

describe('getArtifactVersion', () => {
  let artifactRepo: InMemoryArtifactRepository;
  let deps: GetArtifactDeps;

  beforeEach(() => {
    artifactRepo = new InMemoryArtifactRepository();
    deps = { artifactRepo };
  });

  // SVC-R4: getArtifactVersion returns specific version
  test('returns specific version when multiple exist', async () => {
    const v1 = makePlanArtifact({ version: 1 });
    const v2 = makePlanArtifact({ version: 2, supersedesVersion: 1 });
    const v3 = makePlanArtifact({ version: 3, supersedesVersion: 2 });
    await artifactRepo.create(v1);
    await artifactRepo.create(v2);
    await artifactRepo.create(v3);

    const result = await getArtifactVersion(deps, TEST_ARTIFACT_ID, 2);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.version).toBe(2);
    expect(result.data.artifactId).toBe(TEST_ARTIFACT_ID);
  });

  // SVC-R5: getArtifactVersion returns NOT_FOUND for missing version
  test('returns NOT_FOUND for missing version', async () => {
    const v1 = makePlanArtifact({ version: 1 });
    await artifactRepo.create(v1);

    const result = await getArtifactVersion(deps, TEST_ARTIFACT_ID, 2);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-R6: getArtifactVersion returns NOT_FOUND for unknown artifactId
  test('returns NOT_FOUND for unknown artifactId', async () => {
    const unknownId = '00000000-0000-0000-0000-000000000000';

    const result = await getArtifactVersion(deps, unknownId, 1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-R7: getArtifactVersion maps repository error correctly
  test('maps repository error correctly', async () => {
    // No artifact created, so findById will return NOT_FOUND
    const result = await getArtifactVersion(deps, TEST_ARTIFACT_ID, 1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    // mapRepositoryError should convert repo NOT_FOUND to service NOT_FOUND
    expect(result.error.errorCode).toBe('NOT_FOUND');
    expect(result.error.message).toBeDefined();
  });
});
