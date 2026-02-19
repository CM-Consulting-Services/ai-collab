import { describe, it, expect, beforeEach } from 'vitest';
import { OrchestrationClient } from './orchestration-client.js';
import { HttpClient } from './http-client.js';
import { TransportAdapter, RequestOptions } from './transport-adapter.js';
import type { OrchestrationRequestType, OrchestrationResponseType, OrchestrationStreamEventType } from '@ai-collab/protocol';

// Mock transport for testing
class MockTransportAdapter implements TransportAdapter {
  private responses: Response[] = [];
  private currentIndex = 0;
  public requestCalls: RequestOptions[] = [];

  setResponses(responses: Response[]) {
    this.responses = responses;
    this.currentIndex = 0;
  }

  async request(options: RequestOptions): Promise<Response> {
    this.requestCalls.push(options);
    if (this.currentIndex >= this.responses.length) {
      throw new Error('No more mock responses available');
    }
    return this.responses[this.currentIndex++];
  }

  reset() {
    this.responses = [];
    this.currentIndex = 0;
    this.requestCalls = [];
  }
}

// Helper to create mock Response
function createResponse(
  status: number,
  body: unknown,
  ok: boolean = status >= 200 && status < 300
): Response {
  return {
    ok,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: async () => body,
  } as Response;
}

// Helper to create SSE stream response
function createSSEResponse(events: OrchestrationStreamEventType[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const event of events) {
        const data = `data: ${JSON.stringify(event)}\n\n`;
        controller.enqueue(encoder.encode(data));
      }
      controller.close();
    }
  });

  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    body: stream,
  } as Response;
}

describe('OrchestrationClient', () => {
  let mockTransport: MockTransportAdapter;
  let httpClient: HttpClient;
  let client: OrchestrationClient;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    httpClient = new HttpClient('http://localhost:3000', mockTransport);
    client = new OrchestrationClient(httpClient);
  });

  const mockRequest: OrchestrationRequestType = {
    sessionId: '550e8400-e29b-41d4-a716-446655440000',
    problemDescription: 'Test problem',
  };

  const mockResponse: OrchestrationResponseType = {
    flowId: '550e8400-e29b-41d4-a716-446655440001',
    sessionId: '550e8400-e29b-41d4-a716-446655440000',
    status: 'completed',
    artifacts: [
      {
        artifactId: '550e8400-e29b-41d4-a716-446655440002',
        artifactType: 'plan',
        version: 1
      }
    ],
    usage: {
      totalInputTokens: 100,
      totalOutputTokens: 200,
      totalLatencyMs: 1000
    }
  };

  describe('startOrchestrationSync', () => {
    it('starts orchestration successfully', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockResponse })
      ]);

      const result = await client.startOrchestrationSync(mockRequest);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.flowId).toBe('550e8400-e29b-41d4-a716-446655440001');
        expect(result.data.status).toBe('completed');
        expect(result.data.artifacts).toHaveLength(1);
      }

      expect(mockTransport.requestCalls[0].method).toBe('POST');
      expect(mockTransport.requestCalls[0].url).toContain('/orchestrate/sync');
    });

    it('returns validation error for empty session ID', async () => {
      const invalidRequest = { ...mockRequest, sessionId: '' };

      const result = await client.startOrchestrationSync(invalidRequest);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }

      expect(mockTransport.requestCalls.length).toBe(0);
    });

    it('returns error on service failure', async () => {
      mockTransport.setResponses([
        createResponse(500, {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR',
            message: 'Server error'
          }
        }, false)
      ]);

      const result = await client.startOrchestrationSync(mockRequest);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      }
    });

    it('returns 503 error for provider unavailable (ORCH-CLIENT-503-1)', async () => {
      mockTransport.setResponses([
        createResponse(503, {
          ok: false,
          error: {
            errorCode: 'PROVIDER_UNAVAILABLE',
            message: 'Provider unavailable'
          }
        }, false),
        createResponse(503, {
          ok: false,
          error: {
            errorCode: 'PROVIDER_UNAVAILABLE',
            message: 'Provider unavailable'
          }
        }, false),
        createResponse(503, {
          ok: false,
          error: {
            errorCode: 'PROVIDER_UNAVAILABLE',
            message: 'Provider unavailable'
          }
        }, false)
      ]);

      const result = await client.startOrchestrationSync(mockRequest);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        // UF-4: Trust ErrEnvelope.errorCode when present
        expect(result.error.errorCode).toBe('PROVIDER_UNAVAILABLE');
      }
    });

    it('returns 504 timeout error (ORCH-CLIENT-504-1)', async () => {
      mockTransport.setResponses([
        createResponse(504, {
          ok: false,
          error: {
            errorCode: 'ORCHESTRATION_TIMEOUT',
            message: 'Flow timeout'
          }
        }, false)
      ]);

      const result = await client.startOrchestrationSync(mockRequest);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('ORCHESTRATION_TIMEOUT');
      }
    });
  });

  describe('startOrchestrationSSE (SSE-CLIENT-RUNTIME-1, UF-1)', () => {
    it('streams orchestration events using fetch ReadableStream', async () => {
      const mockEvents: OrchestrationStreamEventType[] = [
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Starting planning' }
        },
        {
          kind: 'artifact',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { artifactId: '550e8400-e29b-41d4-a716-446655440002', artifactType: 'plan' }
        },
        {
          kind: 'done',
          seq: 2,
          ts: '2024-01-01T00:00:02Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { success: true }
        }
      ];

      // Mock fetch globally for SSE test
      global.fetch = async (url, init) => {
        return createSSEResponse(mockEvents);
      };

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(3);
      expect(events[0].kind).toBe('progress');
      expect(events[1].kind).toBe('artifact');
      expect(events[2].kind).toBe('done');
    });

    it('yields error event for validation failure', async () => {
      const invalidRequest = { ...mockRequest, sessionId: '' };

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(invalidRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(1);
      expect(events[0].kind).toBe('error');
      if (events[0].kind === 'error') {
        expect(events[0].data.errorCode).toBe('VALIDATION_ERROR');
      }
    });

    it('handles SSE connection failure gracefully', async () => {
      // Mock fetch to return error
      global.fetch = async () => {
        return {
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
        } as Response;
      };

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(1);
      expect(events[0].kind).toBe('error');
    });

    it('handles network errors during streaming', async () => {
      // Mock fetch to throw network error
      global.fetch = async () => {
        throw new TypeError('Network request failed');
      };

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(1);
      expect(events[0].kind).toBe('error');
      if (events[0].kind === 'error') {
        expect(events[0].data.message).toContain('Network request failed');
      }
    });

    it('processes heartbeat events', async () => {
      const mockEvents: OrchestrationStreamEventType[] = [
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'heartbeat',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: {}
        },
        {
          kind: 'done',
          seq: 2,
          ts: '2024-01-01T00:00:02Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { success: true }
        }
      ];

      global.fetch = async () => createSSEResponse(mockEvents);

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(3);
      expect(events[1].kind).toBe('heartbeat');
    });

    it('stops iteration on done event', async () => {
      const mockEvents: OrchestrationStreamEventType[] = [
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'done',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { success: true }
        },
        // This event should not be yielded (after done)
        {
          kind: 'progress',
          seq: 2,
          ts: '2024-01-01T00:00:02Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'cleanup', message: 'Cleanup' }
        }
      ];

      global.fetch = async () => createSSEResponse(mockEvents);

      const events: OrchestrationStreamEventType[] = [];
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      // Should only get 2 events (progress + done), not the third
      expect(events).toHaveLength(2);
      expect(events[events.length - 1].kind).toBe('done');
    });

    it('accepts AbortSignal and cancels fetch when aborted (PROG-13.2-ABORT-1)', async () => {
      const mockEvents: OrchestrationStreamEventType[] = [
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'progress',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Working' }
        },
        {
          kind: 'done',
          seq: 2,
          ts: '2024-01-01T00:00:02Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { success: true }
        }
      ];

      const abortController = new AbortController();
      let fetchCalled = false;
      let fetchSignal: AbortSignal | undefined;

      // Mock fetch to capture signal
      global.fetch = async (url, init) => {
        fetchCalled = true;
        fetchSignal = init?.signal as AbortSignal | undefined;
        return createSSEResponse(mockEvents);
      };

      const events: OrchestrationStreamEventType[] = [];
      const iterator = client.startOrchestrationSSE(mockRequest, { signal: abortController.signal });

      // Consume first event
      const first = await iterator.next();
      if (!first.done) {
        events.push(first.value);
      }

      // Abort the signal
      abortController.abort();

      // Try to consume rest (should stop early)
      for await (const event of iterator) {
        events.push(event);
      }

      expect(fetchCalled).toBe(true);
      expect(fetchSignal).toBe(abortController.signal);
      expect(events.length).toBeLessThan(3); // Should not consume all events
    });

    it('works without AbortSignal (backward compatible)', async () => {
      const mockEvents: OrchestrationStreamEventType[] = [
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'done',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId: '550e8400-e29b-41d4-a716-446655440001',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
          data: { success: true }
        }
      ];

      global.fetch = async () => createSSEResponse(mockEvents);

      const events: OrchestrationStreamEventType[] = [];
      // Call without options parameter
      for await (const event of client.startOrchestrationSSE(mockRequest)) {
        events.push(event);
      }

      expect(events).toHaveLength(2);
      expect(events[0].kind).toBe('progress');
      expect(events[1].kind).toBe('done');
    });
  });

  // WBS 13.4.x: Flow History Tests
  describe('listFlows', () => {
    it.skip('should list flows for a session (13.4.x-flow-list)', async () => {
      const flowId = 'f1111111-1111-1111-1111-111111111111';
      const flows = [
        {
          flowId,
          sessionId: 'session-123',
          status: 'completed' as const,
          startTime: '2024-01-15T10:00:00.000Z',
          endTime: '2024-01-15T10:05:00.000Z',
          problemDescription: 'Test problem',
          artifactCount: 2
        }
      ];

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: flows })
      ]);

      const result = await client.listFlows('session-123');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].flowId).toBe(flowId);
        expect(result.data[0].status).toBe('completed');
      }

      expect(mockTransport.requestCalls).toHaveLength(1);
      expect(mockTransport.requestCalls[0].url).toContain('/sessions/session-123/flows');
    });

    it('should return validation error for empty sessionId (13.4.x-flow-list-validation)', async () => {
      const result = await client.listFlows('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
    });

    it('should handle API error (13.4.x-flow-list-error)', async () => {
      mockTransport.setResponses([
        createResponse(404, { ok: false, error: { errorCode: 'NOT_FOUND', message: 'Session not found' } }, false)
      ]);

      const result = await client.listFlows('session-123');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });
  });

  describe('getFlow', () => {
    it.skip('should get flow detail (13.4.x-flow-detail)', async () => {
      const flowId = 'f1111111-1111-1111-1111-111111111111';
      // Use exact shape from backend test
      const flowDetail = {
        flowId,
        sessionId: 'session-123',
        status: 'completed' as const,
        startTime: '2024-01-15T10:00:00.000Z',
        endTime: '2024-01-15T10:05:00.000Z',
        problemDescription: 'Detail API test',
        artifactCount: 1,
        request: {
          sessionId: 'session-123',
          problemDescription: 'Detail API test',
          workspaceContext: {
            files: [{ path: 'test.ts', content: 'test' }]
          }
        }
      };

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: flowDetail })
      ]);

      const result = await client.getFlow(flowId);

      if (!result.ok) {
        console.error('Flow get failed:', result.error);
      }

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.flowId).toBe(flowId);
        expect(result.data.request).toBeDefined();
        expect(result.data.request.problemDescription).toBe('Detail API test');
      }

      expect(mockTransport.requestCalls).toHaveLength(1);
      expect(mockTransport.requestCalls[0].url).toContain(`/flows/${flowId}`);
    });

    it('should return validation error for empty flowId (13.4.x-flow-detail-validation)', async () => {
      const result = await client.getFlow('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
    });

    it('should handle NOT_FOUND error (13.4.x-flow-detail-not-found)', async () => {
      mockTransport.setResponses([
        createResponse(404, { ok: false, error: { errorCode: 'NOT_FOUND', message: 'Flow not found' } }, false)
      ]);

      const result = await client.getFlow('flow-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });
  });
});
