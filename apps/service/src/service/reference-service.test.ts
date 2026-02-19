import { describe, it, expect, beforeEach } from 'vitest';
import type { PlanArtifactType, CritiqueArtifactType } from '@ai-collab/protocol';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import { validateReferencesInSession } from './reference-service.js';

const SESSION_A = 'session-a';
const SESSION_B = 'session-b';
const NONEXISTENT_ID = '00000000-0000-4000-a000-000000000000';
const WRONG_VERSION = 999;

const PLAN_A_ID = '00000000-0000-4000-a000-000000000001';
const CRITIQUE_A_ID = '00000000-0000-4000-a000-000000000002';
const PLAN_B_ID = '00000000-0000-4000-a000-000000000003';

const BASE_MODEL = { vendor: 'test-vendor', name: 'test-model' };

function makePlanA(): PlanArtifactType {
  return {
    artifactId: PLAN_A_ID,
    artifactType: 'plan',
    sessionId: SESSION_A,
    version: 1,
    createdAt: '2026-02-01T00:00:00.000Z',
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
  } as PlanArtifactType;
}

function makeCritiqueA(): CritiqueArtifactType {
  return {
    artifactId: CRITIQUE_A_ID,
    artifactType: 'critique',
    sessionId: SESSION_A,
    version: 1,
    createdAt: '2026-02-01T01:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    target: { artifactId: PLAN_A_ID, version: 1 },
    summary: 'Test critique summary',
    findings: [{
      id: 'f1',
      category: 'risk',
      statement: 'Test finding',
      severity: 'medium',
    }],
  } as CritiqueArtifactType;
}

function makePlanB(): PlanArtifactType {
  return {
    artifactId: PLAN_B_ID,
    artifactType: 'plan',
    sessionId: SESSION_B,
    version: 1,
    createdAt: '2026-02-01T02:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    problemSummary: 'Test problem B',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis B',
      falsification: {
        test: 'Run test B',
        expectedIfTrue: 'Passes B',
        expectedIfFalse: 'Fails B',
      },
    }],
    steps: [],
  } as PlanArtifactType;
}

describe('validateReferencesInSession', () => {
  let repo: InMemoryArtifactRepository;

  beforeEach(async () => {
    repo = new InMemoryArtifactRepository();
    await repo.create(makePlanA());
    await repo.create(makeCritiqueA());
    await repo.create(makePlanB());
  });

  describe('Group 1: Single reference', () => {
    it('1: returns ok for valid reference in same session', async () => {
      const result = await validateReferencesInSession(
        repo,
        [{ artifactId: PLAN_A_ID, version: 1 }],
        SESSION_A
      );

      expect(result).toEqual({ ok: true, data: undefined });
    });

    it('2: rejects nonexistent artifactId with REFERENCE_INVALID and details', async () => {
      const result = await validateReferencesInSession(
        repo,
        [{ artifactId: NONEXISTENT_ID, version: 1 }],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${NONEXISTENT_ID} version 1 does not exist`,
          details: { artifactId: NONEXISTENT_ID, version: 1 }
        }
      });
    });

    it('3: rejects existing artifactId with wrong version', async () => {
      const result = await validateReferencesInSession(
        repo,
        [{ artifactId: PLAN_A_ID, version: WRONG_VERSION }],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${PLAN_A_ID} version ${WRONG_VERSION} does not exist`,
          details: { artifactId: PLAN_A_ID, version: WRONG_VERSION }
        }
      });
    });

    it('4: rejects cross-session reference with session mismatch details', async () => {
      const result = await validateReferencesInSession(
        repo,
        [{ artifactId: PLAN_B_ID, version: 1 }],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${PLAN_B_ID} version 1 belongs to session ${SESSION_B}, expected ${SESSION_A}`,
          details: {
            artifactId: PLAN_B_ID,
            version: 1,
            expectedSessionId: SESSION_A,
            actualSessionId: SESSION_B
          }
        }
      });
    });

    it('5: nonexistence precedes session check — returns not-found error, not session mismatch', async () => {
      const result = await validateReferencesInSession(
        repo,
        [{ artifactId: NONEXISTENT_ID, version: 1 }],
        SESSION_B
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${NONEXISTENT_ID} version 1 does not exist`,
          details: { artifactId: NONEXISTENT_ID, version: 1 }
        }
      });
    });
  });

  describe('Group 2: Multiple references — first-failure', () => {
    it('6: returns ok when all references are valid in same session', async () => {
      const result = await validateReferencesInSession(
        repo,
        [
          { artifactId: PLAN_A_ID, version: 1 },
          { artifactId: CRITIQUE_A_ID, version: 1 },
        ],
        SESSION_A
      );

      expect(result).toEqual({ ok: true, data: undefined });
    });

    it('7: first-failure — rejects on first missing ref, does not reach second', async () => {
      const result = await validateReferencesInSession(
        repo,
        [
          { artifactId: NONEXISTENT_ID, version: 1 },
          { artifactId: PLAN_A_ID, version: 1 },
        ],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${NONEXISTENT_ID} version 1 does not exist`,
          details: { artifactId: NONEXISTENT_ID, version: 1 }
        }
      });
    });

    it('8: first-failure — first ref passes, rejects on second missing ref', async () => {
      const result = await validateReferencesInSession(
        repo,
        [
          { artifactId: PLAN_A_ID, version: 1 },
          { artifactId: NONEXISTENT_ID, version: 1 },
        ],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${NONEXISTENT_ID} version 1 does not exist`,
          details: { artifactId: NONEXISTENT_ID, version: 1 }
        }
      });
    });

    it('9: first-failure — first ref passes, rejects second ref cross-session', async () => {
      const result = await validateReferencesInSession(
        repo,
        [
          { artifactId: PLAN_A_ID, version: 1 },
          { artifactId: PLAN_B_ID, version: 1 },
        ],
        SESSION_A
      );

      expect(result).toEqual({
        ok: false,
        error: {
          errorCode: 'REFERENCE_INVALID',
          message: `Referenced artifact ${PLAN_B_ID} version 1 belongs to session ${SESSION_B}, expected ${SESSION_A}`,
          details: {
            artifactId: PLAN_B_ID,
            version: 1,
            expectedSessionId: SESSION_A,
            actualSessionId: SESSION_B
          }
        }
      });
    });
  });

  describe('Group 3: Edge case', () => {
    it('10: returns ok for empty refs array', async () => {
      const result = await validateReferencesInSession(
        repo,
        [],
        SESSION_A
      );

      expect(result).toEqual({ ok: true, data: undefined });
    });
  });
});
