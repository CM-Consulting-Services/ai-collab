import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { OrchestrationRequest, type OrchestrationStreamEvent } from '@ai-collab/protocol';
import { setupSSEHeaders, formatSSEEvent, formatSSEComment } from './sse-utils.js';
import { SSEWriter } from './sse-writer.js';
import type {
  OrchestrationStreamPort,
  OrchestrationStreamObserver,
  OrchestrationDependencies
} from '../application/orchestration/orchestration-stream-port.js';

/**
 * Stream state machine
 */
type StreamState = 'OPEN' | 'CLOSING' | 'CLOSED';

/**
 * Register SSE orchestration endpoint
 *
 * @param fastify - Fastify instance
 * @param port - Orchestration streaming port
 * @param deps - Orchestration dependencies
 */
export async function registerSSEOrchestrationRoute(
  fastify: FastifyInstance,
  port: OrchestrationStreamPort,
  deps: OrchestrationDependencies
): Promise<void> {
  fastify.post('/orchestrate', async (request: FastifyRequest<{ Body: unknown }>, reply: FastifyReply) => {
    // Step 1: Request validation
    const parseResult = OrchestrationRequest.safeParse(request.body);
    if (!parseResult.success) {
      // Pre-stream error: JSON 400 (no SSE headers)
      reply.status(400).send({
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid orchestration request',
        details: { issues: parseResult.error.issues },
      });
      return;
    }

    const orchestrationRequest = parseResult.data;

    // Step 2: SSE header setup
    setupSSEHeaders(reply);

    // Step 3: Flush headers
    reply.raw.flushHeaders();

    let writer: SSEWriter | null = null;
    let heartbeatTimer: NodeJS.Timeout | null = null;
    let flowId: string | null = null;
    let streamState: StreamState = 'OPEN';
    let eventSeq = 0;

    const closeStream = () => {
      if (streamState === 'CLOSED') return;
      streamState = 'CLOSED';

      // Stop heartbeat
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      // End stream
      if (writer) {
        writer.end();
        writer = null;
      }
    };

    try {
      // Step 4: Start heartbeat
      heartbeatTimer = setInterval(async () => {
        if (streamState === 'OPEN' && writer) {
          try {
            await writer.write(formatSSEComment('heartbeat'));
          } catch (err) {
            // Heartbeat write failed (likely overflow or disconnect)
            closeStream();
          }
        }
      }, 15000); // 15 seconds

      // Initialize SSE writer with overflow handler
      writer = new SSEWriter(reply, 256, 2 * 1024 * 1024, async () => {
        // Backpressure overflow: send error event and close
        if (streamState === 'OPEN' && writer) {
          streamState = 'CLOSING';
          try {
            const errorEvent: OrchestrationStreamEvent = {
              kind: 'error',
              seq: eventSeq++,
              ts: new Date().toISOString(),
              flowId: flowId || 'unknown',
              sessionId: orchestrationRequest.sessionId,
              data: {
                errorCode: 'BACKPRESSURE_EXCEEDED',
                message: 'Client consuming events too slowly',
                details: { bufferSize: 256, bufferBytes: 2 * 1024 * 1024 },
              },
            };
            await writer.write(formatSSEEvent('error', errorEvent));
          } catch (err) {
            // Ignore write error during overflow handling
          }
          closeStream();
        }

        // Cancel flow if started
        if (flowId && port) {
          try {
            await port.cancel(flowId, 'backpressure_exceeded');
          } catch (err) {
            // Ignore cancellation error during overflow
          }
        }
      });

      // Step 9: Disconnect detection
      reply.raw.on('close', async () => {
        if (streamState === 'CLOSED') return;

        // Cancel flow if started
        if (flowId && port) {
          try {
            await port.cancel(flowId, 'client_disconnect');
          } catch (err) {
            // Ignore cancellation error during disconnect
          }
        }

        closeStream();
      });

      // Step 5-6: Call orchestration port and store flowId
      const observer: OrchestrationStreamObserver = {
        onEvent: async (event: OrchestrationStreamEvent) => {
          if (streamState !== 'OPEN' || !writer) return;

          try {
            // Add sequence number and timestamps if not present
            const enrichedEvent = {
              ...event,
              seq: eventSeq++,
              ts: event.ts || new Date().toISOString(),
              flowId: flowId || event.flowId,
              sessionId: orchestrationRequest.sessionId,
            };

            await writer.write(formatSSEEvent(event.kind, enrichedEvent));

            // Handle terminal events
            if (event.kind === 'done' || event.kind === 'error') {
              streamState = 'CLOSING';
              closeStream();
            }
          } catch (err) {
            // Write failed (overflow or disconnect); writer handles cleanup
          }
        },

        onError: async (error: Error) => {
          if (streamState !== 'OPEN' || !writer) return;

          streamState = 'CLOSING';
          try {
            const errorEvent: OrchestrationStreamEvent = {
              kind: 'error',
              seq: eventSeq++,
              ts: new Date().toISOString(),
              flowId: flowId || 'unknown',
              sessionId: orchestrationRequest.sessionId,
              data: {
                errorCode: 'INTERNAL_ERROR',
                message: error.message,
                details: { error: String(error) },
              },
            };
            await writer.write(formatSSEEvent('error', errorEvent));
          } catch (err) {
            // Ignore write error
          }
          closeStream();
        },

        onComplete: async () => {
          if (streamState !== 'OPEN' || !writer) return;

          streamState = 'CLOSING';
          try {
            const doneEvent: OrchestrationStreamEvent = {
              kind: 'done',
              seq: eventSeq++,
              ts: new Date().toISOString(),
              flowId: flowId || 'unknown',
              sessionId: orchestrationRequest.sessionId,
              data: {
                success: true,
              },
            };
            await writer.write(formatSSEEvent('done', doneEvent));
          } catch (err) {
            // Ignore write error
          }
          closeStream();
        },
      };

      const result = await port.start(orchestrationRequest, observer, deps);
      flowId = result.flowId;

    } catch (err) {
      // Step 5 error: Port start failed (post-headers, send SSE error event)
      if (streamState === 'OPEN' && writer) {
        streamState = 'CLOSING';
        try {
          const errorEvent: OrchestrationStreamEvent = {
            kind: 'error',
            seq: eventSeq++,
            ts: new Date().toISOString(),
            flowId: flowId || 'unknown',
            sessionId: orchestrationRequest.sessionId,
            data: {
              errorCode: 'INTERNAL_ERROR',
              message: 'Orchestration failed to start',
              details: { error: String(err) },
            },
          };
          await writer.write(formatSSEEvent('error', errorEvent));
        } catch (writeErr) {
          // Ignore write error
        }
        closeStream();
      }
    }
  });
}
