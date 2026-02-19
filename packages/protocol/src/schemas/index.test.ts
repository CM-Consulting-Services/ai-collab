// packages/protocol/src/schemas/index.test.ts
// WBS 0.9.x - Schema Integration Tests

import { describe, test, expect } from 'vitest';
import {
  Artifact,
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  PatchArtifact,
  PatchHunk,
  PatchFile,
  Uuid,
  IsoDateTime,
  NonEmptyString,
  ArtifactType,
  SessionState,
  ErrorCode,
  ModelRef,
  ArtifactRef,
  ErrorBody,
  Session,
  ArtifactBase
} from './index.js';

// ============================================================================
// Golden Sample Constants (consistent with other test files)
// ============================================================================

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_UUID_2 = "660e8400-e29b-41d4-a716-446655440001";
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";
const VALID_MODEL_REF = { vendor: "anthropic", name: "claude-3-opus" };

// ============================================================================
// Test Fixtures
// ============================================================================

function makeValidPlan(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: VALID_UUID,
    artifactType: 'plan',
    sessionId: 'session-123',
    version: 1,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF,
    problemSummary: 'Test problem summary',
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Run test',
        expectedIfTrue: 'Pass',
        expectedIfFalse: 'Fail'
      }
    }],
    ...overrides
  };
}

function makeValidCritique(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: VALID_UUID,
    artifactType: 'critique',
    sessionId: 'session-123',
    version: 1,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF,
    target: { artifactId: VALID_UUID_2, version: 1 },
    summary: 'Test critique summary',
    findings: [{
      id: 'f1',
      category: 'gap',
      statement: 'Missing test coverage'
    }],
    ...overrides
  };
}

function makeValidDecision(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: VALID_UUID,
    artifactType: 'decision',
    sessionId: 'session-123',
    version: 1,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF,
    decision: 'Proceed with implementation',
    rationale: 'All critiques addressed',
    considered: [{ artifactId: VALID_UUID_2, version: 1 }],
    ...overrides
  };
}

function makeValidPatch(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: VALID_UUID,
    artifactType: 'patch',
    sessionId: 'session-123',
    version: 1,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF,
    appliesTo: { artifactId: VALID_UUID_2, version: 1 },
    summary: 'Fix null pointer in login handler',
    targetFiles: [{
      path: 'src/index.ts',
      hunks: [{
        oldRange: { start: 0, count: 3 },
        newRange: { start: 0, count: 5 },
        oldContent: 'const x = 1;',
        newContent: 'const x = 2;'
      }]
    }],
    ...overrides
  };
}

/**
 * Helper to check if a parse error references a specific key.
 * Works across Zod versions by checking error message or issue paths.
 */
function errorReferencesKey(error: { issues: Array<{ path?: PropertyKey[]; message?: string }> }, key: string): boolean {
  return error.issues.some(issue => {
    // Check if key is in the path (convert to string for comparison)
    if (issue.path && issue.path.some(p => String(p) === key)) return true;
    // Check if key is mentioned in the message
    if (issue.message && issue.message.includes(key)) return true;
    return false;
  });
}

// ============================================================================
// Artifact Discriminated Union Tests
// ============================================================================

describe('Artifact Discriminated Union', () => {
  describe('Plan discrimination', () => {
    test('accepts valid Plan artifact with required fields', () => {
      const result = Artifact.safeParse(makeValidPlan());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactType).toBe('plan');
      }
    });

    test('accepts valid Plan artifact with optional fields', () => {
      const planWithOptionals = makeValidPlan({
        tags: ['important', 'reviewed'],
        metadata: { reviewer: 'alice' },
        assumptions: ['Assumption 1'],
        unknowns: ['Unknown 1'],
        steps: [{ id: 's1', title: 'Step 1' }]
      });
      const result = Artifact.safeParse(planWithOptionals);
      expect(result.success).toBe(true);
    });
  });

  describe('Critique discrimination', () => {
    test('accepts valid Critique artifact with required fields', () => {
      const result = Artifact.safeParse(makeValidCritique());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactType).toBe('critique');
      }
    });

    test('accepts valid Critique artifact with optional fields', () => {
      const critiqueWithOptionals = makeValidCritique({
        tags: ['security'],
        findings: [{
          id: 'f1',
          category: 'security',
          statement: 'SQL injection risk',
          evidence: 'Line 42 uses string interpolation',
          recommendation: 'Use parameterized queries',
          severity: 'high'
        }]
      });
      const result = Artifact.safeParse(critiqueWithOptionals);
      expect(result.success).toBe(true);
    });
  });

  describe('Decision discrimination', () => {
    test('accepts valid Decision artifact with required fields', () => {
      const result = Artifact.safeParse(makeValidDecision());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactType).toBe('decision');
      }
    });

    test('accepts valid Decision artifact with optional fields', () => {
      const decisionWithOptionals = makeValidDecision({
        tags: ['approved'],
        closesSession: true
      });
      const result = Artifact.safeParse(decisionWithOptionals);
      expect(result.success).toBe(true);
    });
  });

  describe('Patch discrimination', () => {
    test('accepts valid Patch artifact with required fields', () => {
      const result = Artifact.safeParse(makeValidPatch());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactType).toBe('patch');
      }
    });

    test('accepts valid Patch artifact with optional fields', () => {
      const patchWithOptionals = makeValidPatch({
        tags: ['bugfix'],
        targetFiles: [{
          path: 'src/index.ts',
          language: 'typescript',
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: 'const x = 1;',
            newContent: 'const x = 2;'
          }]
        }]
      });
      const result = Artifact.safeParse(patchWithOptionals);
      expect(result.success).toBe(true);
    });
  });

  describe('Rejection cases', () => {
    test('rejects missing artifactType field', () => {
      const noType = { ...makeValidPlan() };
      delete (noType as Record<string, unknown>).artifactType;
      const result = Artifact.safeParse(noType);
      expect(result.success).toBe(false);
    });

    test('rejects unknown artifactType value', () => {
      const unknownType = makeValidPlan({ artifactType: 'workflow' });
      const result = Artifact.safeParse(unknownType);
      expect(result.success).toBe(false);
    });

    test('rejects Plan payload with artifactType="critique"', () => {
      // Plan fields but wrong discriminator
      const mismatch = makeValidPlan({ artifactType: 'critique' });
      const result = Artifact.safeParse(mismatch);
      expect(result.success).toBe(false);
    });

    test('rejects null input', () => {
      const result = Artifact.safeParse(null);
      expect(result.success).toBe(false);
    });

    test('rejects non-object input', () => {
      const result = Artifact.safeParse('not an object');
      expect(result.success).toBe(false);
    });
  });

  describe('Strictness at Artifact entry point', () => {
    // These tests prove the exported Artifact schema rejects unknown keys
    // We assert behavior (success === false, error references key) not Zod issue codes

    test('rejects extra key on Plan routed through Artifact union', () => {
      const planWithExtra = makeValidPlan({ extraUnknownField: 'injected' });
      const result = Artifact.safeParse(planWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('rejects extra key on Critique routed through Artifact union', () => {
      const critiqueWithExtra = makeValidCritique({ extraUnknownField: 'injected' });
      const result = Artifact.safeParse(critiqueWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('rejects extra key on Decision routed through Artifact union', () => {
      const decisionWithExtra = makeValidDecision({ extraUnknownField: 'injected' });
      const result = Artifact.safeParse(decisionWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('rejects extra key on Patch routed through Artifact union', () => {
      const patchWithExtra = makeValidPatch({ extraUnknownField: 'injected' });
      const result = Artifact.safeParse(patchWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });
  });

  describe('Strictness of member schemas directly', () => {
    test('PlanArtifact rejects extra key', () => {
      const planWithExtra = makeValidPlan({ extraUnknownField: 'injected' });
      const result = PlanArtifact.safeParse(planWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('CritiqueArtifact rejects extra key', () => {
      const critiqueWithExtra = makeValidCritique({ extraUnknownField: 'injected' });
      const result = CritiqueArtifact.safeParse(critiqueWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('DecisionArtifact rejects extra key', () => {
      const decisionWithExtra = makeValidDecision({ extraUnknownField: 'injected' });
      const result = DecisionArtifact.safeParse(decisionWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });

    test('PatchArtifact rejects extra key', () => {
      const patchWithExtra = makeValidPatch({ extraUnknownField: 'injected' });
      const result = PatchArtifact.safeParse(patchWithExtra);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(errorReferencesKey(result.error, 'extraUnknownField')).toBe(true);
      }
    });
  });
});

// ============================================================================
// Runtime Export Verification Tests
// ============================================================================

describe('Export Verification', () => {
  describe('Schema exports are defined and callable', () => {
    test('Artifact discriminated union is exported and callable', () => {
      expect(Artifact).toBeDefined();
      expect(typeof Artifact.safeParse).toBe('function');
    });

    test('Artifact member schemas are exported', () => {
      expect(PlanArtifact).toBeDefined();
      expect(CritiqueArtifact).toBeDefined();
      expect(DecisionArtifact).toBeDefined();
      expect(PatchArtifact).toBeDefined();
    });

    test('Patch sub-schemas are exported', () => {
      expect(PatchHunk).toBeDefined();
      expect(PatchFile).toBeDefined();
    });

    test('Common primitive schemas are exported', () => {
      expect(Uuid).toBeDefined();
      expect(IsoDateTime).toBeDefined();
      expect(NonEmptyString).toBeDefined();
    });

    test('Enum schemas are exported', () => {
      expect(ArtifactType).toBeDefined();
      expect(SessionState).toBeDefined();
      expect(ErrorCode).toBeDefined();
    });

    test('Composite schemas are exported', () => {
      expect(ModelRef).toBeDefined();
      expect(ArtifactRef).toBeDefined();
      expect(ErrorBody).toBeDefined();
      expect(Session).toBeDefined();
      expect(ArtifactBase).toBeDefined();
    });
  });
});
