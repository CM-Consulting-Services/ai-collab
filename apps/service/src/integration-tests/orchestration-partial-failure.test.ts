// apps/service/test/integration/orchestration-partial-failure.test.ts
// WBS 9.6.2: Partial Failure Flow Integration Test

import { describe, it, expect, beforeEach } from 'vitest';
import { executeFlow } from '../orchestration/flow-executor.js';
import type { FlowStepRunner, FlowExecutorDeps } from '../orchestration/flow-executor.js';
import { SessionFlowLock } from '../orchestration/session-flow-lock.js';
import { FlowStateStore } from '../orchestration/flow-state-store.js';
import { createCanonicalFlow } from '../orchestration/flow-types.js';
import { InMemoryOrchestrationLogger } from '../test-helpers/in-memory-orchestration-logger.js';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import type { Artifact } from '@ai-collab/protocol';
import planFixture from '../../test/fixtures/orchestration/plan-output.json';

describe('WBS 9.6.2: Orchestration Partial Failure', () => {
  let logger: InMemoryOrchestrationLogger;
  let artifactRepo: InMemoryArtifactRepository;
  let lock: SessionFlowLock;
  let stateStore: FlowStateStore;

  beforeEach(() => {
    // Reset deterministic infrastructure before each test
    logger = new InMemoryOrchestrationLogger();
    artifactRepo = new InMemoryArtifactRepository();
    lock = new SessionFlowLock();
    stateStore = new FlowStateStore();
  });

  it('PARTIAL-FAIL-1: should preserve upstream artifacts when step fails', async () => {
    // Arrange: Flow where step 2 (Critique) fails
    const flow = createCanonicalFlow(
      'flow-partial-1',
      'session-partial-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    let stepCount = 0;
    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        stepCount++;

        // Step 1 (Plan) succeeds
        if (stepCount === 1) {
          // Override sessionId to match test flow
          const artifact = { ...planFixture, sessionId: 'session-partial-1' } as Artifact;
          await artifactRepo.create(artifact);
          return {
            ok: true,
            data: {
              success: true,
              artifactId: artifact.artifactId,
            },
          };
        }

        // Step 2 (Critique) fails with VALIDATION_ERROR
        if (stepCount === 2) {
          return {
            ok: false,
            error: {
              errorCode: 'VALIDATION_ERROR' as const,
              message: 'Invalid critique structure',
              details: { field: 'findings', reason: 'missing required field' },
            },
          };
        }

        // Should not reach here (steps 3 and 4 skipped due to dependency failure)
        throw new Error('Unexpected step execution');
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    const result = await executeFlow(flow, deps);

    // Assert: Flow shows partial completion
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed unexpectedly');

    expect(result.data.status).toBe('partial');
    expect(result.data.completedSteps).toHaveLength(1);
    expect(result.data.errors).toHaveLength(1);
    expect(result.data.errors[0].stepId).toBe('critique');

    // Assert: Only Plan artifact persisted
    const artifacts = await artifactRepo.findBySessionId('session-partial-1');
    expect(artifacts.ok).toBe(true);
    if (!artifacts.ok) throw new Error('Failed to fetch artifacts');

    expect(artifacts.data).toHaveLength(1);
    expect(artifacts.data[0].artifactType).toBe('plan');
    expect(artifacts.data[0].artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');

    // Assert: Critique, Decision, Patch NOT created
    const planExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440001', 1);
    const critiqueExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440002', 1);
    const decisionExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440003', 1);
    const patchExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440004', 1);

    expect(planExists).toBe(true);
    expect(critiqueExists).toBe(false);
    expect(decisionExists).toBe(false);
    expect(patchExists).toBe(false);
  });

  it('PARTIAL-LOG-1: should log step failure with ErrorCode enum', async () => {
    // Arrange: Flow where step fails
    const flow = createCanonicalFlow(
      'flow-log-fail-1',
      'session-log-fail-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    let stepCount = 0;
    const mockRunner: FlowStepRunner = {
      runStep: async () => {
        stepCount++;
        if (stepCount === 1) {
          return {
            ok: true,
            data: { success: true, artifactId: 'artifact-plan' },
          };
        }
        // Second step fails
        return {
          ok: false,
          error: {
            errorCode: 'VALIDATION_ERROR' as const,
            message: 'Validation failed',
            details: {},
          },
        };
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    await executeFlow(flow, deps);

    // Assert: Step failure logged with ErrorCode enum
    const stepFailedEvents = logger.getEventsByType('step_failed');
    expect(stepFailedEvents).toHaveLength(1);
    expect(stepFailedEvents[0].stepId).toBe('critique');
    expect(stepFailedEvents[0].errorCode).toBe('VALIDATION_ERROR');
    expect(stepFailedEvents[0].sessionId).toBe('session-log-fail-1');
    expect(stepFailedEvents[0].flowId).toBe('flow-log-fail-1');

    // Assert: Flow failed event logged (since no partial completion counts as failed)
    const flowFailedEvents = logger.getEventsByType('flow_failed');
    expect(flowFailedEvents).toHaveLength(1);
    expect(flowFailedEvents[0].completedSteps).toBe(1);
    expect(flowFailedEvents[0].errorCode).toBe('INTERNAL_ERROR'); // Default when no specific code available
  });

  it('PARTIAL-SKIP-1: should skip downstream steps when dependency fails', async () => {
    // Arrange: Flow where step 2 fails
    const flow = createCanonicalFlow(
      'flow-skip-1',
      'session-skip-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const executedSteps: string[] = [];
    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        executedSteps.push(step.stepId);

        // Step 1 succeeds
        if (step.stepId === 'plan') {
          return {
            ok: true,
            data: { success: true, artifactId: 'artifact-plan' },
          };
        }

        // Step 2 fails
        if (step.stepId === 'critique') {
          return {
            ok: false,
            error: {
              errorCode: 'VALIDATION_ERROR' as const,
              message: 'Critique validation failed',
              details: {},
            },
          };
        }

        // Steps 3 and 4 should NOT be reached
        throw new Error(`Unexpected execution of step: ${step.stepId}`);
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    const result = await executeFlow(flow, deps);

    // Assert: Only steps 1 and 2 attempted (3 and 4 skipped)
    expect(executedSteps).toEqual(['plan', 'critique']);

    // Assert: Step start events only for plan and critique
    const stepStartEvents = logger.getEventsByType('step_started');
    expect(stepStartEvents).toHaveLength(2);
    expect(stepStartEvents.map(e => e.stepId)).toEqual(['plan', 'critique']);

    // Assert: No step_started events for decision or patch
    const decisionStarted = stepStartEvents.some(e => e.stepId === 'decision');
    const patchStarted = stepStartEvents.some(e => e.stepId === 'patch');
    expect(decisionStarted).toBe(false);
    expect(patchStarted).toBe(false);

    // Assert: Flow status is partial
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');
    expect(result.data.status).toBe('partial');
  });

  it('PARTIAL-FAIL-FIRST-1: should handle failure on first step', async () => {
    // Arrange: Flow where step 1 (Plan) fails immediately
    const flow = createCanonicalFlow(
      'flow-fail-first-1',
      'session-fail-first-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const executedSteps: string[] = [];
    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        executedSteps.push(step.stepId);

        // First step fails
        return {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR' as const,
            message: 'Provider unavailable',
            details: {},
          },
        };
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    const result = await executeFlow(flow, deps);

    // Assert: Flow status is failed (no partial completion)
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');
    expect(result.data.status).toBe('failed');
    expect(result.data.completedSteps).toHaveLength(0);
    expect(result.data.errors).toHaveLength(1);

    // Assert: Only first step attempted
    expect(executedSteps).toEqual(['plan']);

    // Assert: No artifacts created
    const artifacts = await artifactRepo.findBySessionId('session-fail-first-1');
    expect(artifacts.ok).toBe(true);
    if (!artifacts.ok) throw new Error('Failed to fetch artifacts');
    expect(artifacts.data).toHaveLength(0);
  });
});
