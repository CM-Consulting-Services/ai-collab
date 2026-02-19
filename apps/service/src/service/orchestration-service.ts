import type { OrchestrationRequestType } from '@ai-collab/protocol';
import type { FlowResult } from '../orchestration/flow-executor.js';
import type { ServiceResult } from './types.js';

/**
 * Runtime type guard for FlowResult.
 * Checks for the presence of completedSteps, which distinguishes FlowResult
 * from OrchestrationResponseType in the FlowStateRecord.result union.
 * Used in the idempotency fast-path to enforce fail-closed behavior.
 */
function isFlowResult(r: unknown): r is FlowResult {
  return typeof r === 'object' && r !== null && Array.isArray((r as FlowResult).completedSteps);
}
import type { SessionRepository } from '../repository/session-repository.js';
import type { FlowStateStore } from '../orchestration/flow-state-store.js';
import type { SessionFlowLock } from '../orchestration/session-flow-lock.js';
import type { OrchestrationFlow } from '../orchestration/flow-types.js';
import { mapRepositoryError } from './shared.js';
import { createCanonicalFlow } from '../orchestration/flow-types.js';
import { randomUUID } from 'node:crypto';

/**
 * Flow executor function type.
 * Matches the signature of executeFlow from flow-executor.ts.
 */
export type FlowExecutorFunction = (
  flow: OrchestrationFlow,
  deps: {
    stepRunner: unknown;
    lock: SessionFlowLock;
    stateStore: FlowStateStore;
    eventListener?: unknown;
    logger?: unknown;
  },
  cancellation?: unknown
) => Promise<ServiceResult<FlowResult>>;

/**
 * Orchestration service dependencies
 */
export interface OrchestrationServiceDependencies {
  sessionRepository: SessionRepository;
  flowStateStore: FlowStateStore;
  sessionFlowLock: SessionFlowLock;
  executeFlow: FlowExecutorFunction;
  stepRunner: unknown;
}

/**
 * Start orchestration flow
 *
 * Integrates flow execution with session validation, flow locking, and idempotency.
 *
 * Pipeline:
 * 1. Request validation (schema validated by caller)
 * 2. Session lookup
 * 3. Session state check
 * 4. Idempotency check
 * 5. Session lock acquisition
 * 6. Flow creation
 * 7. Flow execution
 * 8. Flow state persistence
 * 9. Lock release
 *
 * @param request - Validated orchestration request
 * @param deps - Service dependencies
 * @returns Flow result or error
 */
export async function startOrchestration(
  request: OrchestrationRequestType,
  deps: OrchestrationServiceDependencies
): Promise<ServiceResult<FlowResult>> {
  const { sessionRepository, flowStateStore, sessionFlowLock, executeFlow, stepRunner } = deps;

  // Step 2: Session lookup
  const sessionResult = await sessionRepository.findById(request.sessionId);
  if (!sessionResult.ok) {
    return { ok: false, error: mapRepositoryError(sessionResult.error) };
  }

  // Step 3: Session state check
  if (sessionResult.data.state === 'closed') {
    return {
      ok: false,
      error: {
        errorCode: 'SESSION_CLOSED',
        message: 'Cannot start orchestration on closed session',
        details: { sessionId: request.sessionId },
      },
    };
  }

  // Step 4: Idempotency check
  if (request.idempotencyKey) {
    try {
      const existingFlow = flowStateStore.queryByIdempotencyKey(
        request.idempotencyKey,
        request.sessionId
      );

      if (existingFlow) {
        // Flow with this idempotency key already exists
        if (existingFlow.state === 'completed' || existingFlow.state === 'cancelled') {
          // Return stored result (idempotent behavior)
          if (existingFlow.result) {
            if (isFlowResult(existingFlow.result)) {
              return {
                ok: true,
                data: existingFlow.result,
              };
            }

            return {
              ok: false,
              error: {
                errorCode: 'INTERNAL_ERROR',
                message: 'Stored idempotent result has unexpected shape',
                details: { flowId: existingFlow.flowId },
              },
            };
          }
          // Result not stored - fall through to execute new flow
        }

        if (existingFlow.state === 'running') {
          // Flow still running - caller should wait or attach to stream
          // For now, return conflict (attach behavior deferred to WBS 10.2.x/10.3.x)
          return {
            ok: false,
            error: {
              errorCode: 'CONFLICT',
              message: 'Orchestration with this idempotency key is already running',
              details: {
                activeFlowId: existingFlow.flowId,
                idempotencyKey: request.idempotencyKey,
              },
            },
          };
        }
      }
    } catch (err) {
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Failed to check idempotency key',
          details: { error: String(err) },
        },
      };
    }
  }

  // Generate flow ID
  const flowId = randomUUID();

  // Step 5: Session lock acquisition
  const lockResult = sessionFlowLock.acquire(request.sessionId, flowId);
  if (!lockResult.acquired) {
    return {
      ok: false,
      error: {
        errorCode: 'CONFLICT',
        message: 'Another orchestration flow is already active for this session',
        details: {
          sessionId: request.sessionId,
          activeFlowId: lockResult.activeFlowId,
        },
      },
    };
  }

  let flowResult: FlowResult;

  try {
    // Step 6: Flow creation
    // Build default provider assignments (dual-model flow)
    const providerA = request.providers?.plan ?? {
      vendor: 'anthropic',
      name: 'claude-3-5-sonnet-20241022',
    };
    const providerB = request.providers?.critique ?? {
      vendor: 'openai',
      name: 'gpt-4-turbo-preview',
    };

    const flow = createCanonicalFlow(flowId, request.sessionId, providerA, providerB);

    // Step 7: Flow execution
    const executeResult = await executeFlow(
      flow,
      {
        stepRunner,
        lock: sessionFlowLock,
        stateStore: flowStateStore,
      }
    );

    if (!executeResult.ok) {
      return executeResult;
    }

    flowResult = executeResult.data;

    // Step 8: Flow state persistence (with idempotency key if provided)
    // WBS 13.4.x: Store original request to support re-orchestration
    if (request.idempotencyKey) {
      try {
        // Map FlowResult status to FlowState
        const flowState: 'completed' | 'failed' | 'cancelled' =
          flowResult.status === 'partial' ? 'completed' : flowResult.status;

        flowStateStore.setFlowWithIdempotencyKey(
          flowResult.flowId,
          request.sessionId,
          request.idempotencyKey,
          {
            status: flowState,
            result: flowResult,
            request, // WBS 13.4.x: Store original request
          }
        );
      } catch (err) {
        // Log but do not fail - flow completed successfully
        console.warn('Failed to persist flow state with idempotency key', err);
      }
    }

    return {
      ok: true,
      data: flowResult,
    };
  } finally {
    // Step 9: Lock release (always executes if lock was acquired)
    try {
      sessionFlowLock.release(request.sessionId, flowId);
    } catch (err) {
      // Log but do not fail - flow reached terminal state
      console.warn('Failed to release session flow lock', err);
    }
  }
}
