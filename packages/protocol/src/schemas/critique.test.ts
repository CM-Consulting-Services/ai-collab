// packages/protocol/src/schemas/critique.test.ts
// WBS 0.6.x - Critique Artifact Schema Tests

import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { CritiqueFinding, CritiqueArtifact } from './critique.js';

// ============================================================================
// Golden Sample Constants (consistent with plan.test.ts, artifact-base.test.ts)
// ============================================================================

// Valid UUID format - use a fixed value for deterministic tests
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

// IsoDateTime: Follows established pattern from plan.test.ts and artifact-base.test.ts
// (each test file defines locally; no shared export exists in this repo).
// Format matches Zod's z.string().datetime() expectation: ISO 8601 with timezone.
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";

// ModelRef: vendor and name are NonEmptyString (required), version is optional
// Omit version to test minimal valid case
const VALID_MODEL_REF = {
  vendor: "anthropic",
  name: "claude-3-opus"
} as const;

// ArtifactRef for target field
const VALID_ARTIFACT_REF = {
  artifactId: VALID_UUID,
  version: 1
} as const;

// Minimal valid finding - only required fields
const VALID_FINDING = {
  id: "f1",
  category: "gap" as const,
  statement: "Missing error handling for edge case"
} as const;

// Full valid finding - all fields including optionals
const VALID_FINDING_FULL = {
  id: "f1",
  category: "risk" as const,
  statement: "Potential memory leak in loop",
  evidence: "Profiler shows 50MB growth over 1000 iterations",
  recommendation: "Use object pooling or weak references",
  severity: "high" as const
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
 */
function makeValidArtifactBaseFields(
  artifactType: "plan" | "critique" | "decision" = "critique",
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
    base.tags = ["review", "security"];
  }

  if (options.includeMetadata) {
    base.metadata = { reviewer: "alice", priority: 1 };
  }

  return base;
}

/**
 * Helper to assert strict mode rejects extra keys.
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
    issue => issue.code === "unrecognized_keys"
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
 * Message-agnostic and path-resilient.
 */
function assertSuperRefineError(
  result: { success: false; error: z.ZodError },
  stableToken: string = "supersedesVersion"
): void {
  const validPaths = [["supersedesVersion"], ["version"]];

  const customIssue = result.error.issues.find(
    (issue: z.ZodIssue) => issue.code === "custom" &&
             validPaths.some(p => JSON.stringify(issue.path) === JSON.stringify(p))
  );

  expect(customIssue).toBeDefined();
  expect(customIssue?.code).toBe("custom");
  if (stableToken) {
    expect(customIssue?.message.toLowerCase()).toContain(stableToken.toLowerCase());
  }
}

// ============================================================================
// Fixture Variants
// ============================================================================

// Minimal valid critique - only required fields, tags/metadata omitted to test defaults
const VALID_CRITIQUE_MINIMAL = {
  ...makeValidArtifactBaseFields("critique", 1),
  target: VALID_ARTIFACT_REF,
  summary: "Plan lacks error handling for network failures",
  findings: [VALID_FINDING]
};

// Full valid critique - all optional fields populated
const VALID_CRITIQUE_FULL = {
  ...makeValidArtifactBaseFields("critique", 1, { includeTags: true, includeMetadata: true }),
  target: VALID_ARTIFACT_REF,
  summary: "Comprehensive review of authentication plan",
  findings: [VALID_FINDING_FULL]
};

// ============================================================================
// Tests
// ============================================================================

// ==========================================================================
// CritiqueFinding Schema (0.6.2)
// ==========================================================================
describe('CritiqueFinding Schema', () => {
  describe('valid finding', () => {
    test('accepts valid minimal finding', () => {
      const result = CritiqueFinding.safeParse(VALID_FINDING);
      expect(result.success).toBe(true);
    });

    test('accepts valid finding with all optional fields', () => {
      const result = CritiqueFinding.safeParse(VALID_FINDING_FULL);
      expect(result.success).toBe(true);
    });

    test('multiple findings accepted in critique', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        findings: [
          VALID_FINDING,
          { ...VALID_FINDING, id: "f2", statement: "Second finding" }
        ]
      });
      expect(result.success).toBe(true);
    });
  });

  describe('required fields', () => {
    test('rejects missing id', () => {
      const { id, ...rest } = VALID_FINDING;
      const result = CritiqueFinding.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["id"]);
      }
    });

    test('rejects empty id', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        id: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["id"]);
      }
    });

    test('rejects missing category', () => {
      const { category, ...rest } = VALID_FINDING;
      const result = CritiqueFinding.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["category"]);
      }
    });

    test('rejects missing statement', () => {
      const { statement, ...rest } = VALID_FINDING;
      const result = CritiqueFinding.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });

    test('rejects empty statement', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        statement: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });

    test('rejects whitespace-only statement', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        statement: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["statement"]);
      }
    });
  });

  describe('category enumeration', () => {
    const VALID_CATEGORIES = ['gap', 'risk', 'assumption', 'logic', 'scope', 'security', 'performance', 'other'] as const;

    test.each(VALID_CATEGORIES)('accepts valid category: %s', (category) => {
      const result = CritiqueFinding.safeParse({ ...VALID_FINDING, category });
      expect(result.success).toBe(true);
    });

    test('rejects invalid category', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        category: "invalid-category"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["category"]);
      }
    });

    test('rejects empty string category', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        category: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["category"]);
      }
    });
  });

  describe('optional fields', () => {
    test('evidence omitted accepted', () => {
      const result = CritiqueFinding.safeParse(VALID_FINDING);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.evidence).toBeUndefined();
      }
    });

    test('evidence can be empty string', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        evidence: ""
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.evidence).toBe("");
      }
    });

    test('recommendation omitted accepted', () => {
      const result = CritiqueFinding.safeParse(VALID_FINDING);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.recommendation).toBeUndefined();
      }
    });

    test('recommendation can be empty string', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        recommendation: ""
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.recommendation).toBe("");
      }
    });
  });

  describe('severity default and values', () => {
    test('severity omitted defaults to medium', () => {
      const result = CritiqueFinding.safeParse(VALID_FINDING);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.severity).toBe("medium");
      }
    });

    const VALID_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;

    test.each(VALID_SEVERITIES)('accepts explicit severity: %s', (severity) => {
      const result = CritiqueFinding.safeParse({ ...VALID_FINDING, severity });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.severity).toBe(severity);
      }
    });

    test('rejects invalid severity', () => {
      const result = CritiqueFinding.safeParse({
        ...VALID_FINDING,
        severity: "invalid-severity"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["severity"]);
      }
    });
  });

  describe('strict mode', () => {
    test('rejects extra field on finding', () => {
      assertStrictModeRejectsExtraKey(CritiqueFinding, VALID_FINDING);
    });
  });
});

// ==========================================================================
// CritiqueArtifact Schema (0.6.1, 0.6.2)
// ==========================================================================
describe('CritiqueArtifact Schema', () => {
  // ========================================================================
  // Valid Critique Artifact (0.6.1)
  // ========================================================================
  describe('valid critique artifact', () => {
    test('accepts minimal valid critique', () => {
      const result = CritiqueArtifact.safeParse(VALID_CRITIQUE_MINIMAL);
      expect(result.success).toBe(true);
    });

    test('accepts full valid critique with all optional fields', () => {
      const result = CritiqueArtifact.safeParse(VALID_CRITIQUE_FULL);
      expect(result.success).toBe(true);
    });
  });

  // ========================================================================
  // Extends ArtifactBase (0.6.1)
  // ========================================================================
  describe('extends ArtifactBase', () => {
    test('inherits base field requirements - missing artifactId rejected', () => {
      const { artifactId, ...rest } = VALID_CRITIQUE_MINIMAL as Record<string, unknown>;
      const result = CritiqueArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactId"]);
      }
    });

    test('inherits version supersession rules - version 2 without supersedesVersion rejected', () => {
      const validV2Base = makeValidArtifactBaseFields("critique", 2);
      const { supersedesVersion, ...baseWithoutSupersedes } = validV2Base;
      const result = CritiqueArtifact.safeParse({
        ...baseWithoutSupersedes,
        target: VALID_ARTIFACT_REF,
        summary: "Test summary",
        findings: [VALID_FINDING]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });

    test('artifactType must be literal "critique"', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        artifactType: "plan"
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["artifactType"]);
      }
    });

    test('version 2 with supersedesVersion 1 accepted (positive control)', () => {
      const result = CritiqueArtifact.safeParse({
        ...makeValidArtifactBaseFields("critique", 2),
        target: VALID_ARTIFACT_REF,
        summary: "Test summary",
        findings: [VALID_FINDING]
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.version).toBe(2);
        expect(result.data.supersedesVersion).toBe(1);
      }
    });

    test('version 1 with supersedesVersion present rejected (superRefine rule 1)', () => {
      const result = CritiqueArtifact.safeParse({
        ...makeValidArtifactBaseFields("critique", 1),
        supersedesVersion: 1,
        target: VALID_ARTIFACT_REF,
        summary: "Test summary",
        findings: [VALID_FINDING]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });

    test('supersedesVersion >= version rejected (superRefine rule 3)', () => {
      const result = CritiqueArtifact.safeParse({
        ...makeValidArtifactBaseFields("critique", 2),
        supersedesVersion: 2,
        target: VALID_ARTIFACT_REF,
        summary: "Test summary",
        findings: [VALID_FINDING]
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertSuperRefineError(result);
      }
    });
  });

  // ========================================================================
  // Inherits ArtifactBase Defaults (0.6.1)
  // ========================================================================
  describe('inherits ArtifactBase defaults', () => {
    test('tags defaults to empty array when omitted', () => {
      const result = CritiqueArtifact.safeParse(VALID_CRITIQUE_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.tags).toEqual([]);
      }
    });
  });

  // ========================================================================
  // Required Fields (0.6.1)
  // ========================================================================
  describe('required fields', () => {
    test('rejects missing target', () => {
      const { target, ...rest } = VALID_CRITIQUE_MINIMAL as Record<string, unknown>;
      const result = CritiqueArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["target"]);
      }
    });

    test('rejects missing summary', () => {
      const { summary, ...rest } = VALID_CRITIQUE_MINIMAL as Record<string, unknown>;
      const result = CritiqueArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["summary"]);
      }
    });

    test('rejects empty summary', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        summary: ""
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["summary"]);
      }
    });

    test('rejects whitespace-only summary', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        summary: "   "
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["summary"]);
      }
    });

    test('rejects missing findings', () => {
      const { findings, ...rest } = VALID_CRITIQUE_MINIMAL as Record<string, unknown>;
      const result = CritiqueArtifact.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["findings"]);
      }
    });

    test('rejects empty findings array', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        findings: []
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["findings"], "too_small");
        expect(issue).toBeDefined();
      }
    });
  });

  // ========================================================================
  // Target Reference (INV-6, TR-3.4)
  // ========================================================================
  describe('target reference (INV-6, TR-3.4)', () => {
    test('valid target reference accepted', () => {
      const result = CritiqueArtifact.safeParse(VALID_CRITIQUE_MINIMAL);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.target).toEqual(VALID_ARTIFACT_REF);
      }
    });

    test('target missing artifactId rejected', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: { version: 1 }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["target", "artifactId"]);
      }
    });

    test('target missing version rejected', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: { artifactId: VALID_UUID }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["target", "version"]);
      }
    });

    test('target artifactId must be UUID', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: { artifactId: "not-a-uuid", version: 1 }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["target", "artifactId"]);
      }
    });

    test('target version must be positive integer (0 rejected)', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: { artifactId: VALID_UUID, version: 0 }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["target", "version"], "too_small");
        expect(issue).toBeDefined();
      }
    });

    test('target version must be positive integer (negative rejected)', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: { artifactId: VALID_UUID, version: -1 }
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["target", "version"], "too_small");
        expect(issue).toBeDefined();
      }
    });
  });

  // ========================================================================
  // Findings Array (0.6.2)
  // ========================================================================
  describe('findings array', () => {
    test('rejects finding with invalid structure', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        findings: [{ id: "f1" }] // Missing required fields
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["findings", 0, "category"]);
      }
    });

    test('empty findings array triggers too_small issue', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        findings: []
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = findIssueByPath(result, ["findings"], "too_small");
        expect(issue).toBeDefined();
        if (issue && issue.code === "too_small") {
          expect(issue.minimum).toBe(1);
        }
      }
    });
  });

  // ========================================================================
  // Strict Mode (0.6.1)
  // ========================================================================
  describe('strict mode', () => {
    test('rejects extra field on CritiqueArtifact', () => {
      assertStrictModeRejectsExtraKey(CritiqueArtifact, VALID_CRITIQUE_MINIMAL);
    });

    test('rejects extra field on target', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        target: {
          ...VALID_ARTIFACT_REF,
          extraField: "injected"
        }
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

    test('rejects extra field on nested finding', () => {
      const result = CritiqueArtifact.safeParse({
        ...VALID_CRITIQUE_MINIMAL,
        findings: [{
          ...VALID_FINDING,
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
  });
});
