import type { FastifyReply } from 'fastify';

/**
 * SSE writer with Node.js stream backpressure integration
 *
 * Respects write() return value and drain event to prevent unbounded buffering
 * under slow clients. Enforces maximum queue size (message count AND byte size);
 * emits overflow callback if exceeded.
 */
export class SSEWriter {
  private readonly reply: FastifyReply;
  private readonly maxQueueMessages: number;
  private readonly maxQueueBytes: number;
  private readonly onOverflow: () => void;
  private queue: string[] = [];
  private queueBytes = 0;
  private draining = false;
  private closed = false;

  /**
   * Create SSE writer
   *
   * @param reply - Fastify reply object
   * @param maxQueueMessages - Maximum queue size in messages (default 256)
   * @param maxQueueBytes - Maximum queue size in bytes (default 2MB)
   * @param onOverflow - Callback when queue overflows
   */
  constructor(
    reply: FastifyReply,
    maxQueueMessages: number = 256,
    maxQueueBytes: number = 2 * 1024 * 1024, // 2MB
    onOverflow: () => void
  ) {
    this.reply = reply;
    this.maxQueueMessages = maxQueueMessages;
    this.maxQueueBytes = maxQueueBytes;
    this.onOverflow = onOverflow;
  }

  /**
   * Write data to SSE stream with backpressure handling
   *
   * If write() returns false, queues data and waits for drain event.
   * If queue exceeds limits (message count OR byte size), triggers overflow callback and throws.
   *
   * @param data - Data to write (formatted SSE event string)
   * @returns Promise resolving when data written or queued
   * @throws Error if queue overflows or stream closed
   */
  async write(data: string): Promise<void> {
    if (this.closed) {
      throw new Error('SSEWriter: Cannot write to closed stream');
    }

    const dataBytes = Buffer.byteLength(data, 'utf8');

    // If draining, queue event
    if (this.draining) {
      if (this.queue.length >= this.maxQueueMessages || this.queueBytes + dataBytes > this.maxQueueBytes) {
        this.onOverflow();
        throw new Error('SSEWriter: Queue overflow');
      }
      this.queue.push(data);
      this.queueBytes += dataBytes;
      return;
    }

    // Try to write immediately
    const writeSuccess = this.reply.raw.write(data);

    if (!writeSuccess) {
      // Backpressure: queue event and wait for drain
      if (this.queue.length >= this.maxQueueMessages || this.queueBytes + dataBytes > this.maxQueueBytes) {
        this.onOverflow();
        throw new Error('SSEWriter: Queue overflow');
      }
      this.queue.push(data);
      this.queueBytes += dataBytes;
      this.draining = true;

      await new Promise<void>((resolve) => {
        this.reply.raw.once('drain', () => {
          this.draining = false;
          this.flushQueue();
          resolve();
        });
      });
    }
  }

  /**
   * Flush queued events to stream
   * Called after drain event fires
   */
  private flushQueue(): void {
    while (this.queue.length > 0 && !this.draining) {
      const data = this.queue.shift()!;
      const dataBytes = Buffer.byteLength(data, 'utf8');
      this.queueBytes -= dataBytes;

      const writeSuccess = this.reply.raw.write(data);

      if (!writeSuccess) {
        // Backpressure again: stop flushing, wait for next drain
        this.draining = true;
        this.reply.raw.once('drain', () => {
          this.draining = false;
          this.flushQueue();
        });
        break;
      }
    }
  }

  /**
   * End SSE stream
   * Flushes any remaining queued events before closing
   */
  end(): void {
    if (this.closed) return;
    this.closed = true;

    // Flush remaining queue (blocking)
    for (const data of this.queue) {
      this.reply.raw.write(data);
    }
    this.queue = [];
    this.queueBytes = 0;

    this.reply.raw.end();
  }

  /**
   * Get current queue size (message count)
   */
  size(): number {
    return this.queue.length;
  }

  /**
   * Get current queue size (bytes)
   */
  sizeBytes(): number {
    return this.queueBytes;
  }
}
