// Progress events for WBS 9.4.3

import type { ArtifactType } from '@ai-collab/protocol';

/**
 * Progress event types emitted during flow execution.
 * These are domain events, not protocol types (not exposed over HTTP in M2).
 */
export type FlowEventType =
  | 'flow.started'
  | 'step.started'
  | 'step.progress.provider_dispatched'
  | 'step.progress.response_received'
  | 'step.progress.validation_started'
  | 'step.completed'
  | 'step.failed'
  | 'flow.completed'
  | 'flow.failed'
  | 'flow.cancelled';

/**
 * A progress event emitted during flow execution.
 */
export interface FlowEvent {
  readonly type: FlowEventType;
  readonly flowId: string;
  readonly timestamp: Date;
  readonly stepId?: string;
  readonly artifactType?: ArtifactType;
  readonly details?: Record<string, unknown>;
}

/**
 * Callback type for flow event listeners.
 */
export type FlowEventListener = (event: FlowEvent) => void;

/**
 * Factory for creating flow events.
 */
export const createFlowEvent = (
  type: FlowEventType,
  flowId: string,
  options?: {
    stepId?: string;
    artifactType?: ArtifactType;
    details?: Record<string, unknown>;
  },
): FlowEvent => ({
  type,
  flowId,
  timestamp: new Date(),
  stepId: options?.stepId,
  artifactType: options?.artifactType,
  details: options?.details,
});
