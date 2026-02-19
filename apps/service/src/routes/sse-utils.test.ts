import { describe, it, expect, vi } from 'vitest';
import type { FastifyReply } from 'fastify';
import { setupSSEHeaders, formatSSEEvent, formatSSEComment, SSEEventType } from './sse-utils.js';

describe('SSE Utilities', () => {
  describe('setupSSEHeaders', () => {
    it('should set correct SSE headers', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      expect(mockReply.raw.writeHead).toHaveBeenCalledWith(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
    });

    it('should set Content-Type to text/event-stream', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      const callArgs = (mockReply.raw.writeHead as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1]['Content-Type']).toBe('text/event-stream');
    });

    it('should set Cache-Control to no-cache', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      const callArgs = (mockReply.raw.writeHead as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1]['Cache-Control']).toBe('no-cache');
    });

    it('should set Connection to keep-alive', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      const callArgs = (mockReply.raw.writeHead as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1]['Connection']).toBe('keep-alive');
    });

    it('should set X-Accel-Buffering to no (disable nginx buffering)', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      const callArgs = (mockReply.raw.writeHead as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1]['X-Accel-Buffering']).toBe('no');
    });

    it('should return 200 status code', () => {
      const mockReply = {
        raw: {
          writeHead: vi.fn(),
        },
      } as unknown as FastifyReply;

      setupSSEHeaders(mockReply);

      const callArgs = (mockReply.raw.writeHead as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[0]).toBe(200);
    });
  });

  describe('formatSSEEvent', () => {
    it('should format SSE event with event type and JSON data', () => {
      const event = 'progress';
      const data = { stepId: '1', status: 'started' };

      const result = formatSSEEvent(event, data);

      expect(result).toBe('event: progress\ndata: {"stepId":"1","status":"started"}\n\n');
    });

    it('should format SSE event with progress type', () => {
      const result = formatSSEEvent(SSEEventType.PROGRESS, {
        event: 'progress',
        timestamp: '2024-01-01T00:00:00.000Z',
        data: {
          stepId: 'step-1',
          artifactType: 'plan',
          status: 'started',
        },
      });

      expect(result).toContain('event: progress\n');
      expect(result).toContain('data: {');
      expect(result).toContain('"stepId":"step-1"');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should format SSE event with artifact type', () => {
      const result = formatSSEEvent(SSEEventType.ARTIFACT, {
        event: 'artifact',
        timestamp: '2024-01-01T00:00:00.000Z',
        data: {
          artifactId: 'artifact-123',
          artifactType: 'plan',
          version: 1,
        },
      });

      expect(result).toContain('event: artifact\n');
      expect(result).toContain('"artifactId":"artifact-123"');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should format SSE event with error type', () => {
      const result = formatSSEEvent(SSEEventType.ERROR, {
        event: 'error',
        timestamp: '2024-01-01T00:00:00.000Z',
        data: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Something went wrong',
        },
      });

      expect(result).toContain('event: error\n');
      expect(result).toContain('"errorCode":"INTERNAL_ERROR"');
      expect(result).toContain('"message":"Something went wrong"');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should format SSE event with done type', () => {
      const result = formatSSEEvent(SSEEventType.DONE, {
        event: 'done',
        timestamp: '2024-01-01T00:00:00.000Z',
        data: {
          flowId: 'flow-123',
          sessionId: 'session-456',
          status: 'completed',
          artifacts: [],
          errors: [],
          usage: {
            totalTokens: 100,
            inputTokens: 50,
            outputTokens: 50,
          },
        },
      });

      expect(result).toContain('event: done\n');
      expect(result).toContain('"flowId":"flow-123"');
      expect(result).toContain('"status":"completed"');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should handle complex nested data structures', () => {
      const data = {
        level1: {
          level2: {
            level3: 'deep value',
          },
          array: [1, 2, 3],
        },
      };

      const result = formatSSEEvent('test', data);

      expect(result).toContain('event: test\n');
      expect(result).toContain('"level3":"deep value"');
      expect(result).toContain('"array":[1,2,3]');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should handle null values in data', () => {
      const data = { value: null };

      const result = formatSSEEvent('test', data);

      expect(result).toContain('event: test\n');
      expect(result).toContain('"value":null');
      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should handle empty objects', () => {
      const result = formatSSEEvent('test', {});

      expect(result).toBe('event: test\ndata: {}\n\n');
    });

    it('should handle arrays', () => {
      const result = formatSSEEvent('test', [1, 2, 3]);

      expect(result).toBe('event: test\ndata: [1,2,3]\n\n');
    });

    it('should end with double newline', () => {
      const result = formatSSEEvent('test', { data: 'value' });

      expect(result.endsWith('\n\n')).toBe(true);
    });
  });

  describe('formatSSEComment', () => {
    it('should format SSE comment with colon prefix', () => {
      const result = formatSSEComment('heartbeat');

      expect(result).toBe(': heartbeat\n\n');
    });

    it('should format SSE comment with custom message', () => {
      const result = formatSSEComment('keep-alive ping');

      expect(result).toBe(': keep-alive ping\n\n');
    });

    it('should format SSE comment with empty string', () => {
      const result = formatSSEComment('');

      expect(result).toBe(': \n\n');
    });

    it('should end with double newline', () => {
      const result = formatSSEComment('test');

      expect(result.endsWith('\n\n')).toBe(true);
    });

    it('should start with colon and space', () => {
      const result = formatSSEComment('test');

      expect(result).toMatch(/^: /);
    });
  });

  describe('SSEEventType constants', () => {
    it('should define PROGRESS event type', () => {
      expect(SSEEventType.PROGRESS).toBe('progress');
    });

    it('should define ARTIFACT event type', () => {
      expect(SSEEventType.ARTIFACT).toBe('artifact');
    });

    it('should define ERROR event type', () => {
      expect(SSEEventType.ERROR).toBe('error');
    });

    it('should define DONE event type', () => {
      expect(SSEEventType.DONE).toBe('done');
    });
  });
});
