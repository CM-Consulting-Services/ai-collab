import { z } from 'zod';

// Primitive types
export const Uuid = z.string().uuid();
export const IsoDateTime = z.string().datetime();
export const NonEmptyString = z.string().min(1).regex(/\S/, {
  message: "String must contain at least one non-whitespace character"
});

// JSON-safe value primitive for transport boundaries
// Rejects: undefined, functions, symbols, BigInt, Infinity, -Infinity, NaN
type JsonValueType = string | number | boolean | null | JsonValueType[] | { [key: string]: JsonValueType };

export const JsonValue: z.ZodType<JsonValueType> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),  // Reject Infinity, -Infinity, NaN
    z.boolean(),
    z.null(),
    z.array(JsonValue),
    z.record(z.string(), JsonValue)
  ])
);

// Enums
export const ArtifactType = z.enum(['plan', 'critique', 'decision', 'patch']);
export const SessionState = z.enum(['open', 'closed']);

// Error codes - stable protocol identifiers for error classification (INV-14, FR-8)
// Tier 1: System-level errors (FR-8)
// Tier 2: Domain-specific errors (artifact lifecycle)
// Tier 3: Orchestration-specific errors
export const ErrorCode = z.enum([
  // System-level (FR-8)
  'VALIDATION_ERROR',    // 400 - Request payload fails schema validation
  'NOT_FOUND',           // 404 - Requested resource does not exist
  'CONFLICT',            // 409 - Request conflicts with current state
  'INTERNAL_ERROR',      // 500 - Unexpected server error
  // Domain-specific (artifact lifecycle)
  'SESSION_CLOSED',      // 409 - Attempt to write to closed session
  'REFERENCE_INVALID',   // 400 - Referenced artifact does not exist
  'VERSION_CONFLICT',    // 409 - Version already exists or violates monotonicity
  // Orchestration-specific
  'ORCHESTRATION_IN_PROGRESS',  // 409 - Flow lock held
  'PROVIDER_UNAVAILABLE',       // 503 - Provider unavailable
  'BUDGET_EXCEEDED',            // 429 - Budget/rate limit
  'ORCHESTRATION_TIMEOUT',      // 504 - Flow timeout
  // Streaming (SSE)
  'BACKPRESSURE_EXCEEDED',      // SSE stream contract (not HTTP status)
  // Runner-specific (Phase 17 / FR-12)
  'POLICY_DENIED',              // 403 - Command denied by allowlist gate before process launch
  'EXECUTION_FAILED',           // 500 - Command process failed at runtime
  'EVIDENCE_WRITE_ERROR',       // 500 - RunResult artifact persistence failure
  'RUN_NOT_FOUND',              // 404 - Referenced runId does not exist in session
]);

// Composite types
export const ModelRef = z.object({
  vendor: NonEmptyString,
  name: NonEmptyString,
  version: NonEmptyString.optional()
}).strict();

export const ArtifactRef = z.object({
  artifactId: Uuid,
  version: z.number().int().min(1)
}).strict();

// Error handling
export const ErrorBody = z.object({
  errorCode: ErrorCode,
  message: NonEmptyString,
  details: z.record(z.string(), JsonValue).optional()
}).strict();

// Response envelopes
export const OkEnvelope = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({ ok: z.literal(true), data: dataSchema }).strict();

export const ErrEnvelope = z.object({
  ok: z.literal(false),
  error: ErrorBody
}).strict();

// Inferred types
export type Uuid = z.infer<typeof Uuid>;
export type IsoDateTime = z.infer<typeof IsoDateTime>;
export type NonEmptyString = z.infer<typeof NonEmptyString>;
export type JsonValue = z.infer<typeof JsonValue>;
export type ArtifactType = z.infer<typeof ArtifactType>;
export type SessionState = z.infer<typeof SessionState>;
export type ErrorCode = z.infer<typeof ErrorCode>;
export type ModelRef = z.infer<typeof ModelRef>;
export type ArtifactRef = z.infer<typeof ArtifactRef>;
export type ErrorBody = z.infer<typeof ErrorBody>;
