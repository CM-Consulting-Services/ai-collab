// apps/service/test/integration/orchestration-e2e.test.ts
// WBS 9.6.1: End-to-End Orchestration Flow Integration Test

import { describe, it, expect, beforeEach } from 'vitest';
import { executeFlow } from '../orchestration/flow-executor.js';
import type { FlowStepRunner, FlowExecutorDeps } from '../orchestration/flow-executor.js';
import { SessionFlowLock } from '../orchestration/session-flow-lock.js';
import { FlowStateStore } from '../orchestration/flow-state-store.js';
import { createCanonicalFlow } from '../orchestration/flow-types.js';
import { InMemoryOrchestrationLogger } from '../test-helpers/in-memory-orchestration-logger.js';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import { InMemorySessionRepository } from '../repository/in-memory-session-repository.js';
import type { Artifact } from '@ai-collab/protocol';
import planFixture from '../../test/fixtures/orchestration/plan-output.json';
import critiqueFixture from '../../test/fixtures/orchestration/critique-output.json';
import decisionFixture from '../../test/fixtures/orchestration/decision-output.json';
import patchFixture from '../../test/fixtures/orchestration/patch-output.json';

describe('WBS 9.6.1: Orchestration E2E Flow', () => {
  let logger: InMemoryOrchestrationLogger;
  let artifactRepo: InMemoryArtifactRepository;
  let sessionRepo: InMemorySessionRepository;
  let lock: SessionFlowLock;
  let stateStore: FlowStateStore;

  beforeEach(() => {
    // Reset deterministic infrastructure before each test
    logger = new InMemoryOrchestrationLogger();
    artifactRepo = new InMemoryArtifactRepository();
    sessionRepo = new InMemorySessionRepository();
    lock = new SessionFlowLock();
    stateStore = new FlowStateStore();
  });

  it('E2E-FLOW-1: should execute complete dual-model flow with 4 artifacts and logging', async () => {
    // Arrange: Create canonical flow (Plan → Critique → Decision → Patch)
    const flow = createCanonicalFlow(
      'flow-e2e-1',
      'session-e2e-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4', version: '20250101' },
      { vendor: 'anthropic', name: 'claude-opus-4', version: '20250101' },
    );

    // Mock step runner that returns fixtures in sequence
    const fixtures = [planFixture, critiqueFixture, decisionFixture, patchFixture];
    let callCount = 0;

    const mockRunner: FlowStepRunner = {
      runStep: async (step) => {
        const fixture = fixtures[callCount++];
        // Override sessionId to match test flow
        const artifact = { ...fixture, sessionId: 'session-e2e-1' } as Artifact;

        // Simulate artifact persistence
        await artifactRepo.create(artifact);

        return {
          ok: true,
          data: {
            success: true,
            artifactId: artifact.artifactId,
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

    // Assert: Flow completed successfully
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Flow failed');

    expect(result.data.status).toBe('completed');
    expect(result.data.completedSteps).toHaveLength(4);
    expect(result.data.errors).toHaveLength(0);

    // Assert: All 4 artifacts created with correct types
    const artifacts = await artifactRepo.findBySessionId('session-e2e-1');
    expect(artifacts.ok).toBe(true);
    if (!artifacts.ok) throw new Error('Failed to fetch artifacts');

    expect(artifacts.data).toHaveLength(4);
    expect(artifacts.data[0].artifactType).toBe('plan');
    expect(artifacts.data[1].artifactType).toBe('critique');
    expect(artifacts.data[2].artifactType).toBe('decision');
    expect(artifacts.data[3].artifactType).toBe('patch');

    // Assert: Artifact IDs match fixtures
    expect(artifacts.data[0].artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
    expect(artifacts.data[1].artifactId).toBe('550e8400-e29b-41d4-a716-446655440002');
    expect(artifacts.data[2].artifactId).toBe('550e8400-e29b-41d4-a716-446655440003');
    expect(artifacts.data[3].artifactId).toBe('550e8400-e29b-41d4-a716-446655440004');

    // Assert: Causal chain valid (Critique references Plan, Decision considers both)
    const critique = artifacts.data[1] as Extract<Artifact, { artifactType: 'critique' }>;
    const decision = artifacts.data[2] as Extract<Artifact, { artifactType: 'decision' }>;

    expect(critique.target.artifactId).toBe(artifacts.data[0].artifactId);
    expect(decision.considered.length).toBeGreaterThanOrEqual(2);
    // Decision considers both Plan and Critique
    const consideredIds = decision.considered.map(ref => ref.artifactId);
    expect(consideredIds).toContain(artifacts.data[0].artifactId);
    expect(consideredIds).toContain(artifacts.data[1].artifactId);
  });

  it('E2E-LOG-1: should log all orchestration events without model content', async () => {
    // Arrange: Create flow
    const flow = createCanonicalFlow(
      'flow-log-1',
      'session-log-1',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const mockRunner: FlowStepRunner = {
      runStep: async () => ({
        ok: true,
        data: { success: true, artifactId: 'artifact-test' },
      }),
    };

    const deps: FlowExecutorDeps = {
      stepRunner: mockRunner,
      lock,
      stateStore,
      logger,
    };

    // Act: Execute flow
    await executeFlow(flow, deps);

    // Assert: Flow start event logged
    const startEvents = logger.getEventsByType('flow_started');
    expect(startEvents).toHaveLength(1);
    expect(startEvents[0].sessionId).toBe('session-log-1');
    expect(startEvents[0].flowId).toBe('flow-log-1');
    expect(startEvents[0].timestamp).toBeDefined();

    // Assert: Step start events logged (4 steps)
    const stepStartEvents = logger.getEventsByType('step_started');
    expect(stepStartEvents).toHaveLength(4);
    expect(stepStartEvents[0].stepType).toBe('plan');
    expect(stepStartEvents[1].stepType).toBe('critique');
    expect(stepStartEvents[2].stepType).toBe('decision');
    expect(stepStartEvents[3].stepType).toBe('patch');

    // Assert: Step completed events logged
    const stepCompletedEvents = logger.getEventsByType('step_completed');
    expect(stepCompletedEvents).toHaveLength(4);

    // Assert: Flow completed event logged
    const flowCompletedEvents = logger.getEventsByType('flow_completed');
    expect(flowCompletedEvents).toHaveLength(1);
    expect(flowCompletedEvents[0].artifactCount).toBe(4);
    expect(flowCompletedEvents[0].durationMs).toBeGreaterThanOrEqual(0); // Can be 0 for fast tests

    // Assert: No model content in logs (CRITICAL - content redaction test)
    const logJson = JSON.stringify(logger.events);
    expect(logJson).not.toContain('prompt');
    expect(logJson).not.toContain('response');
    expect(logJson).not.toContain('hypotheses');
    expect(logJson).not.toContain('findings');
    expect(logJson).not.toContain('problemSummary');
    expect(logJson).not.toContain('rationale');

    // Assert: Only metadata present (IDs, types, counts, timings)
    expect(logger.events.every(e => 'sessionId' in e)).toBe(true);
    expect(logger.events.every(e => 'flowId' in e)).toBe(true);
    expect(logger.events.every(e => 'timestamp' in e)).toBe(true);
  });

  it('E2E-LOCK-1: should prevent concurrent flows on same session', async () => {
    // Arrange: Create two flows for same session
    const flow1 = createCanonicalFlow(
      'flow-concurrent-1',
      'session-concurrent',
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const flow2 = createCanonicalFlow(
      'flow-concurrent-2',
      'session-concurrent', // Same session!
      { vendor: 'anthropic', name: 'claude-sonnet-4' },
      { vendor: 'anthropic', name: 'claude-opus-4' },
    );

    const mockRunner: FlowStepRunner = {
      runStep: async () => {
        // Simulate slow step to keep lock held
        await new Promise(resolve => setTimeout(resolve, 50));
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

    // Act: Start first flow, then immediately try second flow
    const flow1Promise = executeFlow(flow1, deps);
    // Small delay to ensure flow1 acquires lock first
    await new Promise(resolve => setTimeout(resolve, 10));
    const result2 = await executeFlow(flow2, deps);

    // Assert: Second flow rejected with CONFLICT
    expect(result2.ok).toBe(false);
    if (result2.ok) throw new Error('Expected flow2 to fail');
    expect(result2.error.errorCode).toBe('CONFLICT');
    expect(result2.error.message).toContain('already has an active flow');

    // Wait for first flow to complete
    const result1 = await flow1Promise;
    expect(result1.ok).toBe(true);
  });
});
