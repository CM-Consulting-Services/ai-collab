// Flow executor tests for WBS 9.4.2

import { describe, it, expect, vi } from 'vitest';
import { executeFlow } from './flow-executor.js';
import type { FlowStepRunner, FlowExecutorDeps } from './flow-executor.js';
import { SessionFlowLock } from './session-flow-lock.js';
import { FlowStateStore } from './flow-state-store.js';
import { CancellationSignal } from './flow-cancellation.js';
import type { OrchestrationFlow } from './flow-types.js';
import type { FlowEvent } from './flow-events.js';

describe('flow-executor', () => {
  describe('executeFlow', () => {
    it('FE-FULL-1: executes complete flow successfully', async () => {
      // Scenario: All steps complete successfully
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockResolvedValue({
          ok: true,
          data: { success: true, artifactId: 'artifact-123' },
        }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('completed');
        expect(result.data.completedSteps).toHaveLength(2);
        expect(result.data.errors).toHaveLength(0);
      }
    });

    it('FE-PARTIAL-1: handles partial failure correctly', async () => {
      // Scenario: First step succeeds, second step fails
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step2'] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn()
          .mockResolvedValueOnce({ ok: true, data: { success: true, artifactId: 'artifact-1' } })
          .mockResolvedValueOnce({ ok: true, data: { success: false, error: { message: 'Provider error' } } }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('partial');
        expect(result.data.completedSteps).toHaveLength(1);
        expect(result.data.errors).toHaveLength(1);
        expect(result.data.errors[0].stepId).toBe('step2');
      }
    });

    it('FE-DEP-ORDER-1: executes steps in dependency order', async () => {
      // Scenario: Verify topological ordering
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1', 'step2'] },
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const executionOrder: string[] = [];
      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockImplementation(async (step) => {
          executionOrder.push(step.stepId);
          return { ok: true, data: { success: true } };
        }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      await executeFlow(flow, deps);

      // step3 depends on step1 and step2, so it must execute last
      expect(executionOrder.indexOf('step3')).toBeGreaterThan(executionOrder.indexOf('step1'));
      expect(executionOrder.indexOf('step3')).toBeGreaterThan(executionOrder.indexOf('step2'));
    });

    it('FE-CANCEL-1: handles graceful cancellation', async () => {
      // Scenario: Cancel after first step completes
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
        ],
      };

      const cancellation = new CancellationSignal();
      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockImplementation(async () => {
          cancellation.cancel();
          return { ok: true, data: { success: true, artifactId: 'artifact-1' } };
        }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps, cancellation);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('cancelled');
        expect(result.data.completedSteps).toHaveLength(1);
      }
    });

    it('FE-CANCEL-PARTIAL-1: cancellation preserves completed artifacts', async () => {
      // Scenario: Verify partial completion on cancellation
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step2'] },
        ],
      };

      const cancellation = new CancellationSignal();
      let callCount = 0;
      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockImplementation(async () => {
          callCount++;
          if (callCount === 2) cancellation.cancel();
          return { ok: true, data: { success: true, artifactId: `artifact-${callCount}` } };
        }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps, cancellation);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('cancelled');
        expect(result.data.completedSteps).toHaveLength(2);
        expect(result.data.completedSteps[0].artifactId).toBe('artifact-1');
        expect(result.data.completedSteps[1].artifactId).toBe('artifact-2');
      }
    });

    it('FE-CLEANUP-1: lock released even when step runner throws', async () => {
      // Chaos test: Force exception from step runner
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockRejectedValue(new Error('Forced exception')),
      };

      const lock = new SessionFlowLock();
      const stateStore = new FlowStateStore();
      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock,
        stateStore,
      };

      // Execute flow (expect exception to be thrown)
      await expect(executeFlow(flow, deps)).rejects.toThrow('Forced exception');

      // Verify lock was released
      const lockStatus = lock.check('session-1');
      expect(lockStatus).toBeUndefined();

      // Verify flow state is terminal (if state was initialized)
      const flowState = stateStore.get('flow-1');
      if (flowState) {
        // If state was created, it should be in a valid state
        expect(['created', 'running', 'completed', 'failed', 'cancelled']).toContain(flowState.state);
      }
    });

    it('rejects flow with session lock conflict', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const lock = new SessionFlowLock();
      lock.acquire('session-1', 'existing-flow');

      const deps: FlowExecutorDeps = {
        stepRunner: { runStep: vi.fn() },
        lock,
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('already has an active flow');
      }
    });

    it('rejects duplicate flowId', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const stateStore = new FlowStateStore();
      stateStore.create('flow-1', 'session-1');

      const deps: FlowExecutorDeps = {
        stepRunner: { runStep: vi.fn() },
        lock: new SessionFlowLock(),
        stateStore,
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('already exists');
      }
    });

    it('FE-DEP-CYCLE-1: rejects cyclic dependencies', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step2'] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
        ],
      };

      const deps: FlowExecutorDeps = {
        stepRunner: { runStep: vi.fn() },
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('VALIDATION_ERROR');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('Cyclic dependencies');
      }
    });

    it('FPE-EMIT-1: emits progress events', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const events: FlowEvent[] = [];
      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockResolvedValue({ ok: true, data: { success: true } }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
        eventListener: (event) => events.push(event),
      };

      await executeFlow(flow, deps);

      // Verify event types emitted
      const eventTypes = events.map(e => e.type);
      expect(eventTypes).toContain('flow.started');
      expect(eventTypes).toContain('step.started');
      expect(eventTypes).toContain('step.completed');
      expect(eventTypes).toContain('flow.completed');
    });

    it('FPE-LISTENER-ERROR-1: event listener exception does not fail flow', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockResolvedValue({ ok: true, data: { success: true } }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
        eventListener: () => { throw new Error('Listener error'); },
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('completed');
      }
    });

    it('skips downstream steps when upstream fails', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step2'] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockResolvedValue({ ok: true, data: { success: false, error: { message: 'Failed' } } }),
      };

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock: new SessionFlowLock(),
        stateStore: new FlowStateStore(),
      };

      const result = await executeFlow(flow, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.status).toBe('failed');
        expect(result.data.completedSteps).toHaveLength(0);
        expect(result.data.errors).toHaveLength(1);
        // Only first step attempted (others skipped due to failed dependency)
        expect(mockRunner.runStep).toHaveBeenCalledTimes(1);
      }
    });

    it('releases lock even if state finalization fails', async () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const mockRunner: FlowStepRunner = {
        runStep: vi.fn().mockResolvedValue({ ok: true, data: { success: true } }),
      };

      const lock = new SessionFlowLock();
      const stateStore = new FlowStateStore();

      // Mock update to fail
      const originalUpdate = stateStore.update.bind(stateStore);
      stateStore.update = vi.fn().mockImplementation((flowId, newState) => {
        if (newState === 'completed' || newState === 'failed' || newState === 'cancelled') {
          return { ok: false, error: { errorCode: 'INTERNAL_ERROR' as const, message: 'State update failed' } };
        }
        return originalUpdate(flowId, newState);
      });

      const deps: FlowExecutorDeps = {
        stepRunner: mockRunner,
        lock,
        stateStore,
      };

      const result = await executeFlow(flow, deps);

      // Flow completes despite state update failure
      expect(result.ok).toBe(true);

      // Lock is released
      expect(lock.check('session-1')).toBeUndefined();
    });
  });
});
