// packages/protocol/src/schemas/decision.test.ts
// WBS 0.7.x - Decision Artifact Schema Tests

import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { DecisionArtifact } from './decision.js';

// ============================================================================
// Golden Sample Constants (consistent with critique.test.ts, plan.test.ts)
// ============================================================================

// Valid UUID format - use fixed values for deterministic tests
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_UUID_2 = "660e8400-e29b-41d4-a716-446655440001";

// IsoDateTime: Follows established pattern
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";

// ModelRef: vendor and name are NonEmptyString (required), version is optional
const VALID_MODEL_REF = {
  vendor: "anthropic",
  name: "claude-3-opus"
} as const;

// ArtifactRef for considered array
const VALID_ARTIFACT_REF = {
  artifactId: VALID_UUID,
  version: 1
} as const;

const VALID_ARTIFACT_REF_2 = {
  artifactId: VALID_UUID_2,
  version: 2
} as const;

// ============================================================================
// Test Helpers
// ============================================================================

interface ArtifactBaseOptions {
  includeTags?: boolean;
  includeMetadata?: boolean;
}

/**
 * Returns valid ArtifactBase fields for the given artifact type and version.
 * Reused from critique.test.ts pattern.
 */
function makeValidArtifactBaseFields(
  artifactType: "plan" | "critique" | "decision" = "decision",
  version: number = 1,
  options: ArtifactBaseOptions = {}
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    artifactId: VALID_UUID,
    artifactType,
    sessionId: "session-123",
    version,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF
  };

  // superRefine rule: version >= 2 requires supersedesVersion = version - 1
  if (version >= 2) {
    base.supersedesVersion = version - 1;
  }

  if (options.includeTags) {
    base.tags = ["approved", "final"];
  }

  if (options.includeMetadata) {
    base.metadata = { approver: "alice", confidence: 0.95 };
  }

  return base;
}

/**
 * Helper to assert strict mode rejects extra keys.
 * Reused from critique.test.ts pattern.
 */
function assertStrictModeRejectsExtraKey<T extends Record<string, unknown>>(
  schema: z.ZodTypeAny,
  validObject: T,
  extraKey: string = "extraUnknownField"
): void {
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  if (resultWithExtra.success) {
    expect.fail("Expected schema to reject extra key but it passed");
  }

  const unrecognizedIssue = resultWithExtra.error.issues.find(
    (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
  );
  expect(unrecognizedIssue).toBeDefined();
  if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
    expect(unrecognizedIssue.keys).toContain(extraKey);
  }

  // Positive control: valid object without extra key passes
  const resultWithoutExtra = schema.safeParse(validObject);
  expect(resultWithoutExtra.success).toBe(true);
}

/**
 * Helper to assert a validation failure includes the expected path.
 */
function assertErrorPath(
  result: { success: false; error: z.ZodError },
  expectedPath: (string | number)[]
): void {
  const hasPath = result.error.issues.some(
    (issue: z.ZodIssue) => JSON.stringify(issue.path) === JSON.stringify(expectedPath)
  );
  expect(hasPath).toBe(true);
}

/**
 * Helper to find issue by path and optionally by code.
 */
function findIssueByPath(
  result: { success: false; error: z.ZodError },
  path: (string | number)[],
  code?: string
): z.ZodIssue | undefined {
  return result.error.issues.find(
    (issue: z.ZodIssue) => JSON.stringify(issue.path) === JSON.stringify(path) &&
             (code === undefined || issue.code === code)
  );
}

/**
 * Helper to assert superRefine rule failures from ArtifactBase.
 *
 * Asserts only structural facts:
 * - At least one issue with code "custom" exists
 * - Issue path is either ["version"] or ["supersedesVersion"]
 *
 * Does NOT assert message content (messages may change without breaking contract).
 */
function assertSuperRefineError(
  result: { success: false; error: z.ZodError }
): void {
  const validPaths = [["supersedesVersion"], ["version"]];

  const customIssue = result.error.issues.find(
    (issue: z.ZodIssue) => issue.code === "custom" &&
             validPaths.some(p => JSON.stringify(issue.path) === JSON.stringify(p))
  );

  expect(customIssue).toBeDefined();
  expect(customIssue?.code).toBe("custom");
}

// ============================================================================
// Fixture Variants
// ============================================================================

// Minimal valid decision - only required fields, tags/metadata/closesSession omitted to test defaults
const VALID_DECISION_MINIMAL = {
  ...makeValidArtifactBaseFields("decision", 1),
  decision: "Proceed with authentication implementation using JWT tokens",
  rationale: "JWT provides stateless authentication suitable for our API architecture",
  considered: [VALID_ARTIFACT_REF]
};

// Full valid decision - all optional fields populated
const VALID_DECISION_FULL = {
  ...makeValidArtifactBaseFields("decision", 1, { includeTags: true, includeMetadata: true }),
  decision: "Approve the error handling refactor proposal",
  rationale: "The refactor improves error consistency and aligns with INV-14",
  considered: [VALID_ARTIFACT_REF, VALID_ARTIFACT_REF_2],
  closesSession: true
};

// ============================================================================
// Tests
// ============================================================================

// ==========================================================================
// DecisionArtifact Schema (0.7.1 + 0.7.2)
// ==========================================================================
describe('DecisionArtifact Schema', () => {
  // ========================================================================
  // Valid Decision Artifact (0.7.1)
  // ========================================================================
  describe('valid decision artifact', () => {
    test('accepts minimal valid decision', () => {
      const result = DecisionArtifact.safeParse(VALID_DECISION_MINIMAL);
      expect(result.success).toBe(true);
    });

    test('accepts full valid decision with all optional fields', () => {
      const result = DecisionArtifact.safeParse(VALID_DECISION_FULL);
      expect(result.success).toBe(true);
    });
  });

  // ========================================================================
  // Extends ArtifactBase (0.7.1)
  // ========================================================================
  describe('extends ArtifactBase', () => {
    test('inherits base field requirements - missing artifactId rejected', () => {
      const invalid = { ...VALID_DECISION_MINIMAL } as Record<string, unknown>;
      delete invalid.artifactId;
      const result = DecisionArtifact.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactId"]);
      }
    });

    test('inherits version supersession rules - version 2 without supersedesVersion rejected', () => {
      const invalid = {
        ...makeValidArtifactBaseFields("decision", 1),
        version: 2,
        // supersedesVersion intentionally missing
        decision: "Test decision",
        rationale: "Test rationale",
        considered: [VALID_ARTIFACT_REF]
      };
      delete (invalid as Record<string, unknown>).supersedesVersion;
      const result = DecisionArtifact.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });

    test('artifactType must be literal "decision" - other types rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        artifactType: "plan"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactType"]);
      }
    });

    test('version 2 with supersedesVersion 1 accepted', () => {
      const result = DecisionArtifact.safeParse({
        ...makeValidArtifactBaseFields("decision", 2),
        decision: "Updated decision",
        rationale: "Updated rationale",
        considered: [VALID_ARTIFACT_REF]
      });
      expect(result.success).toBe(true);
    });

    test('version 1 with supersedesVersion present rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        version: 1,
        supersedesVersion: 0
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });

    test('supersedesVersion >= version rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...makeValidArtifactBaseFields("decision", 2),
        supersedesVersion: 2, // same as version, should fail
        decision: "Test decision",
        rationale: "Test rationale",
        considered: [VALID_ARTIFACT_REF]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });
  });

  // ========================================================================
  // Inherits ArtifactBase Defaults (0.7.1)
  // ========================================================================
  describe('inherits ArtifactBase defaults', () => {
    test('when tags omitted, parsed output includes tags: []', () => {
      const result = DecisionArtifact.safeParse(VALID_DECISION_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.tags).toEqual([]);
      }
    });
  });

  // ========================================================================
  // Required Fields: decision (0.7.1)
  // ========================================================================
  describe('required fields: decision', () => {
    test('missing decision rejected', () => {
      const invalid = { ...VALID_DECISION_MINIMAL } as Record<string, unknown>;
      delete invalid.decision;
      const result = DecisionArtifact.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["decision"]);
      }
    });

    test('empty decision rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        decision: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["decision"]);
      }
    });

    test('whitespace-only decision rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        decision: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["decision"]);
      }
    });
  });

  // ========================================================================
  // Required Fields: rationale (0.7.1)
  // ========================================================================
  describe('required fields: rationale', () => {
    test('missing rationale rejected', () => {
      const invalid = { ...VALID_DECISION_MINIMAL } as Record<string, unknown>;
      delete invalid.rationale;
      const result = DecisionArtifact.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["rationale"]);
      }
    });

    test('empty rationale rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        rationale: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["rationale"]);
      }
    });

    test('whitespace-only rationale rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        rationale: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["rationale"]);
      }
    });
  });

  // ========================================================================
  // Required Fields: considered (0.7.1)
  // ========================================================================
  describe('required fields: considered', () => {
    test('missing considered rejected', () => {
      const invalid = { ...VALID_DECISION_MINIMAL } as Record<string, unknown>;
      delete invalid.considered;
      const result = DecisionArtifact.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["considered"]);
      }
    });

    test('empty considered array rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: []
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["considered"], "too_small");
        expect(issue).toBeDefined();
      }
    });
  });

  // ========================================================================
  // Considered Array (INV-6, TR-3.4) (0.7.1)
  // ========================================================================
  describe('considered array (INV-6)', () => {
    test('single valid ArtifactRef in considered accepted', () => {
      const result = DecisionArtifact.safeParse(VALID_DECISION_MINIMAL);
      expect(result.success).toBe(true);
    });

    test('multiple valid ArtifactRefs in considered accepted', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [VALID_ARTIFACT_REF, VALID_ARTIFACT_REF_2]
      });
      expect(result.success).toBe(true);
    });

    test('considered ref missing artifactId rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ version: 1 }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["considered", 0, "artifactId"]);
      }
    });

    test('considered ref missing version rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ artifactId: VALID_UUID }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["considered", 0, "version"]);
      }
    });

    test('considered ref artifactId must be UUID - invalid rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ artifactId: "not-a-uuid", version: 1 }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["considered", 0, "artifactId"]);
      }
    });

    test('considered ref version must be positive integer - 0 rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ artifactId: VALID_UUID, version: 0 }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["considered", 0, "version"], "too_small");
        expect(issue).toBeDefined();
      }
    });

    test('considered ref version must be positive integer - negative rejected', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ artifactId: VALID_UUID, version: -1 }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["considered", 0, "version"], "too_small");
        expect(issue).toBeDefined();
      }
    });

    test('considered ref with extra field rejected (ArtifactRef strict)', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ ...VALID_ARTIFACT_REF, extraField: "injected" }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(
          (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
        );
        expect(unrecognizedIssue).toBeDefined();
      }
    });
  });

  // ========================================================================
  // closesSession Field (0.7.2)
  // ========================================================================
  describe('closesSession field', () => {
    describe('default value', () => {
      test('when closesSession omitted, parsed output includes closesSession: false', () => {
        const result = DecisionArtifact.safeParse(VALID_DECISION_MINIMAL);
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.closesSession).toBe(false);
        }
      });

      test('explicitly setting closesSession: false returns false', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: false
        });
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.closesSession).toBe(false);
        }
      });
    });

    describe('explicit boolean values', () => {
      test('closesSession: true accepted and preserved', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: true
        });
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.closesSession).toBe(true);
        }
      });

      test('closesSession: false accepted and preserved', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: false
        });
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.closesSession).toBe(false);
        }
      });
    });

    describe('type validation', () => {
      test('string "true" rejected - must be boolean', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: "true"
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertErrorPath(result, ["closesSession"]);
        }
      });

      test('string "false" rejected - must be boolean', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: "false"
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertErrorPath(result, ["closesSession"]);
        }
      });

      test('number 1 rejected - must be boolean', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: 1
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertErrorPath(result, ["closesSession"]);
        }
      });

      test('number 0 rejected - must be boolean', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: 0
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertErrorPath(result, ["closesSession"]);
        }
      });

      test('null rejected - must be boolean', () => {
        const result = DecisionArtifact.safeParse({
          ...VALID_DECISION_MINIMAL,
          closesSession: null
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertErrorPath(result, ["closesSession"]);
        }
      });
    });
  });

  // ========================================================================
  // Strict Mode (0.7.1)
  // ========================================================================
  describe('strict mode', () => {
    test('extra field on DecisionArtifact rejected', () => {
      assertStrictModeRejectsExtraKey(DecisionArtifact, VALID_DECISION_MINIMAL);
    });

    test('extra field on considered ref rejected (ArtifactRef strict)', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        considered: [{ ...VALID_ARTIFACT_REF, unknownField: "test" }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(
          (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
        );
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("unknownField");
        }
      }
    });

    test('extra field on model rejected (ModelRef strict)', () => {
      const result = DecisionArtifact.safeParse({
        ...VALID_DECISION_MINIMAL,
        model: { ...VALID_MODEL_REF, extraModelField: "test" }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(
          (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
        );
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("extraModelField");
        }
      }
    });
  });
});
