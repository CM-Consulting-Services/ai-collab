/**
 * Progress Event Handler
 *
 * Implements bucket status model and SSE event handling.
 * Tracks presentation-derived bucket state from observed events only.
 *
 * WBS 13.2.2 - Part 2
 */

import type { OrchestrationStreamEventType } from '@ai-collab/protocol';
import { ProgressOrderingPolicy } from './progress-ordering-policy';
import { ProgressConnectionState } from './progress-connection-state';
import type { OrderingPolicyState } from './progress-ordering-policy';

/**
 * Bucket names (exhaustive allowlist)
 */
export type BucketName = 'plan' | 'critique' | 'decision' | 'patch' | 'unclassified';

/**
 * Flow states
 */
export type FlowState =
  | 'initializing'
  | 'running'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'disconnected';

/**
 * Bucket status (presentation-derived from observed events only)
 */
export interface BucketStatus {
  /** Last progress.data.phase that mapped to this bucket (opaque display text) */
  latestProgressPhase?: string;
  /** Last progress.data.message that mapped to this bucket (opaque display text) */
  latestProgressMessage?: string;
  /** True if an artifact event with matching artifactType was received */
  artifactObserved: boolean;
  /** True if an error event was received while this bucket was active */
  errorObserved: boolean;
  /** Error details if errorObserved is true */
  errorDetails?: {
    errorCode: string;
    message: string;
    details?: unknown;
  };
  /** Artifact details if artifactObserved is true */
  artifactDetails?: {
    artifactId: string;
    artifactType: string;
  };
}

/**
 * Event handler state
 */
export interface EventHandlerState {
  /** Current flow state */
  flowState: FlowState;
  /** Bucket status for each bucket */
  buckets: Record<BucketName, BucketStatus>;
  /** Currently active bucket (last progress event bucket) */
  activeBucket?: BucketName;
  /** Whether done event was observed */
  doneObserved: boolean;
  /** Value of done.data.success if done event received */
  doneSuccess?: boolean;
  /** Ordering policy state */
  orderingState: OrderingPolicyState;
  /** Total events processed */
  eventsProcessed: number;
}

/**
 * Map phase string to bucket name
 *
 * Uses strict allowlist prefix mapping with unclassified fallback.
 */
export function mapPhaseToBucket(phase: string): BucketName {
  if (phase.startsWith('plan.')) return 'plan';
  if (phase.startsWith('critique.')) return 'critique';
  if (phase.startsWith('decision.')) return 'decision';
  if (phase.startsWith('patch.')) return 'patch';
  return 'unclassified'; // First-class bucket, not error
}

/**
 * Progress event handler
 *
 * Processes SSE events through ordering policy and updates bucket status model.
 */
export class ProgressEventHandler {
  private orderingPolicy: ProgressOrderingPolicy;
  private connectionState: ProgressConnectionState;

  constructor() {
    this.orderingPolicy = new ProgressOrderingPolicy();
    this.connectionState = new ProgressConnectionState();
  }

  /**
   * Create initial event handler state
   */
  public createInitialState(): EventHandlerState {
    const emptyBucket: BucketStatus = {
      artifactObserved: false,
      errorObserved: false,
    };

    return {
      flowState: 'initializing',
      buckets: {
        plan: { ...emptyBucket },
        critique: { ...emptyBucket },
        decision: { ...emptyBucket },
        patch: { ...emptyBucket },
        unclassified: { ...emptyBucket },
      },
      doneObserved: false,
      orderingState: this.orderingPolicy.createInitialState(),
      eventsProcessed: 0,
    };
  }

  /**
   * Handle incoming SSE event
   *
   * Processes event through ordering policy and updates state.
   *
   * @param event - Incoming SSE event
   * @param state - Current handler state
   * @returns Updated handler state and any warnings
   */
  public handleEvent(
    event: OrchestrationStreamEventType,
    state: EventHandlerState
  ): { state: EventHandlerState; warnings: string[] } {
    const warnings: string[] = [];

    // Process through ordering policy
    const orderingResult = this.orderingPolicy.processEvent(event, state.orderingState);

    if (orderingResult.warning) {
      warnings.push(orderingResult.warning);
    }

    // Apply ordered events
    let newState = { ...state, orderingState: orderingResult.state };

    for (const orderedEvent of orderingResult.eventsToApply) {
      newState = this.applyEvent(orderedEvent, newState);
    }

    return { state: newState, warnings };
  }

  /**
   * Apply a single ordered event to state
   */
  private applyEvent(
    event: OrchestrationStreamEventType,
    state: EventHandlerState
  ): EventHandlerState {
    // Heartbeat: update connection timestamp only, no visible state change
    if (event.kind === 'heartbeat') {
      return { ...state, eventsProcessed: state.eventsProcessed + 1 };
    }

    // First non-heartbeat event transitions from initializing to running
    if (state.flowState === 'initializing') {
      state = {
        ...state,
        flowState: 'running',
      };
      this.connectionState.transitionTo('connected');
    }

    // Dispatch by event kind
    switch (event.kind) {
      case 'progress':
        return this.handleProgressEvent(event, state);
      case 'artifact':
        return this.handleArtifactEvent(event, state);
      case 'error':
        return this.handleErrorEvent(event, state);
      case 'done':
        return this.handleDoneEvent(event, state);
      default:
        // Unknown event kind - log and ignore
        return { ...state, eventsProcessed: state.eventsProcessed + 1 };
    }
  }

  /**
   * Handle progress event
   */
  private handleProgressEvent(
    event: Extract<OrchestrationStreamEventType, { kind: 'progress' }>,
    state: EventHandlerState
  ): EventHandlerState {
    const bucket = mapPhaseToBucket(event.data.phase);

    const updatedBuckets = {
      ...state.buckets,
      [bucket]: {
        ...state.buckets[bucket],
        latestProgressPhase: event.data.phase,
        latestProgressMessage: event.data.message,
      },
    };

    return {
      ...state,
      buckets: updatedBuckets,
      activeBucket: bucket,
      eventsProcessed: state.eventsProcessed + 1,
    };
  }

  /**
   * Handle artifact event
   */
  private handleArtifactEvent(
    event: Extract<OrchestrationStreamEventType, { kind: 'artifact' }>,
    state: EventHandlerState
  ): EventHandlerState {
    // Map artifact type to bucket
    const artifactType = event.data.artifactType;
    let bucket: BucketName = 'unclassified';

    if (artifactType === 'plan') bucket = 'plan';
    else if (artifactType === 'critique') bucket = 'critique';
    else if (artifactType === 'decision') bucket = 'decision';
    else if (artifactType === 'patch') bucket = 'patch';

    const updatedBuckets = {
      ...state.buckets,
      [bucket]: {
        ...state.buckets[bucket],
        artifactObserved: true,
        artifactDetails: {
          artifactId: event.data.artifactId,
          artifactType: event.data.artifactType,
        },
      },
    };

    return {
      ...state,
      buckets: updatedBuckets,
      eventsProcessed: state.eventsProcessed + 1,
    };
  }

  /**
   * Handle error event
   */
  private handleErrorEvent(
    event: Extract<OrchestrationStreamEventType, { kind: 'error' }>,
    state: EventHandlerState
  ): EventHandlerState {
    // Associate error with currently active bucket
    const bucket = state.activeBucket ?? 'unclassified';

    const updatedBuckets = {
      ...state.buckets,
      [bucket]: {
        ...state.buckets[bucket],
        errorObserved: true,
        errorDetails: {
          errorCode: event.data.errorCode,
          message: event.data.message,
          details: event.data.details,
        },
      },
    };

    return {
      ...state,
      buckets: updatedBuckets,
      eventsProcessed: state.eventsProcessed + 1,
    };
  }

  /**
   * Handle done event
   */
  private handleDoneEvent(
    event: Extract<OrchestrationStreamEventType, { kind: 'done' }>,
    state: EventHandlerState
  ): EventHandlerState {
    // Ignore if already in terminal state
    if (this.isTerminalState(state.flowState)) {
      return { ...state, eventsProcessed: state.eventsProcessed + 1 };
    }

    const doneSuccess = event.data.success;
    let flowState: FlowState;

    if (doneSuccess) {
      // Completion: done.success === true
      flowState = 'completed';
    } else {
      // Failure or partial: done.success === false
      const anyArtifactObserved = Object.values(state.buckets).some(
        b => b.artifactObserved
      );

      if (anyArtifactObserved) {
        // Partial: some artifacts created despite failure
        flowState = 'partial';
      } else {
        // Failed: no artifacts created
        flowState = 'failed';
      }
    }

    return {
      ...state,
      flowState,
      doneObserved: true,
      doneSuccess,
      eventsProcessed: state.eventsProcessed + 1,
    };
  }

  /**
   * Handle stream error (connection error)
   */
  public handleStreamError(state: EventHandlerState): EventHandlerState {
    // Transition to disconnected only if not already terminal
    if (!this.isTerminalState(state.flowState)) {
      return {
        ...state,
        flowState: 'disconnected',
      };
    }
    return state;
  }

  /**
   * Check if flow state is terminal
   */
  private isTerminalState(flowState: FlowState): boolean {
    return ['completed', 'partial', 'failed', 'disconnected'].includes(flowState);
  }

  /**
   * Get connection state manager
   */
  public getConnectionState(): ProgressConnectionState {
    return this.connectionState;
  }

  /**
   * Reset for retry (creates new connection state)
   */
  public reset(): void {
    this.connectionState.reset();
  }
}
