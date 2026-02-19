import { z } from 'zod';
import { NonEmptyString, Uuid, ModelRef, ErrorCode } from './common.js';

/**
 * Flow policy configuration for orchestration request
 */
export const FlowPolicy = z.object({
  /**
   * Allow concurrent flows on the same session
   * Default: false (one flow per session)
   */
  allowConcurrentFlows: z.optional(z.boolean()).default(false),

  /**
   * Behavior on client disconnect
   * - 'cancel': Cancel flow after current step completes
   * - 'continue': Continue flow to completion
   * Default: 'continue'
   */
  onDisconnect: z.optional(z.enum(['cancel', 'continue'])).default('continue'),

  /**
   * Maximum tokens across all flow steps
   * Optional override of service-level budget
   */
  maxFlowTokens: z.optional(z.number().int().positive()),

  /**
   * Maximum flow duration in seconds
   * Optional override of service-level timeout
   */
  maxFlowDurationSec: z.optional(z.number().int().positive()),
}).strict();

/**
 * Provider assignments per artifact type
 * Default: dual-model flow (Anthropic for plan/decision/patch, OpenAI for critique)
 */
export const ProviderAssignments = z.object({
  plan: z.optional(ModelRef),
  critique: z.optional(ModelRef),
  decision: z.optional(ModelRef),
  patch: z.optional(ModelRef),
}).strict();

/**
 * Model configuration overrides
 */
export const ModelConfigOverrides = z.object({
  temperature: z.optional(z.number().min(0).max(2)),
  maxTokens: z.optional(z.number().int().positive()),
}).strict();

/**
 * Workspace context for orchestration
 */
export const WorkspaceContext = z.object({
  files: z.optional(z.array(z.object({
    path: NonEmptyString,
    content: z.string(),
    language: z.optional(NonEmptyString),
  }))),
  metadata: z.optional(z.record(z.string(), z.unknown())),
}).strict();

/**
 * Orchestration request schema
 */
export const OrchestrationRequest = z.object({
  /**
   * Session ID for the orchestration
   */
  sessionId: NonEmptyString,

  /**
   * Problem description to solve
   */
  problemDescription: NonEmptyString,

  /**
   * Workspace context (files, metadata)
   */
  workspaceContext: z.optional(WorkspaceContext),

  /**
   * Model configuration overrides
   */
  modelConfig: z.optional(ModelConfigOverrides),

  /**
   * Provider assignments per artifact type
   */
  providers: z.optional(ProviderAssignments),

  /**
   * Idempotency key for request deduplication
   */
  idempotencyKey: z.optional(NonEmptyString),

  /**
   * Flow policy configuration
   */
  flowPolicy: z.optional(FlowPolicy),
}).strict();

/**
 * Artifact summary in orchestration response
 */
export const ArtifactSummary = z.object({
  artifactId: Uuid,
  artifactType: z.enum(['plan', 'critique', 'decision', 'patch']),
  version: z.number().int().positive(),
}).strict();

/**
 * Step error in orchestration response
 */
export const StepError = z.object({
  stepId: NonEmptyString,
  artifactType: z.enum(['plan', 'critique', 'decision', 'patch']),
  errorCode: NonEmptyString,
  message: NonEmptyString,
  details: z.optional(z.record(z.string(), z.unknown())),
}).strict();

/**
 * Token usage summary
 */
export const TokenUsage = z.object({
  totalInputTokens: z.number().int().nonnegative(),
  totalOutputTokens: z.number().int().nonnegative(),
  totalLatencyMs: z.number().int().nonnegative(),
}).strict();

/**
 * Orchestration response schema
 */
export const OrchestrationResponse = z.object({
  /**
   * Flow ID
   */
  flowId: Uuid,

  /**
   * Session ID
   */
  sessionId: NonEmptyString,

  /**
   * Flow completion status
   * - 'completed': All steps succeeded
   * - 'partial': Some steps failed, some succeeded
   * - 'failed': Flow failed before any artifacts created
   * - 'cancelled': Flow cancelled by client or policy
   */
  status: z.enum(['completed', 'partial', 'failed', 'cancelled']),

  /**
   * Created artifacts
   */
  artifacts: z.array(ArtifactSummary),

  /**
   * Step errors (if any)
   */
  errors: z.optional(z.array(StepError)),

  /**
   * Token usage summary
   */
  usage: TokenUsage,
}).strict();

/**
 * Orchestration stream event schema
 * Discriminated union for SSE event types
 * Supports real-time streaming of orchestration progress
 */
export const OrchestrationStreamEvent = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('progress'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      phase: NonEmptyString,
      message: NonEmptyString,
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('artifact'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      artifactId: z.string().uuid(),
      artifactType: z.enum(['plan', 'critique', 'decision', 'patch']),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('error'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      errorCode: ErrorCode,
      message: NonEmptyString,
      details: z.record(z.string(), z.unknown()).optional(),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('done'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      success: z.boolean(),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('heartbeat'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({}).strict(),
  }).strict(),
]);

export type FlowPolicy = z.infer<typeof FlowPolicy>;
export type ProviderAssignments = z.infer<typeof ProviderAssignments>;
export type ModelConfigOverrides = z.infer<typeof ModelConfigOverrides>;
export type WorkspaceContext = z.infer<typeof WorkspaceContext>;
export type OrchestrationRequest = z.infer<typeof OrchestrationRequest>;
export type ArtifactSummary = z.infer<typeof ArtifactSummary>;
export type StepError = z.infer<typeof StepError>;
export type TokenUsage = z.infer<typeof TokenUsage>;
export type OrchestrationResponse = z.infer<typeof OrchestrationResponse>;
export type OrchestrationStreamEvent = z.infer<typeof OrchestrationStreamEvent>;

/**
 * WBS 13.4.x: Flow status enum for flow history
 * Includes 'running' for in-progress flows
 */
export const FlowStatusEnum = z.enum([
  'running',
  'completed',
  'partial',
  'failed',
  'cancelled',
]);

/**
 * WBS 13.4.x: Flow summary for session flow history list
 * Compact representation for UI display
 */
export const OrchestrationFlowSummary = z.object({
  flowId: Uuid,
  sessionId: NonEmptyString,
  status: FlowStatusEnum,
  startTime: z.string().datetime(), // ISO 8601
  endTime: z.string().datetime().nullable().optional(), // ISO 8601, null if running
  problemDescription: NonEmptyString.nullable().optional(),
  artifactCount: z.number().int().nonnegative().optional(),
  errorMessage: NonEmptyString.nullable().optional(),
}).strict();

/**
 * WBS 13.4.x: Flow detail for re-orchestration
 * Includes original request (minus idempotencyKey for security)
 */
export const OrchestrationFlowDetail = OrchestrationFlowSummary.extend({
  request: OrchestrationRequest.omit({ idempotencyKey: true }),
}).strict();

export type FlowStatus = z.infer<typeof FlowStatusEnum>;
export type OrchestrationFlowSummary = z.infer<typeof OrchestrationFlowSummary>;
export type OrchestrationFlowDetail = z.infer<typeof OrchestrationFlowDetail>;

/**
 * Explicit lifecycle states for a verification run.
 *
 * Law 1: States are defined in protocol before any service logic assigns them.
 * Law 2: Once a run reaches a terminal state (success, failure, timeout), it
 *         is immutable — the state cannot be updated.
 * PROTO-019
 *
 * Architectural mapping decisions (WBS-16 F-2, 2026-02-19):
 *
 * Issue A — timeout naming: The schema uses 'timeout' (lowercase). ADR-002 Section 5
 *   consistently uses 'timeout' as the terminal state string. No conflict exists.
 *   Option A (keep 'timeout' in schema) is the canonical form.
 *
 * Issue B — cancelled state: 'cancelled' IS present in this enum. Runs that are
 *   cancelled by client disconnect or flow policy produce state: 'cancelled'.
 *   This is distinct from a failure condition.
 *
 * Issue C — denied state: 'denied' is NOT a RunState value. Runs denied by the
 *   allowlist gate before process launch are represented as:
 *     state: 'failure' + errorCode: 'POLICY_DENIED'
 *   This mapping keeps the state machine minimal while preserving semantic precision
 *   through the discriminating errorCode. (See F-1 for POLICY_DENIED definition.)
 */
export const RunState = z.enum(['queued', 'running', 'success', 'failure', 'timeout', 'cancelled']);

export type RunState = z.infer<typeof RunState>;

/**
 * Request payload for submitting a verification run against a decision artifact.
 *
 * sessionId:            The session that owns the decision artifact.
 * decisionArtifactId:  The UUID of the decision artifact being verified.
 * decisionVersion:     The exact version of the decision artifact being verified.
 *                      Must be explicit (Law 2/INV-5: currency is never inferred).
 * commands:            Ordered list of allowlisted command strings to execute.
 *                      Bounded 1–10 to prevent abuse; enforcement of the allowlist
 *                      itself belongs to the service layer (Law 3/INV-10).
 * timeoutMs:           Optional per-run timeout override. Bounded 1 000–300 000 ms.
 *                      Service-level default applies when absent.
 *
 * Law 1: All fields are schema-validated before any execution begins (INV-1, INV-12).
 * Law 3: Command allowlist policy is NOT enforced here — this schema validates shape
 *         only; the application layer enforces policy (INV-10).
 * PROTO-020
 */
export const VerificationRunRequest = z.object({
  sessionId: NonEmptyString,
  decisionArtifactId: Uuid,
  decisionVersion: z.number().int().min(1),
  commands: z.array(NonEmptyString).min(1).max(10),
  timeoutMs: z.number().int().min(1000).max(300000).optional(),
}).strict();

export type VerificationRunRequest = z.infer<typeof VerificationRunRequest>;

/**
 * Immutable result artifact returned after a verification run completes or fails.
 *
 * Once written, a RunResult is an immutable evidence record (Law 2/INV-4).
 * It captures the full terminal picture: commands executed, per-command outputs,
 * timing, and terminal classification. A new run must be submitted to retry;
 * existing RunResults are never updated.
 *
 * PROTO-021
 */
export const RunResult = z.object({
  sessionId: NonEmptyString,
  decisionArtifactId: Uuid,
  runId: z.string().uuid(),
  state: RunState,
  commands: z.array(NonEmptyString).min(1),
  outputs: z.array(z.object({
    command: NonEmptyString,
    exitCode: z.number().int(),
    stdout: z.string().max(50000),
    stderr: z.string().max(50000),
    durationMs: z.number().int().min(0),
    truncated: z.boolean().optional(),
  })),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  errorCode: ErrorCode.optional(),
}).strict();

export type RunResult = z.infer<typeof RunResult>;
