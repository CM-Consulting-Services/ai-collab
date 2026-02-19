// packages/protocol/src/schemas/plan.test.ts
// WBS 0.5.x - Plan Artifact Schema Tests

import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { PlanHypothesis, PlanStep, PlanArtifact } from './plan.js';

// ============================================================================
// Golden Sample Constants
// ============================================================================

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";

// ModelRef: vendor (NonEmptyString), name (NonEmptyString), version (NonEmptyString.optional())
const VALID_MODEL_REF = {
  vendor: "anthropic",
  name: "claude-3-opus"
} as const;

interface ArtifactBaseOptions {
  includeTags?: boolean;
  includeMetadata?: boolean;
}

/**
 * Returns valid ArtifactBase fields for the given version.
 * ArtifactBase requires: artifactId, artifactType, sessionId, version, createdAt, model
 * ArtifactBase optional: supersedesVersion (conditional on version), tags, metadata
 *
 * superRefine rules from ArtifactBase:
 * - version === 1 && supersedesVersion !== undefined → ERROR
 * - version >= 2 && supersedesVersion === undefined → ERROR
 * - supersedesVersion >= version → ERROR
 */
function makeValidArtifactBaseFields(
  artifactType: "plan" | "critique" | "decision" = "plan",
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
    base.tags = ["performance", "investigation"];
  }

  if (options.includeMetadata) {
    base.metadata = { priority: "high" };
  }

  return base;
}

const VALID_FALSIFICATION = {
  test: "Run the test suite",
  expectedIfTrue: "All tests pass",
  expectedIfFalse: "At least one test fails"
} as const;

const VALID_HYPOTHESIS = {
  id: "h1",
  statement: "The authentication module is causing the timeout",
  falsification: VALID_FALSIFICATION
} as const;

const VALID_STEP = {
  id: "s1",
  title: "Review authentication logs"
} as const;

const VALID_STEP_FULL = {
  id: "s1",
  title: "Review authentication logs",
  details: "Check for timeout patterns in auth service logs",
  produces: ["log-analysis-report"]
} as const;

// Minimal valid plan - only required fields + one hypothesis (no tags/metadata)
const VALID_PLAN_MINIMAL = {
  ...makeValidArtifactBaseFields("plan", 1),
  problemSummary: "Service timeout under load",
  hypotheses: [VALID_HYPOTHESIS]
};

// Full valid plan - all fields populated (tags and metadata explicitly requested)
const VALID_PLAN_FULL = {
  ...makeValidArtifactBaseFields("plan", 1, { includeTags: true, includeMetadata: true }),
  problemSummary: "Service timeout under load",
  hypotheses: [VALID_HYPOTHESIS],
  assumptions: ["Database is reachable", "Load balancer is configured correctly"],
  unknowns: ["Peak traffic patterns", "Memory allocation limits"],
  steps: [VALID_STEP_FULL]
};

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Helper to assert strict mode rejects extra keys.
 * Uses Zod's unrecognized_keys issue.keys array to verify the injected key is rejected.
 */
function assertStrictModeRejectsExtraKey<T>(
  schema: { safeParse: (input: unknown) => { success: boolean; error?: z.ZodError } },
  validObject: T,
  extraKey: string = "extraUnknownField"
): void {
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  expect(resultWithExtra.success).toBe(false);

  // Find the unrecognized_keys issue and verify the injected key is in issue.keys
  if (!resultWithExtra.success && resultWithExtra.error) {
    const unrecognizedIssue = resultWithExtra.error.issues.find(
      issue => issue.code === "unrecognized_keys"
    );
    expect(unrecognizedIssue).toBeDefined();
    if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
      expect(unrecognizedIssue.keys).toContain(extraKey);
    }
  }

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
    issue => JSON.stringify(issue.path) === JSON.stringify(expectedPath)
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
    issue => JSON.stringify(issue.path) === JSON.stringify(path) &&
             (code === undefined || issue.code === code)
  );
}

// ============================================================================
// Tests
// ============================================================================

// ==========================================================================
// PlanHypothesis Schema (0.5.2)
// ==========================================================================
describe('PlanHypothesis Schema', () => {
  describe('valid hypothesis', () => {
    test('accepts valid hypothesis', () => {
      const result = PlanHypothesis.safeParse(VALID_HYPOTHESIS);
      expect(result.success).toBe(true);
    });
  });

  describe('required fields', () => {
    test('rejects missing id', () => {
      const { id, ...rest } = VALID_HYPOTHESIS;
      const result = PlanHypothesis.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["id"]);
      }
    });

    test('rejects missing statement', () => {
      const { statement, ...rest } = VALID_HYPOTHESIS;
      const result = PlanHypothesis.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });

    test('rejects empty statement', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        statement: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });

    test('rejects whitespace-only statement', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        statement: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });
  });

  describe('falsification structure', () => {
    test('rejects missing falsification', () => {
      const { falsification, ...rest } = VALID_HYPOTHESIS;
      const result = PlanHypothesis.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification"]);
      }
    });

    test('rejects missing falsification.test', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          expectedIfTrue: "Pass",
          expectedIfFalse: "Fail"
        }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification", "test"]);
      }
    });

    test('rejects missing falsification.expectedIfTrue', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          test: "Run test",
          expectedIfFalse: "Fail"
        }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification", "expectedIfTrue"]);
      }
    });

    test('rejects missing falsification.expectedIfFalse', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          test: "Run test",
          expectedIfTrue: "Pass"
        }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification", "expectedIfFalse"]);
      }
    });

    test('rejects empty falsification.test', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          ...VALID_FALSIFICATION,
          test: ""
        }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification", "test"]);
      }
    });

    test('rejects whitespace-only falsification.test', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          ...VALID_FALSIFICATION,
          test: "   "
        }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["falsification", "test"]);
      }
    });
  });

  describe('strict mode', () => {
    test('rejects extra field on hypothesis', () => {
      assertStrictModeRejectsExtraKey(PlanHypothesis, VALID_HYPOTHESIS);
    });

    test('rejects extra field on falsification', () => {
      const result = PlanHypothesis.safeParse({
        ...VALID_HYPOTHESIS,
        falsification: {
          ...VALID_FALSIFICATION,
          extraField: "injected"
        }
      });
      expect(result.success).toBe(false);
      // Strict mode violation: verify unrecognized_keys issue with extraField in keys
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(i => i.code === "unrecognized_keys");
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("extraField");
        }
      }
    });
  });
});

// ==========================================================================
// PlanStep Schema (0.5.3)
// ==========================================================================
describe('PlanStep Schema', () => {
  describe('valid step', () => {
    test('accepts minimal valid step', () => {
      const result = PlanStep.safeParse(VALID_STEP);
      expect(result.success).toBe(true);
    });

    test('accepts full valid step', () => {
      const result = PlanStep.safeParse(VALID_STEP_FULL);
      expect(result.success).toBe(true);
    });
  });

  describe('required fields', () => {
    test('rejects missing id', () => {
      const { id, ...rest } = VALID_STEP;
      const result = PlanStep.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["id"]);
      }
    });

    test('rejects missing title', () => {
      const { title, ...rest } = VALID_STEP;
      const result = PlanStep.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["title"]);
      }
    });

    test('rejects empty title', () => {
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        title: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["title"]);
      }
    });

    test('rejects whitespace-only title', () => {
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        title: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["title"]);
      }
    });
  });

  describe('optional fields', () => {
    test('details can be absent', () => {
      const result = PlanStep.safeParse(VALID_STEP);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.details).toBeUndefined();
      }
    });

    test('details can be empty string', () => {
      // details is z.string().optional(), not NonEmptyString
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        details: ""
      });
      expect(result.success).toBe(true);
    });

    test('details rejects null', () => {
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        details: null
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["details"]);
      }
    });

    test('details rejects number', () => {
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        details: 42
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["details"]);
      }
    });

    test('produces defaults to empty array', () => {
      const result = PlanStep.safeParse(VALID_STEP);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.produces).toEqual([]);
      }
    });

    test('produces rejects empty string in array', () => {
      const result = PlanStep.safeParse({
        ...VALID_STEP,
        produces: ["valid", ""]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["produces", 1]);
      }
    });
  });

  describe('strict mode', () => {
    test('rejects extra field on step', () => {
      assertStrictModeRejectsExtraKey(PlanStep, VALID_STEP);
    });
  });
});

// ==========================================================================
// PlanArtifact Schema (0.5.1, 0.5.2, 0.5.3)
// ==========================================================================
describe('PlanArtifact Schema', () => {
  // ========================================================================
  // Valid Plan Tests (0.5.1)
  // ========================================================================
  describe('valid plan artifact', () => {
    test('accepts minimal valid plan', () => {
      const result = PlanArtifact.safeParse(VALID_PLAN_MINIMAL);
      expect(result.success).toBe(true);
    });

    test('accepts full valid plan with all fields', () => {
      const result = PlanArtifact.safeParse(VALID_PLAN_FULL);
      expect(result.success).toBe(true);
    });
  });

  // ========================================================================
  // Extends ArtifactBase (0.5.1)
  // ========================================================================
  describe('extends ArtifactBase', () => {
    test('inherits base field requirements - missing artifactId rejected', () => {
      const { artifactId, ...rest } = VALID_PLAN_MINIMAL as Record<string, unknown>;
      const result = PlanArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactId"]);
      }
    });

    test('inherits version supersession rules - version 2 without supersedesVersion rejected', () => {
      // Start from known good version 2 plan, then remove supersedesVersion
      const validV2Base = makeValidArtifactBaseFields("plan", 2);
      const { supersedesVersion, ...baseWithoutSupersedes } = validV2Base;
      const result = PlanArtifact.safeParse({
        ...baseWithoutSupersedes,
        problemSummary: "Test problem",
        hypotheses: [VALID_HYPOTHESIS]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["supersedesVersion"]);
      }
    });

    test('artifactType must be literal "plan"', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        artifactType: "critique"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactType"]);
      }
    });

    // Positive control: version 2 with supersedesVersion 1 accepted
    test('version 2 with supersedesVersion 1 accepted (superRefine positive control)', () => {
      const result = PlanArtifact.safeParse({
        ...makeValidArtifactBaseFields("plan", 2),
        problemSummary: "Test problem",
        hypotheses: [VALID_HYPOTHESIS]
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.version).toBe(2);
        expect(result.data.supersedesVersion).toBe(1);
      }
    });

    // superRefine rule 1: version 1 with supersedesVersion present rejected
    test('version 1 with supersedesVersion present rejected (superRefine rule 1)', () => {
      const result = PlanArtifact.safeParse({
        ...makeValidArtifactBaseFields("plan", 1),
        supersedesVersion: 1, // Invalid: v1 cannot have supersedesVersion (use 1, not 0, to avoid min(1) failure)
        problemSummary: "Test problem",
        hypotheses: [VALID_HYPOTHESIS]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["supersedesVersion"]);
        // Verify this is the superRefine custom error, not a min(1) too_small error
        const issue = findIssueByPath(result, ["supersedesVersion"]);
        expect(issue).toBeDefined();
        expect(issue?.code).toBe("custom"); // superRefine uses custom code
        expect(issue?.code).not.toBe("too_small");
      }
    });

    // superRefine rule 3: supersedesVersion >= version rejected
    test('supersedesVersion >= version rejected (superRefine rule 3)', () => {
      const result = PlanArtifact.safeParse({
        ...makeValidArtifactBaseFields("plan", 2),
        supersedesVersion: 2, // Invalid: must be < version
        problemSummary: "Test problem",
        hypotheses: [VALID_HYPOTHESIS]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["supersedesVersion"]);
        // Verify this is the superRefine custom error, not a min(1) too_small error
        const issue = findIssueByPath(result, ["supersedesVersion"]);
        expect(issue).toBeDefined();
        expect(issue?.code).toBe("custom"); // superRefine uses custom code
        expect(issue?.code).not.toBe("too_small");
      }
    });
  });

  // ========================================================================
  // Required Fields (0.5.1)
  // ========================================================================
  describe('required fields', () => {
    test('rejects missing problemSummary', () => {
      const { problemSummary, ...rest } = VALID_PLAN_MINIMAL;
      const result = PlanArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["problemSummary"]);
      }
    });

    test('rejects empty problemSummary', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        problemSummary: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["problemSummary"]);
      }
    });

    test('rejects whitespace-only problemSummary', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        problemSummary: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["problemSummary"]);
      }
    });
  });

  // ========================================================================
  // Hypotheses Array (0.5.2)
  // ========================================================================
  describe('hypotheses array', () => {
    test('rejects empty hypotheses array', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: []
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["hypotheses"]);
      }
    });

    test('empty hypotheses array triggers too_small issue with minimum 1', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: []
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        // Use findIssueByPath with code to locate the exact issue
        const issue = findIssueByPath(result, ["hypotheses"], "too_small");
        expect(issue).toBeDefined();
        if (issue && issue.code === "too_small") {
          expect(issue.minimum).toBe(1);
        }
      }
    });

    test('accepts multiple hypotheses', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: [
          VALID_HYPOTHESIS,
          { ...VALID_HYPOTHESIS, id: "h2", statement: "Second hypothesis" }
        ]
      });
      expect(result.success).toBe(true);
    });

    test('rejects hypothesis with invalid structure', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: [{ id: "h1" }] // Missing required fields
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        // Should report missing statement at hypotheses[0].statement
        assertErrorPath(result, ["hypotheses", 0, "statement"]);
      }
    });
  });

  // ========================================================================
  // Optional Fields (0.5.3)
  // ========================================================================
  describe('optional fields', () => {
    test('assumptions defaults to empty array', () => {
      const result = PlanArtifact.safeParse(VALID_PLAN_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.assumptions).toEqual([]);
      }
    });

    test('unknowns defaults to empty array', () => {
      const result = PlanArtifact.safeParse(VALID_PLAN_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.unknowns).toEqual([]);
      }
    });

    test('steps defaults to empty array', () => {
      const result = PlanArtifact.safeParse(VALID_PLAN_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.steps).toEqual([]);
      }
    });

    test('valid assumptions array accepted', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        assumptions: ["Assumption 1", "Assumption 2"]
      });
      expect(result.success).toBe(true);
    });

    test('empty string in assumptions rejected', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        assumptions: ["Valid", ""]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["assumptions", 1]);
      }
    });

    test('whitespace-only in unknowns rejected', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        unknowns: ["Valid", "   "]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["unknowns", 1]);
      }
    });

    test('assumptions rejects non-array', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        assumptions: "not an array"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["assumptions"]);
      }
    });

    test('unknowns rejects array containing non-string', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        unknowns: ["valid", 42]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["unknowns", 1]);
      }
    });

    test('valid steps array accepted', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        steps: [VALID_STEP, VALID_STEP_FULL]
      });
      expect(result.success).toBe(true);
    });

    test('step with invalid structure rejected', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        steps: [{ id: "s1" }] // Missing title
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["steps", 0, "title"]);
      }
    });
  });

  // ========================================================================
  // Strict Mode (0.5.1)
  // ========================================================================
  describe('strict mode', () => {
    test('rejects extra field on plan artifact', () => {
      assertStrictModeRejectsExtraKey(PlanArtifact, VALID_PLAN_MINIMAL);
    });

    test('rejects extra field on nested hypothesis', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: [{
          ...VALID_HYPOTHESIS,
          extraField: "injected"
        }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(i => i.code === "unrecognized_keys");
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("extraField");
        }
      }
    });

    test('rejects extra field on nested step', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        steps: [{
          ...VALID_STEP,
          extraField: "injected"
        }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(i => i.code === "unrecognized_keys");
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("extraField");
        }
      }
    });

    test('rejects extra field on nested falsification', () => {
      const result = PlanArtifact.safeParse({
        ...VALID_PLAN_MINIMAL,
        hypotheses: [{
          ...VALID_HYPOTHESIS,
          falsification: {
            ...VALID_FALSIFICATION,
            extraField: "injected"
          }
        }]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const unrecognizedIssue = result.error.issues.find(i => i.code === "unrecognized_keys");
        expect(unrecognizedIssue).toBeDefined();
        if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
          expect(unrecognizedIssue.keys).toContain("extraField");
        }
      }
    });
  });
});
