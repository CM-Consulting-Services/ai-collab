// packages/protocol/src/schemas/artifact-base.test.ts

import { describe, test, expect } from 'vitest';
import { ArtifactBase } from './artifact-base.js';
import { ArtifactType } from './common.js';

// ============================================================================
// Golden Sample Constants
// ============================================================================

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";

// ModelRef.version is optional per common.ts - omitting is valid
const VALID_MODEL_REF = {
  vendor: "anthropic",
  name: "claude-3-opus"
} as const;

// Version 1 artifact - no supersedesVersion allowed
const VALID_ARTIFACT_BASE_V1 = {
  artifactId: VALID_UUID,
  artifactType: "plan" as const,
  sessionId: "session-123",
  version: 1,
  createdAt: VALID_ISO_DATETIME,
  model: VALID_MODEL_REF
} as const;

// Version 2 artifact - requires supersedesVersion
const VALID_ARTIFACT_BASE_V2 = {
  ...VALID_ARTIFACT_BASE_V1,
  version: 2,
  supersedesVersion: 1
} as const;

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Helper to assert strict mode rejects extra keys.
 * Matches pattern from common.test.ts.
 */
function assertStrictModeRejectsExtraKey<T>(
  schema: { safeParse: (input: unknown) => { success: boolean } },
  validObject: T,
  extraKey: string = "extraUnknownField"
): void {
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  expect(resultWithExtra.success).toBe(false);

  const resultWithoutExtra = schema.safeParse(validObject);
  expect(resultWithoutExtra.success).toBe(true);
}

/**
 * Helper to extract error message from failed parse result.
 */
function getErrorMessage(result: { success: false; error: { issues: Array<{ message: string }> } }): string {
  return result.error.issues.map(i => i.message).join('; ');
}

// ============================================================================
// Tests
// ============================================================================

describe('ArtifactBase Schema', () => {
  // ==========================================================================
  // Basic Acceptance Tests
  // ==========================================================================
  describe('valid artifact base', () => {
    test('accepts valid artifact base version 1', () => {
      const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V1);
      expect(result.success).toBe(true);
    });

    test('accepts valid artifact base version 2 with supersedesVersion', () => {
      const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V2);
      expect(result.success).toBe(true);
    });

    test('accepts all artifact types from schema enum', () => {
      // Use ArtifactType.options for resilience against enum changes
      for (const artifactType of ArtifactType.options) {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          artifactType
        });
        expect(result.success).toBe(true);
      }
    });
  });

  // ==========================================================================
  // 0.4.1: Required Field Presence (INV-3, TR-3.1)
  // ==========================================================================
  describe('required field presence (INV-3, TR-3.1)', () => {
    test('rejects missing artifactId', () => {
      const { artifactId, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });

    test('rejects missing artifactType', () => {
      const { artifactType, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });

    test('rejects missing sessionId', () => {
      const { sessionId, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });

    test('rejects missing version', () => {
      const { version, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });

    test('rejects missing createdAt', () => {
      const { createdAt, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });

    test('rejects missing model', () => {
      const { model, ...rest } = VALID_ARTIFACT_BASE_V1;
      const result = ArtifactBase.safeParse(rest);
      expect(result.success).toBe(false);
    });
  });

  // ==========================================================================
  // 0.4.1: Field Type Constraints (TR-3.1, FR-3)
  // ==========================================================================
  describe('field type constraints (TR-3.1, FR-3)', () => {
    test('rejects artifactId - not a UUID', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        artifactId: "not-a-uuid"
      });
      expect(result.success).toBe(false);
    });

    test('rejects artifactType - invalid enum value', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        artifactType: "invalid"
      });
      expect(result.success).toBe(false);
    });

    test('rejects sessionId - empty string', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        sessionId: ""
      });
      expect(result.success).toBe(false);
    });

    test('rejects sessionId - whitespace only', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        sessionId: "   "
      });
      expect(result.success).toBe(false);
    });

    test('rejects version - not an integer (float)', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        version: 1.5
      });
      expect(result.success).toBe(false);
    });

    test('rejects version - zero', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        version: 0
      });
      expect(result.success).toBe(false);
    });

    test('rejects version - negative', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        version: -1
      });
      expect(result.success).toBe(false);
    });

    test('rejects createdAt - invalid datetime', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        createdAt: "not-a-datetime"
      });
      expect(result.success).toBe(false);
    });

    test('rejects model - missing vendor', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        model: { name: "claude-3" }
      });
      expect(result.success).toBe(false);
    });

    test('rejects model - missing name', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        model: { vendor: "anthropic" }
      });
      expect(result.success).toBe(false);
    });
  });

  // ==========================================================================
  // 0.4.1: Strict Mode (INV-12)
  // ==========================================================================
  describe('strict mode (INV-12)', () => {
    test('rejects extra unknown field', () => {
      assertStrictModeRejectsExtraKey(ArtifactBase, VALID_ARTIFACT_BASE_V1);
    });
  });

  // ==========================================================================
  // 0.4.2: Version Supersession (INV-5, TR-3.3)
  // ==========================================================================
  describe('version supersession (INV-5, TR-3.3)', () => {
    describe('version 1 rules', () => {
      test('version 1 without supersedesVersion accepted', () => {
        const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V1);
        expect(result.success).toBe(true);
      });

      test('version 1 with supersedesVersion rejected', () => {
        // Use supersedesVersion: 1 (valid number) to test conditional rule via superRefine,
        // not supersedesVersion: 0 which would fail min(1) constraint first
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          supersedesVersion: 1
        });
        expect(result.success).toBe(false);
      });

      test('version 1 rejection message mentions "absent when version is 1"', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          supersedesVersion: 1
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(getErrorMessage(result)).toContain('absent when version is 1');
        }
      });
    });

    describe('version 2+ rules', () => {
      test('version 2 with supersedesVersion=1 accepted', () => {
        const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V2);
        expect(result.success).toBe(true);
      });

      test('version 2 without supersedesVersion rejected', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2
          // Missing supersedesVersion
        });
        expect(result.success).toBe(false);
      });

      test('version 2 rejection message mentions "required when version is 2"', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(getErrorMessage(result)).toContain('required when version is 2');
        }
      });

      test('version 3 with supersedesVersion=2 accepted', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 3,
          supersedesVersion: 2
        });
        expect(result.success).toBe(true);
      });
    });

    describe('supersession chain validation', () => {
      test('supersedesVersion equal to version rejected', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2,
          supersedesVersion: 2
        });
        expect(result.success).toBe(false);
      });

      test('supersedesVersion greater than version rejected', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2,
          supersedesVersion: 3
        });
        expect(result.success).toBe(false);
      });

      test('invalid chain rejection message mentions "less than version"', () => {
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2,
          supersedesVersion: 2
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(getErrorMessage(result)).toContain('less than version');
        }
      });
    });

    describe('numeric constraints', () => {
      test('supersedesVersion=0 rejected by min(1) constraint', () => {
        // This tests the numeric min(1) constraint, separate from conditional rules
        // Use version 2 so we're not conflating with "version 1 must not have supersedesVersion"
        const result = ArtifactBase.safeParse({
          ...VALID_ARTIFACT_BASE_V1,
          version: 2,
          supersedesVersion: 0
        });
        expect(result.success).toBe(false);
        // Assert error message proves min(1) constraint, not a superRefine conditional rule
        // Zod message: "Too small: expected number to be >=1"
        if (!result.success) {
          const msg = getErrorMessage(result);
          expect(msg).toMatch(/>=\s*1|greater than or equal to 1/i);
        }
      });
    });
  });

  // ==========================================================================
  // 0.4.3: Tags Array (FR-3)
  // ==========================================================================
  describe('tags array (FR-3)', () => {
    test('tags omitted defaults to empty array', () => {
      const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V1);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.tags).toEqual([]);
      }
    });

    test('empty tags array accepted', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        tags: []
      });
      expect(result.success).toBe(true);
    });

    test('valid tags array accepted', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        tags: ["architecture", "security", "review"]
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.tags).toEqual(["architecture", "security", "review"]);
      }
    });

    test('tags with empty string rejected', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        tags: ["valid", ""]
      });
      expect(result.success).toBe(false);
    });

    test('tags with whitespace-only string rejected', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        tags: ["valid", "   "]
      });
      expect(result.success).toBe(false);
    });
  });

  // ==========================================================================
  // 0.4.3: Metadata Map (FR-3)
  // ==========================================================================
  describe('metadata map (FR-3)', () => {
    test('metadata omitted (undefined) accepted', () => {
      const result = ArtifactBase.safeParse(VALID_ARTIFACT_BASE_V1);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.metadata).toBeUndefined();
      }
    });

    test('empty metadata object accepted', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        metadata: {}
      });
      expect(result.success).toBe(true);
    });

    test('metadata with string values accepted', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        metadata: { source: "user", priority: "high" }
      });
      expect(result.success).toBe(true);
    });

    test('metadata with nested objects accepted', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        metadata: {
          context: {
            files: ["a.ts", "b.ts"],
            lineCount: 150
          }
        }
      });
      expect(result.success).toBe(true);
    });

    test('metadata as primitive string rejected', () => {
      const result = ArtifactBase.safeParse({
        ...VALID_ARTIFACT_BASE_V1,
        metadata: "not an object"
      });
      expect(result.success).toBe(false);
    });
  });
});
