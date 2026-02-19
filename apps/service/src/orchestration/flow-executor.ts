// Flow executor for WBS 9.4.2

import type { ServiceResult } from '../service/types.js';
import type { OrchestrationFlow, OrchestrationStep } from './flow-types.js';
import type { FlowEventListener } from './flow-events.js';
import type { CancellationSignal } from './flow-cancellation.js';
import type { OrchestrationLogger } from './logging.js';
import { validateFlow } from './flow-validation.js';
import { createFlowEvent } from './flow-events.js';
import { SessionFlowLock } from './session-flow-lock.js';
import { FlowStateStore } from './flow-state-store.js';
import {
  createFlowStartEvent,
  createStepStartEvent,
  createStepCompletedEvent,
  createStepFailedEvent,
  createFlowCompletedEvent,
  createFlowFailedEvent,
  createFlowCancelledEvent,
} from './logging.js';

/**
 * Result of a single step execution.
 * Owned by 9.4 to protect from 9.3 contract churn (UF-4 resolution).
 */
export interface FlowStepOutcome {
  readonly success: boolean;
  readonly artifactId?: string;
  readonly error?: { message: string };
}

/**
 * FlowStepRunner adapter interface.
 * Owned by 9.4, maps from 9.3 step executor output to FlowStepOutcome.
 * Protects 9.4 from 9.3 implementation changes.
 */
export interface FlowStepRunner {
  runStep(step: OrchestrationStep, context: unknown): Promise<ServiceResult<FlowStepOutcome>>;
}

/**
 * Flow execution result.
 */
export interface FlowResult {
  readonly flowId: string;
  readonly status: 'completed' | 'partial' | 'failed' | 'cancelled';
  readonly completedSteps: readonly FlowStepOutcome[];
  readonly errors: readonly { stepId: string; message: string }[];
}

/**
 * Dependencies for flow executor.
 */
export interface FlowExecutorDeps {
  readonly stepRunner: FlowStepRunner;
  readonly lock: SessionFlowLock;
  readonly stateStore: FlowStateStore;
  readonly eventListener?: FlowEventListener;
  readonly logger?: OrchestrationLogger;
}

/**
 * Resolves step execution order using topological sort.
 * Returns error if cyclic dependencies detected.
 * Assumes validation.validateFlow() has already passed (validates structure).
 * This function only checks for cycles in the dependency graph.
 */
function topologicalSort(steps: readonly OrchestrationStep[]): ServiceResult<readonly OrchestrationStep[]> {
  const stepMap = new Map(steps.map((s) => [s.stepId, s]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const sorted: OrchestrationStep[] = [];

  function visit(stepId: string): boolean {
    if (visited.has(stepId)) return true;
    if (visiting.has(stepId)) return false; // Cycle detected

    visiting.add(stepId);
    const step = stepMap.get(stepId);
    if (!step) return false; // Should not happen after validation

    for (const depId of step.dependsOn) {
      if (!visit(depId)) return false;
    }

    visiting.delete(stepId);
    visited.add(stepId);
    sorted.push(step);
    return true;
  }

  for (const step of steps) {
    if (!visit(step.stepId)) {
      return {
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: 'Cyclic dependencies detected in flow',
          details: { flowId: steps[0]?.stepId ?? 'unknown' },
        },
      };
    }
  }

  return { ok: true, data: sorted };
}

/**
 * Executes an orchestration flow.
 * Guarantees cleanup (lock release, state finalization) via try/finally (UF-1 resolution).
 *
 * Pipeline:
 * 0. Validate flow (duplicates, unknown deps, self-deps)
 * 1. Resolve dependencies (topological sort, detect cycles)
 * 2. Acquire session flow lock (CONFLICT if locked)
 * 3. Initialize flow state (CONFLICT if flowId exists)
 * 4. Emit flow.started event
 * 5. Transition state to 'running'
 * 6. TRY: Execute steps in dependency order, check cancellation
 * 7. FINALLY: Finalize state, release lock (always executes)
 *
 * @param flow - Flow to execute
 * @param deps - Dependencies (step runner, lock, state store, event listener)
 * @param cancellation - Optional cancellation signal
 * @returns Flow result with completed steps and errors
 */
export async function executeFlow(
  flow: OrchestrationFlow,
  deps: FlowExecutorDeps,
  cancellation?: CancellationSignal,
): Promise<ServiceResult<FlowResult>> {
  const { stepRunner, lock, stateStore, eventListener, logger } = deps;
  const startTime = Date.now();

  const emit = (type: Parameters<typeof createFlowEvent>[0], options?: Parameters<typeof createFlowEvent>[2]) => {
    if (eventListener) {
      try {
        eventListener(createFlowEvent(type, flow.flowId, options));
      } catch {
        // Event emission failure does not fail the flow
      }
    }
  };

  // Step 0: Flow validation (UF-3 resolution)
  const validationResult = validateFlow(flow);
  if (!validationResult.ok) {
    return validationResult as ServiceResult<FlowResult>;
  }

  // Step 1: Dependency resolution
  const sortResult = topologicalSort(flow.steps);
  if (!sortResult.ok) {
    return sortResult as ServiceResult<FlowResult>;
  }
  const orderedSteps = sortResult.data;

  // Step 2: Lock acquisition
  const lockResult = lock.acquire(flow.sessionId, flow.flowId);
  if (!lockResult.acquired) {
    return {
      ok: false,
      error: {
        errorCode: 'CONFLICT',
        message: `Session ${flow.sessionId} already has an active flow`,
        details: { activeFlowId: lockResult.activeFlowId },
      },
    };
  }

  // Step 3: State initialization (UF-2 resolution: returns CONFLICT if flowId exists)
  const stateResult = stateStore.create(flow.flowId, flow.sessionId);
  if (!stateResult.ok) {
    lock.release(flow.sessionId, flow.flowId);
    return stateResult as ServiceResult<FlowResult>;
  }

  // Step 4: Flow start event
  emit('flow.started');

  // WBS 9.6.3: Log flow start
  if (logger) {
    logger.logEvent(createFlowStartEvent(flow.sessionId, flow.flowId, new Date().toISOString()));
  }

  // Step 5: Transition to running (UF-2: state machine enforced)
  const runningResult = stateStore.update(flow.flowId, 'running');
  if (!runningResult.ok) {
    // Log warning, proceed (state update failure doesn't fail flow execution)
    console.warn(`Failed to transition flow ${flow.flowId} to running:`, (runningResult as Extract<typeof runningResult, { ok: false }>).error.message);
  }

  // Step 6: TRY block — execution loop (UF-1 resolution)
  const completedSteps: FlowStepOutcome[] = [];
  const errors: { stepId: string; message: string }[] = [];
  const completedStepIds = new Set<string>();
  let finalStatus: FlowResult['status'] = 'completed';

  try {
    for (const step of orderedSteps) {
      // Step 8: Cancellation check
      if (cancellation?.isCancelled()) {
        finalStatus = 'cancelled';
        emit('flow.cancelled');

        // WBS 9.6.3: Log flow cancellation
        if (logger) {
          logger.logEvent(createFlowCancelledEvent(flow.sessionId, flow.flowId, completedSteps.length, new Date().toISOString()));
        }
        break;
      }

      // Check dependencies
      const depsReady = step.dependsOn.every((depId) => completedStepIds.has(depId));
      if (!depsReady) {
        // Upstream step failed; skip this step
        continue;
      }

      emit('step.started', { stepId: step.stepId, artifactType: step.artifactType });

      // WBS 9.6.3: Log step start
      if (logger) {
        logger.logEvent(createStepStartEvent(flow.sessionId, flow.flowId, step.stepId, step.artifactType, new Date().toISOString()));
      }

      // Execute step (UF-4: use FlowStepRunner adapter owned by 9.4)
      const stepResult = await stepRunner.runStep(step, {});

      if (stepResult.ok) {
        if (stepResult.data.success) {
          completedSteps.push(stepResult.data);
          completedStepIds.add(step.stepId);
          emit('step.completed', { stepId: step.stepId, artifactType: step.artifactType });

          // WBS 9.6.3: Log step completion
          if (logger && stepResult.data.artifactId) {
            logger.logEvent(createStepCompletedEvent(flow.sessionId, flow.flowId, step.stepId, stepResult.data.artifactId, step.artifactType, new Date().toISOString()));
          }
        } else {
          const errorMsg = stepResult.data.error?.message ?? 'Unknown error';
          errors.push({ stepId: step.stepId, message: errorMsg });
          emit('step.failed', { stepId: step.stepId, artifactType: step.artifactType, details: { error: errorMsg } });

          // WBS 9.6.3: Log step failure (use INTERNAL_ERROR as default since we don't have errorCode in FlowStepOutcome)
          if (logger) {
            logger.logEvent(createStepFailedEvent(flow.sessionId, flow.flowId, step.stepId, 'INTERNAL_ERROR', new Date().toISOString()));
          }
          // Downstream steps will be skipped due to dependency check
        }
      } else {
        const errorMsg = (stepResult as Extract<typeof stepResult, { ok: false }>).error.message;
        const errorCode = (stepResult as Extract<typeof stepResult, { ok: false }>).error.errorCode;
        errors.push({ stepId: step.stepId, message: errorMsg });
        emit('step.failed', { stepId: step.stepId, artifactType: step.artifactType, details: { error: errorMsg } });

        // WBS 9.6.3: Log step failure with errorCode
        if (logger) {
          logger.logEvent(createStepFailedEvent(flow.sessionId, flow.flowId, step.stepId, errorCode, new Date().toISOString()));
        }
        // Downstream steps will be skipped due to dependency check
      }
    }

    // Determine final status if not cancelled
    if (finalStatus !== 'cancelled') {
      finalStatus = errors.length === 0 ? 'completed' : completedSteps.length > 0 ? 'partial' : 'failed';
    }

    // Step 7: Flow completion event
    if (finalStatus === 'completed') {
      emit('flow.completed');

      // WBS 9.6.3: Log flow completion
      if (logger) {
        const duration = Date.now() - startTime;
        logger.logEvent(createFlowCompletedEvent(flow.sessionId, flow.flowId, completedSteps.length, duration, new Date().toISOString()));
      }
    } else if (finalStatus !== 'cancelled') {
      emit('flow.failed');

      // WBS 9.6.3: Log flow failure (use first error's code or INTERNAL_ERROR)
      if (logger) {
        const duration = Date.now() - startTime;
        // Try to extract errorCode from first error if available, otherwise use INTERNAL_ERROR
        const errorCode: typeof deps.logger extends { logEvent: (e: { errorCode: infer E }) => void } ? E : 'INTERNAL_ERROR' = 'INTERNAL_ERROR';
        logger.logEvent(createFlowFailedEvent(flow.sessionId, flow.flowId, errorCode, completedSteps.length, duration, new Date().toISOString()));
      }
    }
  } finally {
    // Step 10: FINALLY block — always executes (UF-1 resolution)

    // Step 11: State finalization
    if (finalStatus === 'completed' || finalStatus === 'failed') {
      const finalState = finalStatus === 'completed' ? 'completed' : 'failed';
      const finalStateResult = stateStore.update(flow.flowId, finalState);
      if (!finalStateResult.ok) {
        console.warn(`Failed to finalize flow ${flow.flowId} state:`, (finalStateResult as Extract<typeof finalStateResult, { ok: false }>).error.message);
      }
    } else if (finalStatus === 'cancelled') {
      const cancelledResult = stateStore.update(flow.flowId, 'cancelled');
      if (!cancelledResult.ok) {
        console.warn(`Failed to set flow ${flow.flowId} to cancelled:`, (cancelledResult as Extract<typeof cancelledResult, { ok: false }>).error.message);
      }
    }

    // Step 12: Lock release (always, even if state update failed)
    lock.release(flow.sessionId, flow.flowId);
  }

  return {
    ok: true,
    data: {
      flowId: flow.flowId,
      status: finalStatus,
      completedSteps,
      errors,
    },
  };
}
