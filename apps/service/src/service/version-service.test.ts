import { describe, it, expect, beforeEach } from 'vitest';
import type { PlanArtifactType } from '@ai-collab/protocol';
import { InMemoryArtifactRepository } from '../repository/index.js';
import { validateVersioning } from './version-service.js';

const ARTIFACT_ID = '00000000-0000-4000-a000-000000000001';
const ARTIFACT_ID_2 = '00000000-0000-4000-a000-000000000002';
const SESSION_ID = 'test-session';
const BASE_MODEL = { vendor: 'test-vendor', name: 'test-model' };

function makePlan(overrides: Partial<PlanArtifactType> = {}): PlanArtifactType {
  return {
    artifactId: ARTIFACT_ID,
    artifactType: 'plan',
    sessionId: SESSION_ID,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    problemSummary: 'Test problem',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Run test',
        expectedIfTrue: 'Passes',
        expectedIfFalse: 'Fails',
      },
    }],
    steps: [],
    ...overrides,
  } as PlanArtifactType;
}

describe('validateVersioning', () => {
  let repo: InMemoryArtifactRepository;

  beforeEach(() => {
    repo = new InMemoryArtifactRepository();
  });

  // VER-1: v1 passes when no versions exist
  it('v1 passes when no versions exist', async () => {
    const result = await validateVersioning(repo, ARTIFACT_ID, 1, undefined);
    expect(result.ok).toBe(true);
  });

  // VER-2: v1 fails when v1 already exists
  it('v1 fails when v1 already exists', async () => {
    await repo.create(makePlan({ version: 1 }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 1, undefined);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(result.error.message).toContain('already exists');
      expect(result.error.details).toEqual({ artifactId: ARTIFACT_ID, version: 1 });
    }
  });

  // VER-3: v2 fails when v2 already exists
  it('v2 fails when v2 already exists', async () => {
    await repo.create(makePlan({ version: 1 }));
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 2, 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(result.error.message).toContain('already exists');
      expect(result.error.details).toEqual({ artifactId: ARTIFACT_ID, version: 2 });
    }
  });

  // VER-4: v2 superseding v1 passes when v1 exists
  it('v2 superseding v1 passes when v1 exists', async () => {
    await repo.create(makePlan({ version: 1 }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 2, 1);
    expect(result.ok).toBe(true);
  });

  // VER-5: v2 fails when superseded version doesn't exist
  it('v2 fails when superseded version does not exist', async () => {
    const result = await validateVersioning(repo, ARTIFACT_ID, 2, 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(result.error.message).toContain('does not exist');
      expect(result.error.details).toEqual({ artifactId: ARTIFACT_ID, supersedesVersion: 1 });
    }
  });

  // VER-6: v3 superseding v2 passes (linear chain 1→2→3)
  it('v3 superseding v2 passes for linear chain', async () => {
    await repo.create(makePlan({ version: 1 }));
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 3, 2);
    expect(result.ok).toBe(true);
  });

  // VER-7: v3 superseding v1 fails when v2 already supersedes v1
  it('v3 superseding v1 fails when v2 already supersedes v1 (branching)', async () => {
    await repo.create(makePlan({ version: 1 }));
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 3, 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('VERSION_CONFLICT');
      expect(result.error.message).toContain('already superseded by version 2');
      expect(result.error.details).toEqual({
        artifactId: ARTIFACT_ID,
        supersedesVersion: 1,
        supersededBy: 2,
      });
    }
  });

  // VER-8: v3 superseding v1 passes when only v1 exists (gap allowed)
  it('v3 superseding v1 passes when only v1 exists (gap allowed)', async () => {
    await repo.create(makePlan({ version: 1 }));
    const result = await validateVersioning(repo, ARTIFACT_ID, 3, 1);
    expect(result.ok).toBe(true);
  });

  // VER-9: Full linear chain v1→v2→v3 (validate each in sequence)
  it('full linear chain v1→v2→v3 validates successfully', async () => {
    // Validate and create v1
    const r1 = await validateVersioning(repo, ARTIFACT_ID, 1, undefined);
    expect(r1.ok).toBe(true);
    await repo.create(makePlan({ version: 1 }));

    // Validate and create v2
    const r2 = await validateVersioning(repo, ARTIFACT_ID, 2, 1);
    expect(r2.ok).toBe(true);
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));

    // Validate v3
    const r3 = await validateVersioning(repo, ARTIFACT_ID, 3, 2);
    expect(r3.ok).toBe(true);
  });

  // VER-10: v1 skips chain checks (supersedesVersion undefined)
  it('v1 skips chain checks when supersedesVersion is undefined', async () => {
    // Only step 1 runs; steps 2-3 are skipped for v1
    const result = await validateVersioning(repo, ARTIFACT_ID, 1, undefined);
    expect(result.ok).toBe(true);
  });

  // VER-11: Duplicate check precedes prior version check
  it('duplicate check precedes prior version check', async () => {
    await repo.create(makePlan({ version: 1 }));
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));
    // v2 exists, so we should get "already exists", not "does not exist"
    const result = await validateVersioning(repo, ARTIFACT_ID, 2, 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('already exists');
      expect(result.error.message).not.toContain('does not exist');
    }
  });

  // VER-12: Different artifactId chains don't interfere
  it('different artifactId chains do not interfere', async () => {
    // Artifact A: v1, v2(→v1)
    await repo.create(makePlan({ artifactId: ARTIFACT_ID, version: 1 }));
    await repo.create(makePlan({
      artifactId: ARTIFACT_ID,
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));

    // Artifact B: v1
    await repo.create(makePlan({ artifactId: ARTIFACT_ID_2, version: 1 }));

    // Validate v2 for B superseding B's v1 — should pass (A's chain doesn't interfere)
    const result = await validateVersioning(repo, ARTIFACT_ID_2, 2, 1);
    expect(result.ok).toBe(true);
  });

  // Additional: validateVersioning only returns protocol-defined error codes
  it('only returns VERSION_CONFLICT for controlled failures', async () => {
    // Test all three failure paths return VERSION_CONFLICT

    // Path 1: Duplicate
    await repo.create(makePlan({ version: 1 }));
    const r1 = await validateVersioning(repo, ARTIFACT_ID, 1, undefined);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.errorCode).toBe('VERSION_CONFLICT');

    // Path 2: Missing prior (use ARTIFACT_ID_2 which has no versions)
    const r2 = await validateVersioning(repo, ARTIFACT_ID_2, 2, 1);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.errorCode).toBe('VERSION_CONFLICT');

    // Path 3: Branching
    await repo.create(makePlan({
      version: 2,
      supersedesVersion: 1,
      createdAt: '2026-01-01T01:00:00.000Z',
    }));
    const r3 = await validateVersioning(repo, ARTIFACT_ID, 3, 1);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.error.errorCode).toBe('VERSION_CONFLICT');
  });
});
