import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FastifyReply } from 'fastify';
import { SSEWriter } from './sse-writer.js';
import { EventEmitter } from 'node:events';

describe('SSEWriter', () => {
  let mockReply: FastifyReply;
  let mockRaw: EventEmitter & { write: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockRaw = Object.assign(new EventEmitter(), {
      write: vi.fn().mockReturnValue(true),
      end: vi.fn(),
    });

    mockReply = {
      raw: mockRaw,
    } as unknown as FastifyReply;
  });

  describe('constructor', () => {
    it('should create SSEWriter with default max queue size', () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, undefined, undefined, onOverflow);

      expect(writer).toBeInstanceOf(SSEWriter);
    });

    it('should create SSEWriter with custom max queue size', () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, 128, 2 * 1024 * 1024, onOverflow);

      expect(writer).toBeInstanceOf(SSEWriter);
    });

    it('should create SSEWriter with custom byte limit', () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, 256, 512 * 1024, onOverflow); // 512KB

      expect(writer).toBeInstanceOf(SSEWriter);
    });
  });

  describe('write', () => {
    it('should write data immediately if no backpressure', async () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      await writer.write('event: test\ndata: {}\n\n');

      expect(mockRaw.write).toHaveBeenCalledWith('event: test\ndata: {}\n\n');
      expect(mockRaw.write).toHaveBeenCalledTimes(1);
    });

    it('should handle multiple writes without backpressure', async () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      await writer.write('event: test1\ndata: {}\n\n');
      await writer.write('event: test2\ndata: {}\n\n');
      await writer.write('event: test3\ndata: {}\n\n');

      expect(mockRaw.write).toHaveBeenCalledTimes(3);
      expect(mockRaw.write).toHaveBeenNthCalledWith(1, 'event: test1\ndata: {}\n\n');
      expect(mockRaw.write).toHaveBeenNthCalledWith(2, 'event: test2\ndata: {}\n\n');
      expect(mockRaw.write).toHaveBeenNthCalledWith(3, 'event: test3\ndata: {}\n\n');
    });

    it('should queue data when write returns false (backpressure)', async () => {
      mockRaw.write.mockReturnValueOnce(false);
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      // Start write that triggers backpressure
      const writePromise = writer.write('event: test\ndata: {}\n\n');

      // Data should be queued
      expect(writer.size()).toBe(1);

      // Emit drain event to resolve backpressure
      mockRaw.emit('drain');
      await writePromise;

      expect(mockRaw.write).toHaveBeenCalledWith('event: test\ndata: {}\n\n');
    });

    it('should wait for drain event before resolving', async () => {
      mockRaw.write.mockReturnValueOnce(false);
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      let resolved = false;
      const writePromise = writer.write('event: test\ndata: {}\n\n').then(() => {
        resolved = true;
      });

      // Should not resolve immediately
      await Promise.resolve();
      expect(resolved).toBe(false);

      // Emit drain event
      mockRaw.emit('drain');
      await writePromise;

      expect(resolved).toBe(true);
    });

    it('should flush queue on drain event', async () => {
      mockRaw.write
        .mockReturnValueOnce(false) // First write triggers backpressure
        .mockReturnValue(true); // Subsequent writes succeed

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const writePromise = writer.write('event: test1\ndata: {}\n\n');

      // Queue more writes while draining
      await writer.write('event: test2\ndata: {}\n\n');
      expect(writer.size()).toBe(2);

      // Emit drain to flush queue
      mockRaw.emit('drain');
      await writePromise;

      // All writes should be flushed
      expect(mockRaw.write).toHaveBeenCalledTimes(3); // Initial + 2 flushed
      expect(writer.size()).toBe(0);
    });

    it('should handle multiple drain events', async () => {
      mockRaw.write
        .mockReturnValueOnce(false) // First write triggers backpressure
        .mockReturnValueOnce(false) // First flush item also triggers backpressure
        .mockReturnValue(true); // Subsequent writes succeed

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      // Queue multiple writes
      const promise1 = writer.write('event: test1\ndata: {}\n\n');
      const promise2 = writer.write('event: test2\ndata: {}\n\n');
      const promise3 = writer.write('event: test3\ndata: {}\n\n');

      await Promise.resolve();
      expect(writer.size()).toBe(3);

      // First drain - flushes test1 which triggers backpressure again
      mockRaw.emit('drain');
      await Promise.resolve();

      expect(writer.size()).toBe(2); // test2 and test3 still queued

      // Second drain - flushes remaining
      mockRaw.emit('drain');
      await Promise.all([promise1, promise2, promise3]);

      expect(writer.size()).toBe(0);
    });

    it('should throw error if queue overflows', async () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, 2, 2 * 1024 * 1024, onOverflow); // Small queue size

      mockRaw.write.mockReturnValue(false); // Always trigger backpressure

      // Queue up to limit (don't await - they will hang waiting for drain)
      const promise1 = writer.write('event: test1\ndata: {}\n\n');
      const promise2 = writer.write('event: test2\ndata: {}\n\n');

      // Allow promises to start
      await Promise.resolve();

      expect(writer.size()).toBe(2);

      // Next write should overflow immediately (synchronously)
      await expect(writer.write('event: test3\ndata: {}\n\n')).rejects.toThrow('SSEWriter: Queue overflow');
      expect(onOverflow).toHaveBeenCalledTimes(1);

      // Clean up pending promises
      mockRaw.emit('drain');
      await Promise.all([promise1, promise2]);
    });

    it('should call overflow callback on queue overflow', async () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, 2, 2 * 1024 * 1024, onOverflow);

      mockRaw.write.mockReturnValue(false);

      const promise1 = writer.write('event: test1\ndata: {}\n\n');
      const promise2 = writer.write('event: test2\ndata: {}\n\n');

      await Promise.resolve();

      await expect(writer.write('event: test3\ndata: {}\n\n')).rejects.toThrow();

      expect(onOverflow).toHaveBeenCalledTimes(1);

      // Clean up
      mockRaw.emit('drain');
      await Promise.all([promise1, promise2]);
    });

    it('should throw error when writing to closed stream', async () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.end();

      await expect(writer.write('event: test\ndata: {}\n\n')).rejects.toThrow(
        'SSEWriter: Cannot write to closed stream'
      );
    });

    it('should handle backpressure during queue flush', async () => {
      mockRaw.write
        .mockReturnValueOnce(false) // Initial write triggers backpressure
        .mockReturnValueOnce(false) // First flush triggers backpressure
        .mockReturnValue(true); // Final flush succeeds

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const promise1 = writer.write('event: test1\ndata: {}\n\n');
      await writer.write('event: test2\ndata: {}\n\n');

      expect(writer.size()).toBe(2);

      // First drain attempts to flush but triggers backpressure
      mockRaw.emit('drain');
      await Promise.resolve();

      // Second drain completes flush
      mockRaw.emit('drain');
      await promise1;

      expect(writer.size()).toBe(0);
    });
  });

  describe('end', () => {
    it('should flush remaining queue before ending', () => {
      mockRaw.write.mockReturnValue(false); // Trigger backpressure to queue items
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.write('event: test1\ndata: {}\n\n');
      writer.write('event: test2\ndata: {}\n\n');

      expect(writer.size()).toBe(2);

      writer.end();

      // Queue should be flushed
      expect(mockRaw.write).toHaveBeenCalledWith('event: test1\ndata: {}\n\n');
      expect(mockRaw.write).toHaveBeenCalledWith('event: test2\ndata: {}\n\n');
      expect(mockRaw.end).toHaveBeenCalledTimes(1);
    });

    it('should call raw.end()', () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.end();

      expect(mockRaw.end).toHaveBeenCalledTimes(1);
    });

    it('should be idempotent (safe to call multiple times)', () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.end();
      writer.end();
      writer.end();

      expect(mockRaw.end).toHaveBeenCalledTimes(1);
    });

    it('should mark stream as closed', async () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.end();

      await expect(writer.write('event: test\ndata: {}\n\n')).rejects.toThrow(
        'SSEWriter: Cannot write to closed stream'
      );
    });

    it('should clear queue after flushing', () => {
      mockRaw.write.mockReturnValue(false);
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      writer.write('event: test\ndata: {}\n\n');
      expect(writer.size()).toBe(1);

      writer.end();

      expect(writer.size()).toBe(0);
    });
  });

  describe('size', () => {
    it('should return 0 for empty queue', () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      expect(writer.size()).toBe(0);
    });

    it('should return queue size when items queued', async () => {
      mockRaw.write.mockReturnValue(false); // Always queue
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const promise1 = writer.write('event: test1\ndata: {}\n\n');
      await Promise.resolve();
      expect(writer.size()).toBe(1);

      const promise2 = writer.write('event: test2\ndata: {}\n\n');
      await Promise.resolve();
      expect(writer.size()).toBe(2);

      const promise3 = writer.write('event: test3\ndata: {}\n\n');
      await Promise.resolve();
      expect(writer.size()).toBe(3);

      // Clean up
      mockRaw.emit('drain');
      await Promise.all([promise1, promise2, promise3]);
    });

    it('should return 0 after drain flushes queue', async () => {
      mockRaw.write
        .mockReturnValueOnce(false)
        .mockReturnValue(true);

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const writePromise = writer.write('event: test\ndata: {}\n\n');
      expect(writer.size()).toBe(1);

      mockRaw.emit('drain');
      await writePromise;

      expect(writer.size()).toBe(0);
    });
  });

  describe('backpressure integration with Node.js streams', () => {
    it('should respect write() return value', async () => {
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      mockRaw.write.mockReturnValue(false);

      const writePromise = writer.write('event: test\ndata: {}\n\n');

      // Should queue and wait for drain
      expect(writer.size()).toBe(1);

      mockRaw.emit('drain');
      await writePromise;

      expect(writer.size()).toBe(0);
    });

    it('should handle drain event correctly', async () => {
      mockRaw.write
        .mockReturnValueOnce(false)
        .mockReturnValue(true);

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const writePromise = writer.write('event: test\ndata: {}\n\n');

      // Verify drain listener is registered
      expect(mockRaw.listenerCount('drain')).toBeGreaterThan(0);

      mockRaw.emit('drain');
      await writePromise;

      // Verify data was written after drain
      expect(mockRaw.write).toHaveBeenCalledWith('event: test\ndata: {}\n\n');
    });

    it('should prevent unbounded buffer growth under backpressure', async () => {
      const onOverflow = vi.fn();
      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, onOverflow);

      mockRaw.write.mockReturnValue(false); // Simulate slow client

      // Fill buffer to capacity (don't await - they'll hang)
      const promises: Promise<void>[] = [];
      for (let i = 0; i < 256; i++) {
        promises.push(writer.write(`event: test${i}\ndata: {}\n\n`));
      }

      await Promise.resolve();
      expect(writer.size()).toBe(256);

      // Next write should trigger overflow
      await expect(writer.write('event: overflow\ndata: {}\n\n')).rejects.toThrow('SSEWriter: Queue overflow');
      expect(onOverflow).toHaveBeenCalledTimes(1);

      // Clean up
      mockRaw.emit('drain');
      await Promise.allSettled(promises);
    });

    it('should enforce byte-level backpressure limit', async () => {
      const onOverflow = vi.fn();
      const maxBytes = 1024; // 1KB limit
      const writer = new SSEWriter(mockReply, 256, maxBytes, onOverflow);

      mockRaw.write.mockReturnValue(false); // Trigger backpressure

      // Create events that fill byte limit (but not message limit)
      const largeEvent = 'event: test\ndata: ' + 'x'.repeat(400) + '\n\n'; // ~425 bytes
      const promises: Promise<void>[] = [];

      // Write 2 events = ~850 bytes (under limit)
      promises.push(writer.write(largeEvent));
      promises.push(writer.write(largeEvent));
      await Promise.resolve();

      expect(writer.size()).toBe(2);
      expect(writer.sizeBytes()).toBeGreaterThan(800);

      // Third event would exceed byte limit (even though message count < 256)
      await expect(writer.write(largeEvent)).rejects.toThrow('SSEWriter: Queue overflow');
      expect(onOverflow).toHaveBeenCalledTimes(1);

      // Clean up
      mockRaw.emit('drain');
      await Promise.allSettled(promises);
    });

    it('should track byte size correctly when flushing queue', async () => {
      mockRaw.write
        .mockReturnValueOnce(false) // First write triggers backpressure
        .mockReturnValue(true); // Subsequent writes succeed

      const writer = new SSEWriter(mockReply, 256, 2 * 1024 * 1024, vi.fn());

      const event1 = 'event: test1\ndata: ' + 'x'.repeat(100) + '\n\n';
      const event2 = 'event: test2\ndata: ' + 'y'.repeat(200) + '\n\n';

      const promise1 = writer.write(event1);
      await writer.write(event2);

      expect(writer.size()).toBe(2);
      const bytesBeforeDrain = writer.sizeBytes();
      expect(bytesBeforeDrain).toBeGreaterThan(300);

      // Drain and flush queue
      mockRaw.emit('drain');
      await promise1;

      // Queue should be empty
      expect(writer.size()).toBe(0);
      expect(writer.sizeBytes()).toBe(0);
    });

    it('should handle UTF-8 byte counting correctly', async () => {
      mockRaw.write.mockReturnValue(false);

      const onOverflow = vi.fn();
      const maxBytes = 100;
      const writer = new SSEWriter(mockReply, 256, maxBytes, onOverflow);

      // UTF-8 emoji takes 4 bytes
      const event1 = 'event: test\ndata: ' + '😀'.repeat(10) + '\n\n'; // ~60 bytes
      const event2 = 'event: test\ndata: ' + '😀'.repeat(10) + '\n\n'; // ~60 bytes

      const promise1 = writer.write(event1);
      await Promise.resolve();

      expect(writer.sizeBytes()).toBeGreaterThan(50);

      // Second event exceeds byte limit
      await expect(writer.write(event2)).rejects.toThrow('SSEWriter: Queue overflow');
      expect(onOverflow).toHaveBeenCalledTimes(1);

      // Clean up
      mockRaw.emit('drain');
      await Promise.allSettled([promise1]);
    });
  });
});
