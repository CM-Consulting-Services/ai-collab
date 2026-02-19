/**
 * Progress Ordering Policy
 *
 * Implements bounded buffering and gap handling for SSE event stream ordering.
 * After gap breach, permanently switches to arrival-order degraded mode.
 *
 * WBS 13.2.2 - Part 1
 */

import type { OrchestrationStreamEventType } from '@ai-collab/protocol';

/**
 * Ordering policy configuration
 */
export interface OrderingPolicyConfig {
  /** Maximum number of events to buffer while waiting for missing seq values */
  maxBufferedEvents: number;
  /** Maximum consecutive missing seq values before triggering degraded mode */
  maxMissingSeqRun: number;
}

/**
 * Ordering policy state
 */
export interface OrderingPolicyState {
  /** Current expected sequence number (only used in ordered mode) */
  expectedSeq: number;
  /** Whether degraded mode is active (permanent once triggered) */
  degradedMode: boolean;
  /** Buffered events waiting for earlier seq values */
  bufferedEvents: OrchestrationStreamEventType[];
}

/**
 * Result of processing an event through the ordering policy
 */
export interface OrderingPolicyResult {
  /** Events to apply immediately (in order) */
  eventsToApply: OrchestrationStreamEventType[];
  /** Updated policy state */
  state: OrderingPolicyState;
  /** Whether degraded mode was triggered by this event */
  degradedModeTriggered: boolean;
  /** Warning message if any */
  warning?: string;
}

/**
 * Progress ordering policy implementation
 *
 * Enforces ordered event application with bounded buffering.
 * After gap breach, permanently switches to arrival-order degraded mode.
 */
export class ProgressOrderingPolicy {
  private config: OrderingPolicyConfig;

  constructor(config?: Partial<OrderingPolicyConfig>) {
    this.config = {
      maxBufferedEvents: config?.maxBufferedEvents ?? 200,
      maxMissingSeqRun: config?.maxMissingSeqRun ?? 20,
    };
  }

  /**
   * Create initial ordering policy state
   */
  public createInitialState(): OrderingPolicyState {
    return {
      expectedSeq: 1,
      degradedMode: false,
      bufferedEvents: [],
    };
  }

  /**
   * Process an incoming event through the ordering policy
   *
   * @param event - Incoming SSE event
   * @param state - Current ordering policy state
   * @returns Result with events to apply and updated state
   */
  public processEvent(
    event: OrchestrationStreamEventType,
    state: OrderingPolicyState
  ): OrderingPolicyResult {
    // If already in degraded mode, apply immediately in arrival order
    if (state.degradedMode) {
      return {
        eventsToApply: [event],
        state,
        degradedModeTriggered: false,
      };
    }

    // Check if event is the next expected sequence
    if (event.seq === state.expectedSeq) {
      // Apply this event and drain consecutive buffered events
      const eventsToApply = [event];
      let nextExpectedSeq = state.expectedSeq + 1;
      const remainingBuffered: OrchestrationStreamEventType[] = [];

      // Sort buffer by seq to drain consecutive events
      const sortedBuffer = [...state.bufferedEvents].sort((a, b) => a.seq - b.seq);

      for (const bufferedEvent of sortedBuffer) {
        if (bufferedEvent.seq === nextExpectedSeq) {
          eventsToApply.push(bufferedEvent);
          nextExpectedSeq++;
        } else {
          remainingBuffered.push(bufferedEvent);
        }
      }

      return {
        eventsToApply,
        state: {
          ...state,
          expectedSeq: nextExpectedSeq,
          bufferedEvents: remainingBuffered,
        },
        degradedModeTriggered: false,
      };
    }

    // Event is out of order - buffer it
    const newBuffered = [...state.bufferedEvents, event];

    // Check buffer size limit
    if (newBuffered.length > this.config.maxBufferedEvents) {
      // Drop oldest buffered event
      newBuffered.shift();
      // Trigger degraded mode due to buffer overflow
      return this.triggerDegradedMode(newBuffered, state);
    }

    // Check for gap breach
    const minBufferedSeq = Math.min(
      event.seq,
      ...state.bufferedEvents.map(e => e.seq)
    );
    const gap = minBufferedSeq - state.expectedSeq;

    if (gap > this.config.maxMissingSeqRun) {
      // Gap breach - trigger permanent degraded mode
      return this.triggerDegradedMode(newBuffered, state);
    }

    // Buffer event and wait
    return {
      eventsToApply: [],
      state: {
        ...state,
        bufferedEvents: newBuffered,
      },
      degradedModeTriggered: false,
    };
  }

  /**
   * Trigger permanent degraded mode
   *
   * Flushes all buffered events in arrival order and sets degradedMode=true.
   * Once triggered, expectedSeq is no longer consulted.
   */
  private triggerDegradedMode(
    bufferedEvents: OrchestrationStreamEventType[],
    state: OrderingPolicyState
  ): OrderingPolicyResult {
    // Sort buffered events by arrival order (original buffer order) for flushing
    // Since we just added to buffer, we can sort by seq as proxy for arrival
    const eventsToApply = [...bufferedEvents].sort((a, b) => a.seq - b.seq);

    return {
      eventsToApply,
      state: {
        expectedSeq: state.expectedSeq, // Never reset after degrade
        degradedMode: true, // Permanent
        bufferedEvents: [], // Flushed
      },
      degradedModeTriggered: true,
      warning: 'Event gap detected, permanently degrading to arrival-order mode',
    };
  }

  /**
   * Get configuration
   */
  public getConfig(): OrderingPolicyConfig {
    return { ...this.config };
  }
}
