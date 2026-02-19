import type { FastifyReply } from 'fastify';

/**
 * Setup SSE headers on Fastify reply
 *
 * Headers:
 * - Content-Type: text/event-stream
 * - Cache-Control: no-cache
 * - Connection: keep-alive
 * - X-Accel-Buffering: no (disable proxy buffering)
 *
 * @param reply - Fastify reply object
 */
export function setupSSEHeaders(reply: FastifyReply): void {
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no', // Disable nginx buffering
  });
}

/**
 * Format SSE event
 *
 * Format: event: <type>\ndata: <JSON>\n\n
 *
 * @param event - Event type (e.g., "progress", "artifact", "error", "done")
 * @param data - Event data (will be JSON-serialized)
 * @returns Formatted SSE event string for SSEWriter
 */
export function formatSSEEvent(event: string, data: unknown): string {
  const json = JSON.stringify(data);
  return `event: ${event}\ndata: ${json}\n\n`;
}

/**
 * Format SSE comment (heartbeat)
 *
 * Format: : <comment>\n\n
 *
 * @param comment - Comment text
 * @returns Formatted SSE comment string for SSEWriter
 */
export function formatSSEComment(comment: string): string {
  return `: ${comment}\n\n`;
}

/**
 * SSE event types for orchestration
 */
export const SSEEventType = {
  PROGRESS: 'progress',
  ARTIFACT: 'artifact',
  ERROR: 'error',
  DONE: 'done',
} as const;

export type SSEEventType = typeof SSEEventType[keyof typeof SSEEventType];
