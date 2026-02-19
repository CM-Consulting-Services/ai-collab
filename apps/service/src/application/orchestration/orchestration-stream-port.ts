import type { OrchestrationRequest, OrchestrationStreamEvent } from '@ai-collab/protocol';

/**
 * Observer pattern for orchestration streaming
 * Callbacks fire as orchestration runs (not after completion)
 */
export interface OrchestrationStreamObserver {
  /**
   * Called when a stream event occurs
   * @param event - Validated OrchestrationStreamEvent from protocol
   */
  onEvent(event: OrchestrationStreamEvent): void;

  /**
   * Called when an error occurs
   * @param error - Error instance
   */
  onError(error: Error): void;

  /**
   * Called when orchestration completes
   */
  onComplete(): void;
}

/**
 * Dependencies for orchestration
 * Repositories, providers, and other infrastructure dependencies
 */
export interface OrchestrationDependencies {
  // Repository and provider dependencies
  // Defined by service layer implementation
  // Placeholder for future implementation (WBS 10.1 service layer)
  [key: string]: unknown;
}

/**
 * Orchestration streaming port
 * Enables real-time event streaming during orchestration
 * Transport-agnostic interface (SSE is one transport implementation)
 */
export interface OrchestrationStreamPort {
  /**
   * Start orchestration with streaming observer
   * Returns immediately with flowId; observer callbacks fire as orchestration runs
   *
   * @param request - Validated orchestration request
   * @param observer - Observer for streaming events
   * @param deps - Orchestration dependencies (repositories, providers, etc.)
   * @returns Promise resolving to { flowId } immediately (not after completion)
   * @throws ServiceError if validation fails or service unavailable
   */
  start(
    request: OrchestrationRequest,
    observer: OrchestrationStreamObserver,
    deps: OrchestrationDependencies
  ): Promise<{ flowId: string }>;

  /**
   * Cancel running orchestration
   * Current step completes per 9.6.5 policy; remaining steps cancelled
   *
   * @param flowId - Flow identifier from start()
   * @param reason - Cancellation reason
   * @returns Promise resolving when cancellation signaled
   * @throws ServiceError if flowId not found or already completed
   */
  cancel(flowId: string, reason: string): Promise<void>;
}
