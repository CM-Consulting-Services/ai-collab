// apps/service/src/orchestration/step-executor.ts
// WBS 9.3.2-9.3.5: Step Executor Implementation

import type { Artifact, ArtifactType } from '@ai-collab/protocol';
import type { PromptContext, RenderedPrompt } from '@ai-collab/prompts';
import type { ModelProvider, ProviderResult, ProviderError } from '../provider/types.js';
import type { ServiceResult, ServiceError, Logger } from '../service/types.js';
import { noopLogger } from '../service/types.js';
import type {
  OrchestrationStep,
  StepResult,
  StepErrorCategory,
  StepProgressEvent,
  StepProgressCallback,
} from './types.js';

// ============================================================================
// Dependency Interfaces
// ============================================================================

/**
 * Context builder dependency (WBS 9.1.2).
 * Assembles prompt context from session + artifacts + workspace.
 */
export interface ContextBuilder {
  buildContext(sessionId: string): Promise<ServiceResult<PromptContext>>;
}

/**
 * Prompt renderer dependency (WBS 7.3.1).
 * Renders a prompt template with context to produce a RenderedPrompt.
 */
export interface PromptRenderer {
  render(templateId: string, context: PromptContext): Promise<RenderedPrompt>;
}

/**
 * Response parser dependency (WBS 9.2.3).
 * Parses provider text response into structured data.
 */
export interface ResponseParser {
  parse(content: string, artifactType: ArtifactType): ServiceResult<Record<string, unknown>>;
}

/**
 * Artifact builder dependency (WBS 9.2.4).
 * Constructs and validates full Artifact object from parsed data.
 */
export interface ArtifactBuilder {
  build(
    data: Record<string, unknown>,
    metadata: {
      sessionId: string;
      modelRef: { vendor: string; name: string; version?: string };
      promptTemplateId: string;
      promptTemplateVersion: string;
    }
  ): ServiceResult<Artifact>;
}

/**
 * Artifact service functions for persisting artifacts.
 * Maps to createPlan, createCritique, createDecision, createPatch service functions.
 */
export interface ArtifactService {
  createPlan(payload: unknown, sessionId: string): Promise<ServiceResult<Artifact>>;
  createCritique(payload: unknown, sessionId: string): Promise<ServiceResult<Artifact>>;
  createDecision(payload: unknown, sessionId: string): Promise<ServiceResult<Artifact>>;
  createPatch(payload: unknown, sessionId: string): Promise<ServiceResult<Artifact>>;
}

/**
 * Budget guard dependency (WBS 8.4.6).
 * Checks token/retry budget before each attempt.
 */
export interface BudgetGuard {
  checkBudget(sessionId: string, stepId: string): Promise<{
    allowed: boolean;
    reason?: string;
    details?: Record<string, unknown>;
  }>;
}

/**
 * All dependencies required by the step executor.
 */
export interface ExecuteStepDependencies {
  readonly contextBuilder: ContextBuilder;
  readonly promptRenderer: PromptRenderer;
  readonly provider: ModelProvider;
  readonly responseParser: ResponseParser;
  readonly artifactBuilder: ArtifactBuilder;
  readonly artifactService: ArtifactService;
  readonly budgetGuard?: BudgetGuard;
}

/**
 * Options for step execution.
 */
export interface ExecuteStepOptions {
  readonly logger?: Logger;
  readonly onProgress?: StepProgressCallback;
  readonly startedAt?: string; // ISO 8601 timestamp (for timeout wrapper to pass in)
  readonly attemptInfo?: {
    readonly attempt: number;
    readonly maxAttempts: number;
  };
}

// ============================================================================
// Helper Functions (WBS 9.3.2)
// ============================================================================

/**
 * Emit a progress event safely (wrapped in try/catch).
 * Callback errors are logged but do not affect step execution outcome.
 *
 * WBS 9.3.2: Progress callback throwing does not fail the step.
 */
function emitProgressSafe(
  event: StepProgressEvent,
  callback: StepProgressCallback | undefined,
  logger: Logger
): void {
  if (!callback) return;

  try {
    callback(event);
  } catch (error) {
    logger.warn(
      { stepId: event.stepId, stage: event.stage, error },
      'Progress callback threw error (ignored)'
    );
  }
}

/**
 * Convert an error to a failed StepResult.
 *
 * WBS 9.3.2: Centralized error to StepResult conversion.
 */
function toFailedStepResult(
  stepId: string,
  error: unknown,
  timing: {
    startedAt: string;
    completedAt: string;
    durationMs: number;
  },
  attemptInfo: {
    attempt: number;
    maxAttempts: number;
  },
  usage?: {
    inputTokens: number;
    outputTokens: number;
  }
): StepResult {
  const classified = classifyError(error);

  return {
    stepId,
    status: 'failed',
    error: {
      category: classified.category,
      message: error instanceof Error ? error.message : String(error),
      retryable: classified.retryable,
      details: error && typeof error === 'object' ? { ...error } : undefined,
    },
    usage,
    timing,
    attemptInfo,
  };
}

/**
 * Map service error code to step error category.
 *
 * WBS 9.3.5: Error classification mapping.
 */
function mapServiceErrorToCategory(error: ServiceError): StepErrorCategory {
  switch (error.errorCode) {
    case 'SESSION_CLOSED':
    case 'REFERENCE_INVALID':
    case 'NOT_FOUND':
      return 'DEPENDENCY_FAILED';

    case 'VALIDATION_ERROR':
    case 'VERSION_CONFLICT':
    case 'CONFLICT':
      return 'VALIDATION_ERROR';

    case 'INTERNAL_ERROR':
    default:
      return 'PROVIDER_ERROR'; // Treat internal errors as transient, retryable
  }
}

/**
 * Classify an error into a step error category.
 *
 * WBS 9.3.5: Typed error classification (no message substring matching).
 */
function classifyError(error: unknown): { category: StepErrorCategory; retryable: boolean } {
  // ProviderError instance → PROVIDER_ERROR
  if (error && typeof error === 'object' && 'name' in error && error.name === 'ProviderError') {
    const providerError = error as ProviderError;
    return { category: 'PROVIDER_ERROR', retryable: providerError.retryable };
  }

  // StepError with explicit category (e.g., TIMEOUT)
  if (error && typeof error === 'object' && 'category' in error) {
    const category = (error as any).category as StepErrorCategory;
    return {
      category,
      retryable: category === 'PROVIDER_ERROR',
    };
  }

  // ServiceError by errorCode mapping
  if (error && typeof error === 'object' && 'errorCode' in error) {
    const category = mapServiceErrorToCategory(error as ServiceError);
    return {
      category,
      retryable: category === 'PROVIDER_ERROR',
    };
  }

  // BudgetGuardError → BUDGET_EXCEEDED
  if (error instanceof Error && error.name === 'BudgetGuardError') {
    return { category: 'BUDGET_EXCEEDED', retryable: false };
  }

  // Unknown error → PROVIDER_ERROR with unexpected flag
  return {
    category: 'PROVIDER_ERROR',
    retryable: false,
  };
}

// ============================================================================
// Step Executor Core (WBS 9.3.2)
// ============================================================================

/**
 * Execute a single orchestration step through the full pipeline.
 *
 * Pipeline stages (WBS 9.3.2):
 * 1. Build context
 * 2. Render prompt
 * 3. Dispatch provider
 * 4. Parse response
 * 5. Build artifact
 * 6. Persist artifact
 *
 * Contract: Always returns StepResult, never throws for runtime failures.
 * May throw only for programmer errors (e.g., missing required dependency).
 *
 * WBS 9.3.2: Single Step Executor
 */
export async function executeStep(
  step: OrchestrationStep,
  sessionId: string,
  dependencies: ExecuteStepDependencies,
  options?: ExecuteStepOptions
): Promise<StepResult> {
  const logger = options?.logger ?? noopLogger;
  const startedAt = options?.startedAt ?? new Date().toISOString();
  const attemptInfo = options?.attemptInfo ?? { attempt: 1, maxAttempts: 1 };

  // Emit step_started event
  emitProgressSafe(
    {
      stepId: step.id,
      stage: 'step_started',
      timestamp: new Date().toISOString(),
      details: { artifactType: step.artifactType, provider: step.provider },
    },
    options?.onProgress,
    logger
  );

  logger.info(
    {
      stepId: step.id,
      artifactType: step.artifactType,
      provider: step.provider,
      attempt: attemptInfo.attempt,
      maxAttempts: attemptInfo.maxAttempts,
    },
    'Step execution started'
  );

  try {
    // Stage 1: Build context
    const contextResult = await dependencies.contextBuilder.buildContext(sessionId);
    if (!contextResult.ok) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'context_build', error: contextResult.error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error: contextResult.error, durationMs },
        'Step failed: context build error'
      );

      return toFailedStepResult(
        step.id,
        contextResult.error,
        { startedAt, completedAt, durationMs },
        attemptInfo
      );
    }

    const context = contextResult.data;
    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'context_built',
        timestamp: new Date().toISOString(),
      },
      options?.onProgress,
      logger
    );

    // Stage 2: Render prompt
    let prompt: RenderedPrompt;
    try {
      prompt = await dependencies.promptRenderer.render(step.promptTemplateId, context);
    } catch (error) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'prompt_render', error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error, durationMs },
        'Step failed: prompt render error'
      );

      return toFailedStepResult(
        step.id,
        error,
        { startedAt, completedAt, durationMs },
        attemptInfo
      );
    }

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'prompt_rendered',
        timestamp: new Date().toISOString(),
      },
      options?.onProgress,
      logger
    );

    // Stage 3: Dispatch provider
    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'provider_dispatched',
        timestamp: new Date().toISOString(),
      },
      options?.onProgress,
      logger
    );

    let providerResult: ProviderResult<string>;
    try {
      providerResult = await dependencies.provider.generate(prompt, {
        maxTokens: 4096, // TODO: Make configurable
        temperature: 0.7, // TODO: Make configurable
      });
    } catch (error) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'provider_dispatch', error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error, durationMs },
        'Step failed: provider error'
      );

      return toFailedStepResult(
        step.id,
        error,
        { startedAt, completedAt, durationMs },
        attemptInfo
      );
    }

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'response_received',
        timestamp: new Date().toISOString(),
        details: {
          inputTokens: providerResult.usage.inputTokens,
          outputTokens: providerResult.usage.outputTokens,
        },
      },
      options?.onProgress,
      logger
    );

    // Stage 4: Parse response
    const parseResult = dependencies.responseParser.parse(
      providerResult.content,
      step.artifactType
    );
    if (!parseResult.ok) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'response_parse', error: parseResult.error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error: parseResult.error, durationMs },
        'Step failed: response parse error'
      );

      return toFailedStepResult(
        step.id,
        parseResult.error,
        { startedAt, completedAt, durationMs },
        attemptInfo,
        {
          inputTokens: providerResult.usage.inputTokens,
          outputTokens: providerResult.usage.outputTokens,
        }
      );
    }

    // Stage 5: Build artifact
    const artifactResult = dependencies.artifactBuilder.build(parseResult.data, {
      sessionId,
      modelRef: providerResult.model,
      promptTemplateId: prompt.metadata.templateId,
      promptTemplateVersion: prompt.metadata.templateVersion,
    });
    if (!artifactResult.ok) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'artifact_build', error: artifactResult.error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error: artifactResult.error, durationMs },
        'Step failed: artifact build error'
      );

      return toFailedStepResult(
        step.id,
        artifactResult.error,
        { startedAt, completedAt, durationMs },
        attemptInfo,
        {
          inputTokens: providerResult.usage.inputTokens,
          outputTokens: providerResult.usage.outputTokens,
        }
      );
    }

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'artifact_validated',
        timestamp: new Date().toISOString(),
      },
      options?.onProgress,
      logger
    );

    // Stage 6: Persist artifact
    const artifact = artifactResult.data;
    let persistResult: ServiceResult<Artifact>;

    switch (step.artifactType) {
      case 'plan':
        persistResult = await dependencies.artifactService.createPlan(artifact, sessionId);
        break;
      case 'critique':
        persistResult = await dependencies.artifactService.createCritique(artifact, sessionId);
        break;
      case 'decision':
        persistResult = await dependencies.artifactService.createDecision(artifact, sessionId);
        break;
      case 'patch':
        persistResult = await dependencies.artifactService.createPatch(artifact, sessionId);
        break;
      default:
        throw new Error(`Unsupported artifact type: ${step.artifactType}`);
    }

    if (!persistResult.ok) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - new Date(startedAt).getTime();

      emitProgressSafe(
        {
          stepId: step.id,
          stage: 'step_failed',
          timestamp: completedAt,
          details: { stage: 'artifact_persist', error: persistResult.error },
        },
        options?.onProgress,
        logger
      );

      logger.error(
        { stepId: step.id, error: persistResult.error, durationMs },
        'Step failed: artifact persist error'
      );

      return toFailedStepResult(
        step.id,
        persistResult.error,
        { startedAt, completedAt, durationMs },
        attemptInfo,
        {
          inputTokens: providerResult.usage.inputTokens,
          outputTokens: providerResult.usage.outputTokens,
        }
      );
    }

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'artifact_persisted',
        timestamp: new Date().toISOString(),
      },
      options?.onProgress,
      logger
    );

    // Step completed successfully
    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - new Date(startedAt).getTime();

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'step_completed',
        timestamp: completedAt,
        details: {
          artifactId: (persistResult.data as any).artifactId,
          inputTokens: providerResult.usage.inputTokens,
          outputTokens: providerResult.usage.outputTokens,
        },
      },
      options?.onProgress,
      logger
    );

    logger.info(
      {
        stepId: step.id,
        status: 'completed',
        durationMs,
        inputTokens: providerResult.usage.inputTokens,
        outputTokens: providerResult.usage.outputTokens,
      },
      'Step execution completed'
    );

    return {
      stepId: step.id,
      status: 'completed',
      artifact: persistResult.data,
      usage: {
        inputTokens: providerResult.usage.inputTokens,
        outputTokens: providerResult.usage.outputTokens,
      },
      timing: {
        startedAt,
        completedAt,
        durationMs,
      },
      attemptInfo,
    };
  } catch (error) {
    // Catch-all for unexpected errors (should not happen in normal flow)
    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - new Date(startedAt).getTime();

    emitProgressSafe(
      {
        stepId: step.id,
        stage: 'step_failed',
        timestamp: completedAt,
        details: { stage: 'unexpected', error },
      },
      options?.onProgress,
      logger
    );

    logger.error(
      { stepId: step.id, error, durationMs },
      'Step failed: unexpected error'
    );

    return toFailedStepResult(
      step.id,
      error,
      { startedAt, completedAt, durationMs },
      attemptInfo
    );
  }
}

// ============================================================================
// Step Timeout Handling (WBS 9.3.3)
// ============================================================================

/**
 * Execute a step with timeout enforcement.
 *
 * If the step does not complete within the configured timeout, returns
 * a failed StepResult with category TIMEOUT.
 *
 * Note: The timeout does NOT cancel the underlying provider HTTP request
 * (provider SDKs do not support cancellation). The provider call continues
 * in the background if the timeout wins.
 *
 * TODO: Add abort signal support when provider adapters support cancellation.
 *
 * WBS 9.3.3: Step Timeout Handling
 */
export async function executeStepWithTimeout(
  step: OrchestrationStep,
  sessionId: string,
  dependencies: ExecuteStepDependencies,
  options?: ExecuteStepOptions
): Promise<StepResult> {
  const startedAt = new Date().toISOString();
  const attemptInfo = options?.attemptInfo ?? { attempt: 1, maxAttempts: 1 };

  const timeoutPromise = new Promise<StepResult>((resolve) => {
    setTimeout(() => {
      resolve({
        stepId: step.id,
        status: 'failed',
        error: {
          category: 'TIMEOUT',
          message: `Step ${step.id} timed out after ${step.timeout}ms`,
          retryable: false,
          details: { timeoutMs: step.timeout },
        },
        timing: {
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: step.timeout,
        },
        attemptInfo,
      });
    }, step.timeout);
  });

  // Pass startedAt to executeStep so all timing uses same start time
  return Promise.race([
    executeStep(step, sessionId, dependencies, { ...options, startedAt, attemptInfo }),
    timeoutPromise,
  ]);
}

// ============================================================================
// Step Retry Logic (WBS 9.3.4)
// ============================================================================

/**
 * Execute a step with retry logic for transient failures.
 *
 * Retry policy:
 * - Max 2 step-level retries (total 3 attempts including initial attempt)
 * - Retry ONLY when:
 *   - StepResult.status === 'failed'
 *   - StepResult.error.category === 'PROVIDER_ERROR'
 *   - StepResult.error.retryable === true
 * - Do NOT retry: TIMEOUT, VALIDATION_ERROR, DEPENDENCY_FAILED, BUDGET_EXCEEDED
 * - Exponential backoff between retries: 1s after first failure, 2s after second failure
 *
 * Step retry re-builds context and re-renders prompt on each attempt (not just re-dispatch).
 *
 * WBS 9.3.4: Step Retry Logic
 */
export async function executeStepWithRetry(
  step: OrchestrationStep,
  sessionId: string,
  dependencies: ExecuteStepDependencies,
  options?: ExecuteStepOptions & { maxRetries?: number }
): Promise<StepResult> {
  const logger = options?.logger ?? noopLogger;
  const maxRetries = options?.maxRetries ?? 2;
  let lastResult: StepResult | undefined;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    // Check budget before each attempt (if budget guard available)
    if (dependencies.budgetGuard) {
      const budgetCheck = await dependencies.budgetGuard.checkBudget(sessionId, step.id);
      if (!budgetCheck.allowed) {
        const startedAt = new Date().toISOString();
        return {
          stepId: step.id,
          status: 'failed',
          error: {
            category: 'BUDGET_EXCEEDED',
            message: budgetCheck.reason || 'Budget exceeded',
            retryable: false,
            details: budgetCheck.details,
          },
          timing: {
            startedAt,
            completedAt: new Date().toISOString(),
            durationMs: 0,
          },
          attemptInfo: { attempt, maxAttempts: maxRetries + 1 },
        };
      }
    }

    // Execute step with timeout
    const result = await executeStepWithTimeout(step, sessionId, dependencies, {
      ...options,
      attemptInfo: { attempt, maxAttempts: maxRetries + 1 },
    });

    // If step succeeded, return result
    if (result.status === 'completed') {
      return result;
    }

    // Store last result
    lastResult = result;

    // Check if retryable: only PROVIDER_ERROR with retryable: true
    const isRetryable =
      result.error?.category === 'PROVIDER_ERROR' &&
      result.error?.retryable === true &&
      attempt <= maxRetries;

    if (!isRetryable) {
      // Non-retryable error or max retries exhausted
      return result;
    }

    // Exponential backoff: 1s, 2s
    const backoffMs = Math.pow(2, attempt - 1) * 1000;
    await new Promise((resolve) => setTimeout(resolve, backoffMs));

    logger.info(
      { stepId: step.id, attempt: attempt + 1, maxRetries: maxRetries + 1 },
      'Retrying step after transient failure'
    );
  }

  // Should never reach here, but return last result as safety
  return lastResult!;
}
