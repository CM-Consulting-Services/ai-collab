import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { Uuid, IsoDateTime, NonEmptyString, JsonValue, ArtifactType, SessionState, ErrorCode, ModelRef, ArtifactRef, ErrorBody, OkEnvelope, ErrEnvelope } from './common.js';

// Golden sample constants - reuse across all reference type tests
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

const VALID_MODEL_REF_WITH_VERSION = {
  vendor: "anthropic",
  name: "claude-3-opus",
  version: "20240229"
} as const;

const VALID_MODEL_REF_WITHOUT_VERSION = {
  vendor: "openai",
  name: "gpt-4"
} as const;

const VALID_ARTIFACT_REF = {
  artifactId: VALID_UUID,
  version: 1
} as const;

const VALID_ERROR_BODY = {
  errorCode: "VALIDATION_ERROR",
  message: "Request validation failed"
} as const;

const VALID_ERROR_BODY_WITH_DETAILS = {
  errorCode: "VALIDATION_ERROR",
  message: "Request validation failed",
  details: {
    field: "sessionId",
    reason: "Invalid UUID format"
  }
} as const;

const VALID_ERR_ENVELOPE = {
  ok: false as const,
  error: VALID_ERROR_BODY
} as const;

// Test data schemas for OkEnvelope generic behavior
const SimpleDataSchema = z.object({
  id: Uuid,
  name: NonEmptyString
}).strict();

const VALID_SIMPLE_DATA = {
  id: VALID_UUID,
  name: "test-item"
} as const;

const VALID_OK_ENVELOPE = {
  ok: true as const,
  data: VALID_SIMPLE_DATA
} as const;

// Discriminated union factory for envelope tests
// Proves OkEnvelope and ErrEnvelope work together as discriminated union
const EnvelopeFor = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.discriminatedUnion("ok", [OkEnvelope(dataSchema), ErrEnvelope]);

/**
 * Asserts that a schema in strict mode rejects an object with an extra key.
 * Uses pass/fail comparison as the only proof—no logging, no attribution checks.
 */
function assertStrictModeRejectsExtraKey<T>(
  schema: z.ZodSchema<T>,
  validObject: T,
  extraKey: string = "extra"
): void {
  // Proof: object with extra key fails
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  expect(resultWithExtra.success).toBe(false);

  // Proof: same object without extra key passes
  const resultWithoutExtra = schema.safeParse(validObject);
  expect(resultWithoutExtra.success).toBe(true);
}

describe('Uuid Schema', () => {
  test('accepts valid UUID v4', () => {
    const result = Uuid.safeParse('550e8400-e29b-41d4-a716-446655440000');
    expect(result.success).toBe(true);
  });

  test('rejects invalid - not a UUID', () => {
    const result = Uuid.safeParse('not-a-uuid');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty string', () => {
    const result = Uuid.safeParse('');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - number', () => {
    const result = Uuid.safeParse(123);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - null', () => {
    const result = Uuid.safeParse(null);
    expect(result.success).toBe(false);
  });
});

describe('IsoDateTime Schema', () => {
  test('accepts valid ISO datetime', () => {
    const result = IsoDateTime.safeParse('2026-01-24T10:30:00Z');
    expect(result.success).toBe(true);
  });

  test('accepts valid with milliseconds', () => {
    const result = IsoDateTime.safeParse('2026-01-24T10:30:00.000Z');
    expect(result.success).toBe(true);
  });

  test('rejects invalid - date only', () => {
    const result = IsoDateTime.safeParse('2026-01-24');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - arbitrary string', () => {
    const result = IsoDateTime.safeParse('yesterday');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty', () => {
    const result = IsoDateTime.safeParse('');
    expect(result.success).toBe(false);
  });
});

describe('NonEmptyString Schema', () => {
  test('accepts valid - single char', () => {
    const result = NonEmptyString.safeParse('a');
    expect(result.success).toBe(true);
  });

  test('accepts valid - long string', () => {
    const result = NonEmptyString.safeParse('hello world');
    expect(result.success).toBe(true);
  });

  test('rejects invalid - empty string', () => {
    const result = NonEmptyString.safeParse('');
    expect(result.success).toBe(false);
  });

  test('rejects whitespace only - single space', () => {
    const result = NonEmptyString.safeParse(' ');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
      const hasWhitespaceMessage = result.error.issues.some(
        issue => issue.message.includes("non-whitespace")
      );
      expect(hasWhitespaceMessage).toBe(true);
    }
  });

  test('rejects whitespace only - multiple spaces', () => {
    const result = NonEmptyString.safeParse('   ');
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasWhitespaceMessage = result.error.issues.some(
        issue => issue.message.includes("non-whitespace")
      );
      expect(hasWhitespaceMessage).toBe(true);
    }
  });

  test('rejects whitespace only - tabs', () => {
    const result = NonEmptyString.safeParse('\t\t');
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasWhitespaceMessage = result.error.issues.some(
        issue => issue.message.includes("non-whitespace")
      );
      expect(hasWhitespaceMessage).toBe(true);
    }
  });

  test('rejects whitespace only - mixed', () => {
    const result = NonEmptyString.safeParse(' \t \n ');
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasWhitespaceMessage = result.error.issues.some(
        issue => issue.message.includes("non-whitespace")
      );
      expect(hasWhitespaceMessage).toBe(true);
    }
  });

  test('accepts string with non-whitespace (preserves value)', () => {
    const result = NonEmptyString.safeParse(' hello ');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(' hello '); // Whitespace preserved, not trimmed
    }
  });

  test('rejects invalid - number', () => {
    const result = NonEmptyString.safeParse(123);
    expect(result.success).toBe(false);
  });
});

describe('Primitive Composition', () => {
  // Verification step 6: confirm primitives are suitable for composition
  const CompositeSchema = z.object({
    id: Uuid,
    createdAt: IsoDateTime,
  }).strict();

  test('accepts valid composite', () => {
    const result = CompositeSchema.safeParse({
      id: '550e8400-e29b-41d4-a716-446655440000',
      createdAt: '2026-01-24T10:30:00Z',
    });
    expect(result.success).toBe(true);
  });

  test('rejects composite with malformed UUID', () => {
    const result = CompositeSchema.safeParse({
      id: 'not-a-uuid',
      createdAt: '2026-01-24T10:30:00Z',
    });
    expect(result.success).toBe(false);
  });

  test('rejects composite with invalid datetime', () => {
    const result = CompositeSchema.safeParse({
      id: '550e8400-e29b-41d4-a716-446655440000',
      createdAt: '2026-01-24',
    });
    expect(result.success).toBe(false);
  });
});

describe('ArtifactType Schema', () => {
  // Valid values
  test('accepts valid - plan', () => {
    const result = ArtifactType.safeParse('plan');
    expect(result.success).toBe(true);
  });

  test('accepts valid - critique', () => {
    const result = ArtifactType.safeParse('critique');
    expect(result.success).toBe(true);
  });

  test('accepts valid - decision', () => {
    const result = ArtifactType.safeParse('decision');
    expect(result.success).toBe(true);
  });

  test('accepts valid - patch', () => {
    const result = ArtifactType.safeParse('patch');
    expect(result.success).toBe(true);
  });

  // Invalid values

  test('rejects invalid - unknown type', () => {
    const result = ArtifactType.safeParse('unknown');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty string', () => {
    const result = ArtifactType.safeParse('');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - number', () => {
    const result = ArtifactType.safeParse(1);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - null', () => {
    const result = ArtifactType.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - case mismatch', () => {
    const result = ArtifactType.safeParse('Plan');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - trailing whitespace', () => {
    const result = ArtifactType.safeParse('plan ');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - leading whitespace', () => {
    const result = ArtifactType.safeParse(' plan');
    expect(result.success).toBe(false);
  });

  test('error structure contains expected fields', () => {
    const result = ArtifactType.safeParse('invalid');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeDefined();
      expect(result.error.issues.length).toBeGreaterThan(0);
      expect(result.error.issues[0].path).toEqual([]);
      expect(typeof result.error.issues[0].message).toBe('string');
      expect(result.error.issues[0].message.length).toBeGreaterThan(0);
    }
  });
});

describe('SessionState Schema', () => {
  // Valid values
  test('accepts valid - open', () => {
    const result = SessionState.safeParse('open');
    expect(result.success).toBe(true);
  });

  test('accepts valid - closed', () => {
    const result = SessionState.safeParse('closed');
    expect(result.success).toBe(true);
  });

  // Invalid values
  test('rejects invalid - unknown state', () => {
    const result = SessionState.safeParse('pending');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty string', () => {
    const result = SessionState.safeParse('');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - number', () => {
    const result = SessionState.safeParse(0);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - null', () => {
    const result = SessionState.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - case mismatch', () => {
    const result = SessionState.safeParse('Open');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - trailing whitespace', () => {
    const result = SessionState.safeParse('open ');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - leading whitespace', () => {
    const result = SessionState.safeParse(' closed');
    expect(result.success).toBe(false);
  });

  test('error structure contains expected fields', () => {
    const result = SessionState.safeParse('invalid');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeDefined();
      expect(result.error.issues.length).toBeGreaterThan(0);
      expect(result.error.issues[0].path).toEqual([]);
      expect(typeof result.error.issues[0].message).toBe('string');
      expect(result.error.issues[0].message.length).toBeGreaterThan(0);
    }
  });
});

describe('ErrorCode Schema', () => {
  // Valid values - Tier 1 (system-level, FR-8)
  test('accepts valid - VALIDATION_ERROR', () => {
    const result = ErrorCode.safeParse('VALIDATION_ERROR');
    expect(result.success).toBe(true);
  });

  test('accepts valid - NOT_FOUND', () => {
    const result = ErrorCode.safeParse('NOT_FOUND');
    expect(result.success).toBe(true);
  });

  test('accepts valid - CONFLICT', () => {
    const result = ErrorCode.safeParse('CONFLICT');
    expect(result.success).toBe(true);
  });

  test('accepts valid - INTERNAL_ERROR', () => {
    const result = ErrorCode.safeParse('INTERNAL_ERROR');
    expect(result.success).toBe(true);
  });

  // Valid values - Tier 2 (domain-specific, artifact lifecycle)
  test('accepts valid - SESSION_CLOSED', () => {
    const result = ErrorCode.safeParse('SESSION_CLOSED');
    expect(result.success).toBe(true);
  });

  test('accepts valid - REFERENCE_INVALID', () => {
    const result = ErrorCode.safeParse('REFERENCE_INVALID');
    expect(result.success).toBe(true);
  });

  test('accepts valid - VERSION_CONFLICT', () => {
    const result = ErrorCode.safeParse('VERSION_CONFLICT');
    expect(result.success).toBe(true);
  });

  // Valid values - Tier 3 (orchestration-specific)
  test('accepts valid - ORCHESTRATION_IN_PROGRESS', () => {
    const result = ErrorCode.safeParse('ORCHESTRATION_IN_PROGRESS');
    expect(result.success).toBe(true);
  });

  test('accepts valid - PROVIDER_UNAVAILABLE', () => {
    const result = ErrorCode.safeParse('PROVIDER_UNAVAILABLE');
    expect(result.success).toBe(true);
  });

  test('accepts valid - BUDGET_EXCEEDED', () => {
    const result = ErrorCode.safeParse('BUDGET_EXCEEDED');
    expect(result.success).toBe(true);
  });

  test('accepts valid - ORCHESTRATION_TIMEOUT', () => {
    const result = ErrorCode.safeParse('ORCHESTRATION_TIMEOUT');
    expect(result.success).toBe(true);
  });

  test('accepts valid - BACKPRESSURE_EXCEEDED', () => {
    const result = ErrorCode.safeParse('BACKPRESSURE_EXCEEDED');
    expect(result.success).toBe(true);
  });

  // Valid values - Tier 4 (runner-specific, FR-12)
  test('accepts valid - POLICY_DENIED', () => {
    const result = ErrorCode.safeParse('POLICY_DENIED');
    expect(result.success).toBe(true);
  });

  test('accepts valid - EXECUTION_FAILED', () => {
    const result = ErrorCode.safeParse('EXECUTION_FAILED');
    expect(result.success).toBe(true);
  });

  test('accepts valid - EVIDENCE_WRITE_ERROR', () => {
    const result = ErrorCode.safeParse('EVIDENCE_WRITE_ERROR');
    expect(result.success).toBe(true);
  });

  test('accepts valid - RUN_NOT_FOUND', () => {
    const result = ErrorCode.safeParse('RUN_NOT_FOUND');
    expect(result.success).toBe(true);
  });

  // Invalid values
  test('rejects invalid - unknown code', () => {
    const result = ErrorCode.safeParse('UNKNOWN_ERROR');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - lowercase variant', () => {
    const result = ErrorCode.safeParse('validation_error');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty string', () => {
    const result = ErrorCode.safeParse('');
    expect(result.success).toBe(false);
  });

  test('rejects invalid - number', () => {
    const result = ErrorCode.safeParse(400);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - null', () => {
    const result = ErrorCode.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - whitespace', () => {
    const result = ErrorCode.safeParse('   ');
    expect(result.success).toBe(false);
  });

  test('error structure contains expected fields', () => {
    const result = ErrorCode.safeParse('INVALID');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeDefined();
      expect(result.error.issues.length).toBeGreaterThan(0);
      expect(result.error.issues[0].path).toEqual([]);
      expect(typeof result.error.issues[0].message).toBe('string');
    }
  });
});

describe('ModelRef Schema', () => {
  // Valid cases
  test('accepts valid - with version (shape check)', () => {
    const result = ModelRef.safeParse(VALID_MODEL_REF_WITH_VERSION);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.vendor).toBe(VALID_MODEL_REF_WITH_VERSION.vendor);
      expect(result.data.name).toBe(VALID_MODEL_REF_WITH_VERSION.name);
      expect(result.data.version).toBe(VALID_MODEL_REF_WITH_VERSION.version);
    }
  });

  test('accepts valid - without version (shape check)', () => {
    const result = ModelRef.safeParse(VALID_MODEL_REF_WITHOUT_VERSION);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.vendor).toBe(VALID_MODEL_REF_WITHOUT_VERSION.vendor);
      expect(result.data.name).toBe(VALID_MODEL_REF_WITHOUT_VERSION.name);
      expect(result.data.version).toBeUndefined();
    }
  });

  // Invalid - empty/whitespace version (NonEmptyString tightening)
  test('rejects invalid - empty version string', () => {
    const result = ModelRef.safeParse({ ...VALID_MODEL_REF_WITHOUT_VERSION, version: "" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - whitespace-only version', () => {
    const result = ModelRef.safeParse({ ...VALID_MODEL_REF_WITHOUT_VERSION, version: "   " });
    expect(result.success).toBe(false);
  });

  // Invalid - missing required fields
  test('rejects invalid - missing vendor', () => {
    const result = ModelRef.safeParse({ name: "gpt-4" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - missing name (path check)', () => {
    const result = ModelRef.safeParse({ vendor: "openai" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
      const hasNameIssue = result.error.issues.some(issue => issue.path.at(-1) === "name");
      expect(hasNameIssue).toBe(true);
    }
  });

  // Invalid - empty/whitespace vendor/name
  test('rejects invalid - empty vendor', () => {
    const result = ModelRef.safeParse({ vendor: "", name: "gpt-4" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty name', () => {
    const result = ModelRef.safeParse({ vendor: "openai", name: "" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - whitespace-only vendor', () => {
    const result = ModelRef.safeParse({ vendor: "   ", name: "gpt-4" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - whitespace-only name', () => {
    const result = ModelRef.safeParse({ vendor: "openai", name: "   " });
    expect(result.success).toBe(false);
  });

  // Invalid - wrong types
  test('rejects invalid - vendor not string', () => {
    const result = ModelRef.safeParse({ vendor: 123, name: "gpt-4" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - name not string', () => {
    const result = ModelRef.safeParse({ vendor: "openai", name: 456 });
    expect(result.success).toBe(false);
  });

  // Strict mode
  test('rejects invalid - extra field (strict)', () => {
    assertStrictModeRejectsExtraKey(ModelRef, VALID_MODEL_REF_WITHOUT_VERSION);
  });

  // Edge cases
  test('rejects invalid - null', () => {
    const result = ModelRef.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty object', () => {
    const result = ModelRef.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('ArtifactRef Schema', () => {
  // Valid cases
  test('accepts valid - version 1 (shape check)', () => {
    const result = ArtifactRef.safeParse(VALID_ARTIFACT_REF);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.artifactId).toBe(VALID_UUID);
      expect(result.data.version).toBe(VALID_ARTIFACT_REF.version);
    }
  });

  test('accepts valid - higher version', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: 42 });
    expect(result.success).toBe(true);
  });

  // Invalid - missing fields
  test('rejects invalid - missing artifactId', () => {
    const result = ArtifactRef.safeParse({ version: 1 });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - missing version', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID });
    expect(result.success).toBe(false);
  });

  // Invalid - version constraints
  test('rejects invalid - version 0 (path check)', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: 0 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
      const hasVersionIssue = result.error.issues.some(issue => issue.path.at(-1) === "version");
      expect(hasVersionIssue).toBe(true);
    }
  });

  test('rejects invalid - negative version', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: -1 });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - non-integer version', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: 1.5 });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - version as string', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: "1" });
    expect(result.success).toBe(false);
  });

  // Numeric edge cases
  test('rejects invalid - version is NaN', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: NaN });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasVersionPath = result.error.issues.some(issue => issue.path.at(-1) === "version");
      expect(hasVersionPath).toBe(true);
    }
  });

  test('rejects invalid - version is Infinity', () => {
    const result = ArtifactRef.safeParse({ artifactId: VALID_UUID, version: Infinity });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasVersionPath = result.error.issues.some(issue => issue.path.at(-1) === "version");
      expect(hasVersionPath).toBe(true);
    }
  });

  // Invalid - malformed artifactId
  test('rejects invalid - malformed artifactId', () => {
    const result = ArtifactRef.safeParse({ artifactId: "not-a-uuid", version: 1 });
    expect(result.success).toBe(false);
  });

  // Strict mode
  test('rejects invalid - extra field (strict)', () => {
    assertStrictModeRejectsExtraKey(ArtifactRef, VALID_ARTIFACT_REF);
  });

  // Edge cases
  test('rejects invalid - null', () => {
    const result = ArtifactRef.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty object', () => {
    const result = ArtifactRef.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('JsonValue Schema', () => {
  // Valid - primitives
  test('accepts valid - string', () => {
    const result = JsonValue.safeParse("hello");
    expect(result.success).toBe(true);
  });

  test('accepts valid - number', () => {
    const result = JsonValue.safeParse(42);
    expect(result.success).toBe(true);
  });

  test('accepts valid - boolean true', () => {
    const result = JsonValue.safeParse(true);
    expect(result.success).toBe(true);
  });

  test('accepts valid - boolean false', () => {
    const result = JsonValue.safeParse(false);
    expect(result.success).toBe(true);
  });

  test('accepts valid - null', () => {
    const result = JsonValue.safeParse(null);
    expect(result.success).toBe(true);
  });

  // Valid - arrays
  test('accepts valid - empty array', () => {
    const result = JsonValue.safeParse([]);
    expect(result.success).toBe(true);
  });

  test('accepts valid - array of primitives', () => {
    const result = JsonValue.safeParse([1, "two", true, null]);
    expect(result.success).toBe(true);
  });

  test('accepts valid - nested array', () => {
    const result = JsonValue.safeParse([[1, 2], [3, 4]]);
    expect(result.success).toBe(true);
  });

  // Valid - objects
  test('accepts valid - empty object', () => {
    const result = JsonValue.safeParse({});
    expect(result.success).toBe(true);
  });

  test('accepts valid - object with primitives', () => {
    const result = JsonValue.safeParse({ a: 1, b: "two" });
    expect(result.success).toBe(true);
  });

  test('accepts valid - deeply nested', () => {
    const result = JsonValue.safeParse({ a: { b: { c: [1, 2, 3] } } });
    expect(result.success).toBe(true);
  });

  // Invalid - non-JSON types
  test('rejects invalid - undefined', () => {
    const result = JsonValue.safeParse(undefined);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - function', () => {
    const result = JsonValue.safeParse(() => {});
    expect(result.success).toBe(false);
  });

  test('rejects invalid - symbol', () => {
    const result = JsonValue.safeParse(Symbol("test"));
    expect(result.success).toBe(false);
  });

  test('rejects invalid - BigInt', () => {
    const result = JsonValue.safeParse(BigInt(123));
    expect(result.success).toBe(false);
  });

  // Invalid - non-finite numbers
  test('rejects invalid - Infinity', () => {
    const result = JsonValue.safeParse(Infinity);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - negative Infinity', () => {
    const result = JsonValue.safeParse(-Infinity);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - NaN', () => {
    const result = JsonValue.safeParse(NaN);
    expect(result.success).toBe(false);
  });

  // Invalid - nested non-JSON values
  test('rejects invalid - object with undefined value', () => {
    const result = JsonValue.safeParse({ a: undefined });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - array with undefined', () => {
    const result = JsonValue.safeParse([1, undefined, 3]);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - nested function', () => {
    const result = JsonValue.safeParse({ fn: () => {} });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - nested Infinity', () => {
    const result = JsonValue.safeParse({ a: Infinity });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - array with NaN', () => {
    const result = JsonValue.safeParse([1, NaN, 3]);
    expect(result.success).toBe(false);
  });
});

describe('ErrorBody Schema', () => {
  // Valid cases
  test('accepts valid - minimal (shape check)', () => {
    const result = ErrorBody.safeParse(VALID_ERROR_BODY);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.errorCode).toBe(VALID_ERROR_BODY.errorCode);
      expect(result.data.message).toBe(VALID_ERROR_BODY.message);
      expect(result.data.details).toBeUndefined();
    }
  });

  test('accepts valid - with details', () => {
    const result = ErrorBody.safeParse(VALID_ERROR_BODY_WITH_DETAILS);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.details).toEqual(VALID_ERROR_BODY_WITH_DETAILS.details);
    }
  });

  test('accepts valid - details is empty object', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: {} });
    expect(result.success).toBe(true);
  });

  test('accepts valid - details with nested JSON', () => {
    const result = ErrorBody.safeParse({
      ...VALID_ERROR_BODY,
      details: { fields: ["a", "b"], meta: { x: 1 } }
    });
    expect(result.success).toBe(true);
  });

  // Invalid - missing required fields
  test('rejects invalid - missing errorCode (path check)', () => {
    const result = ErrorBody.safeParse({ message: "Error" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasErrorCodeIssue = result.error.issues.some(issue => issue.path.at(-1) === "errorCode");
      expect(hasErrorCodeIssue).toBe(true);
    }
  });

  test('rejects invalid - missing message (path check)', () => {
    const result = ErrorBody.safeParse({ errorCode: "VALIDATION_ERROR" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasMessageIssue = result.error.issues.some(issue => issue.path.at(-1) === "message");
      expect(hasMessageIssue).toBe(true);
    }
  });

  // Invalid - empty/whitespace (NonEmptyString enforcement)
  test('rejects invalid - empty errorCode', () => {
    const result = ErrorBody.safeParse({ errorCode: "", message: "Error" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty message', () => {
    const result = ErrorBody.safeParse({ errorCode: "VALIDATION_ERROR", message: "" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - whitespace-only errorCode', () => {
    const result = ErrorBody.safeParse({ errorCode: "   ", message: "Error" });
    expect(result.success).toBe(false);
  });

  // ErrorCode enum constraint
  test('rejects invalid - errorCode not in enum', () => {
    const result = ErrorBody.safeParse({
      errorCode: "CUSTOM_ERROR",
      message: "Some error"
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasErrorCodeIssue = result.error.issues.some(
        issue => issue.path.at(-1) === "errorCode"
      );
      expect(hasErrorCodeIssue).toBe(true);
    }
  });

  test('rejects invalid - whitespace-only message', () => {
    const result = ErrorBody.safeParse({ errorCode: "VALIDATION_ERROR", message: "   " });
    expect(result.success).toBe(false);
  });

  // Invalid - wrong types
  test('rejects invalid - errorCode not string', () => {
    const result = ErrorBody.safeParse({ errorCode: 123, message: "Error" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - message not string', () => {
    const result = ErrorBody.safeParse({ errorCode: "VALIDATION_ERROR", message: 456 });
    expect(result.success).toBe(false);
  });

  // Invalid - details wrong type
  test('rejects invalid - details not object', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: "string" });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - details is array', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: [] });
    expect(result.success).toBe(false);
  });

  // Invalid - details contains non-JSON values
  test('rejects invalid - details contains function', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: { fn: () => {} } });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - details contains undefined', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: { a: undefined } });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - details contains symbol', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: { s: Symbol("x") } });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - details contains Infinity', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: { n: Infinity } });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - details contains NaN', () => {
    const result = ErrorBody.safeParse({ ...VALID_ERROR_BODY, details: { n: NaN } });
    expect(result.success).toBe(false);
  });

  // Strict mode
  test('rejects invalid - extra field (strict)', () => {
    assertStrictModeRejectsExtraKey(ErrorBody, VALID_ERROR_BODY);
  });

  // Edge cases
  test('rejects invalid - null', () => {
    const result = ErrorBody.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty object', () => {
    const result = ErrorBody.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('ErrEnvelope Schema', () => {
  // Valid cases - discriminator verification
  test('accepts valid - discriminator ok: false (shape check)', () => {
    const result = ErrEnvelope.safeParse(VALID_ERR_ENVELOPE);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.ok).toBe(false);
      expect(result.data.error.errorCode).toBe(VALID_ERROR_BODY.errorCode);
      expect(result.data.error.message).toBe(VALID_ERROR_BODY.message);
    }
  });

  // Invalid - missing fields
  test('rejects invalid - missing ok (discriminator required)', () => {
    const result = ErrEnvelope.safeParse({ error: VALID_ERROR_BODY });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - missing error', () => {
    const result = ErrEnvelope.safeParse({ ok: false });
    expect(result.success).toBe(false);
  });

  // Invalid - discriminator violations
  test('rejects invalid - discriminator ok: true (wrong variant)', () => {
    const result = ErrEnvelope.safeParse({ ok: true, error: VALID_ERROR_BODY });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - ok is string "false"', () => {
    const result = ErrEnvelope.safeParse({ ok: "false", error: VALID_ERROR_BODY });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - ok is number 0', () => {
    const result = ErrEnvelope.safeParse({ ok: 0, error: VALID_ERROR_BODY });
    expect(result.success).toBe(false);
  });

  // Invalid - error is invalid ErrorBody
  test('rejects invalid - error is invalid ErrorBody', () => {
    const result = ErrEnvelope.safeParse({ ok: false, error: {} });
    expect(result.success).toBe(false);
  });

  // Strict mode
  test('rejects invalid - extra field (strict)', () => {
    assertStrictModeRejectsExtraKey(ErrEnvelope, VALID_ERR_ENVELOPE);
  });

  // Edge cases
  test('rejects invalid - null', () => {
    const result = ErrEnvelope.safeParse(null);
    expect(result.success).toBe(false);
  });
});

describe('OkEnvelope Schema', () => {
  // Valid cases - generic behavior with different data types
  test('accepts valid - with object data (shape check)', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse(VALID_OK_ENVELOPE);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.ok).toBe(true);
      expect(result.data.data.id).toBe(VALID_SIMPLE_DATA.id);
      expect(result.data.data.name).toBe(VALID_SIMPLE_DATA.name);
    }
  });

  test('accepts valid - with primitive data (string)', () => {
    const schema = OkEnvelope(z.string());
    const result = schema.safeParse({ ok: true, data: "hello" });
    expect(result.success).toBe(true);
  });

  test('accepts valid - with primitive data (number)', () => {
    const schema = OkEnvelope(z.number());
    const result = schema.safeParse({ ok: true, data: 42 });
    expect(result.success).toBe(true);
  });

  test('accepts valid - with array data', () => {
    const schema = OkEnvelope(z.array(z.number()));
    const result = schema.safeParse({ ok: true, data: [1, 2, 3] });
    expect(result.success).toBe(true);
  });

  test('accepts valid - null schema accepts null data', () => {
    const schema = OkEnvelope(z.null());
    const result = schema.safeParse({ ok: true, data: null });
    expect(result.success).toBe(true);
  });

  test('rejects invalid - object schema rejects null data', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: true, data: null });
    expect(result.success).toBe(false);
  });

  // Invalid - missing required fields
  test('rejects invalid - missing ok (path check)', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasOkIssue = result.error.issues.some(issue => issue.path.at(-1) === "ok");
      expect(hasOkIssue).toBe(true);
    }
  });

  test('rejects invalid - missing data (path check)', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: true });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasDataIssue = result.error.issues.some(issue => issue.path.at(-1) === "data");
      expect(hasDataIssue).toBe(true);
    }
  });

  // Invalid - discriminator violations
  test('rejects invalid - discriminator ok: false (wrong variant)', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: false, data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - ok is string "true"', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: "true", data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
  });

  test('rejects invalid - ok is number 1', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: 1, data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
  });

  // Invalid - data validation delegation
  test('rejects invalid - data fails inner schema validation', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({ ok: true, data: { id: "not-uuid", name: "test" } });
    expect(result.success).toBe(false);
  });

  // Strict mode
  test('rejects invalid - extra field (strict)', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    assertStrictModeRejectsExtraKey(schema, VALID_OK_ENVELOPE);
  });

  // Edge cases
  test('rejects invalid - null envelope', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse(null);
    expect(result.success).toBe(false);
  });

  test('rejects invalid - empty object', () => {
    const schema = OkEnvelope(SimpleDataSchema);
    const result = schema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('Discriminated Union (EnvelopeFor)', () => {
  // Proves OkEnvelope and ErrEnvelope work together as z.discriminatedUnion("ok", ...)

  test('union accepts OkEnvelope variant', () => {
    const schema = EnvelopeFor(SimpleDataSchema);
    const result = schema.safeParse({ ok: true, data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.ok).toBe(true);
    }
  });

  test('union accepts ErrEnvelope variant', () => {
    const schema = EnvelopeFor(SimpleDataSchema);
    const result = schema.safeParse({ ok: false, error: VALID_ERROR_BODY });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.ok).toBe(false);
    }
  });

  test('union rejects ok: true with error field', () => {
    const schema = EnvelopeFor(SimpleDataSchema);
    const result = schema.safeParse({ ok: true, error: VALID_ERROR_BODY });
    expect(result.success).toBe(false);
  });

  test('union rejects ok: false with data field', () => {
    const schema = EnvelopeFor(SimpleDataSchema);
    const result = schema.safeParse({ ok: false, data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
  });

  test('union rejects missing ok (path check)', () => {
    const schema = EnvelopeFor(SimpleDataSchema);
    const result = schema.safeParse({ data: VALID_SIMPLE_DATA });
    expect(result.success).toBe(false);
    if (!result.success) {
      const hasOkIssue = result.error.issues.some(issue => issue.path.at(-1) === "ok");
      expect(hasOkIssue).toBe(true);
    }
  });
});
