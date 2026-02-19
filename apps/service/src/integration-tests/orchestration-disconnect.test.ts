// apps/service/test/integration/orchestration-disconnect.test.ts
// WBS 9.6.5: Disconnect Policy Integration Test

import { describe, it, expect, beforeEach } from 'vitest';
import { executeFlow } from '../orchestration/flow-executor.js';
import type { FlowStepRunner, FlowExecutorDeps } from '../orchestration/flow-executor.js';
import { SessionFlowLock } from '../orchestration/session-flow-lock.js';
import { FlowStateStore } from '../orchestration/flow-state-store.js';
import { CancellationSignal } from '../orchestration/flow-cancellation.js';
import { createCanonicalFlow } from '../orchestration/flow-types.js';
import { InMemoryOrchestrationLogger } from '../test-helpers/in-memory-orchestration-logger.js';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import type { Artifact } from '@ai-collab/protocol';
import planFixture from '../../test/fixtures/orchestration/plan-output.json';

describe('WBS 9.6.5: Orchestration Disconnect Policy', () => {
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

  it('DISCONNECT-1: should cancel after current step completes, not start step 2', async () => {
    // Arrange: Flow with cancellation after step 1
    const flow = createCanonicalFlow(
      'flow-disconnect-1',
      'session-disconnect-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const cancellation = new CancellationSignal();
    let stepCount = 0;

    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        stepCount++;

        // Step 1 completes successfully, then cancel
        if (stepCount === 1) {
          const artifact = planFixture as Artifact;
          await artifactRepo.create(artifact);

          // Trigger cancellation after step 1 completes
          cancellation.cancel();

          return {
            ok: true,
            data: {
              success: true,
              artifactId: artifact.artifactId,
            },
          };
        }

        // Step 2 should NOT be reached (precise observation point)
        throw new Error('Step 2 execution should not have started');
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow with cancellation signal
    const result = await executeFlow(flow, deps, cancellation);

    // Assert: Flow cancelled
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');
    expect(result.data.status).toBe('cancelled');

    // Assert: Only step 1 completed
    expect(result.data.completedSteps).toHaveLength(1);
    expect(result.data.completedSteps[0].artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');

    // Assert: Step 1 artifact persisted (check repository)
    const planExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440001', 1);
    expect(planExists).toBe(true);

    // Assert: Step 2 NOT started (CRITICAL - precise observation point)
    const step2StartEvents = logger.events.filter(
      e => e.event === 'step_started' && 'stepType' in e && e.stepType === 'critique'
    );
    expect(step2StartEvents).toHaveLength(0);

    // Assert: No step 2 artifact in repository
    const critiqueExists = await artifactRepo.exists('550e8400-e29b-41d4-a716-446655440002', 1);
    expect(critiqueExists).toBe(false);

    // Assert: Cancellation logged
    const cancelEvents = logger.getEventsByType('flow_cancelled');
    expect(cancelEvents).toHaveLength(1);
    expect(cancelEvents[0].sessionId).toBe('session-disconnect-1');
    expect(cancelEvents[0].flowId).toBe('flow-disconnect-1');
    expect(cancelEvents[0].completedSteps).toBe(1);
  });

  it('DISCONNECT-TIMING-1: should check cancellation between steps only', async () => {
    // Arrange: Flow with cancellation triggered during step execution
    const flow = createCanonicalFlow(
      'flow-timing-1',
      'session-timing-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const cancellation = new CancellationSignal();
    const executedSteps: string[] = [];

    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        executedSteps.push(step.stepId);

        // Cancel DURING step 1 execution (but step 1 still completes)
        if (step.stepId === 'plan') {
          cancellation.cancel();
          // Step continues to completion despite cancellation
          return {
            ok: true,
            data: { success: true, artifactId: 'artifact-plan' },
          };
        }

        // Step 2 should not be reached (cancellation checked BEFORE step 2)
        throw new Error('Step 2 should not execute');
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    const result = await executeFlow(flow, deps, cancellation);

    // Assert: Flow cancelled after completing step 1
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');
    expect(result.data.status).toBe('cancelled');
    expect(result.data.completedSteps).toHaveLength(1);

    // Assert: Only plan step executed
    expect(executedSteps).toEqual(['plan']);

    // Assert: Step 1 completed event logged
    const stepCompletedEvents = logger.getEventsByType('step_completed');
    expect(stepCompletedEvents).toHaveLength(1);
    expect(stepCompletedEvents[0].stepId).toBe('plan');

    // Assert: No step 2 start event
    const stepStartEvents = logger.getEventsByType('step_started');
    const step2Started = stepStartEvents.some(e => e.stepId === 'critique');
    expect(step2Started).toBe(false);
  });

  it('DISCONNECT-LOCK-1: should release lock on cancellation', async () => {
    // Arrange: Flow with cancellation
    const flow = createCanonicalFlow(
      'flow-lock-1',
      'session-lock-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const cancellation = new CancellationSignal();

    const mockRunner: FlowStepRunner = {
      runStep: async () => {
        cancellation.cancel();
        return {
          ok: true,
          data: { success: true, artifactId: 'artifact-test' },
        };
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow (gets cancelled)
    const result1 = await executeFlow(flow, deps, cancellation);
    expect(result1.ok).toBe(true);
    if (!result1.ok) throw new Error('Flow failed');
    expect(result1.data.status).toBe('cancelled');

    // Assert: Lock released - second flow can acquire it
    const flow2 = createCanonicalFlow(
      'flow-lock-2',
      'session-lock-1', // Same session
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const mockRunner2: FlowStepRunner = {
      runStep: async () => ({
        ok: true,
        data: { success: true, artifactId: 'artifact-test-2' },
      }),
    };

    const deps2: FlowExecutorDeps = {
      stepRunner: mockRunner2,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute second flow on same session
    const result2 = await executeFlow(flow2, deps2);

    // Assert: Second flow succeeds (lock was properly released)
    expect(result2.ok).toBe(true);
    if (!result2.ok) throw new Error('Second flow failed');
    expect(result2.data.status).toBe('completed');
  });

  it('DISCONNECT-STATE-1: should finalize state to cancelled', async () => {
    // Arrange: Flow with cancellation
    const flow = createCanonicalFlow(
      'flow-state-1',
      'session-state-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const cancellation = new CancellationSignal();

    const mockRunner: FlowStepRunner = {
      runStep: async () => {
        cancellation.cancel();
        return {
          ok: true,
          data: { success: true, artifactId: 'artifact-test' },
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
    await executeFlow(flow, deps, cancellation);

    // Assert: Flow state is 'cancelled'
    const state = stateStore.get('flow-state-1');
    expect(state).toBeDefined();
    if (!state) throw new Error('Failed to get state');
    expect(state.state).toBe('cancelled');
  });

  it('DISCONNECT-IMMEDIATE-1: should handle cancellation before first step', async () => {
    // Arrange: Flow with immediate cancellation
    const flow = createCanonicalFlow(
      'flow-immediate-1',
      'session-immediate-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const cancellation = new CancellationSignal();
    // Cancel immediately before any steps execute
    cancellation.cancel();

    const mockRunner: FlowStepRunner = {
      runStep: async () => {
        throw new Error('No steps should execute');
      },
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    const result = await executeFlow(flow, deps, cancellation);

    // Assert: Flow cancelled with zero steps
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');
    expect(result.data.status).toBe('cancelled');
    expect(result.data.completedSteps).toHaveLength(0);

    // Assert: No step execution events
    const stepStartEvents = logger.getEventsByType('step_started');
    expect(stepStartEvents).toHaveLength(0);

    // Assert: Flow start and cancel events logged
    const startEvents = logger.getEventsByType('flow_started');
    expect(startEvents).toHaveLength(1);

    const cancelEvents = logger.getEventsByType('flow_cancelled');
    expect(cancelEvents).toHaveLength(1);
    expect(cancelEvents[0].completedSteps).toBe(0);
  });
});
