// apps/service/src/orchestration/logging.ts
// WBS 9.6.3: Orchestration logging with dependency inversion (Law 3)

import type { ErrorCodeType } from '@ai-collab/protocol';

/**
 * Orchestration event logging with content redaction.
 * Logs orchestration lifecycle events (flow start/end, step transitions)
 * without logging model prompts, responses, or workspace content.
 *
 * Implements NFR-2 (Observability), TR-9.1 (Logging), SR-7.1 (Security events).
 *
 * Law 3 Compliance: OrchestrationLogger is an interface (dependency inversion).
 * Orchestration depends on this interface, not concrete logging implementations.
 */

/**
 * Flow started event.
 * Logged when flow execution begins (after lock acquisition).
 */
export interface FlowStartEvent {
  readonly event: 'flow_started';
  readonly sessionId: string;
  readonly flowId: string;
  readonly timestamp: string;
}

/**
 * Step started event.
 * Logged when a step begins execution.
 */
export interface StepStartEvent {
  readonly event: 'step_started';
  readonly sessionId: string;
  readonly flowId: string;
  readonly stepId: string;
  readonly stepType: 'plan' | 'critique' | 'decision' | 'patch';
  readonly timestamp: string;
}

/**
 * Step completed event.
 * Logged when a step successfully completes and artifact is persisted.
 */
export interface StepCompletedEvent {
  readonly event: 'step_completed';
  readonly sessionId: string;
  readonly flowId: string;
  readonly stepId: string;
  readonly artifactId: string;
  readonly artifactType: 'plan' | 'critique' | 'decision' | 'patch';
  readonly timestamp: string;
}

/**
 * Step failed event.
 * Logged when a step fails (validation error, provider error, etc.).
 */
export interface StepFailedEvent {
  readonly event: 'step_failed';
  readonly sessionId: string;
  readonly flowId: string;
  readonly stepId: string;
  readonly errorCode: ErrorCodeType;
  readonly timestamp: string;
}

/**
 * Flow completed event.
 * Logged when all steps complete successfully.
 */
export interface FlowCompletedEvent {
  readonly event: 'flow_completed';
  readonly sessionId: string;
  readonly flowId: string;
  readonly artifactCount: number;
  readonly durationMs: number;
  readonly timestamp: string;
}

/**
 * Flow failed event.
 * Logged when flow terminates with errors (no partial completion).
 */
export interface FlowFailedEvent {
  readonly event: 'flow_failed';
  readonly sessionId: string;
  readonly flowId: string;
  readonly errorCode: ErrorCodeType;
  readonly completedSteps: number;
  readonly durationMs: number;
  readonly timestamp: string;
}

/**
 * Flow cancelled event.
 * Logged when flow is cancelled (disconnect or explicit cancellation).
 */
export interface FlowCancelledEvent {
  readonly event: 'flow_cancelled';
  readonly sessionId: string;
  readonly flowId: string;
  readonly completedSteps: number;
  readonly timestamp: string;
}

/**
 * Discriminated union of all orchestration events.
 * NEVER includes model content, workspace content, or artifact content.
 * Only includes IDs, types, error codes, counts, and timings.
 */
export type OrchestrationEvent =
  | FlowStartEvent
  | StepStartEvent
  | StepCompletedEvent
  | StepFailedEvent
  | FlowCompletedEvent
  | FlowFailedEvent
  | FlowCancelledEvent;

/**
 * Logger interface for orchestration events (dependency inversion per Law 3).
 * Orchestration components depend on this interface, not concrete implementations.
 * This allows infrastructure to provide different logging implementations without
 * coupling orchestration logic to infrastructure details.
 */
export interface OrchestrationLogger {
  /**
   * Log an orchestration event.
   * NEVER logs model content, workspace content, or artifact content.
   * Only logs IDs, types, error codes, counts, and timings.
   */
  logEvent(event: OrchestrationEvent): void;
}

/**
 * Pure event builder: Flow started.
 * Accepts only IDs and timestamp, no content.
 */
export function createFlowStartEvent(
  sessionId: string,
  flowId: string,
  timestamp: string,
): FlowStartEvent {
  return {
    event: 'flow_started',
    sessionId,
    flowId,
    timestamp,
  };
}

/**
 * Pure event builder: Step started.
 * Accepts only IDs, type, and timestamp, no content.
 */
export function createStepStartEvent(
  sessionId: string,
  flowId: string,
  stepId: string,
  stepType: 'plan' | 'critique' | 'decision' | 'patch',
  timestamp: string,
): StepStartEvent {
  return {
    event: 'step_started',
    sessionId,
    flowId,
    stepId,
    stepType,
    timestamp,
  };
}

/**
 * Pure event builder: Step completed.
 * Accepts only IDs, type, and timestamp, no content.
 */
export function createStepCompletedEvent(
  sessionId: string,
  flowId: string,
  stepId: string,
  artifactId: string,
  artifactType: 'plan' | 'critique' | 'decision' | 'patch',
  timestamp: string,
): StepCompletedEvent {
  return {
    event: 'step_completed',
    sessionId,
    flowId,
    stepId,
    artifactId,
    artifactType,
    timestamp,
  };
}

/**
 * Pure event builder: Step failed.
 * Accepts only IDs, ErrorCode, and timestamp, no content.
 */
export function createStepFailedEvent(
  sessionId: string,
  flowId: string,
  stepId: string,
  errorCode: ErrorCodeType,
  timestamp: string,
): StepFailedEvent {
  return {
    event: 'step_failed',
    sessionId,
    flowId,
    stepId,
    errorCode,
    timestamp,
  };
}

/**
 * Pure event builder: Flow completed.
 * Accepts only IDs, counts, timing, and timestamp, no content.
 */
export function createFlowCompletedEvent(
  sessionId: string,
  flowId: string,
  artifactCount: number,
  durationMs: number,
  timestamp: string,
): FlowCompletedEvent {
  return {
    event: 'flow_completed',
    sessionId,
    flowId,
    artifactCount,
    durationMs,
    timestamp,
  };
}

/**
 * Pure event builder: Flow failed.
 * Accepts only IDs, ErrorCode, counts, timing, and timestamp, no content.
 */
export function createFlowFailedEvent(
  sessionId: string,
  flowId: string,
  errorCode: ErrorCodeType,
  completedSteps: number,
  durationMs: number,
  timestamp: string,
): FlowFailedEvent {
  return {
    event: 'flow_failed',
    sessionId,
    flowId,
    errorCode,
    completedSteps,
    durationMs,
    timestamp,
  };
}

/**
 * Pure event builder: Flow cancelled.
 * Accepts only IDs, counts, and timestamp, no content.
 */
export function createFlowCancelledEvent(
  sessionId: string,
  flowId: string,
  completedSteps: number,
  timestamp: string,
): FlowCancelledEvent {
  return {
    event: 'flow_cancelled',
    sessionId,
    flowId,
    completedSteps,
    timestamp,
  };
}

/**
 * No-op logger implementation for tests or when logging is disabled.
 */
export const noopOrchestrationLogger: OrchestrationLogger = {
  logEvent: () => {
    // No-op
  },
};
