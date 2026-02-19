import type {
  OrchestrationRequestType,
  OrchestrationResponseType,
  OrchestrationStreamEventType,
  ArtifactSummaryType,
  StepErrorType,
  TokenUsageType
} from '@ai-collab/protocol';
import type { ApiResult } from '../api/errors.js';
import type { OrchestrationClient } from '../api/orchestration-client.js';
import type { ConfigManager } from '../config/config-manager.js';

/**
 * Application service for orchestration.
 * Consumes SSE stream and returns terminal result.
 * Handles timeout, cancellation, missing terminal events.
 *
 * Boundary Enforcement:
 * - Input: OrchestrationRequestType (validated by client)
 * - Output: ApiResult<OrchestrationResponseType> (protocol-aligned)
 * - No SSE concerns leak to caller
 * - No transport details leak to caller
 *
 * WBS 11.5.x - Gate 3 Implementation
 * Addresses: F-003, F-008, F-009
 */
export class OrchestrationService {
  constructor(
    private readonly client: OrchestrationClient,
    private readonly config: ConfigManager
  ) {}

  /**
   * Start orchestration and wait for terminal event.
   *
   * Terminal event contract:
   * - Success: 'done' event with success=true
   * - Failure: 'error' event OR 'done' event with success=false
   * - Timeout: No terminal event within configured timeout
   *
   * Failure modes:
   * - FM-1: Timeout reached without terminal event → ORCHESTRATION_TIMEOUT
   * - FM-2: Stream ends without terminal event → INTERNAL_ERROR
   * - FM-3: Error event received → error with errorCode from event
   * - FM-4: Done event with success=false → INTERNAL_ERROR with collected errors
   * - FM-5: Client exception → INTERNAL_ERROR
   */
  async startOrchestration(
    request: OrchestrationRequestType
  ): Promise<ApiResult<OrchestrationResponseType>> {
    const timeout = this.config.getOrchestrationTimeout();
    const events: OrchestrationStreamEventType[] = [];

    // F-008 Fix: Use AbortController to prevent timeout resource leak
    const abortController = new AbortController();
    let timeoutHandle: NodeJS.Timeout | undefined;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error('TIMEOUT'));
        }, timeout);
      });

      const streamPromise = this.consumeStream(request, events, abortController.signal);

      const result = await Promise.race([streamPromise, timeoutPromise]);

      // Clear timeout on success
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
        timeoutHandle = undefined;
      }

      return result;
    } catch (error) {
      // Clear timeout on error
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
        timeoutHandle = undefined;
      }

      // FM-1: Timeout
      if (error instanceof Error && error.message === 'TIMEOUT') {
        return {
          ok: false,
          error: {
            errorCode: 'ORCHESTRATION_TIMEOUT',
            message: `Orchestration timed out after ${timeout}ms`,
            statusCode: 504
          }
        };
      }

      // FM-5: Client exception
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Unknown error',
          statusCode: 500
        }
      };
    }
  }

  private async consumeStream(
    request: OrchestrationRequestType,
    events: OrchestrationStreamEventType[],
    signal: AbortSignal
  ): Promise<ApiResult<OrchestrationResponseType>> {
    try {
      for await (const event of this.client.startOrchestrationSSE(request)) {
        // Check abort signal
        if (signal.aborted) {
          return {
            ok: false,
            error: {
              errorCode: 'INTERNAL_ERROR',
              message: 'Stream consumption aborted',
              statusCode: 500
            }
          };
        }

        events.push(event);

        // FM-3: Terminal event - error
        if (event.kind === 'error') {
          return {
            ok: false,
            error: {
              errorCode: event.data.errorCode,
              message: event.data.message,
              statusCode: 500,
              details: event.data.details
            }
          };
        }

        // FM-4: Terminal event - done
        if (event.kind === 'done') {
          if (!event.data.success) {
            return {
              ok: false,
              error: {
                errorCode: 'INTERNAL_ERROR',
                message: 'Orchestration flow failed',
                statusCode: 500,
                details: { events: events.length }
              }
            };
          }

          // Build response from collected events
          const response = this.buildResponse(events);
          return { ok: true, data: response };
        }
      }

      // FM-2: Stream ended without terminal event
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'SSE stream ended without terminal event',
          statusCode: 500,
          details: { eventsReceived: events.length }
        }
      };
    } catch (error) {
      // FM-5: Exception during stream consumption
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Stream consumption failed',
          statusCode: 500
        }
      };
    }
  }

  /**
   * Build OrchestrationResponse from collected events.
   * F-009 Fix: Use discriminated union properly without redundant throws.
   */
  private buildResponse(events: OrchestrationStreamEventType[]): OrchestrationResponseType {
    // Extract flowId and sessionId from first event
    const firstEvent = events[0];
    if (!firstEvent) {
      throw new Error('No events to build response from');
    }

    const flowId = firstEvent.flowId;
    const sessionId = firstEvent.sessionId;

    // F-009 Fix: Inline map with type narrowing instead of filter+map+throw
    const artifacts: ArtifactSummaryType[] = [];
    for (const event of events) {
      if (event.kind === 'artifact') {
        artifacts.push({
          artifactId: event.data.artifactId,
          artifactType: event.data.artifactType,
          version: 1 // Protocol default
        });
      }
    }

    // Collect errors from error events (non-terminal errors if any exist before terminal)
    const errors: StepErrorType[] = [];
    for (const event of events) {
      if (event.kind === 'error') {
        errors.push({
          stepId: 'unknown', // TODO: Add step tracking in future WBS
          artifactType: 'plan', // TODO: Add step context in future WBS
          errorCode: event.data.errorCode,
          message: event.data.message,
          details: event.data.details
        });
      }
    }

    // Determine status
    let status: 'completed' | 'partial' | 'failed' | 'cancelled';
    if (errors.length > 0) {
      status = artifacts.length > 0 ? 'partial' : 'failed';
    } else {
      status = 'completed';
    }

    // Token usage (would need to aggregate from progress events in future WBS)
    const usage: TokenUsageType = {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalLatencyMs: 0
    };

    return {
      flowId,
      sessionId,
      status,
      artifacts,
      errors: errors.length > 0 ? errors : undefined,
      usage
    };
  }
}
