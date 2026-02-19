// packages/protocol/src/schemas/session.test.ts

import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { Session } from './session.js';
import { SessionState } from './common.js';

// ============================================================================
// Golden Sample Constants
// ============================================================================

const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";
const VALID_ISO_DATETIME_2 = "2026-01-25T14:30:00.000Z";

// Valid open session - minimal required fields
const VALID_SESSION_OPEN = {
  sessionId: "session-abc-123",
  state: "open" as const,
  createdAt: VALID_ISO_DATETIME
};

// Valid closed session - with closedAt
const VALID_SESSION_CLOSED = {
  sessionId: "session-xyz-789",
  state: "closed" as const,
  createdAt: VALID_ISO_DATETIME,
  closedAt: VALID_ISO_DATETIME_2
};

// Full session with metadata
const VALID_SESSION_WITH_METADATA = {
  sessionId: "session-full-001",
  state: "open" as const,
  createdAt: VALID_ISO_DATETIME,
  metadata: { purpose: "code-review", priority: 1 }
};

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Helper to assert strict mode rejects extra keys.
 * Runner-neutral: uses standard assertions without expect.fail.
 */
function assertStrictModeRejectsExtraKey<T extends Record<string, unknown>>(
  schema: z.ZodTypeAny,
  validObject: T,
  extraKey: string = "extraUnknownField"
): void {
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  expect(resultWithExtra.success).toBe(false);

  if (!resultWithExtra.success) {
    const unrecognizedIssue = resultWithExtra.error.issues.find(
      (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
    );
    expect(unrecognizedIssue).toBeDefined();
    if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
      expect(Array.isArray(unrecognizedIssue.keys)).toBe(true);
      expect(unrecognizedIssue.keys).toContain(extraKey);
    }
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
 * Helper to assert a superRefine custom issue at path ["closedAt"].
 * Use for state-dependent validation failures:
 * - open + closedAt is a valid ISO datetime
 * - closed + missing closedAt
 */
function assertCustomIssueAtClosedAt(
  result: { success: false; error: z.ZodError }
): void {
  const customIssue = result.error.issues.find(
    (issue: z.ZodIssue) =>
      issue.code === "custom" &&
      JSON.stringify(issue.path) === JSON.stringify(["closedAt"])
  );
  expect(customIssue).toBeDefined();
  expect(customIssue?.code).toBe("custom");
}

/**
 * Helper to assert any issue exists at path ["closedAt"], optionally filtered by code.
 * Use for base schema failures (IsoDateTime/type issues):
 * - closedAt null
 * - closedAt empty string
 * - closedAt invalid datetime string
 */
function assertHasIssueAtClosedAt(
  result: { success: false; error: z.ZodError },
  code?: string
): void {
  const issue = result.error.issues.find(
    (issue: z.ZodIssue) =>
      JSON.stringify(issue.path) === JSON.stringify(["closedAt"]) &&
      (code === undefined || issue.code === code)
  );
  expect(issue).toBeDefined();
}

// ============================================================================
// Tests
// ============================================================================

describe('Session Schema', () => {
  // ==========================================================================
  // 0.8.1: Valid Session Tests
  // ==========================================================================
  describe('valid session', () => {
    test('accepts minimal valid open session', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
    });

    test('accepts minimal valid closed session with closedAt', () => {
      const result = Session.safeParse(VALID_SESSION_CLOSED);
      expect(result.success).toBe(true);
    });

    test('accepts open session with metadata', () => {
      const result = Session.safeParse(VALID_SESSION_WITH_METADATA);
      expect(result.success).toBe(true);
    });

    test('accepts closed session with metadata', () => {
      const result = Session.safeParse({
        ...VALID_SESSION_CLOSED,
        metadata: { reason: "completed", reviewCount: 3 }
      });
      expect(result.success).toBe(true);
    });
  });

  // ==========================================================================
  // 0.8.1: Required Fields - sessionId
  // ==========================================================================
  describe('required fields: sessionId', () => {
    test('rejects missing sessionId', () => {
      const { sessionId, ...rest } = VALID_SESSION_OPEN;
      const result = Session.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["sessionId"]);
      }
    });

    test('rejects empty sessionId', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, sessionId: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["sessionId"]);
      }
    });

    test('rejects whitespace-only sessionId', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, sessionId: "   " });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["sessionId"]);
      }
    });

    test('accepts valid sessionId', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
    });
  });

  // ==========================================================================
  // 0.8.1: Required Fields - state
  // ==========================================================================
  describe('required fields: state', () => {
    test('rejects missing state', () => {
      const { state, ...rest } = VALID_SESSION_OPEN;
      const result = Session.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["state"]);
      }
    });

    test('rejects invalid state value', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, state: "pending" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["state"]);
      }
    });

    test('rejects empty string state', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, state: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["state"]);
      }
    });
  });

  // ==========================================================================
  // 0.8.1: Required Fields - createdAt
  // ==========================================================================
  describe('required fields: createdAt', () => {
    test('rejects missing createdAt', () => {
      const { createdAt, ...rest } = VALID_SESSION_OPEN;
      const result = Session.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["createdAt"]);
      }
    });

    test('rejects invalid datetime format', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, createdAt: "not-a-datetime" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["createdAt"]);
      }
    });

    test('rejects empty string createdAt', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, createdAt: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["createdAt"]);
      }
    });

    test('accepts valid ISO datetime', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
    });
  });

  // ==========================================================================
  // 0.8.1: State Enumeration
  // ==========================================================================
  describe('state enumeration', () => {
    test('accepts state open', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
    });

    test('accepts state closed with closedAt', () => {
      const result = Session.safeParse(VALID_SESSION_CLOSED);
      expect(result.success).toBe(true);
    });

    test('rejects invalid state pending', () => {
      const result = Session.safeParse({ ...VALID_SESSION_OPEN, state: "pending" });
      expect(result.success).toBe(false);
      if (!result.success) {
        assertErrorPath(result, ["state"]);
      }
    });

    test('accepts all state values from schema enum', () => {
      for (const state of SessionState.options) {
        const session = state === 'open'
          ? { ...VALID_SESSION_OPEN, state }
          : { ...VALID_SESSION_CLOSED, state };
        const result = Session.safeParse(session);
        expect(result.success).toBe(true);
      }
    });
  });

  // ==========================================================================
  // 0.8.1: Optional Fields
  // ==========================================================================
  describe('optional fields', () => {
    test('accepts session without metadata', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
    });

    test('accepts session with valid metadata object', () => {
      const result = Session.safeParse(VALID_SESSION_WITH_METADATA);
      expect(result.success).toBe(true);
    });

    test('accepts session with nested values in metadata', () => {
      const result = Session.safeParse({
        ...VALID_SESSION_OPEN,
        metadata: {
          nested: { deep: { value: "test" } },
          array: [1, 2, 3]
        }
      });
      expect(result.success).toBe(true);
    });

    test('accepts open session without closedAt', () => {
      const result = Session.safeParse(VALID_SESSION_OPEN);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.closedAt).toBeUndefined();
      }
    });
  });

  // ==========================================================================
  // 0.8.1: Strict Mode
  // ==========================================================================
  describe('strict mode', () => {
    test('rejects extra field on Session', () => {
      assertStrictModeRejectsExtraKey(Session, VALID_SESSION_OPEN);
    });

    test('rejects extra field even with valid base fields', () => {
      assertStrictModeRejectsExtraKey(Session, VALID_SESSION_CLOSED, "unknownField");
    });

    test('accepts unknown nested field in metadata (metadata is record)', () => {
      const result = Session.safeParse({
        ...VALID_SESSION_OPEN,
        metadata: { anyKey: "anyValue", nested: { whatever: true } }
      });
      expect(result.success).toBe(true);
    });
  });

  // ==========================================================================
  // 0.8.2: State-Dependent closedAt Validation (INV-8)
  // ==========================================================================
  describe('state-dependent closedAt validation (INV-8)', () => {
    // ------------------------------------------------------------------------
    // State 'open' + closedAt Rules
    // ------------------------------------------------------------------------
    describe('state open + closedAt rules', () => {
      test('accepts open session without closedAt', () => {
        const result = Session.safeParse(VALID_SESSION_OPEN);
        expect(result.success).toBe(true);
      });

      test('rejects open session with closedAt = valid ISO datetime (superRefine)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: VALID_ISO_DATETIME_2
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertCustomIssueAtClosedAt(result);
        }
      });

      test('accepts open session with closedAt present but undefined', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: undefined
        });
        expect(result.success).toBe(true);
      });

      test('rejects open session with closedAt = null (base schema type error)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: null
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertHasIssueAtClosedAt(result);
        }
      });

      test('rejects open session with closedAt = empty string (IsoDateTime validation)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: ""
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertHasIssueAtClosedAt(result);
        }
      });
    });

    // ------------------------------------------------------------------------
    // State 'closed' + closedAt Rules
    // ------------------------------------------------------------------------
    describe('state closed + closedAt rules', () => {
      test('accepts closed session with valid closedAt', () => {
        const result = Session.safeParse(VALID_SESSION_CLOSED);
        expect(result.success).toBe(true);
      });

      test('rejects closed session without closedAt (superRefine)', () => {
        const { closedAt, ...rest } = VALID_SESSION_CLOSED;
        const result = Session.safeParse(rest);
        expect(result.success).toBe(false);
        if (!result.success) {
          assertCustomIssueAtClosedAt(result);
        }
      });

      test('rejects closed session with closedAt = undefined (superRefine)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_CLOSED,
          closedAt: undefined
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertCustomIssueAtClosedAt(result);
        }
      });

      test('rejects closed session with closedAt = invalid datetime (IsoDateTime validation)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_CLOSED,
          closedAt: "not-a-datetime"
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertHasIssueAtClosedAt(result);
        }
      });

      test('rejects closed session with closedAt = empty string (IsoDateTime validation)', () => {
        const result = Session.safeParse({
          ...VALID_SESSION_CLOSED,
          closedAt: ""
        });
        expect(result.success).toBe(false);
        if (!result.success) {
          assertHasIssueAtClosedAt(result);
        }
      });
    });

    // ------------------------------------------------------------------------
    // Edge Cases
    // ------------------------------------------------------------------------
    describe('edge cases', () => {
      test('accepts closedAt before createdAt (temporal order not enforced by schema)', () => {
        const result = Session.safeParse({
          sessionId: "session-edge-001",
          state: "closed" as const,
          createdAt: VALID_ISO_DATETIME_2,  // Later time
          closedAt: VALID_ISO_DATETIME      // Earlier time
        });
        expect(result.success).toBe(true);
      });

      test('accepts closedAt equal to createdAt', () => {
        const result = Session.safeParse({
          sessionId: "session-edge-002",
          state: "closed" as const,
          createdAt: VALID_ISO_DATETIME,
          closedAt: VALID_ISO_DATETIME
        });
        expect(result.success).toBe(true);
      });

      test('confirms superRefine sees raw value before IsoDateTime validation transforms it', () => {
        // Open with valid datetime should trigger custom issue only
        const openWithValid = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: VALID_ISO_DATETIME_2
        });
        expect(openWithValid.success).toBe(false);
        if (!openWithValid.success) {
          const customIssue = openWithValid.error.issues.find(
            (issue) => issue.code === "custom"
          );
          expect(customIssue).toBeDefined();
          // Only custom issue, no datetime validation error
          expect(openWithValid.error.issues.length).toBe(1);
        }

        // Open with invalid datetime triggers BOTH errors:
        // 1. IsoDateTime validation error at ["closedAt"]
        // 2. superRefine custom issue (because "invalid" is truthy)
        const openWithInvalid = Session.safeParse({
          ...VALID_SESSION_OPEN,
          closedAt: "invalid"
        });
        expect(openWithInvalid.success).toBe(false);
        if (!openWithInvalid.success) {
          // Both errors present
          const isoError = openWithInvalid.error.issues.find(
            (issue) => issue.code !== "custom" &&
              JSON.stringify(issue.path) === JSON.stringify(["closedAt"])
          );
          const customIssue = openWithInvalid.error.issues.find(
            (issue) => issue.code === "custom"
          );
          expect(isoError).toBeDefined();
          expect(customIssue).toBeDefined();
        }
      });
    });
  });
});
