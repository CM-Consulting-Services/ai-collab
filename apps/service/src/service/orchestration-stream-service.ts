import type { OrchestrationRequest, OrchestrationStreamEvent, ErrorCode } from '@ai-collab/protocol';
import type {
  OrchestrationStreamPort,
  OrchestrationStreamObserver,
  OrchestrationDependencies,
} from '../application/orchestration/orchestration-stream-port.js';
import type { OrchestrationServiceDependencies } from './orchestration-service.js';
import { startOrchestration } from './orchestration-service.js';
import type { FlowEvent } from '../orchestration/flow-events.js';
import type { FlowResult } from '../orchestration/flow-executor.js';
import { randomUUID } from 'node:crypto';

/**
 * Per-flow context for concurrency safety
 */
interface FlowContext {
  flowId: string;
  sessionId: string;
  seq: number;
  abort: AbortController;
}

/**
 * Streaming orchestration service
 * Wraps the synchronous orchestration service with observer pattern for SSE streaming
 */
export class OrchestrationStreamService implements OrchestrationStreamPort {
  private readonly deps: OrchestrationServiceDependencies;
  private readonly flowContexts = new Map<string, FlowContext>();

  constructor(deps: OrchestrationServiceDependencies) {
    this.deps = deps;
  }

  /**
   * Emit progress event
   */
  private emitProgress(
    ctx: FlowContext,
    observer: OrchestrationStreamObserver,
    phase: string,
    message: string
  ): void {
    const event: OrchestrationStreamEvent = {
      kind: 'progress' as const,
      seq: ctx.seq++,
      ts: new Date().toISOString(),
      flowId: ctx.flowId,
      sessionId: ctx.sessionId,
      data: { phase, message },
    };
    observer.onEvent(event);
  }

  /**
   * Emit artifact event
   */
  private emitArtifact(
    ctx: FlowContext,
    observer: OrchestrationStreamObserver,
    artifactId: string,
    artifactType: 'plan' | 'critique' | 'decision' | 'patch'
  ): void {
    const event: OrchestrationStreamEvent = {
      kind: 'artifact' as const,
      seq: ctx.seq++,
      ts: new Date().toISOString(),
      flowId: ctx.flowId,
      sessionId: ctx.sessionId,
      data: { artifactId, artifactType },
    };
    observer.onEvent(event);
  }

  /**
   * Emit error event
   */
  private emitErrorEvent(
    ctx: FlowContext,
    observer: OrchestrationStreamObserver,
    errorCode: ErrorCode,
    message: string,
    details?: Record<string, unknown>
  ): void {
    const event: OrchestrationStreamEvent = {
      kind: 'error' as const,
      seq: ctx.seq++,
      ts: new Date().toISOString(),
      flowId: ctx.flowId,
      sessionId: ctx.sessionId,
      data: details ? { errorCode, message, details } : { errorCode, message },
    };
    observer.onEvent(event);
  }

  /**
   * Emit done event
   */
  private emitDone(
    ctx: FlowContext,
    observer: OrchestrationStreamObserver,
    success: boolean
  ): void {
    const event: OrchestrationStreamEvent = {
      kind: 'done' as const,
      seq: ctx.seq++,
      ts: new Date().toISOString(),
      flowId: ctx.flowId,
      sessionId: ctx.sessionId,
      data: { success },
    };
    observer.onEvent(event);
  }

  /**
   * Map string to artifact type (type guard)
   */
  private toArtifactType(value: string): 'plan' | 'critique' | 'decision' | 'patch' | null {
    if (value === 'plan' || value === 'critique' || value === 'decision' || value === 'patch') {
      return value;
    }
    return null;
  }

  /**
   * Start orchestration with streaming observer
   * Returns immediately with synthetic flowId; orchestration runs in background with observer callbacks
   *
   * Note: This is a compromise implementation. The underlying startOrchestration awaits completion,
   * so we cannot return the real flowId immediately. We return a synthetic flowId and fire
   * observer callbacks as events occur during execution.
   */
  async start(
    request: OrchestrationRequest,
    observer: OrchestrationStreamObserver,
    deps: OrchestrationDependencies
  ): Promise<{ flowId: string }> {
    // Generate flowId upfront for immediate return
    // Note: This is synthetic - the real flowId comes from orchestration service
    const syntheticFlowId = randomUUID();

    // Create per-flow context for concurrency safety
    const ctx: FlowContext = {
      flowId: syntheticFlowId,
      sessionId: request.sessionId,
      seq: 0,
      abort: new AbortController(),
    };
    this.flowContexts.set(syntheticFlowId, ctx);

    // Create event listener for flow progress
    const eventListener = (event: FlowEvent) => {
      try {
        // Map flow events to stream events
        if (event.type === 'step.started') {
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Step ${event.stepId} started`
          );
        } else if (event.type === 'step.progress.provider_dispatched') {
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Provider dispatched for step ${event.stepId}`
          );
        } else if (event.type === 'step.progress.response_received') {
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Response received for step ${event.stepId}`
          );
        } else if (event.type === 'step.progress.validation_started') {
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Validation started for step ${event.stepId}`
          );
        } else if (event.type === 'step.completed') {
          // Emit progress completion
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Step ${event.stepId} completed`
          );

          // Emit artifact event if artifact ID available
          if (event.details?.artifactId && event.artifactType) {
            const artifactType = this.toArtifactType(event.artifactType);
            if (artifactType) {
              this.emitArtifact(
                ctx,
                observer,
                event.details.artifactId as string,
                artifactType
              );
            }
          }
        } else if (event.type === 'step.failed') {
          // Don't send error event here - let flow completion handle it
          // Just emit progress event to show step failed
          this.emitProgress(
            ctx,
            observer,
            event.artifactType || 'executing',
            `Step ${event.stepId} failed`
          );
        }
      } catch (err) {
        // Ignore observer errors - don't fail orchestration
        console.error('Observer callback error:', err);
      }
    };

    // Start orchestration in background (non-blocking)
    setImmediate(() => {
      startOrchestration(request, {
        ...this.deps,
        executeFlow: async (flow, deps, cancellation) => {
          // Inject event listener
          return this.deps.executeFlow(flow, {
            ...deps,
            eventListener,
          }, cancellation);
        },
      }).then(
        (result) => {
          // Clean up
          this.flowContexts.delete(syntheticFlowId);

          if (result.ok) {
            // Success - send done event and complete
            this.emitDone(ctx, observer, true);
            observer.onComplete();
          } else {
            // Error - send error event via onEvent, then call onError for out-of-band notification
            type ErrorResult = Extract<typeof result, { ok: false }>;
            const { errorCode, message, details } = (result as ErrorResult).error;
            this.emitErrorEvent(
              ctx,
              observer,
              errorCode as ErrorCode,
              message,
              details
            );
            observer.onError(new Error(message));
          }
        },
        (err) => {
          // Unexpected error
          this.flowContexts.delete(syntheticFlowId);
          this.emitErrorEvent(
            ctx,
            observer,
            'INTERNAL_ERROR',
            'Orchestration failed with unexpected error',
            { error: String(err) }
          );
          observer.onError(err instanceof Error ? err : new Error(String(err)));
        }
      );
    });

    return { flowId: syntheticFlowId };
  }

  /**
   * Cancel running orchestration
   */
  async cancel(flowId: string, reason: string): Promise<void> {
    const ctx = this.flowContexts.get(flowId);
    if (ctx) {
      ctx.abort.abort();
      this.flowContexts.delete(flowId);
    }
    // Note: Current implementation doesn't support mid-flow cancellation
    // The abort controller is tracked but cancellation logic is not yet wired
    // This is acceptable for M2 - proper cancellation deferred to future WBS
  }

}
