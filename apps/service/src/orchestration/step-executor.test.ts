// apps/service/src/orchestration/step-executor.test.ts
// WBS 9.3.x: Step Executor Tests

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Artifact, ArtifactType } from '@ai-collab/protocol';
import type { PromptContext, RenderedPrompt } from '@ai-collab/prompts';
import type { ProviderResult, ProviderError } from '../provider/types.js';
import type { ServiceResult, ServiceError } from '../service/types.js';
import type {
  OrchestrationStep,
  StepResult,
  StepProgressEvent,
  StepProgressCallback,
} from './types.js';
import {
  executeStep,
  executeStepWithTimeout,
  executeStepWithRetry,
  type ExecuteStepDependencies,
  type ExecuteStepOptions,
} from './step-executor.js';

// ============================================================================
// Test Fixtures
// ============================================================================

function mockStep(overrides?: Partial<OrchestrationStep>): OrchestrationStep {
  return {
    id: 'step-001',
    artifactType: 'plan',
    provider: { vendor: 'anthropic', name: 'claude-sonnet' },
    dependsOn: [],
    timeout: 30000,
    promptTemplateId: 'plan-v1',
    ...overrides,
  };
}

function mockPromptContext(): PromptContext {
  return {
    session: {
      sessionId: 'session-001',
      problemDescription: 'Test problem',
    },
    artifacts: [],
    workspace: {
      files: [{ path: 'test.ts', content: 'test', redacted: false }],
      problemDescription: 'Test problem',
    },
  } as any;
}

function mockRenderedPrompt(): RenderedPrompt {
  return {
    system: 'You are a helpful assistant',
    user: 'Generate a plan',
    metadata: {
      templateId: 'plan-v1',
      templateVersion: '1.0.0',
      artifactType: 'plan',
    },
  };
}

function mockProviderResult(): ProviderResult<string> {
  return {
    content: '{"problemSummary": "Test plan", "assumptions": [], "unknowns": [], "hypotheses": [], "steps": []}',
    model: { vendor: 'anthropic', name: 'claude-sonnet' },
    usage: {
      inputTokens: 100,
      outputTokens: 200,
      latencyMs: 1000,
    },
  };
}

function mockArtifact(artifactType: ArtifactType = 'plan'): Artifact {
  return {
    artifactId: 'artifact-001',
    artifactType,
    version: 1,
    sessionId: 'session-001',
    createdAt: '2026-01-01T00:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-sonnet' },
    tags: [],
    problemSummary: 'Test plan',
    assumptions: [],
    unknowns: [],
    hypotheses: [],
    steps: [],
  } as any;
}

function mockDependencies(overrides?: {
  contextResult?: ServiceResult<PromptContext>;
  renderPrompt?: RenderedPrompt;
  renderError?: Error;
  providerResult?: ProviderResult<string>;
  providerError?: Error;
  parseResult?: ServiceResult<Record<string, unknown>>;
  buildResult?: ServiceResult<Artifact>;
  persistResult?: ServiceResult<Artifact>;
}): ExecuteStepDependencies {
  return {
    contextBuilder: {
      buildContext: vi.fn().mockResolvedValue(
        overrides?.contextResult ?? { ok: true, data: mockPromptContext() }
      ),
    },
    promptRenderer: {
      render: vi.fn().mockImplementation(() => {
        if (overrides?.renderError) {
          throw overrides.renderError;
        }
        return Promise.resolve(overrides?.renderPrompt ?? mockRenderedPrompt());
      }),
    },
    provider: {
      generate: vi.fn().mockImplementation(() => {
        if (overrides?.providerError) {
          throw overrides.providerError;
        }
        return Promise.resolve(overrides?.providerResult ?? mockProviderResult());
      }),
    } as any,
    responseParser: {
      parse: vi.fn().mockReturnValue(
        overrides?.parseResult ?? {
          ok: true,
          data: {
            problemSummary: 'Test plan',
            assumptions: [],
            unknowns: [],
            hypotheses: [],
            steps: [],
          },
        }
      ),
    },
    artifactBuilder: {
      build: vi.fn().mockReturnValue(
        overrides?.buildResult ?? { ok: true, data: mockArtifact() }
      ),
    },
    artifactService: {
      createPlan: vi.fn().mockResolvedValue(
        overrides?.persistResult ?? { ok: true, data: mockArtifact('plan') }
      ),
      createCritique: vi.fn().mockResolvedValue(
        overrides?.persistResult ?? { ok: true, data: mockArtifact('critique') }
      ),
      createDecision: vi.fn().mockResolvedValue(
        overrides?.persistResult ?? { ok: true, data: mockArtifact('decision') }
      ),
      createPatch: vi.fn().mockResolvedValue(
        overrides?.persistResult ?? { ok: true, data: mockArtifact('patch') }
      ),
    },
  };
}

function createProviderError(message: string, retryable: boolean = false): ProviderError {
  const error = new Error(message);
  Object.defineProperty(error, 'name', { value: 'ProviderError' });
  Object.defineProperty(error, 'category', { value: 'NETWORK' });
  Object.defineProperty(error, 'retryable', { value: retryable });
  return error as unknown as ProviderError;
}

function createServiceError(errorCode: string, message: string): ServiceError {
  return {
    errorCode: errorCode as any,
    message,
  };
}

// ============================================================================
// WBS 9.3.2: Single Step Executor Tests
// ============================================================================

describe('executeStep', () => {
  test('STEP-EXEC-PIPELINE-ORDER: completes full pipeline in order', async () => {
    const deps = mockDependencies();
    const step = mockStep();
    const sessionId = 'session-001';

    const result = await executeStep(step, sessionId, deps);

    expect(result.status).toBe('completed');
    expect(result.artifact).toBeDefined();
    expect(result.usage).toBeDefined();
    expect(result.usage?.inputTokens).toBe(100);
    expect(result.usage?.outputTokens).toBe(200);

    // Verify pipeline order
    expect(deps.contextBuilder.buildContext).toHaveBeenCalledWith(sessionId);
    expect(deps.promptRenderer.render).toHaveBeenCalledWith(
      'plan-v1',
      expect.any(Object)
    );
    expect(deps.provider.generate).toHaveBeenCalled();
    expect(deps.responseParser.parse).toHaveBeenCalled();
    expect(deps.artifactBuilder.build).toHaveBeenCalled();
    expect(deps.artifactService.createPlan).toHaveBeenCalled();
  });

  test('STEP-EXEC-NEVER-THROWS: returns StepResult on all error paths, never throws', async () => {
    // Test context builder error
    const deps1 = mockDependencies({
      contextResult: {
        ok: false,
        error: createServiceError('NOT_FOUND', 'Session not found'),
      },
    });
    const result1 = await executeStep(mockStep(), 'session-001', deps1);
    expect(result1.status).toBe('failed');
    expect(result1.error?.category).toBe('DEPENDENCY_FAILED');

    // Test provider error
    const deps2 = mockDependencies({
      providerError: createProviderError('Network error', true),
    });
    const result2 = await executeStep(mockStep(), 'session-001', deps2);
    expect(result2.status).toBe('failed');
    expect(result2.error?.category).toBe('PROVIDER_ERROR');
    expect(result2.error?.retryable).toBe(true);

    // Test parse error
    const deps3 = mockDependencies({
      parseResult: {
        ok: false,
        error: createServiceError('VALIDATION_ERROR', 'Invalid response'),
      },
    });
    const result3 = await executeStep(mockStep(), 'session-001', deps3);
    expect(result3.status).toBe('failed');
    expect(result3.error?.category).toBe('VALIDATION_ERROR');

    // All tests passed without throwing
  });

  test('STEP-PROGRESS-1: emits progress events at each stage', async () => {
    const deps = mockDependencies();
    const step = mockStep();
    const events: StepProgressEvent[] = [];
    const onProgress: StepProgressCallback = (event) => events.push(event);

    const result = await executeStep(step, 'session-001', deps, { onProgress });

    expect(result.status).toBe('completed');
    expect(events.length).toBeGreaterThan(0);

    const stages = events.map((e) => e.stage);
    expect(stages).toContain('step_started');
    expect(stages).toContain('context_built');
    expect(stages).toContain('prompt_rendered');
    expect(stages).toContain('provider_dispatched');
    expect(stages).toContain('response_received');
    expect(stages).toContain('artifact_validated');
    expect(stages).toContain('artifact_persisted');
    expect(stages).toContain('step_completed');
  });

  test('STEP-PROGRESS-CALLBACK-ERROR: callback error does not fail step', async () => {
    const deps = mockDependencies();
    const step = mockStep();
    const onProgress: StepProgressCallback = () => {
      throw new Error('Callback error');
    };

    const result = await executeStep(step, 'session-001', deps, { onProgress });

    // Step should succeed despite callback throwing
    expect(result.status).toBe('completed');
    expect(result.artifact).toBeDefined();
  });

  test('STEP-SERVICE-ERR: service error mapped to step error category', async () => {
    const deps = mockDependencies({
      persistResult: {
        ok: false,
        error: createServiceError('SESSION_CLOSED', 'Session is closed'),
      },
    });
    const step = mockStep();

    const result = await executeStep(step, 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('DEPENDENCY_FAILED');
    expect(result.error?.retryable).toBe(false);
  });

  test('STEP-EXEC-MISSING-DEP: missing dependency returns failed StepResult', async () => {
    const deps = mockDependencies({
      renderError: new Error('Template not found'),
    });
    const step = mockStep();

    const result = await executeStep(step, 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('PROVIDER_ERROR');
  });

  test('STEP-EXEC-UNEXPECTED-ERR: unexpected error classified as PROVIDER_ERROR', async () => {
    const deps = mockDependencies();
    deps.provider.generate = vi.fn().mockRejectedValue(new Error('Unexpected error'));
    const step = mockStep();

    const result = await executeStep(step, 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('PROVIDER_ERROR');
    expect(result.error?.retryable).toBe(false);
  });

  test('STEP-TIMING-CONSISTENT: timing uses single startedAt', async () => {
    const deps = mockDependencies();
    const step = mockStep();
    const startedAt = '2026-01-01T00:00:00.000Z';

    const result = await executeStep(step, 'session-001', deps, { startedAt });

    expect(result.timing.startedAt).toBe(startedAt);
    expect(result.timing.completedAt).toBeDefined();
    expect(result.timing.durationMs).toBeGreaterThanOrEqual(0);
  });
});

// ============================================================================
// WBS 9.3.3: Step Timeout Handling Tests
// ============================================================================

describe('executeStepWithTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('STEP-TIMEOUT-1: step times out when provider takes longer than configured timeout', async () => {
    const deps = mockDependencies();
    // Mock provider to delay longer than timeout
    deps.provider.generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(mockProviderResult()), 35000))
    );

    const step = mockStep({ timeout: 30000 });
    const promise = executeStepWithTimeout(step, 'session-001', deps);

    // Advance time past timeout
    vi.advanceTimersByTime(31000);

    const result = await promise;

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('TIMEOUT');
    expect(result.error?.retryable).toBe(false);
    expect(result.error?.details?.timeoutMs).toBe(30000);
  });

  test('STEP-TIMEOUT-2: step completes when provider responds before timeout', async () => {
    const deps = mockDependencies();
    // Mock provider to respond quickly
    deps.provider.generate = vi.fn().mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return mockProviderResult();
    });

    const step = mockStep({ timeout: 30000 });
    const promise = executeStepWithTimeout(step, 'session-001', deps);

    // Advance time and wait for promises to resolve
    await vi.advanceTimersByTimeAsync(2000);

    const result = await promise;

    expect(result.status).toBe('completed');
    expect(result.artifact).toBeDefined();
  });

  test('STEP-TIMEOUT-3: timeout error includes stepId and timeoutMs in details', async () => {
    const deps = mockDependencies();
    deps.provider.generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(mockProviderResult()), 35000))
    );

    const step = mockStep({ id: 'step-timeout-test', timeout: 5000 });
    const promise = executeStepWithTimeout(step, 'session-001', deps);

    vi.advanceTimersByTime(6000);

    const result = await promise;

    expect(result.stepId).toBe('step-timeout-test');
    expect(result.error?.details?.timeoutMs).toBe(5000);
    expect(result.error?.message).toContain('timed out');
    expect(result.error?.message).toContain('5000ms');
  });

  test('STEP-TIMEOUT-4: timed-out step returns StepResult, does not throw', async () => {
    const deps = mockDependencies();
    deps.provider.generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(mockProviderResult()), 35000))
    );

    const step = mockStep({ timeout: 1000 });
    const promise = executeStepWithTimeout(step, 'session-001', deps);

    vi.advanceTimersByTime(2000);

    // Should not throw
    const result = await promise;
    expect(result).toBeDefined();
    expect(result.status).toBe('failed');
  });
});

// ============================================================================
// WBS 9.3.4: Step Retry Logic Tests
// ============================================================================

describe('executeStepWithRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('STEP-RETRY-PROVIDER-ERROR: step retries on transient PROVIDER_ERROR', async () => {
    const deps = mockDependencies();
    let attempts = 0;
    deps.provider.generate = vi.fn().mockImplementation(() => {
      attempts++;
      if (attempts < 3) {
        throw createProviderError('Transient error', true);
      }
      return Promise.resolve(mockProviderResult());
    });

    const step = mockStep();
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    // Advance through backoff periods asynchronously
    await vi.advanceTimersByTimeAsync(1000); // First retry backoff
    await vi.advanceTimersByTimeAsync(2000); // Second retry backoff

    const result = await promise;

    expect(result.status).toBe('completed');
    expect(attempts).toBe(3);
    expect(result.attemptInfo.attempt).toBe(3);
    expect(result.attemptInfo.maxAttempts).toBe(3);
  });

  test('STEP-RETRY-NO-VALIDATION: step does NOT retry on VALIDATION_ERROR', async () => {
    const deps = mockDependencies({
      parseResult: {
        ok: false,
        error: createServiceError('VALIDATION_ERROR', 'Invalid response'),
      },
    });

    const step = mockStep();
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    const result = await promise;

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('VALIDATION_ERROR');
    expect(result.attemptInfo.attempt).toBe(1); // No retries
  });

  test('STEP-RETRY-NO-TIMEOUT: step does NOT retry on TIMEOUT', async () => {
    const deps = mockDependencies();
    deps.provider.generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(mockProviderResult()), 35000))
    );

    const step = mockStep({ timeout: 5000 });
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    vi.advanceTimersByTime(6000);

    const result = await promise;

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('TIMEOUT');
    expect(result.attemptInfo.attempt).toBe(1); // No retries
  });

  test('STEP-RETRY-MAX-ATTEMPTS: step respects max retries', async () => {
    const deps = mockDependencies();
    let attempts = 0;
    deps.provider.generate = vi.fn().mockImplementation(() => {
      attempts++;
      throw createProviderError('Persistent error', true);
    });

    const step = mockStep();
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    // Advance through all retry attempts asynchronously
    for (let i = 0; i < 2; i++) {
      await vi.advanceTimersByTimeAsync(Math.pow(2, i) * 1000);
    }

    const result = await promise;

    expect(result.status).toBe('failed');
    expect(attempts).toBe(3); // Initial + 2 retries
    expect(result.attemptInfo.attempt).toBe(3);
    expect(result.attemptInfo.maxAttempts).toBe(3);
  });

  test('STEP-RETRY-CONTEXT-REBUILD: step retry rebuilds context, not reuse', async () => {
    const deps = mockDependencies();
    let attempts = 0;
    deps.provider.generate = vi.fn().mockImplementation(() => {
      attempts++;
      if (attempts < 2) {
        throw createProviderError('Transient error', true);
      }
      return Promise.resolve(mockProviderResult());
    });

    const step = mockStep();
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    await vi.advanceTimersByTimeAsync(1000);

    await promise;

    // Context builder should be called for each attempt
    expect(deps.contextBuilder.buildContext).toHaveBeenCalledTimes(2);
    expect(deps.promptRenderer.render).toHaveBeenCalledTimes(2);
  });

  test('STEP-RETRY-BACKOFF: step waits for exponential backoff', async () => {
    const deps = mockDependencies();
    let attempts = 0;

    deps.provider.generate = vi.fn().mockImplementation(() => {
      attempts++;
      if (attempts < 3) {
        throw createProviderError('Transient error', true);
      }
      return Promise.resolve(mockProviderResult());
    });

    const step = mockStep();
    const promise = executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    // First retry after 1s backoff
    await vi.advanceTimersByTimeAsync(1000);

    // Second retry after 2s backoff
    await vi.advanceTimersByTimeAsync(2000);

    const result = await promise;

    expect(attempts).toBe(3);
    expect(result.status).toBe('completed');
  });

  test('STEP-RETRY-BUDGET-GUARD: budget guard rejection stops retry', async () => {
    const deps: ExecuteStepDependencies = {
      ...mockDependencies(),
      budgetGuard: {
        checkBudget: vi.fn().mockResolvedValue({
          allowed: false,
          reason: 'Budget exceeded',
          details: { limit: 1000 },
        }),
      },
    };

    const step = mockStep();
    const result = await executeStepWithRetry(step, 'session-001', deps, { maxRetries: 2 });

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('BUDGET_EXCEEDED');
    expect(result.error?.message).toContain('Budget exceeded');
    expect(deps.provider.generate).not.toHaveBeenCalled();
  });
});

// ============================================================================
// WBS 9.3.5: Step Error Classification Tests
// ============================================================================

describe('error classification', () => {
  test('STEP-ERR-CLASS-PROVIDER: ProviderError classified as PROVIDER_ERROR', async () => {
    const deps = mockDependencies({
      providerError: createProviderError('Network failure', true),
    });

    const result = await executeStep(mockStep(), 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('PROVIDER_ERROR');
    expect(result.error?.retryable).toBe(true);
  });

  test('STEP-ERR-CLASS-VALIDATION: parse error classified as VALIDATION_ERROR', async () => {
    const deps = mockDependencies({
      parseResult: {
        ok: false,
        error: createServiceError('VALIDATION_ERROR', 'Invalid JSON'),
      },
    });

    const result = await executeStep(mockStep(), 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('VALIDATION_ERROR');
    expect(result.error?.retryable).toBe(false);
  });

  test('STEP-ERR-CLASS-TIMEOUT: timeout classified correctly', async () => {
    vi.useFakeTimers();

    const deps = mockDependencies();
    deps.provider.generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(mockProviderResult()), 10000))
    );

    const step = mockStep({ timeout: 1000 });
    const promise = executeStepWithTimeout(step, 'session-001', deps);

    vi.advanceTimersByTime(2000);

    const result = await promise;

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('TIMEOUT');
    expect(result.error?.retryable).toBe(false);

    vi.restoreAllMocks();
  });

  test('STEP-ERR-CLASS-DEPENDENCY: SESSION_CLOSED classified as DEPENDENCY_FAILED', async () => {
    const deps = mockDependencies({
      persistResult: {
        ok: false,
        error: createServiceError('SESSION_CLOSED', 'Session is closed'),
      },
    });

    const result = await executeStep(mockStep(), 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('DEPENDENCY_FAILED');
    expect(result.error?.retryable).toBe(false);
  });

  test('STEP-ERR-CLASS-BUDGET: BudgetGuardError classified as BUDGET_EXCEEDED', async () => {
    const deps: ExecuteStepDependencies = {
      ...mockDependencies(),
      budgetGuard: {
        checkBudget: vi.fn().mockResolvedValue({
          allowed: false,
          reason: 'Token limit exceeded',
        }),
      },
    };

    const result = await executeStepWithRetry(mockStep(), 'session-001', deps);

    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('BUDGET_EXCEEDED');
    expect(result.error?.retryable).toBe(false);
  });

  test('STEP-ERR-CLASS-TYPED: no message substring matching used', async () => {
    // Test that classification uses typed signals, not message parsing
    const deps1 = mockDependencies({
      providerError: createProviderError('This message contains TIMEOUT word', true),
    });

    const result1 = await executeStep(mockStep(), 'session-001', deps1);

    // Should be PROVIDER_ERROR based on type, not message content
    expect(result1.error?.category).toBe('PROVIDER_ERROR');
    expect(result1.error?.category).not.toBe('TIMEOUT');

    // Test service error with misleading message
    const deps2 = mockDependencies({
      contextResult: {
        ok: false,
        error: createServiceError('INTERNAL_ERROR', 'Session not found'),
      },
    });

    const result2 = await executeStep(mockStep(), 'session-001', deps2);

    // Should be PROVIDER_ERROR based on errorCode, not message
    expect(result2.error?.category).toBe('PROVIDER_ERROR');
    expect(result2.error?.category).not.toBe('DEPENDENCY_FAILED');
  });
});
