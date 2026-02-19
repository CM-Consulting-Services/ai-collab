import { describe, it, expect, beforeEach, vi } from 'vitest';
import { startOrchestration } from './orchestration-service.js';
import type { OrchestrationServiceDependencies } from './orchestration-service.js';
import type { SessionRepository } from '../repository/session-repository.js';
import type { FlowStateStore } from '../orchestration/flow-state-store.js';
import type { SessionFlowLock } from '../orchestration/session-flow-lock.js';
import type { OrchestrationRequestType } from '@ai-collab/protocol';
import type { FlowResult } from '../orchestration/flow-executor.js';
import type { ServiceResult } from './types.js';
import type { OrchestrationFlow } from '../orchestration/flow-types.js';

describe('orchestration-service', () => {
  let mockSessionRepository: SessionRepository;
  let mockFlowStateStore: FlowStateStore;
  let mockSessionFlowLock: SessionFlowLock;
  let mockExecuteFlow: (flow: OrchestrationFlow, deps: unknown) => Promise<ServiceResult<FlowResult>>;
  let mockStepRunner: unknown;
  let deps: OrchestrationServiceDependencies;

  const validRequest: OrchestrationRequestType = {
    sessionId: 'session-123',
    problemDescription: 'Fix authentication bug',
  };

  const mockSession = {
    sessionId: 'session-123',
    state: 'open' as const,
    createdAt: new Date().toISOString(),
  };

  const mockFlowResult: FlowResult = {
    flowId: 'flow-abc-123',
    status: 'completed' as const,
    completedSteps: [],
    errors: [],
  };

  beforeEach(() => {
    // Mock session repository
    mockSessionRepository = {
      findById: vi.fn().mockResolvedValue({ ok: true, data: mockSession }),
      create: vi.fn(),
      save: vi.fn(),
    };

    // Mock flow state store
    mockFlowStateStore = {
      create: vi.fn(),
      update: vi.fn(),
      get: vi.fn(),
      queryBySession: vi.fn(),
      queryByIdempotencyKey: vi.fn().mockReturnValue(null),
      setFlowWithIdempotencyKey: vi.fn(),
    } as unknown as FlowStateStore;

    // Mock session flow lock
    mockSessionFlowLock = {
      acquire: vi.fn().mockReturnValue({ acquired: true }),
      release: vi.fn(),
      check: vi.fn(),
    } as unknown as SessionFlowLock;

    // Mock executeFlow function
    mockExecuteFlow = vi.fn().mockResolvedValue({ ok: true, data: mockFlowResult });

    // Mock step runner
    mockStepRunner = {};

    deps = {
      sessionRepository: mockSessionRepository,
      flowStateStore: mockFlowStateStore,
      sessionFlowLock: mockSessionFlowLock,
      executeFlow: mockExecuteFlow,
      stepRunner: mockStepRunner,
    };
  });

  describe('ORCH-SVC-SESSION-1: Session validation', () => {
    it('returns NOT_FOUND when session does not exist', async () => {
      vi.spyOn(mockSessionRepository, 'findById').mockResolvedValue({
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Session not found' },
      });

      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('returns SESSION_CLOSED when session is closed', async () => {
      vi.spyOn(mockSessionRepository, 'findById').mockResolvedValue({
        ok: true,
        data: { ...mockSession, state: 'closed' as const, closedAt: new Date().toISOString() },
      });

      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('SESSION_CLOSED');
        expect(result.error.message).toContain('closed session');
        expect(result.error.details).toEqual({ sessionId: 'session-123' });
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('proceeds when session is open', async () => {
      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(true);
      expect(mockExecuteFlow).toHaveBeenCalled();
    });
  });

  describe('ORCH-SVC-IDEMP-1: Idempotency behavior', () => {
    it('returns stored result for completed flow with matching idempotency key', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'key-123',
      };

      const existingFlowResult: FlowResult = {
        flowId: 'existing-flow',
        status: 'completed' as const,
        completedSteps: [],
        errors: [],
      };

      vi.spyOn(mockFlowStateStore, 'queryByIdempotencyKey').mockReturnValue({
        flowId: 'existing-flow',
        sessionId: 'session-123',
        state: 'completed',
        createdAt: new Date(),
        updatedAt: new Date(),
        idempotencyKey: 'key-123',
        result: existingFlowResult,
      });

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.flowId).toBe('existing-flow');
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('returns stored result for cancelled flow with matching idempotency key', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'key-456',
      };

      const existingFlowResult: FlowResult = {
        flowId: 'cancelled-flow',
        status: 'cancelled' as const,
        completedSteps: [],
        errors: [],
      };

      vi.spyOn(mockFlowStateStore, 'queryByIdempotencyKey').mockReturnValue({
        flowId: 'cancelled-flow',
        sessionId: 'session-123',
        state: 'cancelled',
        createdAt: new Date(),
        updatedAt: new Date(),
        idempotencyKey: 'key-456',
        result: existingFlowResult,
      });

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.flowId).toBe('cancelled-flow');
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('returns CONFLICT for running flow with matching idempotency key', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'key-789',
      };

      vi.spyOn(mockFlowStateStore, 'queryByIdempotencyKey').mockReturnValue({
        flowId: 'running-flow',
        sessionId: 'session-123',
        state: 'running',
        createdAt: new Date(),
        updatedAt: new Date(),
        idempotencyKey: 'key-789',
      });

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('CONFLICT');
        expect(result.error.message).toContain('already running');
        expect(result.error.details).toEqual({
          activeFlowId: 'running-flow',
          idempotencyKey: 'key-789',
        });
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('proceeds with new flow when no matching idempotency key', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'new-key',
      };

      vi.spyOn(mockFlowStateStore, 'queryByIdempotencyKey').mockReturnValue(null);

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(true);
      expect(mockExecuteFlow).toHaveBeenCalled();
    });

    it('stores flow result with idempotency key after successful execution', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'store-key',
      };

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(true);
      expect(mockFlowStateStore.setFlowWithIdempotencyKey).toHaveBeenCalledWith(
        expect.any(String),
        'session-123',
        'store-key',
        expect.objectContaining({
          status: 'completed',
          result: expect.any(Object),
        })
      );
    });
  });

  describe('ORCH-SVC-IDEMP-SESSION-1: Idempotency key scoping', () => {
    it('queries idempotency key scoped to session', async () => {
      const requestWithKey = {
        ...validRequest,
        sessionId: 'session-456',
        idempotencyKey: 'key-scoped',
      };

      vi.spyOn(mockSessionRepository, 'findById').mockResolvedValue({
        ok: true,
        data: { ...mockSession, sessionId: 'session-456' },
      });

      await startOrchestration(requestWithKey, deps);

      expect(mockFlowStateStore.queryByIdempotencyKey).toHaveBeenCalledWith('key-scoped', 'session-456');
    });
  });

  describe('ORCH-SVC-LOCK-1: Flow lock enforcement', () => {
    it('returns CONFLICT when another flow is active', async () => {
      vi.spyOn(mockSessionFlowLock, 'acquire').mockReturnValue({
        acquired: false,
        activeFlowId: 'other-flow',
      });

      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('CONFLICT');
        expect(result.error.message).toContain('already active');
        expect(result.error.details).toEqual({
          sessionId: 'session-123',
          activeFlowId: 'other-flow',
        });
        expect(mockExecuteFlow).not.toHaveBeenCalled();
      }
    });

    it('acquires lock with generated flow ID', async () => {
      await startOrchestration(validRequest, deps);

      expect(mockSessionFlowLock.acquire).toHaveBeenCalledWith('session-123', expect.any(String));
    });

    it('releases lock after successful flow execution', async () => {
      await startOrchestration(validRequest, deps);

      expect(mockSessionFlowLock.release).toHaveBeenCalledWith('session-123', expect.any(String));
    });

    it('releases lock even if flow execution fails', async () => {
      vi.spyOn(mockExecuteFlow as any, 'mockResolvedValue').mockResolvedValue({
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Flow failed',
        },
      });

      await startOrchestration(validRequest, deps);

      expect(mockSessionFlowLock.release).toHaveBeenCalledWith('session-123', expect.any(String));
    });

    it('does not throw if lock release fails', async () => {
      vi.spyOn(mockSessionFlowLock, 'release').mockImplementation(() => {
        throw new Error('Lock release failed');
      });

      const result = await startOrchestration(validRequest, deps);

      // Should succeed despite lock release failure
      expect(result.ok).toBe(true);
    });
  });

  describe('ORCH-SVC-FLOW-EXEC-1: Flow execution integration', () => {
    it('calls executeFlow with canonical flow structure', async () => {
      await startOrchestration(validRequest, deps);

      expect(mockExecuteFlow).toHaveBeenCalledWith(
        expect.objectContaining({
          flowId: expect.any(String),
          sessionId: 'session-123',
          steps: expect.arrayContaining([
            expect.objectContaining({ stepId: 'plan', artifactType: 'plan' }),
            expect.objectContaining({ stepId: 'critique', artifactType: 'critique' }),
            expect.objectContaining({ stepId: 'decision', artifactType: 'decision' }),
            expect.objectContaining({ stepId: 'patch', artifactType: 'patch' }),
          ]),
        }),
        expect.objectContaining({
          stepRunner: mockStepRunner,
          lock: mockSessionFlowLock,
          stateStore: mockFlowStateStore,
        })
      );
    });

    it('uses custom provider assignments when provided', async () => {
      const requestWithProviders = {
        ...validRequest,
        providers: {
          plan: { vendor: 'custom', name: 'custom-model' },
        },
      };

      await startOrchestration(requestWithProviders, deps);

      expect(mockExecuteFlow).toHaveBeenCalledWith(
        expect.objectContaining({
          steps: expect.arrayContaining([
            expect.objectContaining({
              stepId: 'plan',
              provider: { vendor: 'custom', name: 'custom-model' },
            }),
          ]),
        }),
        expect.any(Object)
      );
    });

    it('returns flow result from executor', async () => {
      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(mockFlowResult);
      }
    });

    it('propagates executor errors', async () => {
      mockExecuteFlow = vi.fn().mockResolvedValue({
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: 'Invalid flow',
        },
      });
      deps.executeFlow = mockExecuteFlow;

      const result = await startOrchestration(validRequest, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
    });
  });

  describe('ORCH-SVC-STATE-PERSIST-ERR-1: State persistence error handling', () => {
    it('succeeds even if state persistence fails', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'persist-fail-key',
      };

      vi.spyOn(mockFlowStateStore, 'setFlowWithIdempotencyKey').mockImplementation(() => {
        throw new Error('State store failure');
      });

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(mockFlowResult);
      }
    });
  });

  describe('ORCH-SVC-INTERNAL-1: Internal error handling', () => {
    it('returns INTERNAL_ERROR when idempotency check throws', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'error-key',
      };

      vi.spyOn(mockFlowStateStore, 'queryByIdempotencyKey').mockImplementation(() => {
        throw new Error('Store error');
      });

      const result = await startOrchestration(requestWithKey, deps);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.message).toContain('Failed to check idempotency key');
      }
    });
  });

  describe('ORCH-SVC-POLICY-1: Flow policy handling', () => {
    it('accepts flow policy in request', async () => {
      const requestWithPolicy = {
        ...validRequest,
        flowPolicy: {
          allowConcurrentFlows: false,
          onDisconnect: 'continue' as const,
          maxFlowTokens: 50000,
        },
      };

      const result = await startOrchestration(requestWithPolicy, deps);

      expect(result.ok).toBe(true);
      // Policy handling deferred to flow executor
    });
  });

  describe('ORCH-SVC-PARTIAL-1: Partial flow results', () => {
    it('maps partial status to completed state for persistence', async () => {
      const requestWithKey = {
        ...validRequest,
        idempotencyKey: 'partial-key',
      };

      // Mock executeFlow to return a partial result with the flow ID
      mockExecuteFlow = vi.fn().mockImplementation(async (flow) => {
        const partialResult: FlowResult = {
          flowId: flow.flowId,
          status: 'partial',
          completedSteps: [],
          errors: [],
        };
        return {
          ok: true,
          data: partialResult,
        };
      });
      deps.executeFlow = mockExecuteFlow;

      await startOrchestration(requestWithKey, deps);

      // Verify that partial status is mapped to completed for state storage
      const calls = (mockFlowStateStore.setFlowWithIdempotencyKey as any).mock.calls;
      expect(calls.length).toBe(1);
      const [flowId, sessionId, idempotencyKey, updates] = calls[0];
      expect(sessionId).toBe('session-123');
      expect(idempotencyKey).toBe('partial-key');
      expect(updates.status).toBe('completed'); // partial mapped to completed
      expect(updates.result.status).toBe('partial'); // original result preserved
    });
  });
});
