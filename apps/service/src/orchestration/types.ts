// apps/service/src/orchestration/types.ts

import type { WorkspaceFile } from '@ai-collab/prompts';
import type { ArtifactType, ErrorCodeType, Uuid, ArtifactRef, IsoDateTime, ModelRef, Artifact } from '@ai-collab/protocol';

/**
 * A single redaction pattern with a human-readable name.
 */
export interface RedactionPattern {
  /** Human-readable pattern name for logging/debugging */
  readonly name: string;
  /** Regex pattern to match secrets. Must use global flag for counting. */
  readonly pattern: RegExp;
}

/**
 * Options for the redaction service.
 */
export interface RedactionOptions {
  /**
   * Custom patterns to use instead of defaults.
   * If provided, ONLY these patterns are used (no merge with defaults).
   */
  readonly patterns?: readonly RedactionPattern[];
}

/**
 * Result of a redaction pass over workspace files.
 */
export interface RedactionResult {
  /** Workspace files with secrets replaced by [REDACTED] markers */
  readonly files: readonly WorkspaceFile[];
  /** Total number of redactions performed across all files */
  readonly redactionCount: number;
}

/**
 * Options for priority-based context size enforcement.
 * All limits are in UTF-8 bytes when serialized via JSON.stringify().
 */
export interface ContextSizeOptions {
  /**
   * Maximum total context size in bytes when serialized.
   * Default: 200,000 bytes (~200KB, fitting within typical model context windows).
   */
  readonly maxTotalBytes?: number;
  /**
   * Maximum bytes allocated to workspace content (files + problemDescription + constraints).
   * Default: 100,000 bytes (~100KB).
   */
  readonly maxWorkspaceBytes?: number;
  /**
   * Maximum bytes allocated to artifact content.
   * Default: 80,000 bytes (~80KB).
   */
  readonly maxArtifactBytes?: number;
}

/**
 * Flow timing metadata captured during orchestrated flow execution.
 */
export interface FlowTiming {
  readonly startedAt: IsoDateTime;
  readonly completedAt: IsoDateTime;
  readonly durationMs: number;
}

/**
 * Token usage metadata aggregated across all steps in a flow.
 */
export interface TokenUsage {
  readonly totalInputTokens: number;
  readonly totalOutputTokens: number;
  readonly totalTokens: number;
}

/**
 * Details of a step that failed during flow execution.
 */
export interface StepError {
  readonly stepId: string;
  readonly artifactType: ArtifactType;
  readonly errorCode: ErrorCodeType;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

/**
 * Broken link found during causal chain validation.
 * A broken link occurs when an artifact references another artifact
 * that is missing from the artifact set or belongs to a different session.
 */
export interface BrokenLink {
  readonly from: ArtifactRef;
  readonly to: ArtifactRef;
  readonly reason: string;
}

/**
 * Result of causal chain validation.
 * Reports validation outcome as data, not as a ServiceResult error.
 * Returns ok:true for both valid and invalid chains (invalid chains have brokenLinks populated).
 */
export interface ChainValidationResult {
  readonly valid: boolean;
  readonly brokenLinks: readonly BrokenLink[];
}

/**
 * Details of an artifact that failed protocol schema re-validation.
 */
export interface InvalidArtifact {
  readonly artifactId: Uuid;
  readonly artifactType: ArtifactType;
  readonly errors: readonly string[];
}

/**
 * Result of schema re-validation.
 * Reports validation outcome as data, not as a ServiceResult error.
 * Returns ok:true for both valid and invalid artifacts (invalid artifacts have invalidArtifacts populated).
 */
export interface SchemaValidationResult {
  readonly valid: boolean;
  readonly invalidArtifacts: readonly InvalidArtifact[];
}

/**
 * Summary of a completed artifact for inclusion in FlowResult.
 * Lighter than full Artifact type to reduce result size.
 */
export interface ArtifactSummary {
  readonly artifactId: Uuid;
  readonly artifactType: ArtifactType;
  readonly version: number;
}

/**
 * Complete result of an orchestrated flow execution.
 * Includes all completion metadata, validation results, and status determination.
 *
 * Status is determined by:
 * - 'cancelled': cancelled parameter was true
 * - 'failed': failedSteps.length > 0 && completedArtifacts.length === 0
 * - 'partial': failedSteps.length > 0 OR !chainValidation.valid OR !schemaValidation.valid
 * - 'completed': Otherwise (all steps succeeded, chain valid, schemas valid)
 */
export interface FlowResult {
  readonly flowId: Uuid;
  readonly sessionId: Uuid;
  readonly status: 'completed' | 'partial' | 'failed' | 'cancelled';
  readonly completedArtifacts: readonly ArtifactSummary[];
  readonly failedSteps: readonly StepError[];
  readonly chainValidation: ChainValidationResult;
  readonly schemaValidation: SchemaValidationResult;
  readonly timing: FlowTiming;
  readonly tokenUsage: TokenUsage;
}

// ============================================================================
// Step Executor Types (WBS 9.3.1)
// ============================================================================

/**
 * Lifecycle state of an orchestration step.
 *
 * State transitions:
 * - pending → running: Step execution starts
 * - running → completed: Step succeeds, artifact persisted
 * - running → failed: Step fails, error classified
 * - pending → skipped: Step skipped due to dependency failure (set by flow executor, not step executor)
 *
 * Note: The step executor only transitions steps from pending → running → completed|failed.
 * The 'skipped' state is set by the flow executor (WBS 9.4.x) when a step's dependency fails.
 */
export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

/**
 * Domain-level error classification for step failures.
 *
 * These categories are orchestration-layer domain types, NOT protocol error codes.
 * The orchestration service (WBS 10.x) will map these to protocol ErrorCode values
 * when exposing errors via HTTP responses.
 *
 * Categories:
 * - PROVIDER_ERROR: Provider failure (may be retryable based on retryable flag)
 * - VALIDATION_ERROR: Model produced invalid output (failed schema validation)
 * - TIMEOUT: Step exceeded time limit (non-retryable by default)
 * - DEPENDENCY_FAILED: Upstream step failed or missing dependency
 * - BUDGET_EXCEEDED: Token or retry limit hit
 */
export type StepErrorCategory =
  | 'PROVIDER_ERROR'
  | 'VALIDATION_ERROR'
  | 'TIMEOUT'
  | 'DEPENDENCY_FAILED'
  | 'BUDGET_EXCEEDED';

/**
 * Definition of a single orchestration step within a flow.
 *
 * Each step represents the generation of one artifact type by dispatching
 * a prompt to a model provider.
 */
export interface OrchestrationStep {
  /** Unique step identifier within the flow */
  readonly id: string;
  /** Type of artifact this step produces */
  readonly artifactType: ArtifactType;
  /** Provider to dispatch this step to */
  readonly provider: ModelRef;
  /** Step IDs this step depends on (empty array for first step) */
  readonly dependsOn: readonly string[];
  /** Step timeout in milliseconds */
  readonly timeout: number;
  /** Prompt template ID to render for this step */
  readonly promptTemplateId: string;
}

/**
 * Result of executing a single orchestration step.
 *
 * Contract: The step executor always returns StepResult and never throws for runtime failures.
 * It may throw only for programmer errors (e.g., missing required dependency).
 *
 * Fields:
 * - status: Always 'completed' or 'failed' (step executor does not set 'skipped')
 * - artifact: Present when status is 'completed'
 * - error: Present when status is 'failed'
 * - usage: Optional; only present when provider was successfully called
 * - timing: Always present; captures step execution timing
 * - attemptInfo: Always present; tracks retry attempts
 */
export interface StepResult {
  /** Step identifier */
  readonly stepId: string;
  /** Step execution status */
  readonly status: 'completed' | 'failed';
  /** Generated artifact (present when status is 'completed') */
  readonly artifact?: Artifact;
  /** Error information (present when status is 'failed') */
  readonly error?: {
    readonly category: StepErrorCategory;
    readonly message: string;
    readonly retryable: boolean;
    readonly details?: Record<string, unknown>;
  };
  /** Token usage (optional; only present when provider was called) */
  readonly usage?: {
    readonly inputTokens: number;
    readonly outputTokens: number;
  };
  /** Execution timing information */
  readonly timing: {
    readonly startedAt: string; // ISO 8601 timestamp
    readonly completedAt: string; // ISO 8601 timestamp
    readonly durationMs: number;
  };
  /** Retry attempt information */
  readonly attemptInfo: {
    readonly attempt: number; // 1-indexed attempt number (1 = first attempt)
    readonly maxAttempts: number; // Maximum attempts allowed
  };
}

/**
 * Progress event emitted during step execution.
 *
 * The step executor emits progress events at key pipeline stages to enable
 * observability and SSE streaming (WBS 10.2.x via flow executor WBS 9.4.3).
 *
 * Stages:
 * - step_started: Step execution begins
 * - context_built: Context assembled successfully
 * - prompt_rendered: Prompt template rendered
 * - provider_dispatched: Request sent to provider
 * - response_received: Provider response received
 * - artifact_validated: Artifact passed schema validation
 * - artifact_persisted: Artifact saved to database
 * - step_completed: Step finished successfully
 * - step_failed: Step failed with error
 */
export interface StepProgressEvent {
  /** Step identifier */
  readonly stepId: string;
  /** Pipeline stage */
  readonly stage:
    | 'step_started'
    | 'context_built'
    | 'prompt_rendered'
    | 'provider_dispatched'
    | 'response_received'
    | 'artifact_validated'
    | 'artifact_persisted'
    | 'step_completed'
    | 'step_failed';
  /** Event timestamp (ISO 8601) */
  readonly timestamp: string;
  /** Optional stage-specific details */
  readonly details?: Record<string, unknown>;
}

/**
 * Callback function for step progress events.
 *
 * The step executor invokes this callback at each pipeline stage (if provided).
 * Callback errors are caught and logged but do not affect step execution outcome.
 */
export type StepProgressCallback = (event: StepProgressEvent) => void;

// ============================================================================
// Artifact Builder Types (WBS 9.2)
// ============================================================================

/**
 * Parsed model response, artifact-type-agnostic.
 * Contains the raw JSON payload extracted from the model response.
 */
export interface ParsedModelResponse {
  readonly artifactType: ArtifactType;
  readonly payload: Record<string, unknown>;
}

/**
 * Result of parsing operation.
 * Returns structured data on success or error message on failure.
 */
export type ParseResult =
  | { readonly ok: true; readonly data: ParsedModelResponse }
  | { readonly ok: false; readonly error: string };

/**
 * Context for artifact construction.
 * Provides session metadata and prior artifacts for reference wiring.
 */
export interface ArtifactContext {
  readonly sessionId: Uuid;
  readonly artifactType: ArtifactType;
  readonly model: ModelRef;
  readonly priorArtifacts?: readonly Artifact[];
}

/**
 * Dependencies for artifact builder (injected for testing).
 * Allows deterministic artifact ID and timestamp generation.
 */
export interface ArtifactBuilderDeps {
  readonly generateId: () => Uuid;
  readonly now: () => IsoDateTime;
}

/**
 * Validation error with field-level details preserving nested paths.
 * Field paths use dot notation (e.g., "hypotheses.0.statement").
 */
export interface ValidationError {
  readonly message: string;
  readonly fieldErrors: Record<string, string>;
}

/**
 * Result of construction operation.
 * Returns complete artifact on success or error message on failure.
 */
export type ConstructResult =
  | { readonly ok: true; readonly data: Artifact }
  | { readonly ok: false; readonly error: string };

/**
 * Result of validation operation.
 * Returns validated artifact on success or detailed errors on failure.
 */
export type ValidationResult =
  | { readonly ok: true; readonly data: Artifact }
  | { readonly ok: false; readonly error: ValidationError };

/**
 * Helper to assert exhaustive handling in switch statements.
 * Throws if called, ensuring compile-time coverage of all union cases.
 */
export function assertNever(value: never): never {
  throw new Error(`Unhandled discriminated union member: ${JSON.stringify(value)}`);
}
